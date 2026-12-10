/**
 * PelSure Universal Document & Print Studio Engine
 * 
 * Features:
 * - High-definition A4 print styling with automated page breaks & headers
 * - Pixel-perfect printable insurance proposals, policy schedules, and receipts
 * - Agency branding injection (Logo, Name, License, Contacts, Regulator)
 * - Complete Client Profile & Line-of-Business Risk Specifications (Motor, Commercial, Dwelling, Health, Life, Travel)
 * - Detailed Itemized Financial & Tax Breakdown
 * - Intelligent Self-Contained SVG QR Code (1-Tap WhatsApp Concierge & Digital Verification)
 * - Dual Verification Signatures, Official Seals & Audit Trail
 * - WhatsApp quick quotation message formatter
 */

import QRCode from "qrcode";
import DOMPurify from "dompurify";
import { buildCertificateOfExecutionHtml } from "./auditSigner.js";
import { getDefaultCertificatePrefix, isDefaultCertificatePrefix } from "../lib/numbering.js";
import { REGION_PRESETS } from "../config/regionPresets.js";
import { formatDateHuman, formatDisplayDate } from "./formatDate.js";
import { getCommercialFamily, safeArray } from "../config/quoteFieldHelper.js";

function escapeHtml(str) {
  if (str == null) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function fmtDate(dateVal) {
  if (!dateVal) return "—";
  return formatDateHuman(dateVal);
}

function calculateAge(dobVal) {
  if (!dobVal) return "";
  try {
    const dob = new Date(dobVal);
    if (isNaN(dob.getTime())) return "";
    const diffMs = Date.now() - dob.getTime();
    const ageDate = new Date(diffMs);
    return Math.abs(ageDate.getUTCFullYear() - 1970);
  } catch {
    return "";
  }
}

export function fmtMoney(amount, currency = "", symbol = "") {
  const num = Number(amount);
  if (!Number.isFinite(num)) return "—";
  const formatted = num.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  
  const cleanSymbol = symbol || (currency === "MYR" ? "RM" : currency === "SGD" ? "S$" : currency === "INR" ? "₹" : currency === "GBP" ? "£" : currency === "AED" ? "AED" : (currency === "USD" ? "$" : ""));
  
  if (cleanSymbol) {
    return cleanSymbol === "$" || cleanSymbol === "£" || cleanSymbol === "€" ? `${cleanSymbol}${formatted}` : `${cleanSymbol} ${formatted}`;
  }

  const curr = currency || "MYR";
  try {
    const locale = curr === "INR" ? "en-IN" : curr === "MYR" ? "en-MY" : curr === "GBP" ? "en-GB" : curr === "AED" ? "en-AE" : "en-US";
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: curr,
      maximumFractionDigits: 2,
    }).format(num);
  } catch {
    const s = curr === "MYR" ? "RM" : curr === "INR" ? "₹" : curr === "SGD" ? "S$" : "$";
    return `${s} ${formatted}`;
  }
}

export function resolveAgencyContext(agency = {}, quoteOrPolicy = {}) {
  const ref = String(
    quoteOrPolicy?.quoteRef ||
    quoteOrPolicy?.policyNo ||
    quoteOrPolicy?.refNum ||
    quoteOrPolicy?.id ||
    ""
  );

  let regionCode =
    agency?.regionPreset?.code ||
    agency?.regionCode ||
    agency?.countryCode ||
    quoteOrPolicy?.regionCode ||
    quoteOrPolicy?.quoteData?.setup?.region ||
    quoteOrPolicy?.quoteData?.region ||
    "";

  if (!regionCode) {
    if (ref.includes("-MY-")) regionCode = "MY";
    else if (ref.includes("-SG-")) regionCode = "SG";
    else if (ref.includes("-UAE-") || ref.includes("-AE-")) regionCode = "UAE";
    else if (ref.includes("-US-")) regionCode = "US";
    else if (ref.includes("-UK-") || ref.includes("-GB-")) regionCode = "UK";
    else if (ref.includes("-IN-")) regionCode = "IN";
    else if (ref.includes("-PH-")) regionCode = "PH";
    else if (quoteOrPolicy?.currency === "MYR" || quoteOrPolicy?.currencySymbol === "RM") regionCode = "MY";
  }

  const preset = REGION_PRESETS[regionCode] || REGION_PRESETS[agency?.regionCode] || agency?.regionPreset || REGION_PRESETS.MY;

  // 1. Agency Legal / Brand Name (checks docHeaderAgencyName from Agency Studio, profile.agency, etc.)
  const agencyName =
    agency?.docHeaderAgencyName ||
    agency?.headerAgencyName ||
    agency?.agencyName ||
    agency?.generalSettings?.agencyName ||
    agency?.profile?.agency ||
    agency?.generalSettings?.profile?.agency ||
    agency?.brandingSettings?.agencyName ||
    agency?.branding?.agencyName ||
    "PelSure Insurance Agency";

  // 2. Broker / Signatory Name (checks docSignatoryName from Agency Studio, profile.name, etc.)
  const brokerName =
    agency?.docSignatoryName ||
    agency?.signatoryName ||
    agency?.brokerName ||
    agency?.generalSettings?.brokerName ||
    agency?.profile?.name ||
    agency?.profile?.fullName ||
    agency?.generalSettings?.profile?.name ||
    agency?.brandingSettings?.brokerName ||
    "Authorized Insurance Broker";

  // 3. Official Contact Phone (checks docHeaderContact from Agency Studio, profile.phone, etc.)
  const agencyPhone =
    agency?.docHeaderContact ||
    agency?.headerContact ||
    agency?.phone ||
    agency?.generalSettings?.phone ||
    agency?.profile?.phone ||
    agency?.generalSettings?.profile?.phone ||
    agency?.brandingSettings?.phone ||
    (preset.phoneCode ? `${preset.phoneCode} 12-345 6789` : "+60 12-345 6789");

  // 4. Official Email (checks docHeaderEmail from Agency Studio, profile.email, etc.)
  const agencyEmail =
    agency?.docHeaderEmail ||
    agency?.headerEmail ||
    agency?.email ||
    agency?.generalSettings?.email ||
    agency?.profile?.email ||
    agency?.generalSettings?.profile?.email ||
    agency?.brandingSettings?.email ||
    "support@pelsure.com";

  // 5. Office Address (checks docHeaderAddress from Agency Studio, etc.)
  const agencyAddress =
    agency?.docHeaderAddress ||
    agency?.headerAddress ||
    agency?.address ||
    agency?.generalSettings?.address ||
    agency?.profile?.address ||
    agency?.generalSettings?.profile?.address ||
    agency?.brandingSettings?.address ||
    "";

  // 6. Regulatory Line & License
  const regulator =
    agency?.docHeaderRegulatorNotice ||
    agency?.headerRegulatorNotice ||
    (agency?.profile?.licenseNo ? `${agency.regulator || preset.regulator || "Regulated"} - ${agency.profile.licenseNo}` : "") ||
    agency?.regulator ||
    agency?.generalSettings?.regulator ||
    preset.regulator ||
    "BNM";

  const agencyWebsite =
    agency?.website ||
    agency?.generalSettings?.website ||
    agency?.brandingSettings?.website ||
    "";

  const currency =
    agency?.currency ||
    agency?.currencyCode ||
    quoteOrPolicy?.currency ||
    preset.currency ||
    "MYR";

  const currencySymbol =
    agency?.currencySymbol ||
    quoteOrPolicy?.currencySymbol ||
    preset.currencySymbol ||
    (currency === "MYR" ? "RM" : currency === "SGD" ? "S$" : currency === "INR" ? "₹" : currency === "GBP" ? "£" : currency === "AED" ? "AED" : "$");

  return {
    agencyName,
    brokerName,
    agencyPhone,
    agencyEmail,
    agencyAddress,
    agencyWebsite,
    regulator,
    currency,
    currencySymbol,
    regionPreset: preset,
  };
}

/**
 * Generates an ultra-crisp, self-contained SVG QR code synchronously
 */
export function generateQrCodeSvg(text, sizePx = 68) {
  if (!text) return "";
  try {
    const qr = QRCode.create(String(text), { errorCorrectionLevel: "M" });
    const size = qr.modules.size;
    const margin = 1;
    const totalSize = size + margin * 2;
    let path = "";
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (qr.modules.get(r, c)) {
          path += `M${c + margin},${r + margin}h1v1h-1z `;
        }
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalSize} ${totalSize}" shape-rendering="crispEdges" width="${sizePx}" height="${sizePx}" style="display: block; border-radius: 4px; background: #ffffff;"><rect width="${totalSize}" height="${totalSize}" fill="#ffffff"/><path fill="#0f172a" d="${path}"/></svg>`;
  } catch (err) {
    console.warn("[generateQrCodeSvg] Error generating QR:", err);
    return "";
  }
}

export function formatWhatsAppPhoneNumber(phoneStr = "", regionPreset = null, regionCode = "") {
  if (!phoneStr) return "";
  let digits = String(phoneStr).replace(/[^\d]/g, "");
  if (!digits) return "";

  // If starts with trunk 0 (e.g. 0123456789 or 07911), strip leading 0
  if (digits.startsWith("0")) {
    digits = digits.slice(1);
  }

  const code = (regionCode || regionPreset?.code || "").toUpperCase();
  const phoneCodeRaw = regionPreset?.phoneCode ? String(regionPreset.phoneCode).replace(/[^\d]/g, "") : "";

  const defaultPrefixMap = {
    MY: "60",
    SG: "65",
    IN: "91",
    AE: "971",
    UAE: "971",
    US: "1",
    UK: "44",
    GB: "44",
    PH: "63",
    AU: "61",
  };

  const expectedPrefix = phoneCodeRaw || defaultPrefixMap[code] || "60";

  // If already starts with expectedPrefix and has full length
  if (digits.startsWith(expectedPrefix) && digits.length >= 10) {
    return digits;
  }

  // If already starts with another known international prefix (e.g., 91 with 12 digits, 60 with 11-12 digits, 65 with 10 digits)
  if (digits.startsWith("91") && digits.length === 12) return digits;
  if (digits.startsWith("60") && (digits.length === 11 || digits.length === 12)) return digits;
  if (digits.startsWith("65") && digits.length === 10) return digits;
  if (digits.startsWith("971") && digits.length === 12) return digits;
  if (digits.startsWith("44") && digits.length === 12) return digits;
  if (digits.startsWith("1") && digits.length === 11) return digits;

  // Prepend expected international prefix
  return `${expectedPrefix}${digits}`;
}

export function resolveDocumentQr({
  phone,
  policyNo,
  clientName,
  agencyName,
  carrierUrl,
  websiteUrl,
  docType = "Policy",
  qrSettings = {},
}) {
  const mode = qrSettings?.mode || (qrSettings?.customUrl ? "WEBSITE" : (carrierUrl ? "CARRIER" : "WHATSAPP"));

  // Helper to build document-specific WhatsApp message and badge branding
  const normDoc = String(docType || "").toLowerCase();
  const brokerLabel = agencyName || "PelSure";
  const refLabel = policyNo || "—";
  const clientLabel = clientName || "Valued Client";

  let defaultDocTitle = "Policy e-Concierge";
  let defaultDocSubtitle = "Scan for 1-tap broker support";
  let autoMessage = `Hello ${brokerLabel}, I need assistance / verification for Policy #${refLabel} (${clientLabel}).`;

  if (normDoc.includes("quote") || normDoc.includes("proposal")) {
    defaultDocTitle = "Quotation e-Approval";
    defaultDocSubtitle = "Scan for 1-tap quote approval";
    autoMessage = `Hello ${brokerLabel}, I would like to confirm and proceed with Quotation Proposal #${refLabel} for ${clientLabel}. Please advise next steps.`;
  } else if (normDoc.includes("cert") || normDoc.includes("cover note") || normDoc.includes("coi") || normDoc.includes("currency")) {
    defaultDocTitle = "Statutory e-Check";
    defaultDocSubtitle = "Scan for instant authenticity check";
    autoMessage = `Hello ${brokerLabel}, Certificate Authenticity Check for Certificate #${refLabel} (Insured: ${clientLabel}). Please confirm policy validity & active standing.`;
  } else if (normDoc.includes("receipt") || normDoc.includes("payment")) {
    defaultDocTitle = "Receipt e-Verify";
    defaultDocSubtitle = "Scan for instant payment proof";
    autoMessage = `Hello ${brokerLabel}, Payment Receipt Confirmation for Receipt #${refLabel} (Client: ${clientLabel}).`;
  } else if (normDoc.includes("claim")) {
    defaultDocTitle = "Claims e-Desk";
    defaultDocSubtitle = "Scan for claims status tracking";
    autoMessage = `Hello ${brokerLabel}, Claims Inquiry & Status Update for Claim Voucher #${refLabel} (Claimant: ${clientLabel}).`;
  } else if (normDoc.includes("endorse")) {
    defaultDocTitle = "Endorsement e-Check";
    defaultDocSubtitle = "Scan for endorsement verification";
    autoMessage = `Hello ${brokerLabel}, Policy Alteration Inquiry for Endorsement Schedule #${refLabel} (Insured: ${clientLabel}).`;
  } else if (normDoc.includes("renew")) {
    defaultDocTitle = "Renewal e-Desk";
    defaultDocSubtitle = "Scan to confirm policy renewal";
    autoMessage = `Hello ${brokerLabel}, Policy Renewal Request for Policy #${refLabel} (Insured: ${clientLabel}).`;
  }

  if (mode === "WEBSITE" || mode === "CUSTOM" || qrSettings?.customUrl) {
    let targetUrl = (qrSettings?.customUrl || websiteUrl || carrierUrl || "https://pelsure.com").trim();
    if (!targetUrl.startsWith("http://") && !targetUrl.startsWith("https://") && !targetUrl.startsWith("tel:") && !targetUrl.startsWith("mailto:")) {
      targetUrl = "https://" + targetUrl;
    }
    targetUrl = targetUrl
      .replace("{policyNo}", encodeURIComponent(policyNo || ""))
      .replace("{certNo}", encodeURIComponent(policyNo || ""))
      .replace("{clientName}", encodeURIComponent(clientName || ""))
      .replace("{agencyName}", encodeURIComponent(agencyName || ""));
    return {
      svg: generateQrCodeSvg(targetUrl, 64),
      title: qrSettings?.qrTitle || "Agency Portal",
      sub: qrSettings?.qrSubtitle || "Scan to open official agency website",
      url: targetUrl,
      payload: targetUrl,
    };
  }

  if (mode === "CARRIER" && carrierUrl && (/^https?:\/\//i).test(carrierUrl)) {
    return {
      svg: generateQrCodeSvg(carrierUrl, 64),
      title: "Carrier E-Portal",
      sub: "Scan to open live carrier portal",
      url: carrierUrl,
      payload: carrierUrl,
    };
  }

  if (mode === "DIGITAL_CARD") {
    const offlineText = `OFFICIAL VERIFIED ${String(docType).toUpperCase()}\nRef: ${policyNo}\nInsured: ${clientName}\nBroker: ${agencyName || "PelSure"}\nStatus: Active & Valid`;
    return {
      svg: generateQrCodeSvg(offlineText, 64),
      title: "Digital Verification",
      sub: "Scan for authenticity proof",
      url: "",
      payload: offlineText,
    };
  }

  if (mode === "PHONE") {
    const cleanPhone = String(phone || qrSettings?.phone || "").replace(/[^\d+]/g, "");
    return {
      svg: generateQrCodeSvg(`tel:${cleanPhone}`, 64),
      title: "Broker Hotline",
      sub: "Scan to dial broker support",
      url: `tel:${cleanPhone}`,
      payload: `tel:${cleanPhone}`,
    };
  }

  // Default: WHATSAPP Concierge Mode
  const rawTargetPhone = String(qrSettings?.whatsappPhone || phone || "").trim();
  const cleanPhone = formatWhatsAppPhoneNumber(rawTargetPhone, qrSettings?.regionPreset, qrSettings?.regionCode);
  if (cleanPhone && cleanPhone.length >= 8) {
    const msg = qrSettings?.customMessage
      ? qrSettings.customMessage
          .replace("{policyNo}", policyNo || "")
          .replace("{clientName}", clientName || "")
          .replace("{docType}", docType || "")
      : autoMessage;
    const waUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`;
    return {
      svg: generateQrCodeSvg(waUrl, 64),
      title: qrSettings?.qrTitle || defaultDocTitle,
      sub: qrSettings?.qrSubtitle || defaultDocSubtitle,
      url: waUrl,
      payload: waUrl,
    };
  }

  const offlineText = `PELSURE VERIFIED ${String(docType).toUpperCase()}\nRef: ${policyNo}\nInsured: ${clientName}\nBroker: ${agencyName || "PelSure"}\nStatus: Active`;
  return {
    svg: generateQrCodeSvg(offlineText, 64),
    title: "Digital Verification",
    sub: "Scan for authenticity proof",
    url: "",
    payload: offlineText,
  };
}

export const DOCUMENT_STUDIO_CSS = `
  * {
    box-sizing: border-box;
  }
  html, body {
    margin: 0;
    padding: 0;
    width: 100%;
    box-sizing: border-box;
  }
  .pelsure-doc-container {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    color: #1e293b;
    background: #ffffff;
    font-size: 11px;
    line-height: 1.42;
    padding: 24px 30px;
    width: 100%;
    max-width: 100%;
    margin: 0 auto;
    box-sizing: border-box;
  }
  @page {
    size: auto;
    margin: 10mm 10mm 8mm 10mm;
  }
  @media print {
    body {
      margin: 0;
      padding: 0;
      background: #ffffff;
    }
    .pelsure-doc-container {
      padding: 4mm 0 0 0 !important;
      max-width: 100% !important;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .no-print {
      display: none !important;
    }
    .page-break {
      page-break-before: always;
      break-before: page;
    }
    .card, table, .total-box, .footer-sign, .section-block, .cert-execution-box {
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .pelsure-doc-container .doc-header {
      margin-bottom: 8px !important;
      padding-bottom: 6px !important;
      display: flex !important;
      justify-content: space-between !important;
      align-items: flex-start !important;
      gap: 10px !important;
      width: 100% !important;
      box-sizing: border-box !important;
    }
    .pelsure-doc-container .doc-header > div:first-child,
    .pelsure-doc-container .doc-header .header-broker-info {
      flex: 1 1 auto !important;
      min-width: 0 !important;
      max-width: none !important;
    }
    .pelsure-doc-container .doc-header > div:last-child,
    .pelsure-doc-container .doc-header .header-doc-info {
      flex: 0 0 auto !important;
      max-width: 58% !important;
      display: flex !important;
      align-items: center !important;
      justify-content: flex-end !important;
      gap: 8px !important;
    }
    .pelsure-doc-container .qr-badge-card svg {
      width: 44px !important;
      height: 44px !important;
    }
    .pelsure-doc-container .doc-ref {
      font-size: 10px !important;
      padding: 1px 5px !important;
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
      padding: 5px 8px !important;
      margin-bottom: 6px !important;
    }
    .pelsure-doc-container:not(.two-page-doc) .card-title {
      font-size: 9px !important;
      margin-bottom: 3px !important;
      padding-bottom: 2px !important;
    }
    .pelsure-doc-container:not(.two-page-doc) .field-row {
      margin-bottom: 1.5px !important;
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
      padding: 3px 6px !important;
    }
    .pelsure-doc-container:not(.two-page-doc) .financial-table {
      margin: 3px 0 4px 0 !important;
      font-size: 9.5px !important;
    }
    .pelsure-doc-container:not(.two-page-doc) .financial-table td {
      padding: 2px 6px !important;
    }
    .pelsure-doc-container:not(.two-page-doc) .financial-table tr.total-row td {
      padding: 3px 6px !important;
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

    /* Spacious 2-Page Executive Print Rules */
    .two-page-doc .card,
    .pelsure-doc-container.two-page-doc .card {
      padding: 8px 12px !important;
      margin-bottom: 8px !important;
    }
    .two-page-doc .card-title,
    .pelsure-doc-container.two-page-doc .card-title {
      font-size: 10px !important;
      margin-bottom: 4px !important;
      padding-bottom: 2px !important;
    }
    .two-page-doc .field-row,
    .pelsure-doc-container.two-page-doc .field-row {
      margin-bottom: 2.5px !important;
      font-size: 10px !important;
      line-height: 1.32 !important;
    }
    .two-page-doc .section-title,
    .pelsure-doc-container.two-page-doc .section-title {
      margin: 10px 0 5px 0 !important;
      font-size: 10.5px !important;
    }
    .two-page-doc .financial-table,
    .pelsure-doc-container.two-page-doc .financial-table {
      margin: 4px 0 6px 0 !important;
      font-size: 10px !important;
    }
    .two-page-doc .financial-table td,
    .pelsure-doc-container.two-page-doc .financial-table td {
      padding: 3.5px 8px !important;
    }
    .two-page-doc .financial-table tr.total-row td,
    .pelsure-doc-container.two-page-doc .financial-table tr.total-row td {
      padding: 4px 8px !important;
      font-size: 11px !important;
    }
    .two-page-doc .footer-sign,
    .pelsure-doc-container.two-page-doc .footer-sign {
      margin-top: 14px !important;
      padding-top: 8px !important;
      gap: 18px !important;
    }
    .two-page-doc .sign-line,
    .pelsure-doc-container.two-page-doc .sign-line {
      margin-top: 22px !important;
      margin-bottom: 3px !important;
    }
    .two-page-doc .page-footer-nav,
    .pelsure-doc-container.two-page-doc .page-footer-nav {
      margin-top: 10px !important;
      padding: 6px 10px !important;
      font-size: 9px !important;
    }
  }
  .pelsure-doc-container .doc-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 16px;
    border-bottom: 2.5px solid #0f172a;
    padding-bottom: 12px;
    margin-bottom: 16px;
    width: 100%;
    box-sizing: border-box;
  }
  .pelsure-doc-container .doc-header > div:first-child,
  .pelsure-doc-container .doc-header .header-broker-info {
    flex: 1 1 auto;
    min-width: 0;
    max-width: none;
  }
  .pelsure-doc-container .doc-header > div:last-child,
  .pelsure-doc-container .doc-header .header-doc-info {
    flex: 0 0 auto;
    max-width: 58%;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 10px;
  }
  .pelsure-doc-container .agency-title {
    font-size: 18px;
    font-weight: 800;
    color: #0f172a;
    letter-spacing: -0.3px;
    white-space: nowrap;
  }
  .pelsure-doc-container .agency-sub {
    font-size: 10.5px;
    color: #475569;
    margin-top: 2px;
    line-height: 1.35;
    white-space: normal;
  }
  .pelsure-doc-container .doc-badge {
    text-align: right;
    max-width: 320px;
  }
  .pelsure-doc-container .doc-type-title {
    font-size: 14px;
    font-weight: 800;
    color: #0284c7;
    text-transform: uppercase;
    letter-spacing: 0.4px;
    line-height: 1.25;
    white-space: normal;
    word-break: normal;
  }
  .pelsure-doc-container .doc-ref {
    font-size: 12px;
    color: #0f172a;
    font-family: monospace;
    font-weight: 700;
    margin-top: 3px;
    background: #f1f5f9;
    padding: 2px 7px;
    border-radius: 4px;
    display: inline-block;
    border: 1px solid #cbd5e1;
    white-space: nowrap;
  }
  .pelsure-doc-container .qr-badge-card {
    display: flex;
    align-items: center;
    gap: 6px;
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    border-radius: 6px;
    padding: 2.5px 6px;
    text-align: left;
    flex-shrink: 0;
  }
  .pelsure-doc-container .qr-badge-card svg {
    width: 48px;
    height: 48px;
    flex-shrink: 0;
  }
  .pelsure-doc-container .section-title {
    font-size: 11px;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.6px;
    color: #0f172a;
    border-bottom: 1.5px solid #0284c7;
    padding-bottom: 3px;
    margin: 14px 0 8px 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .pelsure-doc-container .grid-2 {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
    margin-bottom: 12px;
  }
  .pelsure-doc-container .grid-3 {
    display: grid;
    grid-template-columns: 1fr 1fr 1fr;
    gap: 10px;
    margin-bottom: 12px;
  }
  .pelsure-doc-container .grid-4 {
    display: grid;
    grid-template-columns: 1fr 1fr 1fr 1fr;
    gap: 8px;
    margin-bottom: 12px;
  }
  .pelsure-doc-container .card {
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    border-radius: 6px;
    padding: 10px 12px;
  }
  .pelsure-doc-container .card-title {
    font-size: 10.5px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    color: #0284c7;
    margin-bottom: 6px;
    border-bottom: 1px solid #e2e8f0;
    padding-bottom: 3px;
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .pelsure-doc-container .field-row {
    display: flex;
    justify-content: space-between;
    margin-bottom: 3.5px;
    font-size: 11px;
    line-height: 1.35;
  }
  .pelsure-doc-container .field-label {
    color: #64748b;
    font-weight: 500;
  }
  .pelsure-doc-container .field-value {
    font-weight: 600;
    color: #0f172a;
    text-align: right;
    max-width: 65%;
    word-break: break-word;
  }
  .pelsure-doc-container table.data-table {
    width: 100%;
    border-collapse: separate;
    border-spacing: 0;
    margin: 8px 0 12px 0;
    font-size: 11px;
  }
  .pelsure-doc-container table.data-table thead,
  .pelsure-doc-container table.data-table thead tr {
    background: #0f172a;
  }
  .pelsure-doc-container table.data-table th {
    background: #0f172a;
    color: #ffffff;
    font-weight: 600;
    text-align: left;
    padding: 6px 8px;
    font-size: 10px;
    text-transform: uppercase;
    letter-spacing: 0.4px;
    border: none;
  }
  .pelsure-doc-container table.data-table td {
    padding: 6px 8px;
    border-bottom: 1px solid #e2e8f0;
    color: #334155;
  }
  .pelsure-doc-container table.data-table tr:nth-child(even) {
    background: #f8fafc;
  }
  .pelsure-doc-container table.data-table tr.highlight {
    background: #f0fdf4;
    font-weight: 600;
  }
  .pelsure-doc-container .pill {
    display: inline-block;
    vertical-align: middle;
    height: 18px;
    line-height: 18px;
    padding: 0 7px;
    border-radius: 9px;
    font-size: 9.5px;
    font-weight: 600;
    white-space: nowrap;
    box-sizing: border-box;
    text-align: center;
  }
  .pelsure-doc-container .pill-green { background: #dcfce7; color: #15803d; }
  .pelsure-doc-container .pill-blue { background: #e0f2fe; color: #0369a1; }
  .pelsure-doc-container .pill-amber { background: #fef3c7; color: #b45309; }
  .pelsure-doc-container .pill-purple { background: #f3e8ff; color: #7e22ce; }
  .pelsure-doc-container .pill-slate { background: #f1f5f9; color: #475569; border: 1px solid #cbd5e1; }
  .pelsure-doc-container .tag-pill {
    display: inline-block;
    padding: 2px 6px;
    margin: 2px 3px 2px 0;
    background: #f1f5f9;
    color: #334155;
    border-radius: 4px;
    font-size: 10px;
    font-weight: 500;
    border: 1px solid #e2e8f0;
  }
  .pelsure-doc-container .tag-pill.active {
    background: #e0f2fe;
    color: #0369a1;
    border-color: #bae6fd;
    font-weight: 600;
  }
  .pelsure-doc-container .total-box {
    background: linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%);
    border: 2px solid #0284c7;
    border-radius: 6px;
    padding: 12px 16px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin: 12px 0;
  }
  .pelsure-doc-container .total-box-label {
    font-size: 13px;
    font-weight: 700;
    color: #0f172a;
  }
  .pelsure-doc-container .total-box-amount {
    font-size: 20px;
    font-weight: 800;
    color: #0284c7;
    letter-spacing: -0.4px;
  }
  .pelsure-doc-container .financial-table {
    width: 100%;
    border-collapse: collapse;
    margin: 6px 0 10px 0;
    font-size: 11px;
  }
  .pelsure-doc-container .financial-table td {
    padding: 4px 8px;
    border-bottom: 1px dashed #e2e8f0;
  }
  .pelsure-doc-container .financial-table tr.total-row td {
    border-top: 2px solid #0f172a;
    border-bottom: 2px solid #0f172a;
    font-size: 12.5px;
    font-weight: 800;
    color: #0284c7;
    background: #f8fafc;
    padding: 6px 8px;
  }
  .pelsure-doc-container .footer-sign {
    margin-top: 22px;
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 30px;
    padding-top: 14px;
    border-top: 1px solid #cbd5e1;
  }
  .pelsure-doc-container .sign-box {
    background: #ffffff;
    border: 1px dashed #cbd5e1;
    border-radius: 6px;
    padding: 8px 12px;
  }
  .pelsure-doc-container .sign-line {
    border-bottom: 1px solid #94a3b8;
    margin-top: 30px;
    margin-bottom: 5px;
  }
  .pelsure-doc-container .sign-label {
    font-size: 10px;
    color: #475569;
    text-transform: uppercase;
    font-weight: 700;
    letter-spacing: 0.4px;
  }
  .pelsure-doc-container .sign-sub {
    font-size: 9.5px;
    color: #94a3b8;
    margin-top: 2px;
  }
  .pelsure-doc-container .disclaimer {
    font-size: 9px;
    color: #94a3b8;
    margin-top: 16px;
    text-align: center;
    line-height: 1.35;
    border-top: 1px solid #f1f5f9;
    padding-top: 8px;
  }
  .two-page-doc {
    width: 100%;
  }
  .two-page-doc .card {
    padding: 11px 14px;
    margin-bottom: 12px;
  }
  .two-page-doc .card-title {
    font-size: 11px;
    font-weight: 700;
    margin-bottom: 7px;
    padding-bottom: 4px;
  }
  .two-page-doc .field-row {
    margin-bottom: 4px;
    font-size: 11px;
    line-height: 1.4;
  }
  .two-page-doc .section-title {
    margin: 16px 0 10px 0;
    font-size: 11.5px;
    font-weight: 800;
  }
  .two-page-doc .grid-2 {
    gap: 14px;
    margin-bottom: 14px;
  }
  .two-page-doc .financial-table td {
    padding: 6px 10px;
    font-size: 11px;
  }
  .two-page-doc .footer-sign {
    margin-top: 24px;
    padding-top: 14px;
    gap: 28px;
  }
  .two-page-doc .sign-line {
    margin-top: 32px;
    margin-bottom: 6px;
  }
  @media screen {
    .page-break {
      display: block;
      margin: 32px -30px 24px -30px;
      border-top: 2px dashed #94a3b8;
      position: relative;
      text-align: center;
      height: 1px;
    }
    .page-break::after {
      content: "— PAGE BREAK · PAGE 2 CONTINUATION —";
      display: inline-block;
      position: relative;
      top: -11px;
      background: #f1f5f9;
      padding: 3px 16px;
      border-radius: 4px;
      font-size: 9.5px;
      font-weight: 700;
      letter-spacing: 0.8px;
      color: #334155;
      border: 1px solid #cbd5e1;
      box-shadow: 0 1px 2px rgba(0,0,0,0.05);
    }
  }
`;

/**
 * Renders verified authorized digital signature and agency rubber stamp block
 */
export function renderSignaturesAndSeal(
  agency = {},
  brokerName = "Authorized Broker",
  clientName = "",
  clientSignLabel = "Policyholder Acceptance",
  options = {}
) {
  const signature = agency.docDigitalSignature || agency.digitalSignature || "";
  const seal = agency.docAgencySeal || agency.agencySeal || "";
  const signatoryName = agency.docSignatoryName || agency.signatoryName || brokerName || "Authorized Signatory";
  const signatoryTitle = agency.docSignatoryTitle || agency.signatoryTitle || "Licensed Insurance Broker";
  const sealScale = agency.docSealScale ?? agency.sealScale ?? 90;
  const sealOpacity = (agency.docSealOpacity ?? agency.sealOpacity ?? 85) / 100;
  const agencyName = agency.docHeaderAgencyName || agency.agencyName || "PelSure Agency";

  const consentMode = options.consentMode || agency.docConsentMode || "blank"; // "blank" | "whatsapp_consent" | "client_signature"
  const consentRef = options.consentRef || agency.docConsentRef || "";
  const clientSignature = options.clientSignature || agency.clientSignature || "";
  const docRef = options.docRef || "SCHEDULE";

  let clientBoxHtml = "";

  if (consentMode === "whatsapp_consent") {
    const auditRef = consentRef || `WA-${Date.now().toString(36).toUpperCase()}-${docRef.slice(-4)}`;
    clientBoxHtml = `
      <div class="sign-box" style="display: flex; flex-direction: column; justify-content: space-between; background: #f0fdf4; border: 1.5px dashed #86efac;">
        <div>
          <div style="font-size: 9.5px; font-weight: 800; text-transform: uppercase; color: #15803d; letter-spacing: 0.4px; margin-bottom: 2px;">
            ✓ Verified Electronic Consent
          </div>
          <div style="font-size: 9px; color: #166534;">
            Authorized via Client Electronic Consent
          </div>
        </div>
        <div style="min-height: 48px; display: flex; flex-direction: column; justify-content: center; align-items: center;">
          <div style="font-family: monospace; font-size: 10.5px; font-weight: 800; color: #15803d; background: #dcfce7; padding: 3px 8px; border-radius: 4px; border: 1px solid #bbf7d0;">
            Ref: ${escapeHtml(auditRef)}
          </div>
          <div style="font-size: 8px; color: #166534; margin-top: 3px;">Certified WhatsApp / Email Record on File</div>
        </div>
        <div>
          <div class="sign-line" style="margin-top: 4px; border-bottom: 1.5px solid #86efac;"></div>
          <div class="sign-label" style="font-weight: 700; color: #14532d;">${escapeHtml(clientName)}</div>
          <div class="sign-sub" style="color: #166534;">Insured Policyholder · Authorized: ${fmtDate(new Date())}</div>
        </div>
      </div>
    `;
  } else if (consentMode === "client_signature" && clientSignature) {
    clientBoxHtml = `
      <div class="sign-box" style="display: flex; flex-direction: column; justify-content: space-between;">
        <div>
          <div style="font-size: 9.5px; font-weight: 800; text-transform: uppercase; color: #0284c7; letter-spacing: 0.4px; margin-bottom: 2px;">
            Policyholder Acceptance
          </div>
          <div style="font-size: 9px; color: #64748b;">
            Authorized Client Digital Signature
          </div>
        </div>
        <div style="position: relative; min-height: 52px; display: flex; align-items: center; justify-content: center;">
          <img src="${clientSignature}" alt="Client Signature" style="max-height: 48px; max-width: 180px; object-fit: contain; position: relative; z-index: 2;" />
          <div style="position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; font-size: 7px; font-weight: 800; color: rgba(148, 163, 184, 0.35); text-transform: uppercase; letter-spacing: 1px; pointer-events: none; transform: rotate(-6deg);">
            VALID ONLY FOR ${escapeHtml(docRef)}
          </div>
        </div>
        <div>
          <div class="sign-line" style="margin-top: 4px; border-bottom: 1.5px solid #0f172a;"></div>
          <div class="sign-label" style="font-weight: 700; color: #0f172a;">${escapeHtml(clientName)}</div>
          <div class="sign-sub">Policyholder Signature · Date: ${fmtDate(new Date())}</div>
        </div>
      </div>
    `;
  } else {
    clientBoxHtml = `
      <div class="sign-box" style="display: flex; flex-direction: column; justify-content: space-between;">
        <div>
          <div style="font-size: 9.5px; font-weight: 800; text-transform: uppercase; color: #0284c7; letter-spacing: 0.4px; margin-bottom: 2px;">
            ${escapeHtml(clientSignLabel)}
          </div>
          <div style="font-size: 9px; color: #64748b;">
            Acknowledged & Accepted by Policyholder / Insured
          </div>
        </div>
        <div style="min-height: 48px;"></div>
        <div>
          <div class="sign-line" style="margin-top: 4px; border-bottom: 1.5px solid #94a3b8;"></div>
          <div class="sign-label" style="font-weight: 700; color: #0f172a;">${escapeHtml(clientName || "Authorized Client Signature")}</div>
          <div class="sign-sub">Sign & Date upon receipt</div>
        </div>
      </div>
    `;
  }

  return `
    <div class="footer-sign">
      <div class="sign-box">
        <div style="font-size: 9.5px; font-weight: 800; text-transform: uppercase; color: #0284c7; letter-spacing: 0.4px; margin-bottom: 2px;">
          Authorized Broker Certification
        </div>
        <div style="font-size: 9px; color: #64748b; margin-bottom: 6px;">
          For ${escapeHtml(agencyName)}
        </div>
        <div style="position: relative; min-height: 60px; display: flex; align-items: center; justify-content: center;">
          ${signature ? `
            <img src="${signature}" alt="Digital Signature" style="max-height: 52px; max-width: 190px; object-fit: contain; position: relative; z-index: 2;" />
          ` : `
            <div style="height: 35px;"></div>
          `}
          ${seal ? `
            <img src="${seal}" alt="Agency Rubber Stamp" style="position: absolute; right: 2px; top: -8px; width: ${sealScale}px; height: ${sealScale}px; opacity: ${sealOpacity}; object-fit: contain; pointer-events: none; z-index: 3;" />
          ` : ''}
        </div>
        <div class="sign-line" style="margin-top: 4px; border-bottom: 1.5px solid #0f172a;"></div>
        <div class="sign-label" style="font-weight: 800; color: #0f172a;">${escapeHtml(signatoryName)}</div>
        <div class="sign-sub" style="font-weight: 600; color: #475569;">${escapeHtml(signatoryTitle)}</div>
      </div>

      ${clientBoxHtml}
    </div>
  `;
}

/**
 * Renders standard regulatory footer disclaimer
 */
export function renderDocFooter(agency = {}, defaultDisclaimer = "This document is electronically verified under applicable statutory insurance regulations.", pageStr = "PelSure Universal Schedule · Page 1 of 1") {
  const customDisclaimer = agency.docFooterDisclaimer || agency.footerDisclaimer || defaultDisclaimer;
  const showPageNumbers = agency.docShowPageNumbers ?? true;
  return `
    <div class="disclaimer">
      ${escapeHtml(customDisclaimer)}
      ${showPageNumbers ? `<div style="font-size: 8.5px; color: #94a3b8; margin-top: 4px; font-weight: 500;">${escapeHtml(pageStr)}</div>` : ''}
    </div>
  `;
}

/**
 * Builds full HTML document string
 */
export function buildDocumentHtml(contentHtml, title = "PelSure Document", pageSize = "A4") {
  const isTwoPage = typeof contentHtml === "string" && contentHtml.includes("two-page-doc");
  const pageCss = pageSize === "A5" 
    ? `@page { size: A5 portrait; margin: 6mm 8mm 6mm 8mm; } .pelsure-doc-container { max-width: 580px; font-size: 10px; padding: 18px 20px; }`
    : pageSize === "letter"
    ? `@page { size: letter portrait; margin: 0.5in; } .pelsure-doc-container { max-width: 780px; }`
    : `@page { size: A4 portrait; margin: 8mm 8mm 8mm 8mm; } .pelsure-doc-container { max-width: 760px; }`;

  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(title)}</title>
    <style>
      ${DOCUMENT_STUDIO_CSS}
      ${pageCss}
    </style>
  </head>
  <body>
    <div class="pelsure-doc-container${isTwoPage ? " two-page-doc" : ""}">
      ${contentHtml}
    </div>
  </body>
</html>`;
}

/**
 * Universal document filename sanitizer.
 * Guarantees a safe, standard filename for Windows (NTFS), macOS, Linux, and web downloads.
 * Strips disallowed characters (/ \ : * ? " < > |), control codes, and unicode em-dashes.
 */
export function sanitizeDocFileName(rawTitle, defaultFallback = "PelSure_Document") {
  if (!rawTitle || typeof rawTitle !== "string") return defaultFallback;

  let cleaned = rawTitle
    // Remove .pdf extension if already provided
    .replace(/\.pdf$/i, "")
    // Normalize unicode hyphens/dashes (em-dash, en-dash, horizontal bar, etc.) to standard ASCII hyphen
    .replace(/[\u2010\u2011\u2012\u2013\u2014\u2015\u2212]/g, "-")
    // Normalize middle dots or bullets to underscore
    .replace(/[\u00B7\u2022]/g, "_")
    // Replace Win32 illegal characters (\ / : * ? " < > |) with underscores
    .replace(/[\\/:*?"<>|]/g, "_")
    // Replace ampersand with 'and' for safe shell and file handling
    .replace(/&/g, "and")
    // Replace control chars or non-printable chars
    .replace(/[\x00-\x1f\x7f]/g, "")
    // Turn " - " or " _ " into single "_"
    .replace(/[\s_-]+-[\s_-]+/g, "_")
    .replace(/[\s_-]+_[\s_-]+/g, "_")
    // Replace spaces and multiple underscores with single underscore
    .replace(/[\t ]+/g, "_")
    .replace(/_+/g, "_")
    // Trim leading/trailing whitespace, dots, underscores, dashes
    .replace(/^[\s._-]+|[\s._-]+$/g, "");

  if (!cleaned) return defaultFallback;

  // Prevent exceeding Windows MAX_PATH limits
  if (cleaned.length > 120) {
    cleaned = cleaned.substring(0, 120).replace(/[\s._-]+$/, "");
  }

  return cleaned || defaultFallback;
}

/**
 * Launches the browser print preview for a document HTML string.
 * Uses a hidden iframe to bypass popup blockers in Tauri / desktop webviews.
 * Synchronizes the document title across top-level window, Tauri native window, and iframe
 * so that virtual printers (e.g. Windows "Microsoft Print to PDF") automatically pre-fill
 * the clean document filename instead of opening with a blank input box.
 */
export function openPrintDocument(htmlContent, title = "PelSure Document", pageSize = "A4") {
  try {
    const cleanFileName = sanitizeDocFileName(title);
    const previousTopTitle = typeof document !== "undefined" ? document.title : "";

    // 1. Temporarily synchronize the top-level document.title.
    // In Chromium / WebView2, the print spooler / Save As PDF dialog pulls the job name
    // from the top-level NavigationEntry title.
    if (typeof document !== "undefined") {
      try {
        document.title = cleanFileName;
      } catch {}
    }

    // 2. Synchronize Tauri native window title if running in desktop app
    if (typeof window !== "undefined" && window.__TAURI_INTERNALS__) {
      try {
        import("@tauri-apps/api/window")
          .then(({ getCurrentWindow }) => {
            getCurrentWindow()?.setTitle(cleanFileName).catch(() => {});
          })
          .catch(() => {});
      } catch {}
    }

    const sanitizedHtml = DOMPurify.sanitize(htmlContent, {
      ADD_TAGS: ["style", "svg", "path", "rect", "circle", "defs", "linearGradient", "stop", "g"],
      ADD_ATTR: ["target", "style", "class", "viewBox", "xmlns", "d", "fill", "stroke", "stroke-width", "width", "height", "id", "x1", "y1", "x2", "y2", "offset", "stop-color", "transform"],
    });

    const existing = document.getElementById("pelsure-print-iframe");
    if (existing) existing.remove();

    const iframe = document.createElement("iframe");
    iframe.id = "pelsure-print-iframe";
    iframe.title = cleanFileName;
    iframe.name = cleanFileName;
    iframe.style.position = "fixed";
    iframe.style.left = "-9999px";
    iframe.style.top = "-9999px";
    iframe.style.width = "794px";
    iframe.style.height = "1123px";
    iframe.style.border = "0";
    iframe.style.opacity = "0";
    iframe.style.pointerEvents = "none";
    iframe.style.zIndex = "-1";
    document.body.appendChild(iframe);

    // Title restore handler
    let restored = false;
    const restoreState = () => {
      if (restored) return;
      restored = true;
      try {
        if (typeof document !== "undefined" && previousTopTitle) {
          document.title = previousTopTitle;
        }
        if (typeof window !== "undefined" && window.__TAURI_INTERNALS__ && previousTopTitle) {
          import("@tauri-apps/api/window")
            .then(({ getCurrentWindow }) => {
              getCurrentWindow()?.setTitle(previousTopTitle).catch(() => {});
            })
            .catch(() => {});
        }
      } catch {}
    };

    // Attach afterprint listeners
    if (typeof window !== "undefined") {
      window.addEventListener("afterprint", restoreState, { once: true });
    }

    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc) {
      console.warn("[openPrintDocument] Fallback to window.open");
      const printWindow = window.open("", "_blank", "width=900,height=750");
      if (printWindow) {
        printWindow.document.open();
        printWindow.document.write(buildDocumentHtml(sanitizedHtml, cleanFileName, pageSize));
        printWindow.document.close();
        printWindow.focus();
        setTimeout(() => {
          printWindow.print();
          restoreState();
        }, 250);
      } else {
        restoreState();
      }
      return;
    }

    doc.open();
    doc.write(buildDocumentHtml(sanitizedHtml, cleanFileName, pageSize));
    doc.close();

    try {
      doc.title = cleanFileName;
    } catch {}

    if (iframe.contentWindow) {
      try {
        iframe.contentWindow.addEventListener("afterprint", restoreState, { once: true });
      } catch {}
    }

    // Safety timeout in case afterprint does not fire (common in native OS print dialogs)
    setTimeout(restoreState, 60000);

    setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch (err) {
        console.error("[openPrintDocument] Failed to trigger print:", err);
        restoreState();
      }
    }, 250);
  } catch (err) {
    console.error("[openPrintDocument] Print failed:", err);
  }
}

/**
 * Renders Specialized Commercial Underwriting Schedule HTML for Proposal & Print Views
 * Automatically detects commercial policy family and outputs itemized underwriting schedules:
 * - Trade Credit: Named Buyers table, Insurable Turnover, Max Credit Period, DCL, Waiting Period, Indemnity %
 * - Directors & Officers (D&O): Limits, Retroactive Date, Jurisdiction, Named Board Roster table
 * - Professional Indemnity (PI): Limits, Turnover, Jurisdiction, Qualified Staff Tiers table
 * - Medical Malpractice: Specialties, Councils, Doctor limits & Headcount table
 * - Money Insurance: Cash in transit limits, Safe classification, Locking mechanisms, Anchoring & Escort specs
 * - Engineering (CAR/EAR): Contract Title, Site address, Contractors, Works values, Plant/Machinery, Testing periods
 * - Performance & Surety Bonds: Obligee/Beneficiary, Contract Sum, Guarantee Amount, Period, Collateral type
 * - Marine Cargo Open Cover: Conveyance, Voyage ports, Goods description, Valuation, Limits & Clauses
 * - Workforce / Workmen's Comp / WICA / SKHPPA: Occupation risk tiers, duties, headcount, wageroll, rates, statutes
 * - Corporate Healthcare: Plan benefit tiers, headcount, R&B, Outpatient GP, GTL SI, premiums
 * - Commercial Property / Package: Multi-location particulars, asset categories, sums insured, BI periods
 */
export function renderSpecializedCommercialScheduleHtml(quote = {}, rawData = {}, currency = "MYR", currencySymbol = "$") {
  const normQuote = quote || {};
  let parsedRaw = rawData || {};
  if (typeof parsedRaw === "string") {
    try { parsedRaw = JSON.parse(parsedRaw); } catch { parsedRaw = {}; }
  }
  if (!parsedRaw || typeof parsedRaw !== "object") parsedRaw = {};

  let parsedQuoteData = normQuote.quoteData || normQuote.data || {};
  if (typeof parsedQuoteData === "string") {
    try { parsedQuoteData = JSON.parse(parsedQuoteData); } catch { parsedQuoteData = {}; }
  }
  if (!parsedQuoteData || typeof parsedQuoteData !== "object") parsedQuoteData = {};

  // Re-assign parameters to guaranteed safe non-null objects for all downstream code
  quote = normQuote;
  rawData = parsedRaw;

  const mergedData = {
    ...(parsedRaw || {}),
    ...(parsedRaw?.quoteData && typeof parsedRaw.quoteData === "object" ? parsedRaw.quoteData : {}),
    ...(parsedQuoteData || {}),
    ...(parsedQuoteData?.quoteData && typeof parsedQuoteData.quoteData === "object" ? parsedQuoteData.quoteData : {}),
    ...(normQuote || {}),
  };

  const policyType = normQuote.policyType || normQuote.policy_type || normQuote.lineType || mergedData?.setup?.policyType || mergedData?.policyType || mergedData?.lineType || parsedRaw?.setup?.policyType || parsedRaw?.policyType || "";
  const pt = String(policyType || "").toLowerCase().trim();
  const family = getCommercialFamily(policyType);

  // Isolate combined package to prevent early-exit interception
  const isCombinedPkg = pt.includes("package") || pt.includes("combined");

  // 1. Trade Credit Insurance
  const tc = mergedData.commercialTradeCredit || mergedData.tradeCredit || rawData.commercialTradeCredit || rawData.tradeCredit || quote.commercialTradeCredit || quote.tradeCredit || {};
  const buyers = safeArray(tc.namedBuyers || tc.buyers);
  if (!isCombinedPkg && (family === "credit" || pt.includes("trade credit") || pt.includes("credit insurance") || buyers.length > 0 || tc.insurableTurnover)) {
    const formatTerms = (val) => String(val || "").replace(/_/g, " ").toUpperCase();
    return `
      <div style="margin: 14px 0;">
        <h3 style="font-size: 12px; font-weight: 700; margin-bottom: 6px; color: #0f172a; display: flex; align-items: center; justify-content: space-between;">
          <span>Trade Credit Underwriting Terms &amp; Named Buyers Schedule</span>
          <span class="pill pill-blue">Commercial Credit</span>
        </h3>
        <div class="card" style="margin-bottom: 8px;">
          <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; font-size: 11px;">
            <div>
              <div class="field-label">Insurable Turnover:</div>
              <div style="font-weight: 700; color: #0284c7; font-size: 12px;">${fmtMoney(tc.insurableTurnover || tc.annualCreditSales || mergedData.business?.annualRevenue, currency, currencySymbol)}</div>
            </div>
            <div>
              <div class="field-label">Maximum Credit Period:</div>
              <div style="font-weight: 700; color: #0f172a;">${tc.maxCreditPeriod || tc.maxCreditDays ? `${tc.maxCreditDays || formatTerms(tc.maxCreditPeriod)} DAYS` : "60 DAYS"}</div>
            </div>
            <div>
              <div class="field-label">Discretionary Credit Limit (DCL):</div>
              <div style="font-weight: 700; color: #0f172a;">${tc.discretionaryCreditLimit ? fmtMoney(tc.discretionaryCreditLimit, currency, currencySymbol) : "Subject to Policy DCL"}</div>
            </div>
            <div>
              <div class="field-label">Maximum Indemnity Ratio:</div>
              <div style="font-weight: 700; color: #15803d;">${tc.indemnityPercentage ? `${tc.indemnityPercentage}%` : "90%"}</div>
            </div>
            <div>
              <div class="field-label">Claims Waiting Period:</div>
              <div style="font-weight: 700; color: #0f172a;">${tc.waitingPeriod ? `${tc.waitingPeriod} DAYS` : "180 DAYS"}</div>
            </div>
            <div>
              <div class="field-label">Covered Insolvency &amp; Default:</div>
              <div style="font-weight: 600; color: #475569;">Insolvency, Protracted Default${tc.hasPoliticalRisk ? ", Political Risk" : ""}</div>
            </div>
          </div>
        </div>

        ${buyers.length > 0 ? `
          <div style="font-size: 11px; font-weight: 600; color: #334155; margin-bottom: 4px;">Key Named Buyers Credit Endorsement Roster:</div>
          <table class="data-table" style="margin-bottom: 12px;">
            <thead>
              <tr>
                <th>Buyer Company Name</th>
                <th>Registration / Tax ID</th>
                <th>Country / Market</th>
                <th style="text-align: right;">Credit Limit (${currencySymbol})</th>
                <th>Payment Terms</th>
                <th style="text-align: center;">Risk Grade</th>
              </tr>
            </thead>
            <tbody>
              ${buyers.map((b) => `
                <tr>
                  <td><strong>${escapeHtml(b.buyerName || "—")}</strong></td>
                  <td style="font-family: monospace;">${escapeHtml(b.registrationNumber || b.buyerRegNo || "—")}</td>
                  <td>${escapeHtml(b.country || "Domestic")}</td>
                  <td style="text-align: right; font-weight: 700; font-family: monospace; color: #0284c7;">${fmtMoney(b.creditLimit, currency, currencySymbol)}</td>
                  <td>${escapeHtml(b.paymentTerms ? formatTerms(b.paymentTerms) : (b.creditDays ? `${b.creditDays} Days` : "60 Days"))}</td>
                  <td style="text-align: center;"><span class="pill pill-slate">${escapeHtml(b.riskRating || b.riskGrade || "Standard")}</span></td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        ` : `
          <div style="font-size: 11px; color: #64748b; background: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 4px; padding: 8px 12px; margin-bottom: 12px;">
            Whole turnover commercial credit policy — Specific named buyers subject to post-binding declaration or discretionary credit limit (DCL) parameters.
          </div>
        `}
      </div>
    `;
  }

  // 2. Directors & Officers Liability (D&O)
  const doData = mergedData.commercialDirectorsOfficers || mergedData.directorsOfficers || rawData.commercialDirectorsOfficers || rawData.directorsOfficers || quote.commercialDirectorsOfficers || quote.directorsOfficers || {};
  const doRoster = safeArray(doData.boardRoster || doData.roster || doData.directorsRoster);
  if (!isCombinedPkg && (family === "management_liability" || pt.includes("directors") || pt.includes("d&o") || pt.includes("officers") || pt.includes("management liability") || doRoster.length > 0 || doData.limitOfLiability)) {
    const doLiab = mergedData.liability || rawData.liability || quote.liability || {};
    const doLimit = doData.limitOfLiability || doData.limit || doLiab.glLimit || 5000000;
    return `
      <div style="margin: 14px 0;">
        <h3 style="font-size: 12px; font-weight: 700; margin-bottom: 6px; color: #0f172a; display: flex; align-items: center; justify-content: space-between;">
          <span>Directors &amp; Officers (D&amp;O) Liability Specification &amp; Board Roster</span>
          <span class="pill pill-purple">Management Liability</span>
        </h3>
        <div class="card" style="margin-bottom: 8px;">
          <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; font-size: 11px;">
            <div>
              <div class="field-label">Limit of Liability:</div>
              <div style="font-weight: 700; color: #0284c7; font-size: 12px;">${fmtMoney(doLimit, currency, currencySymbol)}</div>
            </div>
            <div>
              <div class="field-label">Retroactive Date:</div>
              <div style="font-weight: 700; color: #0f172a;">${fmtDate(doData.retroactiveDate || doLiab.retroactiveDate) || "Inception / Unlimited"}</div>
            </div>
            <div>
              <div class="field-label">Jurisdiction &amp; Territorial Limits:</div>
              <div style="font-weight: 700; color: #0f172a;">${escapeHtml(doData.jurisdiction || doLiab.jurisdiction || "Worldwide (excl. USA/Canada)")}</div>
            </div>
            <div>
              <div class="field-label">Self-Insured Retention (SIR):</div>
              <div style="font-weight: 700; color: #0f172a;">${doData.retentionAmount ? fmtMoney(doData.retentionAmount, currency, currencySymbol) : "Nil for Non-Indemnifiable"}</div>
            </div>
            <div>
              <div class="field-label">Company Structure:</div>
              <div style="font-weight: 600; color: #0f172a;">${escapeHtml(doData.companyStructure || "Private Limited Company (Sdn Bhd)")}</div>
            </div>
            <div>
              <div class="field-label">Corporate Solvency:</div>
              <div style="font-weight: 600; color: #15803d;">${escapeHtml(doData.solvencyStatus || "Solvent / Operational")}</div>
            </div>
            ${(doData.totalAssets || doData.annualRevenue) ? `
              <div>
                <div class="field-label">Total Assets:</div>
                <div style="font-weight: 600; color: #475569;">${fmtMoney(doData.totalAssets, currency, currencySymbol)}</div>
              </div>
              <div>
                <div class="field-label">Total Liabilities:</div>
                <div style="font-weight: 600; color: #475569;">${fmtMoney(doData.totalLiabilities, currency, currencySymbol)}</div>
              </div>
              <div>
                <div class="field-label">Annual Revenue:</div>
                <div style="font-weight: 600; color: #475569;">${fmtMoney(doData.annualRevenue, currency, currencySymbol)}</div>
              </div>
            ` : ''}
          </div>
          <div style="margin-top: 6px; padding-top: 5px; border-top: 1px dashed #e2e8f0; display: flex; gap: 6px; flex-wrap: wrap; font-size: 9.5px;">
            <span class="tag-pill active">&check; Side A (Individual Directors Non-Indemnifiable)</span>
            <span class="tag-pill active">&check; Side B (Company Reimbursement)</span>
            <span class="tag-pill active">&check; Side C (Entity Securities Coverage)</span>
            <span class="tag-pill active">&check; Investigation Costs Extension</span>
            <span class="tag-pill active">&check; Crisis Management &amp; Public Relations</span>
            ${doLiab.eplExtension ? '<span class="tag-pill active">&check; Employment Practices Liability (EPLI)</span>' : ''}
          </div>
        </div>

        ${doRoster.length > 0 ? `
          <div style="font-size: 11px; font-weight: 600; color: #334155; margin-bottom: 4px;">Insured Board of Directors &amp; Executive Officers Roster:</div>
          <table class="data-table" style="margin-bottom: 12px;">
            <thead>
              <tr>
                <th>Director / Officer Full Name</th>
                <th>Board Position / Executive Role</th>
                <th>Professional Qualifications</th>
                <th style="text-align: right;">Tenure (Yrs)</th>
                <th style="text-align: right;">Shareholding (%)</th>
              </tr>
            </thead>
            <tbody>
              ${doRoster.map((d) => `
                <tr>
                  <td><strong>${escapeHtml(d.name || d.directorName || "—")}</strong></td>
                  <td>${escapeHtml(d.role || d.position || "Executive Director")}</td>
                  <td>${escapeHtml(d.qualifications || "Qualified Corporate Director")}</td>
                  <td style="text-align: right; font-family: monospace;">${escapeHtml(d.tenureYears || d.tenure || "—")}</td>
                  <td style="text-align: right; font-family: monospace; font-weight: 600;">${d.shareholdingPct != null ? `${d.shareholdingPct}%` : "—"}</td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        ` : ''}
      </div>
    `;
  }

  // 3. Professional Indemnity (PI)
  const piData = mergedData.commercialProfessionalPractice || mergedData.professionalPractice || rawData.commercialProfessionalPractice || rawData.professionalPractice || rawData.practiceProfile || quote.commercialProfessionalPractice || quote.practiceProfile || {};
  const piRoster = safeArray(piData.staffRoster || piData.staffTiers || piData.roster);
  if (!isCombinedPkg && (pt.includes("professional indemnity") || pt.includes("pi ") || pt.includes("(pi)") || pt.includes("e&o") || pt.includes("errors & omissions"))) {
    const piLiab = mergedData.liability || rawData.liability || quote.liability || {};
    const piLimit = piData.limitOfIndemnity || piData.limit || piLiab.glLimit || 2000000;
    return `
      <div style="margin: 14px 0;">
        <h3 style="font-size: 12px; font-weight: 700; margin-bottom: 6px; color: #0f172a; display: flex; align-items: center; justify-content: space-between;">
          <span>Professional Indemnity (PI) Underwriting Particulars &amp; Staff Tiers</span>
          <span class="pill pill-purple">Professional Liability</span>
        </h3>
        <div class="card" style="margin-bottom: 8px;">
          <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; font-size: 11px;">
            <div>
              <div class="field-label">Limit of Indemnity:</div>
              <div style="font-weight: 700; color: #0284c7; font-size: 12px;">${fmtMoney(piLimit, currency, currencySymbol)}</div>
            </div>
            <div>
              <div class="field-label">Retroactive Date:</div>
              <div style="font-weight: 700; color: #0f172a;">${fmtDate(piData.retroactiveDate || piLiab.retroactiveDate) || "Inception / Continuous"}</div>
            </div>
            <div>
              <div class="field-label">Governing Jurisdiction:</div>
              <div style="font-weight: 700; color: #0f172a;">${escapeHtml(piData.jurisdictionScope || piData.governingJurisdiction || piLiab.jurisdiction || "Worldwide excl. USA/Canada")}</div>
            </div>
            <div>
              <div class="field-label">Professional Discipline:</div>
              <div style="font-weight: 700; color: #0f172a;">${escapeHtml(piData.discipline || mergedData.business?.industry || "Specialized Consultancy & Practice")}</div>
            </div>
            <div>
              <div class="field-label">Annual Fee Turnover:</div>
              <div style="font-weight: 700; color: #0284c7;">${fmtMoney(piData.annualFeeTurnover || piData.annualFeeIncome || piData.turnover || mergedData.business?.annualRevenue || 250000, currency, currencySymbol)}</div>
            </div>
            <div>
              <div class="field-label">Largest Single Project Value:</div>
              <div style="font-weight: 700; color: #0f172a;">${piData.largestContractValue ? fmtMoney(piData.largestContractValue, currency, currencySymbol) : "Standard Practice"}</div>
            </div>
            <div>
              <div class="field-label">Regulatory Body / License:</div>
              <div style="font-weight: 600; color: #475569;">${escapeHtml([piData.regulatoryCouncil || piData.registrationCouncil, piData.licenseNumber ? `Lic: ${piData.licenseNumber}` : null].filter(Boolean).join(" · ") || "Recognized Governing Body")}</div>
            </div>
            <div>
              <div class="field-label">Practicing Partners &amp; Qualified Staff:</div>
              <div style="font-weight: 600; color: #475569;">${piData.partnerCount ? `${piData.partnerCount} Partners` : "3 Partners"} · ${piData.qualifiedStaffCount ? `${piData.qualifiedStaffCount} Qualified` : "8 Staff"}</div>
            </div>
            <div>
              <div class="field-label">Deductible per Claim:</div>
              <div style="font-weight: 700; color: #0f172a;">${piData.deductibleAmount ? fmtMoney(piData.deductibleAmount, currency, currencySymbol) : (piLiab.deductible ? escapeHtml(piLiab.deductible) : "RM 5,000 Standard Commercial Excess")}</div>
            </div>
          </div>
        </div>

        ${piRoster.length > 0 ? `
          <div style="font-size: 11px; font-weight: 600; color: #334155; margin-bottom: 4px;">Professional Staff &amp; Seniority Distribution:</div>
          <table class="data-table" style="margin-bottom: 12px;">
            <thead>
              <tr>
                <th>Partner / Senior Consultant Name</th>
                <th>Designated Role / Tier</th>
                <th>Accreditations &amp; Qualifications</th>
                <th style="text-align: right;">Headcount</th>
                <th style="text-align: right;">Avg Experience (Yrs)</th>
              </tr>
            </thead>
            <tbody>
              ${piRoster.map((s) => `
                <tr>
                  <td><strong>${escapeHtml(s.partnerName || s.name || s.tierName || "Professional Staff")}</strong></td>
                  <td>${escapeHtml(s.role || s.tierName || "Senior Consultant")}</td>
                  <td>${escapeHtml(s.qualifications || "Certified Practicing Professional")}</td>
                  <td style="text-align: right; font-family: monospace; font-weight: 700;">${escapeHtml(s.headcount || 1)}</td>
                  <td style="text-align: right; font-family: monospace;">${escapeHtml(s.yearsExperience || s.avgExperienceYears || s.experience || "—")}</td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        ` : ''}
      </div>
    `;
  }

  // 4. Corporate Healthcare & Group Medical (GHS / GTL)
  const hcPlans = safeArray(mergedData.commercialBenefitPlans || mergedData.benefitPlans || rawData.commercialBenefitPlans || rawData.benefitPlans || quote.commercialBenefitPlans || quote.benefitPlans || rawData.commercialHealthcare?.benefitTiers);
  if (!isCombinedPkg && (family === "healthcare" || pt.includes("group medical") || pt.includes("ghs") || pt.includes("gtl") || pt.includes("hospitalization") || (hcPlans.length > 0 && !pt.includes("malpractice") && !pt.includes("clinical")))) {
    if (hcPlans.length > 0) {
      const totalHeadcount = hcPlans.reduce((sum, p) => sum + (Number(p.eligibleHeadcount || p.headcount) || 0), 0);
      return `
        <div style="margin: 14px 0;">
          <h3 style="font-size: 12px; font-weight: 700; margin-bottom: 6px; color: #0f172a; display: flex; align-items: center; justify-content: space-between;">
            <span>Corporate Healthcare &amp; Employee Benefit Tiers (GHS / GTL)</span>
            <span class="pill pill-green">Group Medical</span>
          </h3>
          <table class="data-table" style="margin-bottom: 12px;">
            <thead>
              <tr>
                <th>Plan Tier Name</th>
                <th style="text-align: right;">Headcount</th>
                <th style="text-align: right;">R&amp;B / Day (${currencySymbol})</th>
                <th style="text-align: right;">Overall Annual Limit (${currencySymbol})</th>
                <th>Outpatient GP</th>
                <th style="text-align: right;">GTL Sum Insured (${currencySymbol})</th>
              </tr>
            </thead>
            <tbody>
              ${hcPlans.map((p) => {
                const count = p.eligibleHeadcount || p.headcount || 1;
                const rb = p.roomAndBoardDailyLimit || p.roomAndBoardLimit;
                const ann = p.overallAnnualLimit || p.annualLimit;
                const gtl = p.termLifeSumInsured || p.gtlSumInsured;
                const gp = p.hasOutpatientClinical || p.hasOutpatientGp;
                const gpLimit = p.outpatientClinicalAnnualLimit || p.gpLimitPerVisit;
                return `
                  <tr>
                    <td><strong>${escapeHtml(p.tierName || "Tier Plan")}</strong></td>
                    <td style="text-align: right; font-family: monospace; font-weight: 700;">${escapeHtml(count)}</td>
                    <td style="text-align: right; font-family: monospace;">${rb ? fmtMoney(rb, currency, currencySymbol) : "—"}</td>
                    <td style="text-align: right; font-family: monospace; font-weight: 700; color: #0284c7;">${ann ? fmtMoney(ann, currency, currencySymbol) : "—"}</td>
                    <td>${gp ? `Covered ${gpLimit ? `(${fmtMoney(gpLimit, currency, currencySymbol)})` : '(Panel)'}` : "Not covered"}</td>
                    <td style="text-align: right; font-family: monospace;">${gtl ? fmtMoney(gtl, currency, currencySymbol) : "—"}</td>
                  </tr>
                `;
              }).join("")}
              <tr style="background: #f1f5f9; font-weight: 700;">
                <td>TOTAL ENROLLED LIVES</td>
                <td style="text-align: right; font-family: monospace; color: #0284c7;">${totalHeadcount}</td>
                <td colspan="4"></td>
              </tr>
            </tbody>
          </table>
        </div>
      `;
    }
  }

  // 5. Medical Malpractice (Clinical Indemnity)
  const medMal = safeArray(mergedData.commercialMedicalPractitioners || mergedData.medicalPractitioners || rawData.commercialMedicalPractitioners || rawData.medicalPractitioners || quote.commercialMedicalPractitioners || quote.medicalPractitioners);
  if (!isCombinedPkg && (pt.includes("malpractice") || pt.includes("clinical") || (pt.includes("medical") && !pt.includes("group") && !pt.includes("ghs")) || medMal.length > 0)) {
    const totalDrs = medMal.reduce((sum, m) => sum + (Number(m.headcount) || 1), 0);
    return `
      <div style="margin: 14px 0;">
        <h3 style="font-size: 12px; font-weight: 700; margin-bottom: 6px; color: #0f172a; display: flex; align-items: center; justify-content: space-between;">
          <span>Medical Malpractice Healthcare Practitioner Schedule</span>
          <span class="pill pill-green">Clinical Indemnity</span>
        </h3>
        ${medMal.length > 0 ? `
          <table class="data-table" style="margin-bottom: 12px;">
            <thead>
              <tr>
                <th>Practitioner Specialty / Category</th>
                <th style="text-align: right;">Headcount</th>
                <th>Registration Council / Medical Board</th>
                <th style="text-align: right;">Limit / Doctor (${currencySymbol})</th>
                <th style="text-align: right;">Annual Premium / Doctor (${currencySymbol})</th>
              </tr>
            </thead>
            <tbody>
              ${medMal.map((m) => {
                const docPrem = m.annualPremiumPerPractitioner || m.annualPremium || (m.premium ? Number(m.premium) / (Number(m.headcount) || 1) : null);
                return `
                  <tr>
                    <td><strong>${escapeHtml(m.categoryName || m.specialty || "General Medical Practitioners")}</strong></td>
                    <td style="text-align: right; font-family: monospace; font-weight: 700;">${escapeHtml(m.headcount || 1)}</td>
                    <td>${escapeHtml(m.registrationCouncil || "Malaysian Medical Council (MMC)")}</td>
                    <td style="text-align: right; font-family: monospace; font-weight: 700; color: #0284c7;">${fmtMoney(m.limitPerPractitioner || 10000000, currency, currencySymbol)}</td>
                    <td style="text-align: right; font-family: monospace; font-weight: 600;">${docPrem ? fmtMoney(docPrem, currency, currencySymbol) : "—"}</td>
                  </tr>
                `;
              }).join("")}
              <tr style="background: #f1f5f9; font-weight: 700;">
                <td>TOTAL PRACTITIONERS COVERED</td>
                <td style="text-align: right; font-family: monospace; color: #0284c7;">${totalDrs}</td>
                <td colspan="3"></td>
              </tr>
            </tbody>
          </table>
        ` : `
          <div class="card" style="margin-bottom: 8px;">
            <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; font-size: 11px;">
              <div><span class="field-label">Indemnity per Incident:</span> <strong style="color: #0284c7;">${fmtMoney(10000000, currency, currencySymbol)}</strong></div>
              <div><span class="field-label">Regulatory Body:</span> <strong>Malaysian Medical Council (MMC)</strong></div>
              <div><span class="field-label">Good Samaritan Cover:</span> <strong style="color: #15803d;">Included</strong></div>
            </div>
          </div>
        `}
      </div>
    `;
  }

  // 6. Money Insurance (Cash in Transit & Locked Safe)
  const money = mergedData.commercialMoneyInsurance || mergedData.moneyInsurance || rawData.commercialMoneyInsurance || rawData.moneyInsurance || quote.commercialMoneyInsurance || quote.moneyInsurance || {};
  if (!isCombinedPkg && (family === "money" || pt.includes("money") || pt.includes("cash in transit") || pt.includes("cash-in-transit"))) {
    return `
      <div style="margin: 14px 0;">
        <h3 style="font-size: 12px; font-weight: 700; margin-bottom: 6px; color: #0f172a; display: flex; align-items: center; justify-content: space-between;">
          <span>Money Insurance (Cash-in-Transit &amp; Locked Safe) Schedule</span>
          <span class="pill pill-amber">Crime &amp; Species</span>
        </h3>
        <div class="grid-2" style="margin-bottom: 8px;">
          <div class="card">
            <div class="card-title">Section 1: Cash in Transit Limits</div>
            <div class="field-row"><span class="field-label">Any One Transit (AOT) Limit:</span><span class="field-value" style="color: #0284c7; font-weight: 700;">${fmtMoney(money.transitLimitAot || 50000, currency, currencySymbol)}</span></div>
            <div class="field-row"><span class="field-label">Estimated Annual Carrying (EAC):</span><span class="field-value">${fmtMoney(money.estimatedAnnualCarrying || 1200000, currency, currencySymbol)}</span></div>
            <div class="field-row"><span class="field-label">Transit Escort Protocol:</span><span class="field-value font-bold">${escapeHtml(money.escortProtocol ? String(money.escortProtocol).replace(/_/g, ' ').toUpperCase() : (money.escortSpecification || "Dual Custody Authorized Employees"))}</span></div>
            <div class="field-row"><span class="field-label">Transit Route &amp; Radius:</span><span class="field-value">${escapeHtml(money.transitRoute || "Bank to Office & Client Collections")}${money.transitRadiusKm ? ` (${money.transitRadiusKm} km radius)` : ''}</span></div>
            <div class="field-row"><span class="field-label">Transit Frequency:</span><span class="field-value">${escapeHtml(money.transitFrequency || "Weekly / Twice Weekly")}</span></div>
          </div>
          <div class="card">
            <div class="card-title">Section 2: Premises &amp; Locked Safe Security</div>
            <div class="field-row"><span class="field-label">Outside Business Hours (Locked Safe):</span><span class="field-value" style="color: #15803d; font-weight: 700;">${fmtMoney(money.safeLimitOutsideHours || 50000, currency, currencySymbol)}</span></div>
            <div class="field-row"><span class="field-label">Inside Business Hours (Till / Drawer):</span><span class="field-value">${fmtMoney(money.tillLimitBusinessHours || money.safeLimitInsideHours || 20000, currency, currencySymbol)}</span></div>
            <div class="field-row"><span class="field-label">Locked Safe Specification:</span><span class="field-value font-bold">${escapeHtml(money.safeMakeModel || "Class 1 Burglar Resistant Safe")}</span></div>
            <div class="field-row"><span class="field-label">Safe Rating &amp; Lock Mechanism:</span><span class="field-value">${escapeHtml([money.safeBurglaryRating ? `Rating: ${money.safeBurglaryRating}` : null, money.safeLockType ? `Lock: ${String(money.safeLockType).replace(/_/g, ' ')}` : null].filter(Boolean).join(" · ") || "Dual Key / Combination")}</span></div>
            <div class="field-row"><span class="field-label">Floor Anchoring &amp; Alarm Link:</span><span class="field-value"><strong style="color: #15803d;">${money.safeAnchored !== false ? 'Bolted / Anchored' : 'Standard'}</strong> · <strong style="color: #0284c7;">${money.safeAlarmLinked ? '24/7 CMS Alarm Linked' : (money.alarmLinkage || 'Premises Alarm')}</strong></span></div>
            <div class="field-row"><span class="field-label">Damage to Safe &amp; Hold-up Rider:</span><span class="field-value">${money.damageToSafeLimit ? fmtMoney(money.damageToSafeLimit, currency, currencySymbol) : 'RM 10,000'} / ${money.assaultRiderLimit ? fmtMoney(money.assaultRiderLimit, currency, currencySymbol) : 'RM 25,000'}</span></div>
          </div>
        </div>
      </div>
    `;
  }

  // 7. Contractor's All Risk (CAR)
  const engProjects = safeArray(mergedData.commercialEngineeringProjects || mergedData.engineeringProjects || rawData.commercialEngineeringProjects || rawData.engineeringProjects || quote.commercialEngineeringProjects || quote.engineeringProjects);
  const proj = engProjects[0] || {};
  const isCar = !isCombinedPkg && (pt.includes("contractor") || /\bcar\b/i.test(pt) || pt.includes("builder's risk")) && !pt.includes("marine") && !pt.includes("cargo") && !pt.includes("erection") && !/\bear\b/i.test(pt);
  if (isCar) {
    return `
      <div style="margin: 14px 0;">
        <h3 style="font-size: 12px; font-weight: 700; margin-bottom: 6px; color: #0f172a; display: flex; align-items: center; justify-content: space-between;">
          <span>Contractor's All Risk (CAR) Project &amp; Engineering Specification</span>
          <span class="pill pill-blue">Contractor's All Risk (CAR)</span>
        </h3>
        <div class="card" style="margin-bottom: 8px;">
          <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; font-size: 11px;">
            <div><span class="field-label">Project / Contract Title:</span> <strong style="color: #0f172a;">${escapeHtml(proj.contractTitle || "Commercial Infrastructure Project")}</strong></div>
            <div><span class="field-label">Principal / Employer:</span> <strong style="color: #0f172a;">${escapeHtml(proj.principalName || "Designated Project Employer")}</strong></div>
            <div><span class="field-label">Main Contractor:</span> <strong style="color: #0f172a;">${escapeHtml(proj.mainContractorName || "Contractor Joint Venture")}</strong></div>
            <div><span class="field-label">Site Address:</span> <strong style="color: #0f172a;">${escapeHtml(proj.siteAddress || "Site Location")}</strong></div>
            <div><span class="field-label">Construction Period:</span> <strong>${fmtDate(proj.constructionCommenceDate)} to ${fmtDate(proj.constructionExpiryDate)}</strong></div>
            <div><span class="field-label">Maintenance / Testing:</span> <strong>${proj.maintenancePeriodMonths || 12}M Maintenance · ${proj.testingPeriodWeeks || 4}W Testing</strong></div>
          </div>
        </div>

        <table class="data-table" style="margin-bottom: 12px;">
          <thead>
            <tr>
              <th>Section / Coverage Component</th>
              <th>Risk Particulars</th>
              <th style="text-align: right;">Sum Insured / Limit (${currencySymbol})</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>Section 1: Contract Works</strong></td>
              <td>Permanent and temporary contract works including materials on site</td>
              <td style="text-align: right; font-family: monospace; font-weight: 700; color: #0284c7;">${fmtMoney(proj.contractWorksValue, currency, currencySymbol)}</td>
            </tr>
            ${proj.plantMachineryValue ? `
              <tr>
                <td><strong>Plant &amp; Machinery</strong></td>
                <td>Construction plant, cranes, temporary scaffolding and equipment</td>
                <td style="text-align: right; font-family: monospace; font-weight: 700;">${fmtMoney(proj.plantMachineryValue, currency, currencySymbol)}</td>
              </tr>
            ` : ''}
            ${proj.materialsSuppliedByPrincipal ? `
              <tr>
                <td><strong>Principal Supplied Materials</strong></td>
                <td>Materials and equipment supplied free of charge by project principal</td>
                <td style="text-align: right; font-family: monospace;">${fmtMoney(proj.materialsSuppliedByPrincipal, currency, currencySymbol)}</td>
              </tr>
            ` : ''}
            ${proj.removalOfDebrisLimit ? `
              <tr>
                <td><strong>Removal of Debris</strong></td>
                <td>Demolition and clearing costs following an insured loss</td>
                <td style="text-align: right; font-family: monospace;">${fmtMoney(proj.removalOfDebrisLimit, currency, currencySymbol)}</td>
              </tr>
            ` : ''}
            <tr>
              <td><strong>Section 2: Third Party Liability</strong></td>
              <td>Third party bodily injury and property damage arising from works</td>
              <td style="text-align: right; font-family: monospace; font-weight: 700; color: #15803d;">${fmtMoney(proj.thirdPartyLiabilityLimit || 1000000, currency, currencySymbol)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    `;
  }

  // 8. Erection All Risks (EAR)
  const isEar = !isCombinedPkg && (pt.includes("erection") || /\bear\b/i.test(pt)) && !pt.includes("marine") && !pt.includes("cargo");
  if (isEar) {
    return `
      <div style="margin: 14px 0;">
        <h3 style="font-size: 12px; font-weight: 700; margin-bottom: 6px; color: #0f172a; display: flex; align-items: center; justify-content: space-between;">
          <span>Erection All Risks (EAR) Engineering Particulars &amp; Testing Schedule</span>
          <span class="pill pill-blue">Erection All Risks (EAR)</span>
        </h3>
        <div class="card" style="margin-bottom: 8px;">
          <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; font-size: 11px;">
            <div><span class="field-label">Project / Erection Title:</span> <strong style="color: #0f172a;">${escapeHtml(proj.contractTitle || "Industrial Plant & Machinery Erection Project")}</strong></div>
            <div><span class="field-label">Principal / Employer:</span> <strong style="color: #0f172a;">${escapeHtml(proj.principalName || "Designated Project Employer")}</strong></div>
            <div><span class="field-label">Main Erection Contractor:</span> <strong style="color: #0f172a;">${escapeHtml(proj.mainContractorName || "Contractor Joint Venture")}</strong></div>
            <div><span class="field-label">Erection Site Location:</span> <strong style="color: #0f172a;">${escapeHtml(proj.siteAddress || "Site Location")}</strong></div>
            <div><span class="field-label">Erection Period:</span> <strong>${fmtDate(proj.constructionCommenceDate)} to ${fmtDate(proj.constructionExpiryDate)}</strong></div>
            <div><span class="field-label">Hot Testing &amp; Commissioning:</span> <strong style="color: #0284c7;">${proj.testingPeriodWeeks || 4} Weeks Commissioning · ${proj.maintenancePeriodMonths || 12}M Maintenance</strong></div>
          </div>
        </div>

        <table class="data-table" style="margin-bottom: 12px;">
          <thead>
            <tr>
              <th>Section / Coverage Component</th>
              <th>Risk Particulars</th>
              <th style="text-align: right;">Sum Insured / Limit (${currencySymbol})</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>Section 1: Plant Erection Works</strong></td>
              <td>Erection items, structures, machinery installation &amp; freight costs</td>
              <td style="text-align: right; font-family: monospace; font-weight: 700; color: #0284c7;">${fmtMoney(proj.contractWorksValue, currency, currencySymbol)}</td>
            </tr>
            ${proj.plantMachineryValue ? `
              <tr>
                <td><strong>Contractor's Plant &amp; Equipment</strong></td>
                <td>Hoists, cranes, test rigs and erection equipment</td>
                <td style="text-align: right; font-family: monospace; font-weight: 700;">${fmtMoney(proj.plantMachineryValue, currency, currencySymbol)}</td>
              </tr>
            ` : ''}
            ${proj.removalOfDebrisLimit ? `
              <tr>
                <td><strong>Removal of Debris</strong></td>
                <td>Demolition and clearing costs following an insured occurrence</td>
                <td style="text-align: right; font-family: monospace;">${fmtMoney(proj.removalOfDebrisLimit, currency, currencySymbol)}</td>
              </tr>
            ` : ''}
            <tr>
              <td><strong>Section 2: Third Party Liability</strong></td>
              <td>Third party bodily injury and property damage during erection and hot testing</td>
              <td style="text-align: right; font-family: monospace; font-weight: 700; color: #15803d;">${fmtMoney(proj.thirdPartyLiabilityLimit || 1000000, currency, currencySymbol)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    `;
  }

  // 9. Performance & Surety Bonds
  const bonds = safeArray(mergedData.commercialBondsSchedules || mergedData.bondsSchedules || rawData.commercialBondsSchedules || rawData.bondsSchedules || quote.commercialBondsSchedules || quote.bondsSchedules);
  const bond = bonds[0] || {};
  if (!isCombinedPkg && (family === "bonds" || pt.includes("bond") || pt.includes("surety") || pt.includes("guarantee") || bond.guaranteeAmount)) {
    return `
      <div style="margin: 14px 0;">
        <h3 style="font-size: 12px; font-weight: 700; margin-bottom: 6px; color: #0f172a; display: flex; align-items: center; justify-content: space-between;">
          <span>Performance &amp; Guarantee Bond Specification</span>
          <span class="pill pill-blue">Surety Facility</span>
        </h3>
        <div class="card" style="margin-bottom: 8px;">
          <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; font-size: 11px;">
            <div><span class="field-label">Bond Classification:</span> <strong style="color: #0f172a;">${escapeHtml(bond.bondType ? String(bond.bondType).replace(/_/g, ' ').toUpperCase() : "PERFORMANCE BOND")}</strong></div>
            <div><span class="field-label">Beneficiary / Obligee:</span> <strong style="color: #0284c7;">${escapeHtml(bond.beneficiaryName || "Project Principal / Government Entity")}</strong></div>
            <div><span class="field-label">Contract Reference:</span> <strong style="font-family: monospace;">${escapeHtml(bond.contractReferenceNo || "Designated Contract Award")}</strong></div>
            <div><span class="field-label">Total Contract Sum:</span> <strong style="font-family: monospace;">${fmtMoney(bond.contractSum, currency, currencySymbol)}</strong></div>
            <div><span class="field-label">Guarantee Percentage:</span> <strong>${bond.bondPercentage || 5}% of Contract Sum</strong></div>
            <div><span class="field-label">Required Bond Amount:</span> <strong style="font-size: 13px; font-weight: 800; color: #0284c7; font-family: monospace;">${fmtMoney(bond.guaranteeAmount || bond.bondAmount, currency, currencySymbol)}</strong></div>
            <div><span class="field-label">Validity Period:</span> <strong>${fmtDate(bond.guaranteeCommenceDate)} to ${fmtDate(bond.guaranteeExpiryDate)}</strong></div>
            <div><span class="field-label">Collateral / Security:</span> <strong>${escapeHtml(bond.collateralType || bond.collateralSecurityType || "Director's Joint & Several Personal Guarantee")}</strong></div>
          </div>
        </div>
      </div>
    `;
  }

  // 10. Marine Cargo Open Cover / Inland Transit
  const marine = safeArray(mergedData.commercialMarineShipments || mergedData.marineShipments || rawData.commercialMarineShipments || rawData.marineShipments || quote.commercialMarineShipments || quote.marineShipments);
  const shipment = marine[0] || {};
  const isMarine = !isCombinedPkg && (family === "marine" || pt.includes("marine") || pt.includes("cargo") || pt.includes("voyage") || pt.includes("transit") || pt.includes("freight"));
  if (isMarine) {
    return `
      <div style="margin: 14px 0;">
        <h3 style="font-size: 12px; font-weight: 700; margin-bottom: 6px; color: #0f172a; display: flex; align-items: center; justify-content: space-between;">
          <span>Marine Cargo Open Cover &amp; Transit Specification</span>
          <span class="pill pill-blue">Marine Cargo</span>
        </h3>
        <div class="card" style="margin-bottom: 8px;">
          <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; font-size: 11px;">
            <div>
              <div class="field-label">Shipment Policy Type:</div>
              <div style="font-weight: 700; color: #0f172a;">${escapeHtml(shipment.shipmentType ? String(shipment.shipmentType).replace(/_/g, ' ').toUpperCase() : "SINGLE VOYAGE / OPEN COVER")}</div>
            </div>
            <div>
              <div class="field-label">Conveyance Mode:</div>
              <div style="font-weight: 700; color: #0f172a;">${escapeHtml(shipment.conveyanceMode ? String(shipment.conveyanceMode).replace(/_/g, ' ').toUpperCase() : "OCEAN VESSEL / AIR / ROAD")}</div>
            </div>
            <div>
              <div class="field-label">Valuation Basis:</div>
              <div style="font-weight: 700; color: #0f172a;">${escapeHtml(shipment.valuationBasis ? String(shipment.valuationBasis).replace(/_/g, ' ') : "CIF + 10%")}</div>
            </div>
            <div>
              <div class="field-label">Voyage Origin:</div>
              <div style="font-weight: 600; color: #475569;">${escapeHtml(shipment.voyageFromPort || "Port Klang / Designated Port")}</div>
            </div>
            <div>
              <div class="field-label">Voyage Destination:</div>
              <div style="font-weight: 600; color: #475569;">${escapeHtml(shipment.voyageToDestination || "Hamburg / Worldwide Destination")}</div>
            </div>
            <div>
              <div class="field-label">Packaging Type:</div>
              <div style="font-weight: 600; color: #475569;">${escapeHtml(shipment.packagingType || "Containerized FCL / Drums")}</div>
            </div>
            <div>
              <div class="field-label">Limit Per Conveyance (AOV):</div>
              <div style="font-weight: 800; color: #0284c7; font-size: 12px;">${fmtMoney(shipment.limitPerConveyance, currency, currencySymbol)}</div>
            </div>
            <div>
              <div class="field-label">Estimated Annual Turnover:</div>
              <div style="font-weight: 700; color: #0f172a;">${fmtMoney(shipment.estimatedAnnualTurnover || mergedData.business?.annualRevenue, currency, currencySymbol)}</div>
            </div>
            <div>
              <div class="field-label">Applicable Clauses:</div>
              <div style="font-weight: 700; color: #15803d;">${escapeHtml(shipment.clausesCode ? String(shipment.clausesCode).replace(/_/g, ' ') : (shipment.instituteClauses || "Institute Cargo Clauses (A) All Risks"))}${shipment.hasWarStrikes ? " · War & Strikes" : ""}</div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  // 11. Workforce Lines (Foreign Workers FWCS / SKHPPA, Workmen's Compensation, Employer's Liability)
  const workforce = safeArray(mergedData.commercialWorkforceSchedules || mergedData.workforceSchedules || rawData.commercialWorkforceSchedules || rawData.workforceSchedules || quote.commercialWorkforceSchedules || quote.workforceSchedules || rawData.wcOccupations);
  const isWf = !isCombinedPkg && (family === "workforce" || pt.includes("workmen") || pt.includes("workers") || pt.includes("wica") || pt.includes("fwcs") || pt.includes("skhppa") || pt.includes("employer") || (workforce.length > 0 && !pt.includes("fire") && !pt.includes("iar")));
  if (isWf) {
    const isFw = pt.includes("foreign") || pt.includes("fwcs") || pt.includes("skhppa");
    const isEl = pt.includes("employer") || pt.includes("el");
    const wfTitle = isFw 
      ? "Foreign Workers Compensation Scheme (FWCS / SKHPPA) Workforce Schedule"
      : (isEl ? "Employer's Liability Statutory & Common Law Risk Schedule" : "Workmen's Compensation (WCA) Occupation & Wage Roll Schedule");
    const wfBadge = isFw 
      ? "Foreign Workers / SKHPPA" 
      : (isEl ? "Employer's Liability" : "Workmen's Compensation");

    const totalHeadcount = workforce.reduce((sum, w) => sum + (Number(w.employeeHeadcount || w.headcount) || 0), 0);
    const totalWageroll = workforce.reduce((sum, w) => sum + (Number(w.annualWageroll || w.wageroll) || 0), 0);
    return `
      <div style="margin: 14px 0;">
        <h3 style="font-size: 12px; font-weight: 700; margin-bottom: 6px; color: #0f172a; display: flex; align-items: center; justify-content: space-between;">
          <span>${escapeHtml(wfTitle)}</span>
          <span class="pill pill-green">${escapeHtml(wfBadge)}</span>
        </h3>
        <table class="data-table" style="margin-bottom: 12px;">
          <thead>
            <tr>
              <th>Risk Tier</th>
              <th>Job Title / Duties</th>
              <th style="text-align: right;">Headcount</th>
              <th style="text-align: right;">Annual Wage Roll (${currencySymbol})</th>
              <th style="text-align: right;">Rate (%)</th>
              <th>Statute / Act</th>
              <th style="text-align: right;">Medical Limit (${currencySymbol})</th>
            </tr>
          </thead>
          <tbody>
            ${workforce.map((w) => {
              const medLimit = w.medicalExpenseLimit || w.medicalLimit;
              return `
                <tr>
                  <td><strong>${escapeHtml(w.occupationTier ? String(w.occupationTier).replace(/_/g, ' ') : "Standard")}</strong></td>
                  <td>${escapeHtml(w.jobDescription || "Designated staff duties")}</td>
                  <td style="text-align: right; font-family: monospace; font-weight: 700;">${escapeHtml(w.employeeHeadcount || w.headcount || 1)}</td>
                  <td style="text-align: right; font-family: monospace;">${fmtMoney(w.annualWageroll || w.wageroll, currency, currencySymbol)}</td>
                  <td style="text-align: right; font-family: monospace;">${w.ratePct != null ? `${w.ratePct}%` : "—"}</td>
                  <td>${escapeHtml(w.statutoryActCode || (isFw ? "FWCS / SKHPPA" : "Workers Comp Act 1952"))}</td>
                  <td style="text-align: right; font-family: monospace;">${medLimit ? fmtMoney(medLimit, currency, currencySymbol) : "Statutory"}</td>
                </tr>
              `;
            }).join("")}
            <tr style="background: #f1f5f9; font-weight: 700;">
              <td colspan="2">TOTAL WORKFORCE SUMMARY</td>
              <td style="text-align: right; font-family: monospace; color: #0284c7;">${totalHeadcount}</td>
              <td style="text-align: right; font-family: monospace; color: #0284c7;">${fmtMoney(totalWageroll, currency, currencySymbol)}</td>
              <td colspan="3"></td>
            </tr>
          </tbody>
        </table>
      </div>
    `;
  }

  // 12. Public & Products Liability
  const isGeneralLiab = !isCombinedPkg && (pt.includes("public & products") || pt.includes("public and products") || pt.includes("general liability") || (family === "liability" && !pt.includes("pi") && !pt.includes("directors") && !pt.includes("medical")));
  if (isGeneralLiab) {
    const liability = mergedData.liability || rawData.liability || quote.liability || quote.data?.liability || {};
    const coverage = mergedData.coverage || rawData.coverage || quote.coverage || quote.data?.coverage || {};
    const aooLimit = liability.glLimit || liability.occurrenceLimit || liability.limitOfLiability || quote.liabilityLimitAoo || 2000000;
    const aggLimit = liability.aggregateLimit || liability.generalAggregateLimit || quote.liabilityLimitAgg || 500000;
    const prodLimit = liability.productsLimit || aggLimit;
    const deductibleStr = coverage.deductible || liability.deductible || "RM 1,000 Standard Commercial Excess";

    return `
      <div style="margin: 14px 0;">
        <h3 style="font-size: 12px; font-weight: 700; margin-bottom: 6px; color: #0f172a; display: flex; align-items: center; justify-content: space-between;">
          <span>Public &amp; Products Liability Underwriting Schedule &amp; Limits</span>
          <span class="pill pill-purple">Public &amp; Products Liability</span>
        </h3>
        <div class="card" style="margin-bottom: 8px;">
          <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; font-size: 11px;">
            <div>
              <div class="field-label">Any One Occurrence (AOO) Limit:</div>
              <div style="font-weight: 800; color: #0284c7; font-size: 12px;">${fmtMoney(aooLimit, currency, currencySymbol)}</div>
            </div>
            <div>
              <div class="field-label">General Aggregate Limit:</div>
              <div style="font-weight: 800; color: #0284c7; font-size: 12px;">${fmtMoney(aggLimit, currency, currencySymbol)}</div>
            </div>
            <div>
              <div class="field-label">Products Liability Aggregate:</div>
              <div style="font-weight: 800; color: #15803d; font-size: 12px;">${fmtMoney(prodLimit, currency, currencySymbol)}</div>
            </div>
            <div>
              <div class="field-label">Coverage Trigger Basis:</div>
              <div style="font-weight: 700; color: #0f172a;">${escapeHtml(String(liability.coverageTrigger || "Occurrence Basis").toUpperCase())}</div>
            </div>
            <div>
              <div class="field-label">Territorial Limits &amp; Jurisdiction:</div>
              <div style="font-weight: 700; color: #0f172a;">${escapeHtml(liability.jurisdiction || "Malaysia / Domestic Operations")}</div>
            </div>
            <div>
              <div class="field-label">Deductible per Occurrence:</div>
              <div style="font-weight: 700; color: #0f172a;">${escapeHtml(deductibleStr)}</div>
            </div>
          </div>
          <div style="margin-top: 8px; padding-top: 6px; border-top: 1px dashed #e2e8f0; display: flex; flex-wrap: wrap; gap: 5px; font-size: 9.5px;">
            <span class="tag-pill active">&check; Premises &amp; Operations Public Liability</span>
            <span class="tag-pill active">&check; Products Liability &amp; Completed Operations</span>
            <span class="tag-pill active">&check; Care, Custody &amp; Control Sub-Limit</span>
            <span class="tag-pill active">&check; Cross Liabilities Clause</span>
            <span class="tag-pill active">&check; Loading &amp; Unloading Transit Risks</span>
            <span class="tag-pill active">&check; Tenant's Liability Extension</span>
            <span class="tag-pill active">&check; Principals &amp; Subcontractors Indemnity</span>
            <span class="tag-pill active">&check; 5-Year Claims Experience: ${escapeHtml(liability.claimsHistory || liability.priorClaims || "Clean (None in 5 years)")}</span>
          </div>
        </div>
      </div>
    `;
  }

  // 13. Commercial Property & Multi-Location / Fire & Allied Perils / Industrial All Risk / Burglary & Theft / Commercial Combined Package
  const rawPropItems = safeArray(
    mergedData.commercialPropertyItems ||
    mergedData.propertyItems ||
    mergedData.assets?.propertyItems ||
    rawData.commercialPropertyItems ||
    rawData.propertyItems ||
    rawData.assets?.propertyItems ||
    quote.commercialPropertyItems ||
    quote.propertyItems ||
    quote.assets?.propertyItems ||
    quote.data?.commercialPropertyItems ||
    quote.data?.propertyItems
  );

  const rawLocations = safeArray(
    mergedData.commercialRiskLocations ||
    mergedData.commercialLocations ||
    mergedData.locations ||
    mergedData.assets?.locations ||
    rawData.commercialRiskLocations ||
    rawData.commercialLocations ||
    rawData.locations ||
    rawData.assets?.locations ||
    quote.commercialRiskLocations ||
    quote.commercialLocations ||
    quote.locations ||
    quote.assets?.locations ||
    quote.data?.commercialRiskLocations ||
    quote.data?.commercialLocations ||
    quote.data?.locations ||
    rawData.buildings ||
    quote.buildings
  );

  let locations = [...rawLocations];
  if (locations.length === 0) {
    const fallbackAddr = quote.riskAddress || quote.risk_address || mergedData.business?.riskAddress || rawData.business?.riskAddress || rawData.riskAddress;
    if (fallbackAddr) {
      locations.push({
        locationNumber: 1,
        locationName: mergedData.business?.businessName || rawData.business?.businessName || quote.businessName || quote.clientName || "Main Risk Location",
        riskAddress: fallbackAddr,
        riskCity: quote.riskCity || quote.risk_city || mergedData.business?.riskCity || rawData.business?.riskCity || "",
        riskState: quote.riskState || quote.risk_state || mergedData.business?.riskState || rawData.business?.riskState || "",
        riskPostal: quote.riskPostal || quote.risk_postal || mergedData.business?.riskPostal || rawData.business?.riskPostal || "",
        constructionClass: quote.constructionClass || quote.construction_class || "Class 1 (Reinforced Concrete / Brick)",
        roofType: quote.roofType || quote.roof_type || "Concrete Slab / Tile",
        occupancyType: mergedData.business?.industry || rawData.business?.industry || quote.industryType || quote.industry_type || "Commercial Operations",
        yearBuilt: quote.yearBuilt || quote.year_built || "—",
        squareFootage: quote.squareFootage || 5000,
        hasSprinkler: 1,
        hasFireHydrant: 1,
        hasAlarmSystem: 1,
      });
    }
  }

  let propItems = [...rawPropItems];
  if (propItems.length === 0 && (isCombinedPkg || family === "property_package" || pt.includes("fire") || pt.includes("peril") || pt.includes("iar") || pt.includes("burglary"))) {
    const bVal = Number(mergedData.assets?.buildingValue || rawData.assets?.buildingValue || quote.buildingSumInsured || quote.building_sum_insured || quote.sumInsured || quote.sum_insured || 0);
    const cVal = Number(mergedData.assets?.contentsValue || rawData.assets?.contentsValue || quote.contentsSumInsured || quote.contents_sum_insured || 0);
    const sVal = Number(mergedData.assets?.stockValue || rawData.assets?.stockValue || 0);
    const biVal = Number(mergedData.assets?.businessIncomeValue || rawData.assets?.businessIncomeValue || quote.totalBiSi || quote.total_bi_si || 0);
    if (bVal > 0) propItems.push({ itemCategory: "building", itemDescription: "Building Structure & Improvements", sumInsured: bVal, ratePct: 0.12, premium: Math.round(bVal * 0.0012), deductibleAmount: 2500 });
    if (cVal > 0) propItems.push({ itemCategory: "plant_machinery", itemDescription: "Plant, Machinery & Office Equipment", sumInsured: cVal, ratePct: 0.15, premium: Math.round(cVal * 0.0015), deductibleAmount: 1500 });
    if (sVal > 0) propItems.push({ itemCategory: "stock_in_trade", itemDescription: "Merchandise & Stock in Trade", sumInsured: sVal, ratePct: 0.18, premium: Math.round(sVal * 0.0018), deductibleAmount: 1500 });
    if (biVal > 0) propItems.push({ itemCategory: "business_interruption", itemDescription: "Gross Profit / Consequential Loss", sumInsured: biVal, ratePct: 0.14, premium: Math.round(biVal * 0.0014), biIndemnityMonths: 12, deductibleAmount: 0 });
  }

  if (propItems.length > 0 || locations.length > 0 || isCombinedPkg || family === "property_package" || pt.includes("fire") || pt.includes("peril") || pt.includes("iar") || pt.includes("burglary")) {
    const totalPropertySi = propItems
      .filter((i) => i.itemCategory !== "business_interruption")
      .reduce((sum, i) => sum + (Number(i.sumInsured) || 0), 0);
    const totalBiSi = propItems
      .filter((i) => i.itemCategory === "business_interruption")
      .reduce((sum, i) => sum + (Number(i.sumInsured) || 0), 0);
    const totalCombinedSi = totalPropertySi + totalBiSi;

    const isFire = pt.includes("fire") || pt.includes("peril");
    const isIar = pt.includes("iar") || pt.includes("industrial all risk");
    const isBurglary = pt.includes("burglary") || pt.includes("theft");

    let scheduleTitle = "Commercial Property & Multi-Location Risk Schedule";
    let scheduleBadge = "Property & Multi-Peril";
    if (isCombinedPkg) {
      scheduleTitle = "Commercial Combined Package Multi-Peril Asset & Endorsement Schedule";
      scheduleBadge = "Commercial Combined Package";
    } else if (isFire) {
      scheduleTitle = "Commercial Fire & Allied Perils Specification & Asset Schedule";
      scheduleBadge = "Fire & Allied Perils";
    } else if (isIar) {
      scheduleTitle = "Industrial All Risk (IAR) Comprehensive Asset & BI Schedule";
      scheduleBadge = "Industrial All Risk";
    } else if (isBurglary) {
      scheduleTitle = "Burglary & Business Contents Risk Schedule";
      scheduleBadge = "Theft & Burglary";
    }

    const locationsHtml = locations.length > 0 ? `
      <div style="margin-bottom: 8px;">
        <div style="font-size: 10.5px; font-weight: 700; color: #0f172a; margin-bottom: 4px; text-transform: uppercase;">
          Insured Risk Location &amp; Engineering Particulars (${locations.length} Scheduled Site${locations.length > 1 ? 's' : ''}):
        </div>
        <div style="display: flex; flex-direction: column; gap: 6px;">
          ${locations.map((loc, idx) => {
            const locAddr = [
              loc.riskAddress || loc.addressLine1 || loc.address,
              loc.riskCity || loc.city,
              loc.riskState || loc.state,
              loc.riskPostal || loc.postal
            ].filter(Boolean).join(", ");
            const constClass = loc.constructionClass || loc.constructionType || loc.construction || "Class 1 (Reinforced Concrete / Brick)";
            const roof = loc.roofType || loc.roof || "Concrete Slab / Tile";
            const occ = loc.occupancyType || loc.occupancy || "Commercial Operations";
            const yr = loc.yearBuilt || loc.builtYear || "—";
            const sqft = loc.squareFootage || loc.sqFt;
            const hasSprinkler = Boolean(loc.hasSprinkler || loc.sprinkler);
            const hasHydrant = Boolean(loc.hasFireHydrant);
            const hasAlarm = Boolean(loc.hasAlarmSystem);

            return `
              <div class="card" style="margin-bottom: 0; padding: 7px 10px; background: #ffffff;">
                <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; margin-bottom: 5px;">
                  <span style="font-size: 11px; font-weight: 800; color: #0f172a;">Site ${loc.locationNumber || idx + 1}: ${escapeHtml(loc.locationName || `Risk Location #${idx + 1}`)}</span>
                  <span class="pill pill-blue" style="font-size: 9px; padding: 1.5px 6px;">${escapeHtml(occ)}</span>
                </div>
                <div style="display: grid; grid-template-columns: 1.2fr 0.8fr; gap: 6px; font-size: 10px;">
                  <div>
                    <div><span class="field-label">Risk Premises:</span> <strong style="color: #0f172a;">${escapeHtml(locAddr || "Designated Commercial Premises")}</strong></div>
                    <div style="margin-top: 2px;"><span class="field-label">Roof Structure:</span> <strong>${escapeHtml(roof)}</strong></div>
                  </div>
                  <div>
                    <div><span class="field-label">Construction:</span> <strong>${escapeHtml(constClass)}</strong></div>
                    <div style="margin-top: 2px;"><span class="field-label">Built &amp; Area:</span> <strong>${escapeHtml(String(yr))}${sqft ? ` &middot; ${Number(sqft).toLocaleString()} sq ft` : ''}</strong></div>
                  </div>
                </div>
                ${(hasSprinkler || hasHydrant || hasAlarm) ? `
                  <div style="margin-top: 5px; padding-top: 4px; border-top: 1px dashed #e2e8f0; display: flex; align-items: center; gap: 5px; font-size: 9px;">
                    <span style="font-weight: 700; color: #475569;">Fire Protection (FEA):</span>
                    ${hasSprinkler ? `<span class="tag-pill active" style="font-size: 8.5px; padding: 1px 5px;">&check; Automatic Sprinkler System</span>` : ''}
                    ${hasHydrant ? `<span class="tag-pill active" style="font-size: 8.5px; padding: 1px 5px;">&check; External Hydrant</span>` : ''}
                    ${hasAlarm ? `<span class="tag-pill active" style="font-size: 8.5px; padding: 1px 5px;">&check; Central Fire Alarm / Smoke Detectors</span>` : ''}
                  </div>
                ` : ''}
              </div>
            `;
          }).join("")}
        </div>
      </div>
    ` : '';

    const propTableHtml = propItems.length > 0 ? `
      <div style="margin-bottom: 8px;">
        <table class="data-table" style="font-size: 9.5px; margin-bottom: 0;">
          <thead>
            <tr>
              <th style="text-align: left; padding: 5px 6px;">Item Classification</th>
              <th style="text-align: left; padding: 5px 6px;">Asset Description</th>
              <th style="text-align: right; padding: 5px 6px;">Sum Insured (${currencySymbol})</th>
              <th style="text-align: right; padding: 5px 6px;">Rate (%)</th>
              <th style="text-align: right; padding: 5px 6px;">Apportioned Premium (${currencySymbol})</th>
              <th style="text-align: center; padding: 5px 6px;">BI Months</th>
              <th style="text-align: right; padding: 5px 6px;">Deductible / Excess</th>
            </tr>
          </thead>
          <tbody>
            ${propItems.map((item) => {
              const si = Number(item.sumInsured) || 0;
              const rate = item.ratePct != null ? Number(item.ratePct) : null;
              const prem = item.premium != null ? Number(item.premium) : (rate ? (si * rate) / 100 : null);
              const isBI = item.itemCategory === "business_interruption";
              const catLabel = item.itemCategory ? String(item.itemCategory).replace(/_/g, ' ').toUpperCase() : "PROPERTY";
              return `
                <tr>
                  <td style="padding: 5px 6px;"><strong style="color: #0f172a; font-size: 9px;">${escapeHtml(catLabel)}</strong></td>
                  <td style="padding: 5px 6px;">${escapeHtml(item.itemDescription || "Commercial Insured Property")}</td>
                  <td style="padding: 5px 6px; text-align: right; font-family: monospace; font-weight: 700; color: #0284c7;">${fmtMoney(si, currency, currencySymbol)}</td>
                  <td style="padding: 5px 6px; text-align: right; font-family: monospace;">${rate != null ? `${rate.toFixed(3).replace(/\.?0+$/, '')}%` : "—"}</td>
                  <td style="padding: 5px 6px; text-align: right; font-family: monospace; font-weight: 600;">${prem != null ? fmtMoney(prem, currency, currencySymbol) : "—"}</td>
                  <td style="padding: 5px 6px; text-align: center; font-family: monospace;">${isBI ? `${item.biIndemnityMonths || 12}M` : "—"}</td>
                  <td style="padding: 5px 6px; text-align: right; font-family: monospace;">${item.deductibleAmount ? fmtMoney(item.deductibleAmount, currency, currencySymbol) : "Standard"}</td>
                </tr>
              `;
            }).join("")}
            <tr style="background: #f1f5f9; font-weight: 700;">
              <td colspan="2" style="padding: 5px 6px;">TOTAL PHYSICAL ASSET SUM INSURED</td>
              <td style="padding: 5px 6px; text-align: right; font-family: monospace; color: #0284c7;">${fmtMoney(totalPropertySi, currency, currencySymbol)}</td>
              <td colspan="4"></td>
            </tr>
            ${totalBiSi > 0 ? `
              <tr style="background: #ecfdf5; font-weight: 700;">
                <td colspan="2" style="padding: 5px 6px;">TOTAL BUSINESS INTERRUPTION (BI) SUM INSURED</td>
                <td style="padding: 5px 6px; text-align: right; font-family: monospace; color: #059669;">${fmtMoney(totalBiSi, currency, currencySymbol)}</td>
                <td colspan="4"></td>
              </tr>
            ` : ''}
            <tr style="background: #e0f2fe; font-weight: 800; border-top: 1.5px solid #0284c7;">
              <td colspan="2" style="padding: 5px 6px; color: #0369a1;">TOTAL COMBINED POLICY SUM INSURED</td>
              <td style="padding: 5px 6px; text-align: right; font-family: monospace; color: #0284c7; font-size: 10.5px;">${fmtMoney(totalCombinedSi, currency, currencySymbol)}</td>
              <td colspan="4"></td>
            </tr>
          </tbody>
        </table>
      </div>
    ` : '';

    const perilsRosterHtml = (isFire || isIar || isCombinedPkg || propItems.length > 0) ? `
      <div class="card" style="margin-bottom: 8px; padding: 7px 10px; background: #ffffff;">
        <div style="font-size: 10px; font-weight: 700; color: #0f172a; margin-bottom: 4px; text-transform: uppercase;">
          Covered Tariff Perils &amp; Allied Endorsements
        </div>
        <div style="display: flex; flex-wrap: wrap; gap: 4px; font-size: 9px;">
          <span class="tag-pill active">&check; Standard Fire &amp; Lightning</span>
          <span class="tag-pill active">&check; Explosion (Industrial / Domestic)</span>
          <span class="tag-pill active">&check; Aircraft Damage &amp; Aerial Devices</span>
          <span class="tag-pill active">&check; Impact by Road Vehicles &amp; Animals</span>
          <span class="tag-pill active">&check; Bursting / Overflowing of Water Tanks &amp; Pipes</span>
          <span class="tag-pill active">&check; Flood, Storm, Tempest &amp; Typhoon</span>
          <span class="tag-pill active">&check; Earthquake &amp; Volcanic Eruption</span>
          <span class="tag-pill active">&check; Riot, Strike &amp; Malicious Damage (RSMD)</span>
          <span class="tag-pill active">&check; Spontaneous Combustion &amp; Subterranean Fire</span>
          <span class="tag-pill active">&check; Removal of Debris Clause (Up to 10% SI)</span>
          <span class="tag-pill active">&check; Professional Fees Clause (Architects &amp; Surveyors)</span>
        </div>
        <div style="font-size: 8.5px; color: #64748b; margin-top: 5px; padding-top: 3px; border-top: 1px dashed #e2e8f0; line-height: 1.35;">
          <strong>Statutory Market Warranties:</strong> Fire Extinguishing Appliances (FEA) Warranty &middot; Hazardous Goods Storage Warranty &middot; Pro-Rata Condition of Average &middot; 60-Day Premium Payment Warranty
        </div>
      </div>
    ` : '';

    const liability = mergedData.liability || quote.liability || quote.data?.liability || {};
    const coverage = mergedData.coverage || quote.coverage || quote.data?.coverage || {};
    const rawGlLimit = liability.glLimit || liability.limitOfLiability || liability.occurrenceLimit || quote.liabilityLimitAoo || quote.liability_limit_aoo;
    const glLimitNum = (rawGlLimit && !isNaN(Number(rawGlLimit)) && Number(rawGlLimit) > 0) ? Number(rawGlLimit) : null;
    const gitCoverage = coverage.goodsInTransit;
    const gitLimit = (gitCoverage && typeof gitCoverage === "object" && gitCoverage.sumInsured && Number(gitCoverage.sumInsured) > 0)
      ? Number(gitCoverage.sumInsured)
      : (gitCoverage === true ? 20000 : null);

    const hasEndorsedLines = Boolean(glLimitNum || gitLimit || coverage.propertyDamage || coverage.businessIncome);
    const endorsedLinesHtml = hasEndorsedLines ? `
      <div class="card" style="margin-bottom: 6px; padding: 7px 10px; background: #ffffff;">
        <div style="font-size: 10px; font-weight: 700; color: #0f172a; margin-bottom: 4px; text-transform: uppercase;">
          Endorsed Extended Lines &amp; Ancillary Limits
        </div>
        <div style="display: flex; flex-wrap: wrap; gap: 6px; font-size: 9.5px;">
          ${glLimitNum ? `<span class="tag-pill active">&check; Public Liability (${fmtMoney(glLimitNum, currency, currencySymbol)} AOO)</span>` : ''}
          ${gitLimit ? `<span class="tag-pill active">&check; Goods in Transit (${fmtMoney(gitLimit, currency, currencySymbol)})</span>` : ''}
          ${coverage.propertyDamage ? `<span class="tag-pill active">&check; Property Damage</span>` : ''}
          ${coverage.businessIncome ? `<span class="tag-pill active">&check; Loss of Profits / BI</span>` : ''}
        </div>
      </div>
    ` : '';

    return `
      <div style="margin: 10px 0;">
        <h3 style="font-size: 12px; font-weight: 700; margin-bottom: 6px; color: #0f172a; display: flex; align-items: center; justify-content: space-between;">
          <span>${escapeHtml(scheduleTitle)}</span>
          <span class="pill pill-blue">${escapeHtml(scheduleBadge)}</span>
        </h3>
        ${locationsHtml}
        ${propTableHtml}
        ${perilsRosterHtml}
        ${endorsedLinesHtml}
      </div>
    `;
  }

  return "";
}

/**
 * Generates Quote Comparison Proposal HTML with rich client & coverage data
 */
export function generateQuoteProposalHtml(rawQuote = {}, rawClient = {}, rawAgency = {}) {
  const quote = rawQuote || {};
  const client = rawClient || {};
  const agency = rawAgency || {};

  const quoteRef = quote.quoteRef || quote.quote_ref || quote.refNum || quote.id || "QUO-PROPOSAL";
  const ctx = resolveAgencyContext(agency, quote);
  const agencyName = ctx.agencyName;
  const brokerName = ctx.brokerName;
  const agencyPhone = ctx.agencyPhone;
  const agencyEmail = ctx.agencyEmail;
  const currency = ctx.currency;
  const currencySymbol = ctx.currencySymbol;

  let rawData = quote.quoteData || quote.data || {};
  if (typeof rawData === "string") {
    try { rawData = JSON.parse(rawData); } catch { rawData = {}; }
  }
  if (!rawData || typeof rawData !== "object") rawData = {};
  if (rawData.quoteData && typeof rawData.quoteData === "object") {
    rawData = { ...rawData, ...rawData.quoteData };
  }

  let clientData = {};
  if (client.data) {
    try {
      clientData = typeof client.data === "string" ? JSON.parse(client.data) : (client.data || {});
    } catch {}
  }
  const normClient = { ...clientData, ...client };

  const clientName = normClient.displayName || normClient.name || normClient.fullName || normClient.businessName || normClient.business_name || quote.clientName || quote.client_name || rawData.setup?.clientName || "Valued Client";
  const clientPhone = normClient.phone || quote.clientPhone || quote.client_phone || rawData.setup?.clientPhone || "—";
  const clientEmail = normClient.email || quote.clientEmail || quote.client_email || rawData.setup?.clientEmail || "—";
  const clientAddress = [normClient.addressLine1 || normClient.address, normClient.city, normClient.state, normClient.postalCode].filter(Boolean).join(", ") || "—";
  const policyType = quote.policyType || quote.policy_type || quote.lineType || rawData.setup?.policyType || rawData.policyType || "General Insurance";

  // QR Code for 1-Tap Quotation Approval & Verification
  const qrSettings = agency.certificateSettings?.qrSettings || agency.qrSettings || {};
  const websiteUrl = agency.website || agency.generalSettings?.website || agency.agencyWebsite;
  const qrInfo = resolveDocumentQr({
    phone: agencyPhone,
    policyNo: quoteRef,
    clientName,
    agencyName,
    docType: "Quote Proposal",
    qrSettings,
    websiteUrl,
  });

  // Carrier Options
  const carriers = Array.isArray(rawData.results) && rawData.results.length > 0
    ? rawData.results
    : Array.isArray(rawData.carriers) && rawData.carriers.length > 0
      ? rawData.carriers
      : [{
          name: quote.insurer || rawData.selectedCarrier?.name || rawData.setup?.insurer || "Standard Carrier",
          annual: quote.premium || rawData.annualPremium || 12000,
          monthly: rawData.results?.[0]?.monthly || (quote.premium ? quote.premium / 12 : 1000),
          coverages: ["Comprehensive Coverage", "Third Party Liability", "Personal Accident"],
          deductible: 1000,
        }];

  const hasTaxInfo = carriers.some((c) => Number(c.taxAmount) > 0 || (Number(c.totalPayable) > Number(c.annual || c.premium)));
  const hasExplicitRecommended = carriers.some((c) => Boolean(c.isRecommended));

  // Dynamic Payment Plan & Frequency Parsing (Multi-Region Resilient)
  const rawPaymentPlan = quote.paymentPlan || rawData.paymentPlan || rawData.policyDetails?.paymentPlan || rawData.setup?.paymentPlan || "";
  const rawPaymentFrequency = quote.paymentFrequency || rawData.paymentFrequency || rawData.policyDetails?.paymentFrequency || rawData.setup?.paymentFrequency || "";
  const rawPaymentTerms = quote.paymentTerms || rawData.paymentTerms || rawData.policyDetails?.paymentTerms || rawData.setup?.paymentTerms || "";

  let paymentPlan = String(rawPaymentPlan || "").toUpperCase();
  if (!paymentPlan || paymentPlan === "UNDEFINED" || paymentPlan === "NULL") {
    const s = String(rawPaymentFrequency || rawPaymentTerms || "").toUpperCase();
    if (s.includes("QUARTER") || s.includes("4-PAY") || s.includes("4 PAY")) paymentPlan = "QUARTERLY";
    else if (s.includes("10-PAY") || s.includes("10 MONTH")) paymentPlan = "MONTHLY_10";
    else if (s.includes("MONTH") || s.includes("12-PAY") || s.includes("12 MONTH")) paymentPlan = "MONTHLY_12";
    else if (s.includes("SEMI") || s.includes("HALF") || (s.includes("2-PAY") && !s.includes("12-PAY")) || s.includes("2 PAY")) paymentPlan = "SEMI_ANNUAL";
    else paymentPlan = "LUMP_SUM";
  }

  const paymentTerms = rawPaymentTerms || (
    paymentPlan === "QUARTERLY" ? "Quarterly Financing (4-Pay)" :
    paymentPlan === "SEMI_ANNUAL" ? "Semi-Annual Split (2-Pay)" :
    paymentPlan === "MONTHLY_12" ? "Monthly Financing (12-Pay)" :
    paymentPlan === "MONTHLY_10" ? "Monthly Financing (10-Pay)" :
    rawPaymentFrequency || "Full Upfront (Annual)"
  );

  let planDivisor = 1;
  let scheduleColumnHeader = "Annual";
  if (paymentPlan === "QUARTERLY") {
    planDivisor = 4;
    scheduleColumnHeader = "Quarterly (4x)";
  } else if (paymentPlan === "SEMI_ANNUAL") {
    planDivisor = 2;
    scheduleColumnHeader = "Semi-Annual (2x)";
  } else if (paymentPlan === "MONTHLY_10") {
    planDivisor = 10;
    scheduleColumnHeader = "Monthly (10x)";
  } else if (paymentPlan === "MONTHLY_12") {
    planDivisor = 12;
    scheduleColumnHeader = "Monthly (12x)";
  } else {
    planDivisor = 1;
    scheduleColumnHeader = "Annual (1x)";
  }

  const carrierRows = carriers.map((c, i) => {
    const carrierName = c.carrierName || c.name || c.insurer || `Option ${i + 1}`;
    const baseVal = Number(c.grossPremium || c.annual || c.premium || c.annualPremium || 0);
    const taxVal = Number(c.taxAmount || 0);
    const totalVal = Number(c.totalPayable || (baseVal + taxVal));
    const installmentVal = Number(c.installmentAmount) > 0
      ? Number(c.installmentAmount)
      : (planDivisor > 1 ? Math.round((totalVal / planDivisor) * 100) / 100 : totalVal);
    const coverText = Array.isArray(c.coverages) ? c.coverages.join(", ") : (c.features || "Full Comprehensive Cover");
    const deductibleVal = c.deductible != null && c.deductible !== "—" ? fmtMoney(c.deductible, currency, currencySymbol) : "Standard";
    const isRecommended = hasExplicitRecommended ? Boolean(c.isRecommended) : (i === 0);

    if (hasTaxInfo) {
      return `
        <tr class="${isRecommended ? 'highlight' : ''}">
          <td>
            <div style="display: block; white-space: nowrap;">
              <span style="font-weight: 700; margin-right: 6px; display: inline-block; vertical-align: middle;">${escapeHtml(carrierName)}</span>
              ${isRecommended ? '<span class="pill pill-green">Recommended</span>' : ''}
            </div>
          </td>
          <td>${escapeHtml(coverText)}</td>
          <td>${fmtMoney(baseVal, currency, currencySymbol)}</td>
          <td>${taxVal > 0 ? fmtMoney(taxVal, currency, currencySymbol) : 'Inclusive'}</td>
          <td><strong style="color: #0284c7;">${fmtMoney(totalVal, currency, currencySymbol)}</strong></td>
          <td><strong style="color: #0f172a;">${fmtMoney(installmentVal, currency, currencySymbol)}</strong></td>
        </tr>
      `;
    }

    return `
      <tr class="${isRecommended ? 'highlight' : ''}">
        <td>
          <div style="display: block; white-space: nowrap;">
            <span style="font-weight: 700; margin-right: 6px; display: inline-block; vertical-align: middle;">${escapeHtml(carrierName)}</span>
            ${isRecommended ? '<span class="pill pill-green">Recommended</span>' : ''}
          </div>
        </td>
        <td>${escapeHtml(coverText)}</td>
        <td>${escapeHtml(deductibleVal)}</td>
        <td><strong>${fmtMoney(baseVal, currency, currencySymbol)}</strong></td>
        <td><strong style="color: #0f172a;">${fmtMoney(installmentVal, currency, currencySymbol)}</strong></td>
      </tr>
    `;
  }).join("");

  return `
    <div class="doc-header">
      <div>
        <div class="agency-title">${escapeHtml(agencyName)}</div>
        <div class="agency-sub">${escapeHtml(brokerName)}${ctx.regulator ? ` · ${escapeHtml(ctx.regulator)}` : ''}</div>
        <div class="agency-sub" style="margin-top: 2px;">${escapeHtml(agencyPhone)} · ${escapeHtml(agencyEmail)}${ctx.agencyAddress ? ` · ${escapeHtml(ctx.agencyAddress)}` : ''}</div>
      </div>
      <div style="display: flex; align-items: center; gap: 12px;">
        ${qrInfo?.svg ? `
          <div class="qr-badge-card">
            ${qrInfo.svg}
            <div>
              <div style="font-size: 8.5px; font-weight: 800; text-transform: uppercase; color: #0284c7; letter-spacing: 0.3px;">${escapeHtml(qrInfo.title)}</div>
              <div style="font-size: 8px; color: #64748b; line-height: 1.2; margin-top: 1px;">Scan to confirm or<br/>reply on WhatsApp</div>
            </div>
          </div>
        ` : ''}
        <div class="doc-badge">
          <div class="doc-type-title">Quotation Proposal</div>
          <div class="doc-ref">Ref: ${escapeHtml(quoteRef)}</div>
          <div class="agency-sub" style="margin-top: 2px;">Date: ${fmtDate(new Date())}</div>
        </div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-title">Client Information</div>
        <div class="field-row"><span class="field-label">Name:</span><span class="field-value">${escapeHtml(clientName)}</span></div>
        <div class="field-row"><span class="field-label">Phone:</span><span class="field-value">${escapeHtml(clientPhone)}</span></div>
        <div class="field-row"><span class="field-label">Email:</span><span class="field-value">${escapeHtml(clientEmail)}</span></div>
        <div class="field-row"><span class="field-label">Address:</span><span class="field-value">${escapeHtml(clientAddress)}</span></div>
      </div>
      <div class="card">
        <div class="card-title">Coverage Requirements</div>
        <div class="field-row"><span class="field-label">Policy Type:</span><span class="field-value">${escapeHtml(policyType)}</span></div>
        <div class="field-row"><span class="field-label">Term:</span><span class="field-value">12 Months (Annual)</span></div>
        <div class="field-row"><span class="field-label">Payment Mode:</span><span class="field-value" style="font-weight: 700; color: #0284c7;">${escapeHtml(paymentTerms)}</span></div>
        <div class="field-row"><span class="field-label">Effective Date:</span><span class="field-value">${fmtDate(new Date())}</span></div>
      </div>
    </div>

    ${renderSpecializedCommercialScheduleHtml(quote, rawData, currency, currencySymbol)}

    <h3 style="font-size: 12px; font-weight: 700; margin-bottom: 6px; color: #0f172a;">Carrier Options Comparison</h3>
    <table class="data-table">
      <thead>
        <tr>
          <th>Insurance Carrier</th>
          <th>Coverage Highlights</th>
          ${hasTaxInfo ? `
            <th>Base Premium</th>
            <th>Tax</th>
            <th>Total Annual Payable</th>
          ` : `
            <th>Deductible</th>
            <th>Annual Premium</th>
          `}
          <th>${escapeHtml(scheduleColumnHeader)}</th>
        </tr>
      </thead>
      <tbody>
        ${carrierRows}
      </tbody>
    </table>

    ${(() => {
      const primaryBreakdown = carriers[0]?.commercialBreakdown || rawData?.commercialBreakdown;
      if (!primaryBreakdown?.items?.length) return "";
      return `
        <h3 style="font-size: 12px; font-weight: 700; margin-top: 14px; margin-bottom: 6px; color: #0f172a;">Itemized Commercial Schedule</h3>
        <table class="data-table" style="margin-bottom: 12px;">
          <thead>
            <tr>
              <th>Category</th>
              <th>Coverage &amp; Risk Description</th>
              <th style="text-align: right;">Calculated Premium</th>
            </tr>
          </thead>
          <tbody>
            ${primaryBreakdown.items.map((item) => `
              <tr>
                <td><strong>${escapeHtml(item.category)}</strong></td>
                <td>${escapeHtml(item.description)}</td>
                <td style="text-align: right; font-weight: 600; font-family: monospace;">${fmtMoney(item.premium, currency, currencySymbol)}</td>
              </tr>
            `).join("")}
          </tbody>
        </table>
        ${primaryBreakdown.surcharges?.length > 0 ? `
          <div style="font-size: 10px; color: #b45309; background: #fef3c7; border: 1px solid #fde68a; border-radius: 4px; padding: 6px 10px; margin-bottom: 12px;">
            <strong>Underwriting Risk Adjustments:</strong> ${escapeHtml(primaryBreakdown.surcharges.join(", "))}
          </div>
        ` : ''}
      `;
    })()}

    ${carriers.length > 0 ? `
      <div class="total-box" style="display: flex; justify-content: space-between; align-items: center; background: #f8fafc; border: 1.5px solid #0284c7; border-radius: 8px; padding: 14px 18px; margin: 16px 0; box-shadow: 0 1px 3px rgba(0,0,0,0.05);">
        <div style="flex: 1; padding-right: 20px;">
          <div style="font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.6px; color: #0284c7; margin-bottom: 2px;">
            Recommended Placement Option · ${escapeHtml(carriers[0]?.carrierName || carriers[0]?.name || "Primary Insurer")}
          </div>
          <div class="total-box-label" style="font-size: 13.5px; font-weight: 800; color: #0f172a; margin-bottom: 2px;">
            Total Client Payable (Annual)
          </div>
          <div style="font-size: 11px; color: #64748b;">
            ${hasTaxInfo
              ? `Base Premium: ${fmtMoney(carriers[0]?.grossPremium || carriers[0]?.annual || 0, currency, currencySymbol)} · Taxes &amp; Duty: ${fmtMoney((Number(carriers[0]?.taxAmount) || 0) + (Number(carriers[0]?.stampDuty) || 0), currency, currencySymbol)}`
              : `Total Quoted Policy Premium`}
          </div>
          ${planDivisor > 1 ? `
            <div style="margin-top: 8px; padding-top: 6px; border-top: 1px dashed #cbd5e1; font-size: 11.5px; color: #0369a1; font-weight: 600;">
              Billing Schedule: <strong>${escapeHtml(paymentTerms)}</strong> · 1st Installment Due at Inception: <strong>${fmtMoney(Number(carriers[0]?.installmentAmount) || Math.round((Number(carriers[0]?.totalPayable || (Number(carriers[0]?.annual || 0) + Number(carriers[0]?.taxAmount || 0))) / planDivisor) * 100) / 100, currency, currencySymbol)}</strong> <span style="font-weight: 400; color: #64748b;">(+ ${planDivisor - 1} remaining installments)</span>
            </div>
          ` : ''}
        </div>
        <div style="text-align: right; white-space: nowrap; flex-shrink: 0;">
          <span style="font-size: 10px; font-weight: 600; text-transform: uppercase; color: #64748b; letter-spacing: 0.5px; display: block; margin-bottom: 2px;">Annual Gross Total</span>
          <div class="total-box-amount" style="font-size: 22px; font-weight: 800; color: #0284c7; font-family: monospace; white-space: nowrap; letter-spacing: -0.5px;">
            ${fmtMoney(carriers[0]?.totalPayable || (Number(carriers[0]?.annual || 0) + Number(carriers[0]?.taxAmount || 0)), currency, currencySymbol)}
          </div>
        </div>
      </div>
    ` : ''}

    <div class="card" style="margin-bottom: 16px;">
      <div class="card-title">Proposal Notes & Statutory Disclosures</div>
      <p style="font-size: 11px; color: #334155; line-height: 1.5; margin-bottom: 4px; font-weight: 500;">
        • All premium quotations presented above are inclusive of applicable statutory taxes, levies, and GST/VAT.
      </p>
      <p style="font-size: 10.5px; color: #64748b; line-height: 1.4;">
        • Quotations are valid for 15 days from the date of issuance and remain subject to final carrier underwriting, KYC verification, and policy schedule issuance.
      </p>
    </div>

    ${renderSignaturesAndSeal(agency, brokerName, clientName, "Client Acceptance Signature", {
      consentMode: agency.docConsentMode || agency.clientConsentMode || "blank",
      consentRef: agency.docConsentRef || "",
      clientSignature: agency.clientSignature || client.signature || "",
      docRef: quoteRef,
    })}

    ${buildCertificateOfExecutionHtml({
      docType: "Insurance Quotation Proposal",
      docRef: quoteRef,
      agency,
      client,
      premium: carriers[0]?.totalPayable || carriers[0]?.annual || carriers[0]?.premium || quote.premium || 0,
      issuedDate: fmtDate(new Date()),
      consentMode: agency.docConsentMode || agency.clientConsentMode || "blank",
      consentRef: agency.docConsentRef || "",
    })}

    ${renderDocFooter(agency, `This proposal is generated by ${escapeHtml(agencyName)} via PelSure Platform.`)}
  `;
}

/**
 * Generates Statutory-Compliant Proforma Quotation Estimate (Non-Binding Budget & PO Slip)
 * Legally valid pre-binding financial document for enterprise budget clearance and purchase order processing.
 */
export function generateProformaEstimateHtml(rawQuote = {}, rawClient = {}, rawAgency = {}, rawOptions = {}) {
  const quote = rawQuote || {};
  const client = rawClient || {};
  const agency = rawAgency || {};
  const options = rawOptions || {};

  const ctx = resolveAgencyContext(agency, quote);
  const agencyName = ctx.agencyName;
  const brokerName = ctx.brokerName;
  const agencyPhone = ctx.agencyPhone;
  const agencyEmail = ctx.agencyEmail;
  const agencyAddress = ctx.agencyAddress;
  const regulator = ctx.regulator;
  const currency = ctx.currency;
  const currencySymbol = ctx.currencySymbol;
  const taxLabel = agency.taxLabel || ctx.regionPreset?.taxLabel || "SST";
  const taxRate = Number(agency.taxRate || ctx.regionPreset?.taxRate || 0.08);

  let rawData = quote.quoteData || quote.data || {};
  if (typeof rawData === "string") {
    try { rawData = JSON.parse(rawData); } catch { rawData = {}; }
  }
  if (!rawData || typeof rawData !== "object") rawData = {};
  if (rawData.quoteData && typeof rawData.quoteData === "object") {
    rawData = { ...rawData, ...rawData.quoteData };
  }

  let clientData = {};
  if (client.data) {
    try {
      clientData = typeof client.data === "string" ? JSON.parse(client.data) : (client.data || {});
    } catch {}
  }
  const normClient = { ...clientData, ...client };

  const quoteRef = quote.quoteRef || quote.quote_ref || quote.refNum || quote.id || "QUO-ESTIMATE";
  const proformaPrefix = agency.documentNumbering?.proforma?.prefix || "EST";
  const proformaRef = quote.proformaRef || `${proformaPrefix}-${quoteRef.replace(/^[A-Z]+-?/, "")}`;
  const clientName = normClient.displayName || normClient.name || normClient.fullName || normClient.businessName || normClient.business_name || quote.clientName || quote.client_name || rawData.setup?.clientName || "Valued Insured Client";
  const clientPhone = normClient.phone || quote.clientPhone || quote.client_phone || rawData.setup?.clientPhone || "—";
  const clientEmail = normClient.email || quote.clientEmail || quote.client_email || rawData.setup?.clientEmail || "—";
  const clientAddress = [normClient.addressLine1 || normClient.address, normClient.city, normClient.state, normClient.postalCode].filter(Boolean).join(", ") || "—";
  const clientId = normClient.registrationNumber || normClient.registration_number || normClient.taxId || normClient.tax_id || normClient.panNumber || normClient.icNumber || normClient.idNumber || "—";
  const policyType = quote.policyType || quote.policy_type || quote.lineType || rawData.setup?.policyType || rawData.policyType || "General Commercial Insurance";

  // Dynamic Payment Plan & Frequency Parsing (Multi-Region Resilient)
  const rawPaymentPlan = quote.paymentPlan || rawData.paymentPlan || rawData.policyDetails?.paymentPlan || rawData.setup?.paymentPlan || "";
  const rawPaymentFrequency = quote.paymentFrequency || rawData.paymentFrequency || rawData.policyDetails?.paymentFrequency || rawData.setup?.paymentFrequency || "";
  const rawPaymentTerms = quote.paymentTerms || rawData.paymentTerms || rawData.policyDetails?.paymentTerms || rawData.setup?.paymentTerms || "";

  let paymentPlan = String(rawPaymentPlan || "").toUpperCase();
  if (!paymentPlan || paymentPlan === "UNDEFINED" || paymentPlan === "NULL") {
    const s = String(rawPaymentFrequency || rawPaymentTerms || "").toUpperCase();
    if (s.includes("QUARTER") || s.includes("4-PAY") || s.includes("4 PAY")) paymentPlan = "QUARTERLY";
    else if (s.includes("SEMI") || s.includes("HALF") || s.includes("2-PAY") || s.includes("2 PAY")) paymentPlan = "SEMI_ANNUAL";
    else if (s.includes("10-PAY") || s.includes("10 MONTH")) paymentPlan = "MONTHLY_10";
    else if (s.includes("MONTH") || s.includes("12-PAY") || s.includes("12 MONTH")) paymentPlan = "MONTHLY_12";
    else paymentPlan = "LUMP_SUM";
  }

  const paymentTerms = rawPaymentTerms || (
    paymentPlan === "QUARTERLY" ? "Quarterly Financing (4-Pay)" :
    paymentPlan === "SEMI_ANNUAL" ? "Semi-Annual Split (2-Pay)" :
    paymentPlan === "MONTHLY_12" ? "Monthly Financing (12-Pay)" :
    paymentPlan === "MONTHLY_10" ? "Monthly Financing (10-Pay)" :
    rawPaymentFrequency || "Full Upfront (Annual Inception)"
  );

  // Resolve best/selected carrier pricing
  const carriers = Array.isArray(rawData.results) && rawData.results.length > 0
    ? rawData.results
    : Array.isArray(rawData.carriers) && rawData.carriers.length > 0
      ? rawData.carriers
      : [{
          carrierName: quote.insurer || rawData.selectedCarrier?.name || "Recommended Underwriter",
          annual: quote.premium || 12000,
          grossPremium: quote.grossPremium || quote.premium || 12000,
          taxAmount: quote.taxAmount || 0,
          totalPayable: quote.totalPayable || quote.premium || 12000,
        }];

  const primaryCarrier = carriers.find((c) => c.isRecommended) || carriers[0] || {};
  const carrierName = primaryCarrier.carrierName || primaryCarrier.name || quote.insurer || "Underwriting Insurance Carrier";
  const basePremium = Number(primaryCarrier.grossPremium || primaryCarrier.annual || quote.premium || 12000);
  const taxAmount = Number(primaryCarrier.taxAmount || (taxRate > 0 ? (basePremium * taxRate) : 0));
  const stampDuty = Number(options.stampDuty ?? (currency === "MYR" ? 10.00 : currency === "INR" ? 20.00 : 0.00));
  const totalEstimated = basePremium + taxAmount + stampDuty;
  const monthlyEstimate = Math.round(totalEstimated / 12);

  // Trust bank account details for client budget clearance
  const trustBankName = escapeHtml(agency.bankName || agency.docBankName || (currency === "MYR" ? "Maybank Islamic Berhad" : "Commercial Banking Partner"));
  const trustAccountNo = escapeHtml(agency.bankAccountNo || agency.docBankAccountNo || "5148-1289-9921");
  const trustAccountName = escapeHtml(agency.bankAccountName || agency.docBankAccountName || `${agencyName} (Client Premium Trust Account)`);
  const trustSwiftBic = escapeHtml(agency.bankSwiftBic || agency.docBankSwiftBic || (currency === "MYR" ? "MBBEMYKL" : ""));
  const paymentInstructions = escapeHtml(agency.bankPaymentInstructions || agency.docBankPaymentInstructions || "Upon quotation confirmation, payment should be remitted directly to the regulated Broker Client Premium Trust Account:");

  const qrInfo = resolveDocumentQr({
    phone: agencyPhone,
    policyNo: quoteRef,
    clientName,
    agencyName,
    docType: "Proforma Quotation",
    qrSettings: {
      ...agency.qrSettings,
      regionPreset: ctx.regionPreset,
      regionCode: ctx.regionPreset?.code,
    },
    websiteUrl: agency.website,
  });

  return `
    <div class="document-studio-sheet" style="font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #ffffff; color: #0f172a; padding: 32px; max-width: 800px; margin: auto; border: 1px solid #e2e8f0; border-radius: 8px;">
      
      <!-- Non-Binding Statutory Notice Header Banner -->
      <div style="background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 6px; padding: 10px 14px; margin-bottom: 20px; display: flex; align-items: center; justify-content: space-between;">
        <div style="font-size: 11px; color: #1e40af; font-weight: 700; display: flex; align-items: center; gap: 6px;">
          <span style="display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: #3b82f6;"></span>
          NON-BINDING PROFORMA QUOTATION ESTIMATE (FOR BUDGET / PO CLEARANCE)
        </div>
        <div style="font-size: 10px; font-weight: 800; color: #1d4ed8; text-transform: uppercase; letter-spacing: 0.5px;">Validity: 30 Days</div>
      </div>

      <!-- Header -->
      <div class="doc-header" style="display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0284c7; padding-bottom: 16px; margin-bottom: 20px; gap: 20px;">
        <div style="flex: 1; min-width: 0; padding-right: 12px;">
          <div class="agency-title" style="font-size: 20px; font-weight: 800; color: #0f172a; line-height: 1.25; word-break: break-word;">${escapeHtml(agencyName)}</div>
          <div class="agency-sub" style="font-size: 11px; color: #64748b; margin-top: 3px; font-weight: 500;">
            ${escapeHtml(brokerName)} · Regulated by ${escapeHtml(regulator)}
          </div>
          <div class="agency-sub" style="font-size: 11px; color: #64748b; margin-top: 2px; line-height: 1.4;">
            ${escapeHtml(agencyPhone)} · ${escapeHtml(agencyEmail)}${agencyAddress ? ` · ${escapeHtml(agencyAddress)}` : ''}
          </div>
        </div>
        <div style="flex-shrink: 0; display: flex; align-items: stretch; gap: 10px;">
          ${qrInfo?.svg ? `
            <div class="qr-badge-card" style="display: flex; align-items: center; gap: 6px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 6px 8px;">
              ${qrInfo.svg}
              <div>
                <div style="font-size: 8px; font-weight: 800; text-transform: uppercase; color: #0284c7; letter-spacing: 0.3px;">e-Approval</div>
                <div style="font-size: 7.5px; color: #64748b; line-height: 1.2; margin-top: 1px;">Scan to confirm<br/>via WhatsApp</div>
              </div>
            </div>
          ` : ''}
          <div class="doc-badge" style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 8px 12px; text-align: right; min-width: 170px;">
            <div style="margin-bottom: 4px;">
              <span style="display: inline-block; background: #0284c7; color: #ffffff; font-weight: 800; font-size: 10.5px; padding: 2px 8px; border-radius: 4px; letter-spacing: 0.5px;">PROFORMA SLIP</span>
            </div>
            <div class="doc-ref" style="font-family: monospace; font-size: 11px; font-weight: 800; color: #0f172a;">Ref: ${escapeHtml(proformaRef)}</div>
            <div style="font-size: 10px; color: #64748b; margin-top: 1px;">Quote ID: <strong>${escapeHtml(quoteRef)}</strong></div>
            <div style="font-size: 10px; color: #64748b; margin-top: 1px;">Issue Date: ${fmtDate(new Date())}</div>
          </div>
        </div>
      </div>

      <!-- Client & Risk Specification Grid -->
      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 20px; font-size: 12px;">
        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 14px;">
          <div style="font-size: 10px; font-weight: bold; text-transform: uppercase; color: #64748b; margin-bottom: 6px; letter-spacing: 0.5px;">PROSPECTIVE INSURED PARTICULARS</div>
          <div style="font-size: 13px; font-weight: bold; color: #0f172a; margin-bottom: 4px;">${escapeHtml(clientName)}</div>
          <div style="margin-bottom: 2px; color: #334155;"><strong>Registration / ID No:</strong> ${escapeHtml(clientId)}</div>
          <div style="margin-bottom: 2px; color: #334155;"><strong>Contact Phone:</strong> ${escapeHtml(clientPhone)}</div>
          <div style="margin-bottom: 2px; color: #334155;"><strong>Email:</strong> ${escapeHtml(clientEmail)}</div>
          <div style="color: #334155;"><strong>Billing Address:</strong> ${escapeHtml(clientAddress)}</div>
        </div>

        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 14px;">
          <div style="font-size: 10px; font-weight: bold; text-transform: uppercase; color: #64748b; margin-bottom: 6px; letter-spacing: 0.5px;">QUOTATION &amp; PLACEMENT SPECIFICATION</div>
          <div style="margin-bottom: 2px; color: #334155;"><strong>Proposed Underwriter:</strong> <span style="font-weight: 700; color: #0284c7;">${escapeHtml(carrierName)}</span></div>
          <div style="margin-bottom: 2px; color: #334155;"><strong>Class of Insurance:</strong> ${escapeHtml(policyType)}</div>
          <div style="margin-bottom: 2px; color: #334155;"><strong>Period of Coverage:</strong> 12 Months</div>
          <div style="margin-bottom: 2px; color: #334155;"><strong>Billing &amp; Payment Mode:</strong> <span style="font-weight: 700; color: #0284c7;">${escapeHtml(paymentTerms)}</span></div>
          <div style="margin-bottom: 2px; color: #334155;"><strong>Proposed Effective Date:</strong> ${fmtDate(new Date())}</div>
          <div style="color: #334155;"><strong>Underwriting Status:</strong> <span style="color: #059669; font-weight: 700;">Indicative / Ready to Bind</span></div>
        </div>
      </div>

      ${renderSpecializedCommercialScheduleHtml(quote, rawData, currency, currencySymbol)}

      <!-- Itemized Proforma Cost Table -->
      <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px; font-size: 12px;">
        <thead>
          <tr style="background: #0f172a; color: #ffffff;">
            <th style="padding: 9px 12px; text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: 0.5px; border-top-left-radius: 4px;">Item Description</th>
            <th style="padding: 9px 12px; text-align: center; font-size: 11px; text-transform: uppercase; letter-spacing: 0.5px;">Coverage Basis</th>
            <th style="padding: 9px 12px; text-align: right; font-size: 11px; text-transform: uppercase; letter-spacing: 0.5px; border-top-right-radius: 4px;">Estimated Amount (${currencySymbol})</th>
          </tr>
        </thead>
        <tbody>
          <tr style="border-bottom: 1px solid #e2e8f0;">
            <td style="padding: 10px 12px;">
              <strong>${escapeHtml(policyType)} Base Annual Premium</strong>
              <div style="font-size: 11px; color: #64748b; margin-top: 2px;">Comprehensive underwriter gross quotation rate based on current risk schedule</div>
            </td>
            <td style="padding: 10px 12px; text-align: center; color: #334155;">Annual (12M)</td>
            <td style="padding: 10px 12px; text-align: right; font-weight: 600; font-family: monospace;">${fmtMoney(basePremium, currency, currencySymbol)}</td>
          </tr>
          <tr style="border-bottom: 1px solid #e2e8f0; background: #fafafa;">
            <td style="padding: 8px 12px; color: #334155;">
              <strong>Statutory Tax (${escapeHtml(taxLabel)} @ ${Math.round(taxRate * 100)}%)</strong>
              <div style="font-size: 10.5px; color: #64748b;">Statutory consumption / service tax applicable upon policy binding</div>
            </td>
            <td style="padding: 8px 12px; text-align: center; color: #64748b;">Statutory</td>
            <td style="padding: 8px 12px; text-align: right; font-family: monospace; color: #334155;">${fmtMoney(taxAmount, currency, currencySymbol)}</td>
          </tr>
          ${stampDuty > 0 ? `
            <tr style="border-bottom: 1px solid #e2e8f0;">
              <td style="padding: 8px 12px; color: #334155;">
                <strong>Statutory Stamp Duty</strong>
                <div style="font-size: 10.5px; color: #64748b;">Official revenue stamp charge required for policy contract execution</div>
              </td>
              <td style="padding: 8px 12px; text-align: center; color: #64748b;">Statutory</td>
              <td style="padding: 8px 12px; text-align: right; font-family: monospace; color: #334155;">${fmtMoney(stampDuty, currency, currencySymbol)}</td>
            </tr>
          ` : ''}
          <tr style="background: #f8fafc; border-top: 2px solid #0284c7; font-size: 13px;">
            <td colspan="2" style="padding: 12px; font-weight: 800; color: #0f172a; text-transform: uppercase; letter-spacing: 0.5px;">
              Total Estimated Payable (Subject to Final Binding)
              <div style="font-size: 10.5px; color: #64748b; font-weight: normal; margin-top: 2px;">Estimated Monthly Budget: ~${fmtMoney(monthlyEstimate, currency, currencySymbol)}/mo</div>
            </td>
            <td style="padding: 12px; text-align: right; font-weight: 900; font-size: 15px; color: #0284c7; font-family: monospace;">
              ${fmtMoney(totalEstimated, currency, currencySymbol)}
            </td>
          </tr>
        </tbody>
      </table>

      <!-- Client Trust Bank Account & Payment Instruction Grid -->
      <div style="background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 6px; padding: 14px; margin-bottom: 20px; font-size: 11.5px;">
        <div style="font-weight: 800; color: #166534; text-transform: uppercase; margin-bottom: 4px; letter-spacing: 0.5px;">
          PREMIUM SETTLEMENT INSTRUCTIONS (FOR PURCHASE ORDER &amp; BANK DISBURSEMENT)
        </div>
        <div style="color: #15803d; line-height: 1.4; margin-bottom: 8px;">
          ${paymentInstructions}
        </div>
        <div style="display: grid; grid-template-columns: ${trustSwiftBic ? '1.2fr 1fr 1.4fr 0.8fr' : '1.2fr 1fr 1.4fr'}; gap: 10px; background: #ffffff; border: 1px solid #dcfce7; border-radius: 4px; padding: 10px;">
          <div><span style="color: #64748b;">Bank Name:</span><br/><strong>${trustBankName}</strong></div>
          <div><span style="color: #64748b;">Account No:</span><br/><strong style="font-family: monospace;">${trustAccountNo}</strong></div>
          <div><span style="color: #64748b;">Account Name:</span><br/><strong>${trustAccountName}</strong></div>
          ${trustSwiftBic ? `<div><span style="color: #64748b;">SWIFT / BIC:</span><br/><strong style="font-family: monospace;">${trustSwiftBic}</strong></div>` : ''}
        </div>
      </div>

      <!-- Legal Disclaimer & Regulatory Notice -->
      <div style="background: #fafafa; border: 1px solid #e5e7eb; border-radius: 6px; padding: 12px; margin-bottom: 20px; font-size: 10px; color: #64748b; line-height: 1.45;">
        <strong style="color: #374151;">STATUTORY COMPLIANCE &amp; LEGAL DISCLAIMER:</strong><br/>
        1. This document is a <strong>Proforma Quotation Estimate</strong> issued strictly for financial planning, corporate approval, and purchase order clearance.<br/>
        2. This is <strong>not a Tax Invoice</strong> and does not constitute a confirmed contract or assumption of insurance liability by the underwriter.<br/>
        3. Insurance coverage takes effect solely upon formal policy binding, underwriting acceptance, and receipt of inception premium in accordance with Cash-Before-Cover (CBC) regulations.<br/>
        4. Rates quoted are valid for 30 calendar days from the issue date and remain subject to standard statutory verification and KYC compliance.
      </div>

      <!-- Signatures & Seals -->
      ${renderCertificateSignAndSeal({ agency, brokerName, defaultTitle: "Licensed Insurance Broker & Authorized Signatory" })}

      ${renderDocFooter(agency, `Proforma Estimate generated by ${escapeHtml(agencyName)} · Powered by PelSure Platform`)}
    </div>
  `;
}

/**
 * Generates Master Policy Schedule & Certificate of Insurance HTML
 * Completely populates full client profile, quote data, risk schedule, financial breakdown, signatures, and smart QR code.
 */
export function generatePolicySummaryHtml(rawPolicy = {}, rawClient = {}, rawAgency = {}, rawTransactions = []) {
  if (!rawPolicy) return "";
  const policy = rawPolicy || {};
  const client = rawClient || {};
  const agency = rawAgency || {};
  const transactions = Array.isArray(rawTransactions) ? rawTransactions : [];

  // 1. Resolve Agency Details
  const ctx = resolveAgencyContext(agency, policy);
  const agencyName = ctx.agencyName;
  const brokerName = ctx.brokerName;
  const agencyPhone = ctx.agencyPhone;
  const agencyEmail = ctx.agencyEmail;
  const licenseNo = agency.licenseNo || agency.profile?.licenseNo || agency.generalSettings?.profile?.licenseNo || "";
  const regulator = agency.regulator || ctx.regulator;
  const currency = ctx.currency;
  const currencySymbol = ctx.currencySymbol;
  const taxLabel = agency.taxLabel || ctx.regionPreset?.taxLabel || "SST";
  const taxRate = Number(agency.taxRate || ctx.regionPreset?.taxRate || 0.08);

  // 2. Resolve Client & Policyholder Details
  let clientData = {};
  if (client.data) {
    try {
      clientData = typeof client.data === "string" ? JSON.parse(client.data) : (client.data || {});
    } catch {}
  }
  const normClient = { ...clientData, ...(client || {}) };

  const businessName = normClient.businessName || normClient.business_name || normClient.registeredName || normClient.registered_name || normClient.companyName || "";
  const clientType = normClient.clientType || normClient.client_type || (businessName ? "Commercial" : "");
  const isCommercialClient = Boolean(businessName || clientType === "Commercial" || clientType === "Corporate" || normClient.registrationNumber || normClient.registration_number || normClient.taxId || normClient.tax_id || normClient.businessType || normClient.business_type);
  const clientName = (isCommercialClient && businessName)
    ? businessName
    : (normClient.displayName || normClient.name || normClient.fullName || policy.clientName || policy.client_name || "Valued Policyholder");
  const clientNumber = normClient.clientNumber || normClient.client_number || normClient.clientNo || (normClient.id ? `CL-${String(normClient.id).slice(-6).toUpperCase()}` : "—");
  const clientPhone = normClient.phone || "—";
  const clientEmail = normClient.email || "—";
  const clientAltPhone = normClient.altPhone || normClient.alternatePhone || normClient.whatsapp || "";
  const clientAltEmail = normClient.altEmail || normClient.alternateEmail || "";
  
  const clientAddressParts = [
    normClient.addressLine1 || normClient.address,
    normClient.addressLine2,
    normClient.city,
    normClient.state || normClient.stateProvince,
    normClient.postalCode,
    normClient.country
  ].filter(Boolean);
  const clientAddress = clientAddressParts.length > 0 ? clientAddressParts.join(", ") : "—";

  const clientDob = normClient.dob ? fmtDate(normClient.dob) : "";
  const clientAge = normClient.dob ? calculateAge(normClient.dob) : "";
  const clientGender = normClient.gender || "";
  const clientMarital = normClient.maritalStatus || "";
  const clientNationality = normClient.nationality || "";
  const clientOccupation = normClient.occupation || normClient.designation || "";

  // IDs
  const idType = normClient.idType || (normClient.panNumber ? "PAN" : normClient.aadharNumber ? "Aadhaar" : normClient.cpfEpfNo ? "NRIC / ID" : "Identity ID");
  const idNumber = normClient.idNumber || normClient.panNumber || normClient.aadharNumber || normClient.cpfEpfNo || "";

  // Commercial fields
  const businessType = normClient.businessType || normClient.business_type || "";
  const industry = normClient.industry || "";
  const registrationNo = normClient.registrationNumber || normClient.registration_number || normClient.taxId || normClient.tax_id || "";
  const sstTaxId = normClient.sstRegNo || normClient.sst_reg_no || normClient.taxId || normClient.tax_id || normClient.panNumber || "";
  const turnover = normClient.turnover || normClient.annualTurnover || null;
  const employeeCount = normClient.employees || normClient.numEmployees || null;

  // 3. Resolve Policy Metadata & Quote Data
  const policyNo = policy.policyNumber || policy.policy_number || policy.policyNo || policy.policy_no || policy.id || "POL-SCHEDULE";
  const carrierPolicyNo = policy.carrierPolicyNo || policy.carrier_policy_no || policy.data?.carrierPolicyNo || "";
  const insurer = policy.insurer || policy.carrier || policy.insurerName || policy.insurer_name || "Insurance Carrier";
  const policyType = policy.policyType || policy.policy_type || "General Insurance";
  const status = policy.status || "Active";
  const effectiveDate = policy.effectiveDate || policy.effective_date || policy.startDate || policy.start_date;
  const expiryDate = policy.expiryDate || policy.expiry_date || policy.endDate || policy.end_date;
  const planName = policy.planName || policy.plan_name || "";

  // Parse Quote Data / Extra Data
  let qd = policy.quoteData || policy.data || {};
  if (typeof qd === "string") {
    try { qd = JSON.parse(qd); } catch { qd = {}; }
  }
  if (!qd || typeof qd !== "object") qd = {};
  if (qd.quoteData && typeof qd.quoteData === "object") {
    qd = { ...qd, ...qd.quoteData };
  }

  const parseJsonSafe = (val, defaultVal = null) => {
    if (val == null) return defaultVal;
    if (typeof val === "object") return val;
    if (typeof val === "string") {
      const trimmed = val.trim();
      if ((trimmed.startsWith("{") && trimmed.endsWith("}")) || (trimmed.startsWith("[") && trimmed.endsWith("]"))) {
        try { return JSON.parse(trimmed); } catch {}
      }
    }
    return defaultVal;
  };

  const setup = (policy.setup && typeof parseJsonSafe(policy.setup) === "object" && Object.keys(parseJsonSafe(policy.setup)).length > 0 ? parseJsonSafe(policy.setup) : null) || qd.setup || {};
  const policyData = (policy.policyData && typeof parseJsonSafe(policy.policyData) === "object" && Object.keys(parseJsonSafe(policy.policyData)).length > 0 ? parseJsonSafe(policy.policyData) : null) || qd.policy || qd.policyData || {};
  const coverage = (policy.coverage && typeof parseJsonSafe(policy.coverage) === "object" && Object.keys(parseJsonSafe(policy.coverage)).length > 0 ? parseJsonSafe(policy.coverage) : null) || qd.coverage || {};
  const business = (policy.business && typeof parseJsonSafe(policy.business) === "object" && Object.keys(parseJsonSafe(policy.business)).length > 0 ? parseJsonSafe(policy.business) : null) || qd.business || {};
  const assets = (policy.assets && typeof parseJsonSafe(policy.assets) === "object" && Object.keys(parseJsonSafe(policy.assets)).length > 0 ? parseJsonSafe(policy.assets) : null) || qd.assets || {};
  const liability = (policy.liability && typeof parseJsonSafe(policy.liability) === "object" && Object.keys(parseJsonSafe(policy.liability)).length > 0 ? parseJsonSafe(policy.liability) : null) || qd.liability || {};

  const resolvedIndustry = normClient.industry || business.industry || business.industryType || policy.industry_type || policy.industry || qd.industry || "";
  const resolvedBusinessType = normClient.businessType || normClient.business_type || business.businessType || "";
  let formattedBusinessSector = "—";
  if (resolvedIndustry && resolvedBusinessType) {
    formattedBusinessSector = `${resolvedIndustry} (${resolvedBusinessType})`;
  } else if (resolvedIndustry) {
    formattedBusinessSector = resolvedIndustry;
  } else if (resolvedBusinessType) {
    formattedBusinessSector = resolvedBusinessType;
  }

  const rawTaxList = [
    normClient.registrationNumber,
    normClient.registration_number,
    normClient.registrationNo,
    normClient.taxId,
    normClient.tax_id,
    normClient.sstRegNo,
    normClient.sst_reg_no,
    normClient.panNumber,
    normClient.aadharNumber,
    business.businessRegistration,
    business.taxId,
    policy.corporate_tax_id,
  ].filter((v) => v && String(v).trim() !== "" && String(v).trim() !== "—");
  const uniqueTaxIds = Array.from(new Set(rawTaxList));
  const formattedTaxIds = uniqueTaxIds.length > 0 ? uniqueTaxIds.join(" · ") : "—";

  const driversList = parseJsonSafe(policy.drivers) || parseJsonSafe(qd.drivers) || qd.drivers?.drivers || [];
  const drivers = Array.isArray(driversList) ? driversList : (driversList?.drivers && Array.isArray(driversList.drivers) ? driversList.drivers : []);

  const vehiclesList = parseJsonSafe(policy.vehicles) || parseJsonSafe(qd.vehicles) || qd.drivers?.vehicles || [];
  const vehicles = Array.isArray(vehiclesList) ? vehiclesList : (vehiclesList?.vehicles && Array.isArray(vehiclesList.vehicles) ? vehiclesList.vehicles : []);

  const incidentsList = parseJsonSafe(policy.incidents) || parseJsonSafe(qd.incidents) || [];
  const incidents = Array.isArray(incidentsList) ? incidentsList : [];
  const medical = parseJsonSafe(policy.medical, {}) || qd.medical || {};
  const customFields = { ...(client.customFields || {}), ...(policy.customFields || qd.customFields || {}) };

  const commercialLocations = parseJsonSafe(policy.commercialLocations) || parseJsonSafe(qd.commercialLocations) || parseJsonSafe(qd.locations) || parseJsonSafe(assets.locations) || [];
  const commercialPropertyItems = parseJsonSafe(policy.commercialPropertyItems) || parseJsonSafe(qd.commercialPropertyItems) || parseJsonSafe(qd.propertyItems) || parseJsonSafe(assets.propertyItems) || [];
  const commercialCoinsuranceShares = parseJsonSafe(policy.commercialCoinsuranceShares) || parseJsonSafe(qd.commercialCoinsuranceShares) || parseJsonSafe(qd.coinsuranceShares) || [];

  // Line of Business Classification
  const ptNorm = String(policyType || "").toLowerCase().trim();
  const isCarEngineering = ptNorm.includes("contractor") || ptNorm.includes("erection") || ptNorm.includes("(car)") || ptNorm.includes("car ") || ptNorm.includes(" car");
  const isMotor = !isCarEngineering && (
    (/\b(motor|auto|vehicle|private\s*car|commercial\s*vehicle|motorcycle|bike|truck)\b/i).test(policyType) ||
    (vehicles.length > 0 && !(/commercial\s*(property|package|liability|fire|iar)/i).test(policyType))
  );
  
  const hasRealCommercialData = Boolean(
    (business.businessName && business.businessName.trim() !== "") ||
    (business.annualRevenue && Number(business.annualRevenue) > 0) ||
    (assets.buildingValue && Number(assets.buildingValue) > 0) ||
    (assets.contentsValue && Number(assets.contentsValue) > 0) ||
    (assets.stockValue && Number(assets.stockValue) > 0) ||
    (assets.fleetValue && Number(assets.fleetValue) > 0) ||
    (liability.glLimit && liability.glLimit !== "—" && liability.glLimit.trim() !== "")
  );

  const commercialFamily = getCommercialFamily(policyType);
  const isPersonalLine = (/^(personal|individual|private\s*car|homeowner|houseowner|domestic|personal\s*accident)/i).test(policyType) || (/dwelling|homeowner|houseowner/i).test(policyType);

  const isCommercial = !isMotor && !isPersonalLine && (
    Boolean(commercialFamily) ||
    hasRealCommercialData ||
    (/commercial|business|corporate|package|fire|marine|workmen|cyber|indemnity|d&o|iar|all\s*risk|burglary|liability|bond|cargo|ghs|gtl|medical\s*malpractice|trade\s*credit/i).test(policyType)
  );
  const isDwelling = !isMotor && !isCommercial && ((/dwelling|home|property|house|strata/i).test(policyType) || Boolean(coverage.perils || policyData.buildingSumInsured || policyData.contentsSumInsured));
  const isHealthMedical = !isMotor && !isCommercial && ((/health|medical|mediclaim|hospital/i).test(policyType) || Object.keys(medical).length > 0);

  // Underwriting References
  const quoteRef = policy.quoteRef || qd.quoteRef || setup.quoteRef || setup.refNum || "—";
  const coverNoteNo = policyData.coverNoteNo || setup.coverNoteNo || policy.coverNoteNo || "—";
  const endorsementNo = policyData.endorsementNo || setup.endorsementNo || policy.endorsementNo || "—";
  const policyHandler = policyData.policyHandler || setup.policyHandler || brokerName;
  const geoLimit = policyData.geoLimit || coverage.geoLimit || "National Territorial Limits & Jurisdiction";
  const newRenew = policyData.newRenew || (policy.isRenewal ? "Renewal Policy" : "New Business");
  const carrierVerificationUrl = policy.policyUrl || policy.verificationUrl || qd.policyUrl || setup.verificationUrl || "";

  // Smart QR Code Resolution
  const qrSettings = agency.certificateSettings?.qrSettings || agency.qrSettings || {};
  const websiteUrl = agency.website || agency.generalSettings?.website || agency.agencyWebsite;
  const qrInfo = resolveDocumentQr({
    phone: agencyPhone,
    policyNo,
    clientName,
    agencyName,
    carrierUrl: carrierVerificationUrl,
    docType: "Policy",
    qrSettings,
    websiteUrl,
  });

  // 4. Financial Calculations
  const grossPremium = Number(
    policy.grossPremium ??
    policy.gross_premium ??
    policyData.grossPremium ??
    qd.grossPremium ??
    policy.premium ??
    policy.premium_amount ??
    policy.annualPremium ??
    0
  );

  const ncdPercent = policy.ncdPercent ?? policy.ncd_percent ?? policyData.ncdPercent ?? policyData.ncd ?? qd.ncd ?? null;
  let ncdAmount = Number(policy.ncdAmount ?? policy.ncd_amount ?? policyData.ncdAmount ?? 0);
  if (!ncdAmount && ncdPercent && grossPremium > 0) {
    const pctNum = parseFloat(String(ncdPercent).replace("%", ""));
    if (Number.isFinite(pctNum) && pctNum > 0) {
      ncdAmount = Math.round(grossPremium * (pctNum / 100));
    }
  }

  const netPremium = Number(
    policy.netPremium ??
    policy.net_premium ??
    policyData.netPremium ??
    qd.netPremium ??
    (ncdAmount > 0 ? (grossPremium - ncdAmount) : grossPremium)
  );

  const taxAmount = Number(
    policy.taxAmount ??
    policy.tax_amount ??
    policyData.taxAmount ??
    qd.taxAmount ??
    (taxRate > 0 ? (netPremium * taxRate) : 0)
  );

  const stampDuty = Number(policyData.stampDuty || qd.stampDuty || policy.stampDuty || (currency === "MYR" ? 10.00 : 0));

  const calculatedTotal = Number(netPremium + taxAmount + stampDuty);
  const totalDue = (policyData.totalDue && policyData.totalDue >= calculatedTotal)
    ? Number(policyData.totalDue)
    : (qd.totalDue && qd.totalDue >= calculatedTotal)
    ? Number(qd.totalDue)
    : (policy.totalPayable && policy.totalPayable >= calculatedTotal)
    ? Number(policy.totalPayable)
    : calculatedTotal;

  // Status Badge Class
  const statusLower = String(status).toLowerCase();
  const statusBadgeClass = statusLower === "active" ? "pill-green" : statusLower === "expired" ? "pill-amber" : statusLower === "cancelled" ? "pill-slate" : "pill-blue";

  // 5. Build Line-Specific HTML Blocks

  // --- MOTOR RISK SCHEDULE ---
  let motorScheduleHtml = "";
  if (isMotor) {
    const primaryVehicle = vehicles[0] || {};
    const plateNo = primaryVehicle.vehicleRegNo || primaryVehicle.plateNo || primaryVehicle.regNo || policyData.vehicleRegNo || "—";
    const makeModel = [primaryVehicle.year, primaryVehicle.make, primaryVehicle.model].filter(Boolean).join(" ") || policy.vehicleModel || "Vehicle Information";
    const cc = primaryVehicle.cubicCapacity || primaryVehicle.cc || "—";
    const engineNo = primaryVehicle.engineNo || "—";
    const chassisNo = primaryVehicle.chassisNo || primaryVehicle.vin || "—";
    const vehicleValue = primaryVehicle.marketValue || primaryVehicle.sumInsured || policy.sumInsured || 0;
    const coverType = primaryVehicle.coverType || policyData.coverType || "Comprehensive";
    const vehicleUse = primaryVehicle.primaryUse || primaryVehicle.use || "Private & Commute";
    const workshop = policyData.workshopType || coverage.quoteWorkshop || coverage.workshopType || "Authorized Panel Workshop";

    const parseExcessNumber = (val) => {
      if (val == null || val === "" || val === "None" || val === "Nil") return 0;
      if (typeof val === "number") return val;
      const cleaned = String(val).replace(/[^0-9.]/g, "");
      const n = parseFloat(cleaned);
      return Number.isFinite(n) ? n : 0;
    };

    const rawExcess = coverage.ownDamageExcess ?? coverage.collision ?? coverage.collisionDeductible ?? policy.deductible ?? (typeof coverage.deductible === "number" ? coverage.deductible : parseExcessNumber(coverage.deductible)) ?? 0;
    const excessVal = parseExcessNumber(rawExcess);
    const additionalExcessVal = parseExcessNumber(coverage.motorAdditionalExcess || policyData.motorAdditionalExcess || 0);

    const driverRows = drivers.map((d, i) => `
      <tr>
        <td><strong>${escapeHtml([d.firstName, d.lastName].filter(Boolean).join(" ") || d.name || `Driver ${i + 1}`)}</strong></td>
        <td>${escapeHtml(d.relationship || "Named Insured")}</td>
        <td>${escapeHtml(d.icNumber || d.driverIcNo || d.idNumber || "—")}</td>
        <td>${escapeHtml(d.licenseNumber || d.licenseNum || "—")}</td>
        <td>${escapeHtml(d.gender || "—")} ${d.dob ? `(${calculateAge(d.dob)} yrs)` : ""}</td>
        <td>${escapeHtml(d.yearsLicensed != null ? `${d.yearsLicensed} Yrs` : "—")}</td>
      </tr>
    `).join("");

    const motorAddons = [
      coverage.windscreenCover || coverage.windscreen ? `<span class="tag-pill active">✓ Windscreen Cover: ${fmtMoney(coverage.windscreenCover || coverage.windscreen, currency, currencySymbol)}</span>` : null,
      coverage.specialPerils ? `<span class="tag-pill active">✓ Special Perils (Flood / Storm / Convulsion)</span>` : null,
      coverage.llop ? `<span class="tag-pill active">✓ Legal Liability to Passengers (LLOP)</span>` : null,
      coverage.towing ? `<span class="tag-pill active">✓ 24/7 Breakdown Towing & Roadside Assist</span>` : null,
      coverage.rentalCar ? `<span class="tag-pill active">✓ Replacement Rental Vehicle</span>` : null,
      coverage.personalAccidentAmount ? `<span class="tag-pill active">✓ PA Cover: ${fmtMoney(coverage.personalAccidentAmount, currency, currencySymbol)}</span>` : null,
    ].filter(Boolean).join(" ");

    motorScheduleHtml = `
      <div class="section-title">
        <span>Motor Vehicle & Underwriting Schedule</span>
        <span class="pill pill-blue">${escapeHtml(coverType)}</span>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-title">Insured Vehicle Particulars</div>
          <div class="field-row"><span class="field-label">Registration / Plate No:</span><span class="field-value" style="font-family: monospace; font-size: 12px; font-weight: 700; color: #0284c7;">${escapeHtml(plateNo)}</span></div>
          <div class="field-row"><span class="field-label">Make & Model:</span><span class="field-value">${escapeHtml(makeModel)}</span></div>
          <div class="field-row"><span class="field-label">Engine Number:</span><span class="field-value font-mono">${escapeHtml(engineNo)}</span></div>
          <div class="field-row"><span class="field-label">Chassis / VIN:</span><span class="field-value font-mono">${escapeHtml(chassisNo)}</span></div>
          <div class="field-row"><span class="field-label">Cubic Capacity (CC):</span><span class="field-value">${escapeHtml(cc)}</span></div>
          <div class="field-row"><span class="field-label">Vehicle Declared Value (IDV):</span><span class="field-value font-bold">${fmtMoney(vehicleValue, currency, currencySymbol)}</span></div>
        </div>

        <div class="card">
          <div class="card-title">Rating, Rating Base & Workshop</div>
          <div class="field-row"><span class="field-label">Primary Vehicle Use:</span><span class="field-value">${escapeHtml(vehicleUse)}</span></div>
          <div class="field-row"><span class="field-label">No Claim Discount (NCD):</span><span class="field-value text-emerald-600 font-bold">${ncdPercent ? `${ncdPercent}% NCD` : '0%'}</span></div>
          <div class="field-row"><span class="field-label">Workshop Classification:</span><span class="field-value">${escapeHtml(workshop)}</span></div>
          <div class="field-row"><span class="field-label">Own Damage Excess / Deductible:</span><span class="field-value font-bold" style="color: #0f172a;">${excessVal > 0 ? fmtMoney(excessVal, currency, currencySymbol) : 'Nil / Zero Excess'}</span></div>
          ${additionalExcessVal > 0 ? `<div class="field-row"><span class="field-label">Compulsory / Additional Excess:</span><span class="field-value font-bold" style="color: #0f172a;">${fmtMoney(additionalExcessVal, currency, currencySymbol)}</span></div>` : ''}
          <div class="field-row"><span class="field-label">Geographical Limits:</span><span class="field-value">${escapeHtml(geoLimit)}</span></div>
        </div>
      </div>

      ${drivers.length > 0 ? `
        <div style="margin-top: 4px; margin-bottom: 8px;">
          <strong style="font-size: 10.5px; text-transform: uppercase; color: #475569; letter-spacing: 0.4px;">Named Drivers Schedule</strong>
          <table class="data-table" style="margin-top: 4px;">
            <thead>
              <tr>
                <th>Driver Full Name</th>
                <th>Relationship</th>
                <th>IC / ID Number</th>
                <th>License Number</th>
                <th>Gender / Age</th>
                <th>Experience</th>
              </tr>
            </thead>
            <tbody>
              ${driverRows}
            </tbody>
          </table>
        </div>
      ` : ''}

      ${motorAddons ? `
        <div class="card" style="margin-top: 6px; margin-bottom: 12px; background: #ffffff;">
          <div class="card-title">Optional Endorsements & Extended Add-On Benefits</div>
          <div style="display: flex; flex-wrap: wrap; gap: 4px; padding-top: 2px;">
            ${motorAddons}
          </div>
        </div>
      ` : ''}
    `;
  }

  // --- COMMERCIAL RISK SCHEDULE ---
  let coinsuranceScheduleHtml = "";
  let commercialScheduleHtml = "";
  if (isCommercial && !isMotor) {
    if (Array.isArray(commercialCoinsuranceShares) && commercialCoinsuranceShares.length > 0) {
      const totalAllocated = commercialCoinsuranceShares.reduce((sum, c) => sum + (Number(c.participationPercentage) || 0), 0);
      coinsuranceScheduleHtml = `
        <div class="section-title">
          <span>Co-Insurance Risk Syndication &amp; Subscription Panel</span>
          <span class="pill pill-blue">${totalAllocated.toFixed(1)}% Syndicate Allocated</span>
        </div>
        <div class="card" style="margin-bottom: 12px; background: #ffffff;">
          <table class="financial-table" style="font-size: 10px; margin-top: 2px;">
            <thead>
              <tr style="border-bottom: 1.5px solid #cbd5e1; color: #334155; font-weight: 700; background: #f8fafc;">
                <th style="text-align: left; padding: 6px 8px;">Role</th>
                <th style="text-align: left; padding: 6px 8px;">Syndicate Underwriting Member</th>
                <th style="text-align: right; padding: 6px 8px;">Participation %</th>
                <th style="text-align: right; padding: 6px 8px;">Apportioned Premium (${currencySymbol})</th>
                <th style="text-align: right; padding: 6px 8px;">Leader Fee %</th>
              </tr>
            </thead>
            <tbody>
              ${commercialCoinsuranceShares.map((share) => {
                const pct = Number(share.participationPercentage) || 0;
                const sharePrem = (grossPremium * pct) / 100;
                const isLead = Boolean(share.isLeadInsurer);
                return `
                  <tr style="border-bottom: 1px dashed #e2e8f0;">
                    <td style="padding: 6px 8px; font-weight: 700;">
                      <span class="pill ${isLead ? 'pill-purple' : 'pill-slate'}" style="font-size: 9px; padding: 2px 6px;">
                        ${isLead ? 'Lead Underwriter' : 'Co-Insurer'}
                      </span>
                    </td>
                    <td style="padding: 6px 8px; font-weight: 600; color: #0f172a;">${escapeHtml(share.insurerName || (isLead ? insurer : 'Participating Co-Insurer'))}</td>
                    <td style="text-align: right; padding: 6px 8px; font-family: monospace; font-weight: 700;">${pct.toFixed(1)}%</td>
                    <td style="text-align: right; padding: 6px 8px; font-weight: 600; font-family: monospace;">${fmtMoney(sharePrem, currency, currencySymbol)}</td>
                    <td style="text-align: right; padding: 6px 8px; color: #64748b; font-family: monospace;">${isLead && share.leaderCommissionFeePct ? `${share.leaderCommissionFeePct}%` : '—'}</td>
                  </tr>
                `;
              }).join("")}
            </tbody>
          </table>
          <div style="font-size: 9px; color: #64748b; margin-top: 6px; padding-top: 4px; border-top: 1px dashed #e2e8f0;">
            * Each Co-Insurer's liability is several and not joint, restricted strictly to their subscribed participation quota percentage.
          </div>
        </div>
      `;
    }

    commercialScheduleHtml = renderSpecializedCommercialScheduleHtml(policy, qd, currency, currencySymbol);
  }

  // --- DWELLING / PROPERTY RISK SCHEDULE ---
  let dwellingScheduleHtml = "";
  if (isDwelling && !isCommercial) {
    const dwellingAddress = [policyData.riskAddress, policyData.riskCity, policyData.riskState, policyData.riskPostal].filter(Boolean).join(", ") || clientAddress;
    const buildingSI = policyData.buildingSumInsured || policy.sumInsured || 0;
    const contentsSI = policyData.contentsSumInsured || 0;
    const propertyType = policyData.propertyType || "Residential Dwelling";
    const roofType = policyData.roofType || "Class 1 Concrete / Tile";
    const construction = policyData.constructionType || "Brick / Reinforced Concrete";

    const dwellingPerils = [
      `<span class="tag-pill active">✓ Fire, Lightning & Domestic Explosion</span>`,
      coverage.includeFlood || (/flood/i).test(String(coverage.perils)) ? `<span class="tag-pill active">✓ Flood, Storm & Inundation</span>` : null,
      coverage.includeEarthquake || (/earthquake/i).test(String(coverage.perils)) ? `<span class="tag-pill active">✓ Earthquake & Volcanic Activity</span>` : null,
      coverage.includeBurglary || coverage.burglary ? `<span class="tag-pill active">✓ Burglary & Theft</span>` : null,
      coverage.plateGlass ? `<span class="tag-pill active">✓ Fixed Glass & Mirrors</span>` : null,
      coverage.publicLiability ? `<span class="tag-pill active">✓ Property Owner's Liability: ${fmtMoney(coverage.publicLiability, currency, currencySymbol)}</span>` : null,
      coverage.lossOfRent ? `<span class="tag-pill active">✓ Loss of Rent / Alternative Accommodation</span>` : null,
    ].filter(Boolean).join(" ");

    dwellingScheduleHtml = `
      <div class="section-title">
        <span>Dwelling & Property Risk Schedule</span>
        <span class="pill pill-blue">Home / Property</span>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-title">Risk Premises & Construction</div>
          <div class="field-row"><span class="field-label">Risk Property Address:</span><span class="field-value">${escapeHtml(dwellingAddress)}</span></div>
          <div class="field-row"><span class="field-label">Property Type:</span><span class="field-value">${escapeHtml(propertyType)}</span></div>
          <div class="field-row"><span class="field-label">Roof & Wall Construction:</span><span class="field-value">${escapeHtml(`${construction} / ${roofType}`)}</span></div>
          <div class="field-row"><span class="field-label">Year Built / Storeys:</span><span class="field-value">${escapeHtml(`${policyData.yearBuilt || '—'} / ${policyData.numFloors || '1'} Floor(s)`)}</span></div>
        </div>

        <div class="card">
          <div class="card-title">Sum Insured Schedule</div>
          <div class="field-row"><span class="field-label">Building Sum Insured:</span><span class="field-value font-bold">${fmtMoney(buildingSI, currency, currencySymbol)}</span></div>
          <div class="field-row"><span class="field-label">Household Contents SI:</span><span class="field-value font-bold">${fmtMoney(contentsSI, currency, currencySymbol)}</span></div>
          <div class="field-row"><span class="field-label">Public Liability SI:</span><span class="field-value">${fmtMoney(coverage.publicLiability || 1000000, currency, currencySymbol)}</span></div>
          <div class="field-row"><span class="field-label">Deductible / Excess:</span><span class="field-value">${fmtMoney(coverage.deductible || 0, currency, currencySymbol)}</span></div>
        </div>
      </div>

      <div class="card" style="margin-bottom: 12px; background: #ffffff;">
        <div class="card-title">Insured Perils & Special Endorsements</div>
        <div style="display: flex; flex-wrap: wrap; gap: 4px; padding-top: 2px;">
          ${dwellingPerils}
        </div>
      </div>
    `;
  }

  // --- HEALTH / MEDICAL / LIFE SCHEDULE ---
  let healthScheduleHtml = "";
  if (isHealthMedical) {
    const annualLimit = medical.annualLimit || policy.sumInsured || 0;
    const roomBoard = medical.roomBoard || "—";
    const deductible = medical.deductible || 0;

    healthScheduleHtml = `
      <div class="section-title">
        <span>Medical & Health Coverage Schedule</span>
        <span class="pill pill-blue">Medical Plan</span>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-title">Benefit Schedule</div>
          <div class="field-row"><span class="field-label">Overall Annual Limit:</span><span class="field-value font-bold">${fmtMoney(annualLimit, currency, currencySymbol)}</span></div>
          <div class="field-row"><span class="field-label">Daily Room & Board:</span><span class="field-value">${fmtMoney(roomBoard, currency, currencySymbol)}</span></div>
          <div class="field-row"><span class="field-label">ICU / Intensive Care:</span><span class="field-value">As Incurred / Standard</span></div>
          <div class="field-row"><span class="field-label">Annual Deductible / Co-pay:</span><span class="field-value">${fmtMoney(deductible, currency, currencySymbol)}</span></div>
        </div>

        <div class="card">
          <div class="card-title">Covered Members Schedule</div>
          <div class="field-row"><span class="field-label">Principal Insured:</span><span class="field-value font-bold">${escapeHtml(clientName)}</span></div>
          <div class="field-row"><span class="field-label">Date of Birth & Age:</span><span class="field-value">${escapeHtml(clientDob)} ${clientAge ? `(${clientAge} yrs)` : ''}</span></div>
          <div class="field-row"><span class="field-label">Pre-existing Condition Terms:</span><span class="field-value">Covered after waiting period</span></div>
        </div>
      </div>
    `;
  }

  // --- TRANSACTIONS AUDIT TRAIL ---
  const txRows = (Array.isArray(transactions) ? transactions : []).slice(0, 5).map((tx) => `
    <tr>
      <td>${fmtDate(tx.transactionDate || tx.createdAt)}</td>
      <td><strong>${escapeHtml(tx.transactionType || tx.txType || "Endorsement")}</strong></td>
      <td>${escapeHtml(cleanDocumentDescription(tx.notes || tx.description, tx._rawExtra, tx.endorsementType || "Policy Inception / Premium Entry"))}</td>
      <td><strong>${fmtMoney(tx.amount || tx.grossPremium || 0, currency, currencySymbol)}</strong></td>
      <td><span class="pill pill-green">${escapeHtml(tx.status || "Completed")}</span></td>
    </tr>
  `).join("");

  // Security Verification Reference Code
  const verificationCode = `BOS-${String(policyNo).replace(/[^A-Za-z0-9]/g, '')}-${Date.now().toString(36).toUpperCase()}`;

  const isTwoPageCommercial = isCommercial && !isMotor;

  if (isTwoPageCommercial) {
    return `
      <div class="two-page-doc">
        <!-- PAGE 1: RISK & ASSET SPECIFICATION -->
        <div class="doc-page doc-page-1">
          <!-- HEADER -->
          <div class="doc-header">
            <div>
              <div class="agency-title">${escapeHtml(agencyName)}</div>
              <div class="agency-sub">
                <strong>${escapeHtml(brokerName)}</strong>
                ${licenseNo ? ` · License / ARN: <strong>${escapeHtml(licenseNo)}</strong>` : ''}
                <br />
                ${escapeHtml(agencyPhone)} · ${escapeHtml(agencyEmail)} · Regulated by ${escapeHtml(regulator)}
              </div>
            </div>
            <div style="display: flex; align-items: center; gap: 12px;">
              ${qrInfo?.svg ? `
                <div class="qr-badge-card">
                  ${qrInfo.svg}
                  <div>
                    <div style="font-size: 8.5px; font-weight: 800; text-transform: uppercase; color: #0284c7; letter-spacing: 0.3px;">${escapeHtml(qrInfo.title)}</div>
                    <div style="font-size: 8px; color: #64748b; line-height: 1.2; margin-top: 1px;">${escapeHtml(qrInfo.sub)}</div>
                  </div>
                </div>
              ` : ''}
              <div class="doc-badge">
                <div class="doc-type-title">Policy Schedule</div>
                <div class="doc-ref">Policy No: ${escapeHtml(policyNo)}</div>
                ${carrierPolicyNo ? `<div class="doc-ref" style="font-size: 10.5px; color: #0284c7; margin-top: 2px; font-weight: 700;">Carrier No: ${escapeHtml(carrierPolicyNo)}</div>` : ''}
                <div class="agency-sub" style="margin-top: 4px;">
                  Status: <span class="pill ${statusBadgeClass}">${escapeHtml(status)}</span>
                  · Issued: <strong>${fmtDate(new Date())}</strong>
                </div>
              </div>
            </div>
          </div>

          <!-- CLIENT & POLICY UNDERWRITING PROFILE -->
          <div class="grid-2">
            <!-- CLIENT INFORMATION -->
            <div class="card">
              <div class="card-title">
                <span>Policyholder Profile</span>
                <span style="font-size: 9.5px; color: #64748b; font-weight: 600;">ID: ${escapeHtml(clientNumber)}</span>
              </div>
              <div class="field-row"><span class="field-label">Insured Name:</span><span class="field-value" style="font-weight: 700; color: #0f172a;">${escapeHtml(clientName)}</span></div>
              ${(businessName || isCommercialClient) ? `
                <div class="field-row"><span class="field-label">Company Reg / Tax ID:</span><span class="field-value">${escapeHtml(formattedTaxIds)}</span></div>
                <div class="field-row"><span class="field-label">Business Sector:</span><span class="field-value">${escapeHtml(formattedBusinessSector)}</span></div>
                ${(normClient.contactPerson || normClient.contact_person) ? `
                  <div class="field-row"><span class="field-label">Contact Person (PIC):</span><span class="field-value font-bold">${escapeHtml(normClient.contactPerson || normClient.contact_person)}</span></div>
                ` : ''}
              ` : `
                <div class="field-row"><span class="field-label">Government ID:</span><span class="field-value">${escapeHtml(idNumber ? `${idType}: ${idNumber}` : "—")}</span></div>
                <div class="field-row"><span class="field-label">DOB / Demographics:</span><span class="field-value">${escapeHtml([clientDob ? `${clientDob}${clientAge ? ` (${clientAge}y)` : ''}` : null, clientGender, clientMarital].filter(Boolean).join(" · ") || "—")}</span></div>
                <div class="field-row"><span class="field-label">Occupation:</span><span class="field-value">${escapeHtml(clientOccupation || "—")}</span></div>
              `}
              <div class="field-row"><span class="field-label">Contact Phone:</span><span class="field-value">${escapeHtml([clientPhone, clientAltPhone].filter(Boolean).join(" / "))}</span></div>
              <div class="field-row"><span class="field-label">Contact Email:</span><span class="field-value">${escapeHtml(clientEmail)}</span></div>
              <div class="field-row"><span class="field-label">Permanent Address:</span><span class="field-value">${escapeHtml(clientAddress)}</span></div>
            </div>

            <!-- POLICY SCHEDULE OVERVIEW -->
            <div class="card">
              <div class="card-title">
                <span>Policy Schedule Overview</span>
                <span style="font-size: 9.5px; color: #64748b; font-weight: 600;">Ref: ${escapeHtml(quoteRef)}</span>
              </div>
              <div class="field-row"><span class="field-label">Underwriting Carrier:</span><span class="field-value" style="font-weight: 700; color: #0284c7;">${escapeHtml(insurer)}</span></div>
              ${carrierPolicyNo ? `<div class="field-row"><span class="field-label">Carrier Policy No (Legal):</span><span class="field-value font-mono font-bold" style="color: #0f172a;">${escapeHtml(carrierPolicyNo)}</span></div>` : ''}
              <div class="field-row"><span class="field-label">Brokerage File Ref:</span><span class="field-value font-mono">${escapeHtml(policyNo)}</span></div>
              <div class="field-row"><span class="field-label">Policy Line / Class:</span><span class="field-value">${escapeHtml(policyType)}</span></div>
              <div class="field-row"><span class="field-label">Plan Tier:</span><span class="field-value">${escapeHtml(planName || "Standard Comprehensive")}</span></div>
              <div class="field-row"><span class="field-label">Period of Insurance:</span><span class="field-value" style="font-weight: 700;">${fmtDate(effectiveDate)} to ${fmtDate(expiryDate)}</span></div>
              <div class="field-row"><span class="field-label">Policy Inception Type:</span><span class="field-value">${escapeHtml(newRenew)}</span></div>
              <div class="field-row"><span class="field-label">Cover Note / Endorsement:</span><span class="field-value font-mono">${escapeHtml([coverNoteNo !== '—' ? `CN: ${coverNoteNo}` : null, endorsementNo !== '—' ? `End: ${endorsementNo}` : null].filter(Boolean).join(" · ") || "Direct Policy Schedule")}</span></div>
              <div class="field-row"><span class="field-label">Servicing Broker:</span><span class="field-value">${escapeHtml(policyHandler)}</span></div>
            </div>
          </div>

          <!-- LINE SPECIFIC RISK SCHEDULE (PAGE 1) -->
          ${commercialScheduleHtml}

          <!-- PAGE 1 CONTINUATION NAV BANNER -->
          <div class="page-footer-nav" style="margin-top: 14px; padding: 9px 14px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; display: flex; justify-content: space-between; align-items: center; font-size: 10px; color: #475569;">
            <span><strong>OFFICIAL MASTER POLICY SCHEDULE</strong> &middot; Page 1 of 2</span>
            <span style="font-weight: 600; color: #0284c7;">Schedule Continued on Page 2 (Syndicate Allocation, Premium Accounts &amp; Authorized Signatures) &rarr;</span>
          </div>
        </div>

        <!-- DELIBERATE PAGE BREAK -->
        <div class="page-break"></div>

        <!-- PAGE 2: SYNDICATE, PREMIUM ACCOUNT & AUTHORIZED EXECUTION -->
        <div class="doc-page doc-page-2">
          <!-- PAGE 2 CONTINUATION RUNNING HEADER -->
          <div class="page-2-header" style="display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #0f172a; padding-bottom: 8px; margin-bottom: 14px; margin-top: 4px;">
            <div>
              <div style="font-size: 13.5px; font-weight: 800; color: #0f172a; letter-spacing: -0.2px;">${escapeHtml(agencyName)} &mdash; Master Policy Schedule (Continuation)</div>
              <div style="font-size: 9.5px; color: #64748b; margin-top: 2px;">
                Policy Ref: <strong style="font-family: monospace; color: #0f172a;">${escapeHtml(policyNo)}</strong>
                ${carrierPolicyNo ? ` &middot; Carrier Ref: <strong style="font-family: monospace; color: #0284c7;">${escapeHtml(carrierPolicyNo)}</strong>` : ''}
                &middot; Insured: <strong>${escapeHtml(clientName)}</strong>
                &middot; Lead Underwriter: <strong style="color: #0284c7;">${escapeHtml(insurer)}</strong>
              </div>
            </div>
            <div style="text-align: right;">
              <span class="pill pill-blue" style="font-size: 9.5px; font-weight: 700; padding: 2.5px 8px;">Schedule Continuation &middot; Page 2 of 2</span>
              <div style="font-size: 8.5px; color: #64748b; margin-top: 2px;">Issued: ${fmtDate(new Date())}</div>
            </div>
          </div>

          <!-- CO-INSURANCE SYNDICATE PANEL (IF CONFIGURED) -->
          ${coinsuranceScheduleHtml}

          <!-- FINANCIAL & PREMIUM BREAKDOWN SCHEDULE -->
          <div class="section-title">
            <span>Premium Account &amp; Statutory Tax Breakdown</span>
            <span style="font-size: 9.5px; color: #64748b; font-weight: 600;">Currency: ${escapeHtml(currency)}</span>
          </div>

          <div class="card" style="margin-bottom: 12px; background: #ffffff;">
            <table class="financial-table">
              <tbody>
                <tr>
                  <td style="color: #475569; font-weight: 500;">Gross Underwritten Basic Premium</td>
                  <td style="text-align: right; font-weight: 600; color: #0f172a;">${fmtMoney(grossPremium, currency, currencySymbol)}</td>
                </tr>
                ${ncdAmount > 0 ? `
                  <tr>
                    <td style="color: #15803d; font-weight: 500;">Less: No Claim Discount (${escapeHtml(ncdPercent ? `${ncdPercent}%` : 'NCD')})</td>
                    <td style="text-align: right; font-weight: 600; color: #15803d;">- ${fmtMoney(ncdAmount, currency, currencySymbol)}</td>
                  </tr>
                ` : ''}
                <tr>
                  <td style="color: #475569; font-weight: 500;">Net Underwriting Premium</td>
                  <td style="text-align: right; font-weight: 600; color: #0f172a;">${fmtMoney(netPremium, currency, currencySymbol)}</td>
                </tr>
                <tr>
                  <td style="color: #475569; font-weight: 500;">Statutory Tax (${escapeHtml(taxLabel)} @ ${Math.round(taxRate * 100)}%)</td>
                  <td style="text-align: right; font-weight: 600; color: #0f172a;">${taxAmount > 0 ? fmtMoney(taxAmount, currency, currencySymbol) : 'Inclusive / Nil'}</td>
                </tr>
                ${stampDuty > 0 ? `
                  <tr>
                    <td style="color: #475569; font-weight: 500;">Stamp Duty &amp; Statutory Levies</td>
                    <td style="text-align: right; font-weight: 600; color: #0f172a;">${fmtMoney(stampDuty, currency, currencySymbol)}</td>
                  </tr>
                ` : ''}
                <tr class="total-row">
                  <td>TOTAL ANNUAL WRITTEN PREMIUM (TOTAL AMOUNT PAYABLE)</td>
                  <td style="text-align: right;">${fmtMoney(totalDue, currency, currencySymbol)}</td>
                </tr>
              </tbody>
            </table>
            <div style="display: flex; justify-content: space-between; font-size: 10px; color: #64748b; padding-top: 2px;">
              <span>Payment Settlement Terms: <strong>Annual Advance / Direct Carrier Remittance</strong></span>
              <span>Payment Status: <strong style="color: #15803d;">Recorded &amp; Confirmed</strong></span>
            </div>
          </div>

          <!-- TRANSACTION AUDIT TRAIL (IF ANY) -->
          ${txRows ? `
            <div class="section-title">
              <span>Endorsement &amp; Transaction Audit Trail</span>
              <span style="font-size: 9.5px; color: #64748b;">${transactions.length} Transaction(s)</span>
            </div>
            <table class="data-table">
              <thead>
                <tr>
                  <th>Transaction Date</th>
                  <th>Type</th>
                  <th>Description &amp; Reference</th>
                  <th>Amount</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                ${txRows}
              </tbody>
            </table>
          ` : ''}

          <!-- BROKER VERIFICATION & SIGNATURES -->
          ${renderSignaturesAndSeal(agency, brokerName, clientName, "Policyholder Acceptance", {
            consentMode: agency.docConsentMode || agency.clientConsentMode || "blank",
            consentRef: agency.docConsentRef || "",
            clientSignature: agency.clientSignature || client.signature || "",
            docRef: policyNo,
          })}

          <!-- DIGITAL CERTIFICATE OF EXECUTION (SHA-256 AUDIT TRAIL) -->
          ${buildCertificateOfExecutionHtml({
            docType: "Master Policy Schedule",
            docRef: policyNo,
            agency,
            client,
            premium: totalDue || grossPremium,
            issuedDate: effectiveDate ? fmtDate(effectiveDate) : "",
            consentMode: agency.docConsentMode || agency.clientConsentMode || "blank",
            consentRef: agency.docConsentRef || "",
          })}

          <!-- DISCLAIMER & AUDIT VERIFICATION -->
          ${renderDocFooter(agency, `<strong>OFFICIAL POLICY REGISTER DOCUMENT</strong> &middot; Generated by ${escapeHtml(agencyName)} via PelSure Platform.<br />Security Verification Ref: <span style="font-family: monospace; font-weight: 600; color: #475569;">${escapeHtml(verificationCode)}</span> &middot; All insurance coverages remain subject to the standard terms, exceptions, and conditions of the carrier's master policy.`, "PelSure Universal Schedule · Page 2 of 2")}
        </div>
      </div>
    `;
  }

  return `
    <!-- HEADER -->
    <div class="doc-header">
      <div>
        <div class="agency-title">${escapeHtml(agencyName)}</div>
        <div class="agency-sub">
          <strong>${escapeHtml(brokerName)}</strong>
          ${licenseNo ? ` · License / ARN: <strong>${escapeHtml(licenseNo)}</strong>` : ''}
          <br />
          ${escapeHtml(agencyPhone)} · ${escapeHtml(agencyEmail)} · Regulated by ${escapeHtml(regulator)}
        </div>
      </div>
      <div style="display: flex; align-items: center; gap: 12px;">
        ${qrInfo?.svg ? `
          <div class="qr-badge-card">
            ${qrInfo.svg}
            <div>
              <div style="font-size: 8.5px; font-weight: 800; text-transform: uppercase; color: #0284c7; letter-spacing: 0.3px;">${escapeHtml(qrInfo.title)}</div>
              <div style="font-size: 8px; color: #64748b; line-height: 1.2; margin-top: 1px;">${escapeHtml(qrInfo.sub)}</div>
            </div>
          </div>
        ` : ''}
        <div class="doc-badge">
          <div class="doc-type-title">Policy Schedule</div>
          <div class="doc-ref">Policy No: ${escapeHtml(policyNo)}</div>
          ${carrierPolicyNo ? `<div class="doc-ref" style="font-size: 10.5px; color: #0284c7; margin-top: 2px; font-weight: 700;">Carrier No: ${escapeHtml(carrierPolicyNo)}</div>` : ''}
          <div class="agency-sub" style="margin-top: 4px;">
            Status: <span class="pill ${statusBadgeClass}">${escapeHtml(status)}</span>
            · Issued: <strong>${fmtDate(new Date())}</strong>
          </div>
        </div>
      </div>
    </div>

    <!-- CLIENT & POLICY UNDERWRITING PROFILE -->
    <div class="grid-2">
      <!-- CLIENT INFORMATION -->
      <div class="card">
        <div class="card-title">
          <span>Policyholder Profile</span>
          <span style="font-size: 9.5px; color: #64748b; font-weight: 600;">ID: ${escapeHtml(clientNumber)}</span>
        </div>
        <div class="field-row"><span class="field-label">Insured Name:</span><span class="field-value" style="font-weight: 700; color: #0f172a;">${escapeHtml(clientName)}</span></div>
        ${(businessName || isCommercialClient) ? `
          <div class="field-row"><span class="field-label">Company Reg / Tax ID:</span><span class="field-value">${escapeHtml(formattedTaxIds)}</span></div>
          <div class="field-row"><span class="field-label">Business Sector:</span><span class="field-value">${escapeHtml(formattedBusinessSector)}</span></div>
        ` : `
          <div class="field-row"><span class="field-label">Government ID:</span><span class="field-value">${escapeHtml(idNumber ? `${idType}: ${idNumber}` : "—")}</span></div>
          <div class="field-row"><span class="field-label">DOB / Demographics:</span><span class="field-value">${escapeHtml([clientDob ? `${clientDob}${clientAge ? ` (${clientAge}y)` : ''}` : null, clientGender, clientMarital].filter(Boolean).join(" · ") || "—")}</span></div>
          <div class="field-row"><span class="field-label">Occupation:</span><span class="field-value">${escapeHtml(clientOccupation || "—")}</span></div>
        `}
        <div class="field-row"><span class="field-label">Contact Phone:</span><span class="field-value">${escapeHtml([clientPhone, clientAltPhone].filter(Boolean).join(" / "))}</span></div>
        <div class="field-row"><span class="field-label">Contact Email:</span><span class="field-value">${escapeHtml(clientEmail)}</span></div>
        <div class="field-row"><span class="field-label">Permanent Address:</span><span class="field-value">${escapeHtml(clientAddress)}</span></div>
      </div>

      <!-- POLICY SCHEDULE OVERVIEW -->
      <div class="card">
        <div class="card-title">
          <span>Policy Schedule Overview</span>
          <span style="font-size: 9.5px; color: #64748b; font-weight: 600;">Ref: ${escapeHtml(quoteRef)}</span>
        </div>
        <div class="field-row"><span class="field-label">Underwriting Carrier:</span><span class="field-value" style="font-weight: 700; color: #0284c7;">${escapeHtml(insurer)}</span></div>
        ${carrierPolicyNo ? `<div class="field-row"><span class="field-label">Carrier Policy No (Legal):</span><span class="field-value font-mono font-bold" style="color: #0f172a;">${escapeHtml(carrierPolicyNo)}</span></div>` : ''}
        <div class="field-row"><span class="field-label">Brokerage File Ref:</span><span class="field-value font-mono">${escapeHtml(policyNo)}</span></div>
        <div class="field-row"><span class="field-label">Policy Line / Class:</span><span class="field-value">${escapeHtml(policyType)}</span></div>
        <div class="field-row"><span class="field-label">Plan Tier:</span><span class="field-value">${escapeHtml(planName || "Standard Comprehensive")}</span></div>
        <div class="field-row"><span class="field-label">Period of Insurance:</span><span class="field-value" style="font-weight: 700;">${fmtDate(effectiveDate)} to ${fmtDate(expiryDate)}</span></div>
        <div class="field-row"><span class="field-label">Policy Inception Type:</span><span class="field-value">${escapeHtml(newRenew)}</span></div>
        <div class="field-row"><span class="field-label">Cover Note / Endorsement:</span><span class="field-value font-mono">${escapeHtml([coverNoteNo !== '—' ? `CN: ${coverNoteNo}` : null, endorsementNo !== '—' ? `End: ${endorsementNo}` : null].filter(Boolean).join(" · ") || "Direct Policy Schedule")}</span></div>
        <div class="field-row"><span class="field-label">Servicing Broker:</span><span class="field-value">${escapeHtml(policyHandler)}</span></div>
      </div>
    </div>

    <!-- LINE SPECIFIC RISK SCHEDULE -->
    ${motorScheduleHtml}
    ${commercialScheduleHtml}
    ${coinsuranceScheduleHtml}
    ${dwellingScheduleHtml}
    ${healthScheduleHtml}

    <!-- FINANCIAL & PREMIUM BREAKDOWN SCHEDULE -->
    <div class="section-title">
      <span>Premium Account & Statutory Tax Breakdown</span>
      <span style="font-size: 9.5px; color: #64748b; font-weight: 600;">Currency: ${escapeHtml(currency)}</span>
    </div>

    <div class="card" style="margin-bottom: 12px; background: #ffffff;">
      <table class="financial-table">
        <tbody>
          <tr>
            <td style="color: #475569; font-weight: 500;">Gross Underwritten Basic Premium</td>
            <td style="text-align: right; font-weight: 600; color: #0f172a;">${fmtMoney(grossPremium, currency, currencySymbol)}</td>
          </tr>
          ${ncdAmount > 0 ? `
            <tr>
              <td style="color: #15803d; font-weight: 500;">Less: No Claim Discount (${escapeHtml(ncdPercent ? `${ncdPercent}%` : 'NCD')})</td>
              <td style="text-align: right; font-weight: 600; color: #15803d;">- ${fmtMoney(ncdAmount, currency, currencySymbol)}</td>
            </tr>
          ` : ''}
          <tr>
            <td style="color: #475569; font-weight: 500;">Net Underwriting Premium</td>
            <td style="text-align: right; font-weight: 600; color: #0f172a;">${fmtMoney(netPremium, currency, currencySymbol)}</td>
          </tr>
          <tr>
            <td style="color: #475569; font-weight: 500;">Statutory Tax (${escapeHtml(taxLabel)} @ ${Math.round(taxRate * 100)}%)</td>
            <td style="text-align: right; font-weight: 600; color: #0f172a;">${taxAmount > 0 ? fmtMoney(taxAmount, currency, currencySymbol) : 'Inclusive / Nil'}</td>
          </tr>
          ${stampDuty > 0 ? `
            <tr>
              <td style="color: #475569; font-weight: 500;">Stamp Duty & Statutory Levies</td>
              <td style="text-align: right; font-weight: 600; color: #0f172a;">${fmtMoney(stampDuty, currency, currencySymbol)}</td>
            </tr>
          ` : ''}
          <tr class="total-row">
            <td>TOTAL ANNUAL WRITTEN PREMIUM (TOTAL AMOUNT PAYABLE)</td>
            <td style="text-align: right;">${fmtMoney(totalDue, currency, currencySymbol)}</td>
          </tr>
        </tbody>
      </table>
      <div style="display: flex; justify-content: space-between; font-size: 10px; color: #64748b; padding-top: 2px;">
        <span>Payment Settlement Terms: <strong>Annual Advance / Direct Carrier Remittance</strong></span>
        <span>Payment Status: <strong style="color: #15803d;">Recorded & Confirmed</strong></span>
      </div>
    </div>

    <!-- TRANSACTION AUDIT TRAIL (IF ANY) -->
    ${txRows ? `
      <div class="section-title">
        <span>Endorsement & Transaction Audit Trail</span>
        <span style="font-size: 9.5px; color: #64748b;">${transactions.length} Transaction(s)</span>
      </div>
      <table class="data-table">
        <thead>
          <tr>
            <th>Transaction Date</th>
            <th>Type</th>
            <th>Description & Reference</th>
            <th>Amount</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          ${txRows}
        </tbody>
      </table>
    ` : ''}

    <!-- BROKER VERIFICATION & SIGNATURES -->
    ${renderSignaturesAndSeal(agency, brokerName, clientName, "Policyholder Acceptance", {
      consentMode: agency.docConsentMode || agency.clientConsentMode || "blank",
      consentRef: agency.docConsentRef || "",
      clientSignature: agency.clientSignature || client.signature || "",
      docRef: policyNo,
    })}

    <!-- DIGITAL CERTIFICATE OF EXECUTION (SHA-256 AUDIT TRAIL) -->
    ${buildCertificateOfExecutionHtml({
      docType: "Master Policy Schedule",
      docRef: policyNo,
      agency,
      client,
      premium: totalDue || grossPremium,
      issuedDate: effectiveDate ? fmtDate(effectiveDate) : "",
      consentMode: agency.docConsentMode || agency.clientConsentMode || "blank",
      consentRef: agency.docConsentRef || "",
    })}

    <!-- DISCLAIMER & AUDIT VERIFICATION -->
    ${renderDocFooter(agency, `<strong>OFFICIAL POLICY REGISTER DOCUMENT</strong> · Generated by ${escapeHtml(agencyName)} via PelSure Platform.<br />Security Verification Ref: <span style="font-family: monospace; font-weight: 600; color: #475569;">${escapeHtml(verificationCode)}</span> · All insurance coverages remain subject to the standard terms, exceptions, and conditions of the carrier's master policy.`, "PelSure Universal Schedule · Page 1 of 1")}
  `;
}

export function resolveReceiptNo(tx, agency = {}) {
  if (tx.receiptNo && typeof tx.receiptNo === "string" && !/^[0-9a-f]{8}-[0-9a-f]{4}/i.test(tx.receiptNo)) {
    return tx.receiptNo;
  }
  if (tx.receiptNumber && typeof tx.receiptNumber === "string" && !/^[0-9a-f]{8}-[0-9a-f]{4}/i.test(tx.receiptNumber)) {
    return tx.receiptNumber;
  }
  if (tx.transactionNumber && typeof tx.transactionNumber === "string" && !/^[0-9a-f]{8}-[0-9a-f]{4}/i.test(tx.transactionNumber)) {
    return tx.transactionNumber;
  }

  const series = agency?.documentNumbering?.receipt || {
    prefix: "RCT",
    startingNumber: 1,
    paddingLength: 4,
    includeYear: true,
    includeRegionCode: true,
  };
  const regionCode = String(agency?.regionCode || agency?.regionPreset?.code || agency?.countryCode || "MY").toUpperCase();
  const year = new Date(tx.transactionDate || tx.createdAt || Date.now()).getFullYear();

  let num = 1;
  if (typeof tx.rowNum === "number" && tx.rowNum > 0) {
    num = tx.rowNum;
  } else if (typeof tx.id === "string") {
    const digits = tx.id.replace(/\D/g, "");
    if (digits.length > 0) {
      num = parseInt(digits.slice(-4), 10) || 1;
    }
  }

  const pad = String(num).padStart(series.paddingLength || 4, "0");
  const parts = [];
  if (series.prefix) parts.push(series.prefix);
  if (series.includeRegionCode && regionCode) parts.push(regionCode);
  if (series.includeYear) parts.push(String(year));
  parts.push(pad);
  if (series.suffix) parts.push(series.suffix);
  return parts.join("-");
}

/**
 * Generates Transaction Payment Receipt Voucher HTML
 */
export function generateTransactionReceiptHtml(transaction = {}, client = {}, agency = {}) {
  const receiptNo = resolveReceiptNo(transaction, agency);
  const ctx = resolveAgencyContext(agency, transaction);
  const agencyName = ctx.agencyName;
  const brokerName = ctx.brokerName;
  const agencyPhone = ctx.agencyPhone;
  const currency = ctx.currency;
  const currencySymbol = ctx.currencySymbol;

  const clientName = client.displayName || client.name || client.fullName || client.full_name || transaction.clientName || transaction.client_name || "Client Name";
  const rawAmount =
    transaction.totalPayable ??
    transaction.amount ??
    transaction.totalAmount ??
    transaction.grossPremium ??
    transaction.gross_premium ??
    transaction.premium ??
    transaction.netPremium ??
    transaction.net_premium ??
    transaction.premiumAmount ??
    transaction.premium_amount ??
    0;
  const amount = Number(rawAmount);

  const txType = transaction.txType || transaction.tx_type || transaction.transactionType || transaction.type || "Policy Transaction";
  const policyRef = transaction.policyNo || transaction.policy_no || transaction.policyNumber || transaction.policy_number || transaction.policyRef || "—";
  const carrierPolicyNo =
    transaction.carrierPolicyNo ||
    transaction.carrier_policy_no ||
    transaction.data?.carrierPolicyNo ||
    transaction.policy?.carrierPolicyNo ||
    "";
  const insurer = transaction.insurer || transaction.carrier || transaction.carrier_name || "—";
  const paymentMethod = transaction.paymentMethod || transaction.payment_method || "Direct Settlement";

  // Receipt QR Code
  const qrSettings = agency.certificateSettings?.qrSettings || agency.qrSettings || {};
  const websiteUrl = agency.website || agency.generalSettings?.website || agency.agencyWebsite;
  const qrInfo = resolveDocumentQr({
    phone: agencyPhone,
    policyNo: receiptNo,
    clientName,
    agencyName,
    docType: "Receipt",
    qrSettings,
    websiteUrl,
  });

  return `
    <div class="doc-header">
      <div>
        <div class="agency-title">${escapeHtml(agencyName)}</div>
        <div class="agency-sub">${escapeHtml(brokerName)} · ${escapeHtml(agencyPhone)}</div>
      </div>
      <div style="display: flex; align-items: center; gap: 12px;">
        ${qrInfo?.svg ? `
          <div class="qr-badge-card">
            ${qrInfo.svg}
            <div>
              <div style="font-size: 8.5px; font-weight: 800; text-transform: uppercase; color: #0284c7; letter-spacing: 0.3px;">Receipt Verification</div>
              <div style="font-size: 8px; color: #64748b; line-height: 1.2; margin-top: 1px;">Scan for payment<br/>acknowledgment</div>
            </div>
          </div>
        ` : ''}
        <div class="doc-badge">
          <div class="doc-type-title">Payment Receipt</div>
          <div class="doc-ref">Receipt: ${escapeHtml(receiptNo)}</div>
          <div class="agency-sub" style="margin-top: 2px;">Date: ${fmtDate(transaction.transactionDate || transaction.createdAt || new Date())}</div>
        </div>
      </div>
    </div>

    <div class="card" style="margin-bottom: 16px;">
      <div class="card-title">Receipt Information</div>
      <div class="field-row"><span class="field-label">Received From:</span><span class="field-value font-bold">${escapeHtml(clientName)}</span></div>
      <div class="field-row"><span class="field-label">Transaction Type:</span><span class="field-value">${escapeHtml(txType)}</span></div>
      <div class="field-row"><span class="field-label">Policy Reference:</span><span class="field-value font-mono font-bold">${escapeHtml(policyRef)}</span></div>
      ${carrierPolicyNo ? `<div class="field-row"><span class="field-label">Carrier Policy No:</span><span class="field-value font-mono font-bold" style="color: #0284c7;">${escapeHtml(carrierPolicyNo)}</span></div>` : ''}
      <div class="field-row"><span class="field-label">Insurer / Carrier:</span><span class="field-value">${escapeHtml(insurer)}</span></div>
      <div class="field-row"><span class="field-label">Payment Method:</span><span class="field-value">${escapeHtml(paymentMethod)}</span></div>
    </div>

    <div class="total-box">
      <div>
        <div class="total-box-label">Amount Received / Acknowledged</div>
        <div style="font-size: 11px; color: #64748b; margin-top: 2px;">Status: <span class="pill pill-green">${escapeHtml(transaction.status || "Completed")}</span></div>
      </div>
      <div class="total-box-amount">${fmtMoney(amount, currency, currencySymbol)}</div>
    </div>

    ${renderSignaturesAndSeal(agency, brokerName, clientName, "Payer Acknowledgment", {
      consentMode: agency.docConsentMode || agency.clientConsentMode || "blank",
      consentRef: agency.docConsentRef || "",
      clientSignature: agency.clientSignature || client.signature || "",
      docRef: receiptNo,
    })}

    ${buildCertificateOfExecutionHtml({
      docType: "Payment Receipt Voucher",
      docRef: receiptNo,
      agency,
      client,
      premium: amount,
      issuedDate: fmtDate(transaction.transactionDate || transaction.createdAt || new Date()),
      consentMode: agency.docConsentMode || agency.clientConsentMode || "blank",
      consentRef: agency.docConsentRef || "",
    })}

    ${renderDocFooter(agency, `Official payment receipt issued by ${escapeHtml(agencyName)} via PelSure.`)}
  `;
}

/**
 * Generates Claim Settlement Voucher HTML
 */
export function generateClaimVoucherHtml(claim = {}, client = {}, agency = {}) {
  const claimNo = claim.claimNumber || claim.claimNo || claim.id || "CLM-VOUCHER";
  const ctx = resolveAgencyContext(agency, claim);
  const agencyName = ctx.agencyName;
  const brokerName = ctx.brokerName;
  const agencyPhone = ctx.agencyPhone;
  const currency = ctx.currency;
  const currencySymbol = ctx.currencySymbol;

  const clientName = client.displayName || client.name || claim.clientName || "Client Name";
  const claimAmount = Number(claim.claimAmount ?? claim.amount ?? 0);
  const settledAmount = Number(claim.settledAmount ?? 0);
  const carrierPolicyNo =
    claim.carrierPolicyNo ||
    claim.carrier_policy_no ||
    claim.data?.carrierPolicyNo ||
    claim.policy?.carrierPolicyNo ||
    "";

  // 1. Parse JSON remarks for rich structured claims
  let parsedRemarks = {};
  if (typeof claim.remarks === "string" && claim.remarks.trim().startsWith("{")) {
    try {
      parsedRemarks = JSON.parse(claim.remarks);
    } catch {}
  }

  // 2. Claimant resolution (distinguish insured policyholder from third-party/beneficiary claimant)
  const claimantMatch = (claim.remarks || claim.description || "").match(/Claimant:\s*([^|]+)/i);
  const rawClaimant = (
    claim.claimant ||
    claim.claimantName ||
    parsedRemarks.workerName ||
    parsedRemarks.claimantName ||
    parsedRemarks.patientName ||
    parsedRemarks.lifeAssuredName ||
    (claimantMatch ? claimantMatch[1].trim() : "")
  ).trim();
  const hasDistinctClaimant = Boolean(rawClaimant && rawClaimant.toLowerCase() !== clientName.toLowerCase());

  // 3. Incident Category / Loss Type
  const lossCategory = claim.claimType || claim.policyType || claim.category || claim.lossType || "General Incident";

  // 4. Loss Date & Settlement Date
  const lossDateVal = claim.incidentDate || claim.lossDate || claim.dateOfLoss || claim.claimDate || claim.filedDate;
  const isSettled = String(claim.status || "").toLowerCase() === "settled" || String(claim.status || "").toLowerCase() === "closed";
  const settledDateVal = claim.settledDate || (isSettled ? (claim.updatedAt || new Date()) : null);

  // 5. Incident Location
  const lossLocation = claim.lossLocation || claim.location || parsedRemarks.premiseAddress || "";

  // 6. Clean Incident Description (removes internal audit tags like Reserve/Recovery so customer receives clean loss summary)
  let rawText = claim.description || claim.remarks || claim.lossDescription || claim.causeOfLoss || "";
  if (typeof rawText === "string" && rawText.trim().startsWith("{")) {
    try {
      const parsed = JSON.parse(rawText);
      rawText = parsed.description || parsed.remarks || parsed.lossDescription || parsed.causeOfLoss || parsed.summary || "";
    } catch {}
  }
  const cleanDesc = String(rawText || "")
    .split("|")
    .map((part) => part.trim())
    .filter((part) => {
      if (!part) return false;
      if (/^claimant\s*:/i.test(part)) return false;
      if (/^reserve(\s*amount)?\s*:/i.test(part)) return false;
      if (/^recovery(\/salvage)?\s*:/i.test(part)) return false;
      return true;
    })
    .join(" — ")
    .trim();

  // Claim QR
  const qrSettings = agency.certificateSettings?.qrSettings || agency.qrSettings || {};
  const websiteUrl = agency.website || agency.generalSettings?.website || agency.agencyWebsite;
  const qrInfo = resolveDocumentQr({
    phone: agencyPhone,
    policyNo: claimNo,
    clientName,
    agencyName,
    docType: "Claim Voucher",
    qrSettings,
    websiteUrl,
  });

  return `
    <div class="doc-header">
      <div>
        <div class="agency-title">${escapeHtml(agencyName)}</div>
        <div class="agency-sub">${escapeHtml(brokerName)}</div>
      </div>
      <div style="display: flex; align-items: center; gap: 12px;">
        ${qrInfo?.svg ? `
          <div class="qr-badge-card">
            ${qrInfo.svg}
            <div>
              <div style="font-size: 8.5px; font-weight: 800; text-transform: uppercase; color: #0284c7; letter-spacing: 0.3px;">Claims Desk QR</div>
              <div style="font-size: 8px; color: #64748b; line-height: 1.2; margin-top: 1px;">Scan for live<br/>claims assistance</div>
            </div>
          </div>
        ` : ''}
        <div class="doc-badge">
          <div class="doc-type-title">Claim Settlement Voucher</div>
          <div class="doc-ref">Claim No: ${escapeHtml(claimNo)}</div>
          <div class="agency-sub" style="margin-top: 2px;">Status: <span class="pill pill-blue">${escapeHtml(claim.status || "Submitted")}</span></div>
        </div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-title">Claimant & Policy Details</div>
        <div class="field-row"><span class="field-label">Policyholder / Insured:</span><span class="field-value font-bold">${escapeHtml(clientName)}</span></div>
        ${hasDistinctClaimant ? `<div class="field-row"><span class="field-label">Claimant / Injured:</span><span class="field-value font-bold" style="color: #0284c7;">${escapeHtml(rawClaimant)}</span></div>` : ''}
        ${parsedRemarks.workerIdNumber ? `<div class="field-row"><span class="field-label">Worker ID / WP:</span><span class="field-value font-mono">${escapeHtml(parsedRemarks.workerIdNumber)}</span></div>` : ''}
        ${parsedRemarks.workerDesignation ? `<div class="field-row"><span class="field-label">Worker Trade:</span><span class="field-value">${escapeHtml(parsedRemarks.workerDesignation)}</span></div>` : ''}
        <div class="field-row"><span class="field-label">Policy Number:</span><span class="field-value font-mono">${escapeHtml(claim.policyNumber || claim.policyNo || "—")}</span></div>
        ${carrierPolicyNo ? `<div class="field-row"><span class="field-label">Carrier Policy No:</span><span class="field-value font-mono font-bold" style="color: #0284c7;">${escapeHtml(carrierPolicyNo)}</span></div>` : ''}
        <div class="field-row"><span class="field-label">Underwriting Insurer:</span><span class="field-value">${escapeHtml(claim.insurer || claim.carrier || "—")}</span></div>
      </div>
      <div class="card">
        <div class="card-title">Claim Incident Schedule</div>
        <div class="field-row"><span class="field-label">Loss Category:</span><span class="field-value font-bold">${escapeHtml(lossCategory)}</span></div>
        <div class="field-row"><span class="field-label">Date of Incident / Loss:</span><span class="field-value">${fmtDate(lossDateVal)}</span></div>
        <div class="field-row"><span class="field-label">Settlement Date:</span><span class="field-value">${settledDateVal ? fmtDate(settledDateVal) : "—"}</span></div>
        ${lossLocation ? `<div class="field-row"><span class="field-label">Loss Location:</span><span class="field-value">${escapeHtml(lossLocation)}</span></div>` : ''}
        ${parsedRemarks.blAwbNo ? `<div class="field-row"><span class="field-label">B/L / AWB Ref:</span><span class="field-value font-mono">${escapeHtml(parsedRemarks.blAwbNo)}</span></div>` : ''}
        ${parsedRemarks.vesselFlightName ? `<div class="field-row"><span class="field-label">Vessel / Conveyance:</span><span class="field-value">${escapeHtml(parsedRemarks.vesselFlightName)}</span></div>` : ''}
        ${parsedRemarks.projectTitle ? `<div class="field-row"><span class="field-label">Project / Contract:</span><span class="field-value font-bold">${escapeHtml(parsedRemarks.projectTitle)}</span></div>` : ''}
        ${parsedRemarks.contractMachineRef ? `<div class="field-row"><span class="field-label">Machine Tag / Serial:</span><span class="field-value font-mono">${escapeHtml(parsedRemarks.contractMachineRef)}</span></div>` : ''}
        ${parsedRemarks.cyberIncidentType ? `<div class="field-row"><span class="field-label">Cyber Threat Category:</span><span class="field-value font-bold" style="color: #e11d48;">${escapeHtml(parsedRemarks.cyberIncidentType)}</span></div>` : ''}
        ${parsedRemarks.bondCallingPrincipal ? `<div class="field-row"><span class="field-label">Calling Principal:</span><span class="field-value font-bold" style="color: #e11d48;">${escapeHtml(parsedRemarks.bondCallingPrincipal)}</span></div>` : ''}
        ${parsedRemarks.bondProjectTitle ? `<div class="field-row"><span class="field-label">Guaranteed Project:</span><span class="field-value">${escapeHtml(parsedRemarks.bondProjectTitle)}</span></div>` : ''}
        ${parsedRemarks.debtorName ? `<div class="field-row"><span class="field-label">Defaulting Debtor:</span><span class="field-value font-bold" style="color: #e11d48;">${escapeHtml(parsedRemarks.debtorName)}</span></div>` : ''}
        ${parsedRemarks.debtorCountry ? `<div class="field-row"><span class="field-label">Debtor Country:</span><span class="field-value">${escapeHtml(parsedRemarks.debtorCountry)}</span></div>` : ''}
      </div>
    </div>

    ${cleanDesc ? `
      <div class="card" style="margin-top: 8px; border-left: 3px solid #0284c7; background: #f8fafc; padding: 10px 14px;">
        <div class="card-title" style="margin-bottom: 3px; font-size: 10px; text-transform: uppercase; letter-spacing: 0.5px; color: #64748b;">Incident & Loss Description</div>
        <div style="font-size: 11.5px; color: #1e293b; line-height: 1.45;">
          ${escapeHtml(cleanDesc)}
        </div>
      </div>
    ` : ''}

    <div class="grid-2" style="margin-top: 8px;">
      <div class="total-box">
        <div>
          <div class="total-box-label">Claim Amount Claimed</div>
        </div>
        <div style="font-size: 16px; font-weight: 700; color: #64748b;">${fmtMoney(claimAmount, currency, currencySymbol)}</div>
      </div>
      <div class="total-box" style="border-color: #22c55e;">
        <div>
          <div class="total-box-label">Settled Amount</div>
        </div>
        <div class="total-box-amount" style="color: #15803d;">${fmtMoney(settledAmount, currency, currencySymbol)}</div>
      </div>
    </div>

    ${renderSignaturesAndSeal(agency, brokerName, clientName, "Claimant Acknowledgment", {
      consentMode: agency.docConsentMode || agency.clientConsentMode || "blank",
      consentRef: agency.docConsentRef || "",
      clientSignature: agency.clientSignature || client.signature || "",
      docRef: claimNo,
    })}

    ${buildCertificateOfExecutionHtml({
      docType: "Claim Settlement Voucher",
      docRef: claimNo,
      agency,
      client,
      premium: settledAmount || claimAmount,
      issuedDate: fmtDate(claim.settledDate || new Date()),
      consentMode: agency.docConsentMode || agency.clientConsentMode || "blank",
      consentRef: agency.docConsentRef || "",
    })}

    ${renderDocFooter(agency, `Official claim settlement acknowledgment issued by ${escapeHtml(agencyName)} via PelSure.`)}
  `;
}

/**
 * Generates WhatsApp Proposal Text
 */
export function generateQuoteWhatsAppMessage(quote, client = {}, agency = {}) {
  const quoteRef = quote.quoteRef || quote.refNum || quote.id || "QUO-PROPOSAL";
  const ctx = resolveAgencyContext(agency, quote);
  const clientName = client.displayName || client.name || quote.clientName || "Valued Client";
  const policyType = quote.policyType || quote.lineType || "Insurance";
  const agencyName = ctx.agencyName;
  const agencyPhone = ctx.agencyPhone;
  const currency = ctx.currency;
  const currencySymbol = ctx.currencySymbol;

  let rawData = quote.quoteData || {};
  if (typeof rawData === "string") {
    try { rawData = JSON.parse(rawData); } catch { rawData = {}; }
  }
  if (!rawData || typeof rawData !== "object") rawData = {};

  // Dynamic Payment Plan & Frequency Parsing
  const rawPaymentPlan = quote.paymentPlan || rawData.paymentPlan || "";
  const rawPaymentFrequency = quote.paymentFrequency || rawData.paymentFrequency || "";
  const rawPaymentTerms = quote.paymentTerms || rawData.paymentTerms || "";

  let paymentPlan = String(rawPaymentPlan || "").toUpperCase();
  if (!paymentPlan || paymentPlan === "UNDEFINED" || paymentPlan === "NULL") {
    const s = String(rawPaymentFrequency || rawPaymentTerms || "").toUpperCase();
    if (s.includes("QUARTER") || s.includes("4-PAY") || s.includes("4 PAY")) paymentPlan = "QUARTERLY";
    else if (s.includes("SEMI") || s.includes("HALF") || s.includes("2-PAY") || s.includes("2 PAY")) paymentPlan = "SEMI_ANNUAL";
    else if (s.includes("10-PAY") || s.includes("10 MONTH")) paymentPlan = "MONTHLY_10";
    else if (s.includes("MONTH") || s.includes("12-PAY") || s.includes("12 MONTH")) paymentPlan = "MONTHLY_12";
    else paymentPlan = "LUMP_SUM";
  }

  const paymentTerms = rawPaymentTerms || (
    paymentPlan === "QUARTERLY" ? "Quarterly Financing (4-Pay)" :
    paymentPlan === "SEMI_ANNUAL" ? "Semi-Annual Split (2-Pay)" :
    paymentPlan === "MONTHLY_12" ? "Monthly Financing (12-Pay)" :
    paymentPlan === "MONTHLY_10" ? "Monthly Financing (10-Pay)" :
    rawPaymentFrequency || "Full Upfront (Annual)"
  );

  const planDivisor = paymentPlan === "QUARTERLY" ? 4 : paymentPlan === "SEMI_ANNUAL" ? 2 : paymentPlan === "MONTHLY_10" ? 10 : paymentPlan === "MONTHLY_12" ? 12 : 1;
  const planUnit = paymentPlan === "QUARTERLY" ? "qtr" : paymentPlan === "SEMI_ANNUAL" ? "half-yr" : paymentPlan === "LUMP_SUM" ? "yr" : "mo";

  const carriers = Array.isArray(rawData.results) && rawData.results.length > 0
    ? rawData.results
    : Array.isArray(rawData.carriers) && rawData.carriers.length > 0
      ? rawData.carriers
      : [{
          name: quote.insurer || rawData.selectedCarrier?.name || "Standard Carrier",
          annual: quote.premium || 12000,
        }];

  const carrierList = carriers.map((c, i) => {
    const name = c.carrierName || c.name || `Option ${i + 1}`;
    const base = Number(c.grossPremium || c.annual || c.premium || 0);
    const tax = Number(c.taxAmount || 0);
    const total = Number(c.totalPayable || (base + tax));
    const inst = Number(c.installmentAmount) > 0 ? Number(c.installmentAmount) : (planDivisor > 1 ? Math.round((total / planDivisor) * 100) / 100 : total);
    const scheduleStr = planDivisor > 1 ? ` · *${fmtMoney(inst, currency, currencySymbol)}/${planUnit} (${planDivisor}-Pay)*` : "";
    if (tax > 0) {
      return `🔹 *${name}*: ${fmtMoney(total, currency, currencySymbol)}/yr${scheduleStr} _(Base: ${fmtMoney(base, currency, currencySymbol)} + Tax: ${fmtMoney(tax, currency, currencySymbol)})_`;
    }
    return `🔹 *${name}*: ${fmtMoney(total, currency, currencySymbol)}/yr${scheduleStr}`;
  }).join("\n");

  return `📋 *INSURANCE QUOTE PROPOSAL*
👤 *Client:* ${clientName}
🛡️ *Policy Type:* ${policyType}
💳 *Payment Mode:* ${paymentTerms}
📄 *Ref:* ${quoteRef}

*Available Carrier Options:*
${carrierList}

📞 *Your Broker:* ${agencyName} (${agencyPhone})
_Reply directly to this message to select your plan and bind your policy._`;
}

/**
 * Pro-Rata Premium Calculator for Mid-Term Endorsements (MTA)
 */
export function calculateProRataPremium(
  annualDeltaAmount = 0,
  effectiveDateStr = "",
  expiryDateStr = "",
  endorsementDateStr = ""
) {
  const delta = Number(annualDeltaAmount) || 0;
  if (!delta || !effectiveDateStr || !expiryDateStr) {
    return {
      annualDelta: delta,
      totalDays: 365,
      remainingDays: 365,
      elapsedDays: 0,
      proRataFactor: 1,
      proRataAmount: delta,
    };
  }

  try {
    const start = new Date(effectiveDateStr).getTime();
    const end = new Date(expiryDateStr).getTime();
    const endorsement = endorsementDateStr ? new Date(endorsementDateStr).getTime() : Date.now();

    const totalDays = Math.max(1, Math.round((end - start) / (1000 * 60 * 60 * 24)));
    const remainingDays = Math.max(0, Math.min(totalDays, Math.round((end - endorsement) / (1000 * 60 * 60 * 24))));
    const elapsedDays = Math.max(0, totalDays - remainingDays);
    const proRataFactor = remainingDays / totalDays;
    const proRataAmount = Math.round(delta * proRataFactor * 100) / 100;

    return {
      annualDelta: delta,
      totalDays,
      remainingDays,
      elapsedDays,
      proRataFactor: Math.round(proRataFactor * 10000) / 10000,
      proRataAmount,
    };
  } catch (err) {
    console.warn("[calculateProRataPremium] calculation fallback", err);
    return {
      annualDelta: delta,
      totalDays: 365,
      remainingDays: 365,
      elapsedDays: 0,
      proRataFactor: 1,
      proRataAmount: delta,
    };
  }
}

/**
 * Generates WhatsApp Renewal Notice Message
 */
export function generateRenewalNoticeWhatsAppMessage(policy = {}, client = {}, agency = {}) {
  const policyNo = policy.policyNumber || policy.policyNo || policy.id || "POL-SCHEDULE";
  const clientName = client.displayName || client.name || policy.clientName || "Valued Policyholder";
  const policyType = policy.policyType || "Insurance Policy";
  const insurer = policy.insurer || policy.carrier || "Carrier";
  const expiryDate = fmtDate(policy.expiryDate || policy.endDate);
  const premium = fmtMoney(policy.premium || policy.annualPremium || 0, agency.currency, agency.currencySymbol);
  const agencyName = agency.agencyName || agency.generalSettings?.agencyName || "PelSure Agency";
  const agencyPhone = agency.phone || agency.generalSettings?.phone || "+91 99144 03242";

  // Calculate days remaining
  let daysNotice = "";
  if (policy.expiryDate) {
    const diff = Math.round((new Date(policy.expiryDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
    if (diff > 0) {
      daysNotice = `⚠️ *Notice:* Your policy is due for renewal in *${diff} day${diff === 1 ? '' : 's'}* (${expiryDate}).`;
    } else if (diff === 0) {
      daysNotice = `🚨 *URGENT:* Your policy expires *TODAY* (${expiryDate}).`;
    } else {
      daysNotice = `🚨 *ATTENTION:* Your policy expired *${Math.abs(diff)} days ago* on ${expiryDate}.`;
    }
  }

  return `🔔 *POLICY RENEWAL REMINDER*
Dear ${clientName},

${daysNotice}

🛡️ *Policy:* ${policyType} (${insurer})
📄 *Policy No:* ${policyNo}
💰 *Estimated Renewal Premium:* ${premium}

To ensure seamless, uninterrupted coverage with your accumulated No-Claim Discount (NCD), please confirm your renewal.

📞 *Your Dedicated Broker:* ${agencyName} (${agencyPhone})
_Reply "RENEW" to this message to confirm in 1 tap._`;
}

/**
 * Safely cleans user-facing notes and descriptions for official schedules and documents.
 * Strips out technical migration dumps (e.g. "--- Original Source Values:", "════ Legacy Custom Attributes ════",
 * raw bullet metadata like "• policy_mode: R") while preserving the human business note (e.g. "HC ADJ").
 */
export function cleanDocumentDescription(rawText, rawExtra, fallback = "Mid-term policy alteration and schedule endorsement.") {
  let clean = String(rawText || "").trim();

  // 1. Cut off raw migration dump sections and technical delimiters
  if (clean.includes("---")) {
    clean = clean.split(/\n?\s*---\s*\n?/)[0].trim();
  }
  if (clean.includes("════")) {
    clean = clean.split(/═+/)[0].trim();
  }
  if (/original source values:/i.test(clean)) {
    clean = clean.split(/original source values:/i)[0].trim();
  }

  // 2. Strip out remaining bullet key-values like • policy_mode: R or • endorsement_no: 1
  clean = clean.replace(/•\s*[a-z0-9_/\s-]+:\s*[^\n\r•]*/gi, "").trim();

  // 3. Strip out technical metadata prefixes
  clean = clean.replace(/(?:Source System|Import Session ID|Legacy Attributes|Source Record ID):[^\n\r]*/gi, "").trim();

  // 4. If clean is empty or was only the migration header, check rawExtra.Description or Detail Description or Remarks
  if (!clean && rawExtra && typeof rawExtra === "object") {
    clean = String(
      rawExtra.Description ||
      rawExtra.description ||
      rawExtra["Detail Description"] ||
      rawExtra["detail_description"] ||
      rawExtra.remarks ||
      ""
    ).trim();
  }

  // 5. Remove leading/trailing formatting noise and extra whitespace
  clean = clean.replace(/^[\s\r\n\-,.:;]+|[\s\r\n\-,.:;]+$/g, "").trim();

  // 6. Expand cryptic broker abbreviations into executive operative clauses
  const upper = clean.toUpperCase().replace(/[\.\s]+$/, "").trim();
  if (upper === "HC ADJ" || upper === "HC ADJUSTMENT" || upper === "HEADCOUNT ADJ") {
    clean = "Headcount Adjustment (HC ADJ) — Mid-term adjustment of covered workforce headcount.";
  } else if (/^HC ADJ\b/i.test(clean)) {
    clean = clean.replace(/^HC ADJ\s*[-—:]*\s*/i, "Headcount Adjustment (HC ADJ) — ");
  } else if (upper === "ADD/DEL" || upper === "ADD / DEL") {
    clean = "Workforce Addition & Deletion — Mid-term roster adjustment.";
  } else if (upper === "VEH CHG" || upper === "VEHICLE CHG") {
    clean = "Vehicle Replacement / Change of Insured Vehicle Particulars.";
  } else if (upper === "SI ADJ" || upper === "SUM INSURED ADJ") {
    clean = "Sum Insured Adjustment — Revision of policy limits & coverage.";
  }

  if (!clean || clean.length < 2) {
    return fallback;
  }

  return clean;
}

/**
 * Generates Official Endorsement / Policy Alteration Schedule HTML
 */
export function generateEndorsementCertificateHtml(endorsement = {}, policy = {}, client = {}, agency = {}) {
  const endorsementNo = endorsement.endorsementNo || endorsement.refNo || `END-${Date.now().toString(36).toUpperCase()}`;
  const policyNo = policy.policyNumber || policy.policyNo || endorsement.policyNo || "POL-SCHEDULE";
  const carrierPolicyNo = policy.carrierPolicyNo || policy.carrier_policy_no || policy.data?.carrierPolicyNo || endorsement.carrierPolicyNo || "";
  const agencyName = agency.agencyName || agency.generalSettings?.agencyName || "PelSure Insurance Agency";
  const brokerName = agency.brokerName || agency.generalSettings?.brokerName || "Authorized Insurance Broker";
  const agencyPhone = agency.phone || agency.generalSettings?.phone || "+91 99144 03242";
  const agencyEmail = agency.email || agency.generalSettings?.email || "support@pelsure.com";
  const currency = agency.currency || agency.regionPreset?.currency || "INR";
  const currencySymbol = agency.currencySymbol || agency.regionPreset?.currencySymbol || "₹";

  const clientName = client.displayName || client.name || policy.clientName || "Valued Policyholder";
  const insurer = policy.insurer || policy.carrier || endorsement.insurer || "Insurance Carrier";
  const policyType = policy.policyType || endorsement.policyType || "General Insurance";
  
  const endorseType = endorsement.endorsementType || endorsement.txType || "General Endorsement";
  const endorseDate = fmtDate(endorsement.effectiveDate || endorsement.transactionDate || new Date());
  
  const rawExtra = endorsement._rawExtra || policy?.data?._rawExtra || (typeof policy?.data === "object" ? policy.data : null);
  const fallback = policy.policyType
    ? `Mid-term policy variation and schedule endorsement (${policy.policyType}).`
    : "Mid-term policy alteration and schedule endorsement.";
  const description = cleanDocumentDescription(
    endorsement.description || endorsement.notes || policy.notes,
    rawExtra,
    fallback
  );
  
  const additionalPremium = Number(endorsement.additionalPremium || endorsement.amount || endorsement.grossPremium || 0);
  const taxAmount = Number(endorsement.taxAmount || 0);
  const totalAmount = Number(endorsement.totalAmount || (additionalPremium + taxAmount));

  const qrSettings = agency.certificateSettings?.qrSettings || agency.qrSettings || {};
  const websiteUrl = agency.website || agency.generalSettings?.website || agency.agencyWebsite;
  const qrInfo = resolveDocumentQr({
    phone: agencyPhone,
    policyNo: endorsementNo,
    clientName,
    agencyName,
    docType: "Endorsement",
    qrSettings,
    websiteUrl,
  });

  return `
    <div class="doc-header">
      <div class="header-broker-info">
        <div class="agency-title">${escapeHtml(agencyName)}</div>
        <div class="agency-sub">${escapeHtml(brokerName)} · ${escapeHtml(agencyPhone)} · ${escapeHtml(agencyEmail)}</div>
      </div>
      <div class="header-doc-info" style="display: flex; align-items: center; gap: 8px;">
        ${qrInfo?.svg ? `
          <div class="qr-badge-card">
            ${qrInfo.svg}
            <div>
              <div style="font-size: 8px; font-weight: 800; text-transform: uppercase; color: #7e22ce; letter-spacing: 0.3px;">Endorsement QR</div>
              <div style="font-size: 7.5px; color: #64748b; line-height: 1.15; margin-top: 1px;">Official Policy<br/>Alteration Note</div>
            </div>
          </div>
        ` : ''}
        <div class="doc-badge">
          <div class="doc-type-title" style="color: #7e22ce;">Policy Endorsement</div>
          <div class="doc-ref">Ref: ${escapeHtml(endorsementNo)}</div>
          <div class="agency-sub" style="margin-top: 2px;">Effective: <strong>${endorseDate}</strong></div>
        </div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-title">Policyholder Particulars</div>
        <div class="field-row"><span class="field-label">Insured Name:</span><span class="field-value font-bold">${escapeHtml(clientName)}</span></div>
        <div class="field-row"><span class="field-label">Master Policy No (Carrier):</span><span class="field-value font-mono font-bold" style="color: #0284c7;">${escapeHtml(carrierPolicyNo || policyNo)}</span></div>
        ${carrierPolicyNo ? `<div class="field-row"><span class="field-label">Brokerage File Ref:</span><span class="field-value font-mono">${escapeHtml(policyNo)}</span></div>` : ''}
        <div class="field-row"><span class="field-label">Underwriting Carrier:</span><span class="field-value">${escapeHtml(insurer)}</span></div>
        <div class="field-row"><span class="field-label">Policy Class:</span><span class="field-value">${escapeHtml(policyType)}</span></div>
      </div>

      <div class="card">
        <div class="card-title">Endorsement Particulars</div>
        <div class="field-row"><span class="field-label">Endorsement Category:</span><span class="field-value font-bold" style="color: #7e22ce;">${escapeHtml(endorseType)}</span></div>
        <div class="field-row"><span class="field-label">Effective Date of Change:</span><span class="field-value">${endorseDate}</span></div>
        <div class="field-row"><span class="field-label">Policy Expiration:</span><span class="field-value">${fmtDate(policy.expiryDate || policy.endDate)}</span></div>
        <div class="field-row"><span class="field-label">Status:</span><span class="field-value"><span class="pill pill-green">Endorsed & Attached</span></span></div>
      </div>
    </div>

    <div class="card" style="margin-bottom: 14px;">
      <div class="card-title">Operative Clause & Description of Variation</div>
      <p style="font-size: 11.5px; color: #0f172a; line-height: 1.55; margin-bottom: 4px;">
        ${escapeHtml(description)}
      </p>
      <p style="font-size: 10px; color: #64748b; line-height: 1.4;">
        Subject otherwise to all standard terms, conditions, exceptions, and warranties of the master policy contract.
      </p>
    </div>

    <div class="total-box" style="border-color: #7e22ce;">
      <div>
        <div class="total-box-label">${additionalPremium >= 0 ? "Pro-Rata Additional Premium Payable" : "Pro-Rata Return Premium Refund"}</div>
        <div style="font-size: 11px; color: #64748b; margin-top: 2px;">
          ${additionalPremium >= 0 ? `Net Addition: ${fmtMoney(additionalPremium, currency, currencySymbol)} + Tax: ${fmtMoney(taxAmount, currency, currencySymbol)}` : `Refund Amount: ${fmtMoney(Math.abs(additionalPremium), currency, currencySymbol)}`}
        </div>
      </div>
      <div class="total-box-amount" style="color: #7e22ce;">${fmtMoney(Math.abs(totalAmount), currency, currencySymbol)}</div>
    </div>

    <div class="footer-sign">
      <div class="sign-box">
        <div style="font-size: 10px; font-weight: 700; color: #7e22ce; text-transform: uppercase;">Broker Certification & Stamp</div>
        <div class="sign-line"></div>
        <div class="sign-label">${escapeHtml(brokerName)}</div>
        <div class="sign-sub">${escapeHtml(agencyName)} · Authorized Signatory</div>
      </div>

      <div class="sign-box">
        <div style="font-size: 10px; font-weight: 700; color: #7e22ce; text-transform: uppercase;">Insured Acknowledgment</div>
        <div class="sign-line"></div>
        <div class="sign-label">${escapeHtml(clientName)}</div>
        <div class="sign-sub">Date: ${fmtDate(new Date())}</div>
      </div>
    </div>

    <div class="disclaimer">
      Official Endorsement Certificate attached to and forming part of Master Policy ${escapeHtml(policyNo)}.
    </div>
  `;
}

/**
 * ─── MULTI-REGION CERTIFICATE OF INSURANCE (COI) & COVER NOTE GENERATORS ───
 */

/**
 * Strictly formats date as MM/DD/YYYY for US ACORD standards
 */
function fmtDateUs(date) {
  if (!date) return "";
  try {
    const d = new Date(date);
    if (isNaN(d.getTime())) return String(date).slice(0, 10);
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const yyyy = d.getFullYear();
    return `${mm}/${dd}/${yyyy}`;
  } catch {
    return String(date);
  }
}

/**
 * Converts Indian currency amounts to Lakhs & Crores in words
 */
function fmtIndianCurrencyWords(amount) {
  const n = Number(amount);
  if (!Number.isFinite(n) || n <= 0) return "As per Policy Terms & Conditions";
  
  const ones = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
  const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

  function numToWordsUnderThousand(num) {
    let str = "";
    if (num >= 100) {
      str += ones[Math.floor(num / 100)] + " Hundred ";
      num %= 100;
    }
    if (num >= 20) {
      str += tens[Math.floor(num / 10)] + " ";
      num %= 10;
    }
    if (num > 0) {
      str += ones[num] + " ";
    }
    return str.trim();
  }

  let crore = Math.floor(n / 10000000);
  let remainder = n % 10000000;
  let lakh = Math.floor(remainder / 100000);
  remainder %= 100000;
  let thousand = Math.floor(remainder / 1000);
  let hundreds = remainder % 1000;

  let words = [];
  if (crore > 0) words.push(numToWordsUnderThousand(crore) + " Crore");
  if (lakh > 0) words.push(numToWordsUnderThousand(lakh) + " Lakh");
  if (thousand > 0) words.push(numToWordsUnderThousand(thousand) + " Thousand");
  if (hundreds > 0) words.push(numToWordsUnderThousand(hundreds));

  return "Rupees " + words.join(" ") + " Only";
}

/**
 * Resolves a clean, non-cluttered statutory reference number for certificates
 */
export function resolveCertificateNumber(policy = {}, agency = {}, options = {}, fallbackPrefix = "") {
  if (options.certNo || options.certificateNumber) {
    return String(options.certNo || options.certificateNumber);
  }

  const regionCode = String(agency?.regionCode || agency?.regionPreset?.code || agency?.countryCode || "").toUpperCase();
  const defaultCertPrefix = getDefaultCertificatePrefix(regionCode, options.docType || "coi");
  const requestedPrefix = options.prefix || (
    options.certType === "ACORD_50" ? "AID" :
    options.certType === "ACORD_101" ? "REM" :
    options.certType === "ACORD_28" ? "ACD28" :
    options.certType === "UK_MOTOR" ? "CMI" :
    options.certType === "EL_COMPULSORY" ? "EL" :
    options.certType === "FORM_51" ? "F51" :
    options.certType === "BANK_HYPOTH" || options.certType === "BANK_HYPOTH_MOTOR" ? "HYP" :
    options.certType === "SG_WICA" ? "WICA" :
    options.certType === "RTA_MOTOR" ? "RTA" :
    options.certType === "COC_MOTOR" || options.certType === "COC_BANK" || options.certType === "COC_FINANCE" || options.certType === "CAR_LIAB" ? "COC" :
    options.certType === "TPPD_CROSS" ? "COC" :
    options.certType === "FLEET_AUTH" ? "CN" :
    options.certType === "MARINE_CARGO" || options.certType === "MARINE_LOG" || options.certType === "MARINE_TRANS" ? "CN" :
    fallbackPrefix
  );
  const series = agency?.documentNumbering?.certificate;
  const now = new Date();
  const year = String(now.getFullYear());
  const month = String(now.getMonth() + 1).padStart(2, '0');

  const polNumRaw = String(policy.policyNumber || policy.policyNo || policy.id || "1001").trim();
  const seqMatch = polNumRaw.match(/(\d+)(?!.*\d)/);
  const polSeq = seqMatch ? seqMatch[1] : "0001";

  if (series && (series.prefix || series.startingNumber)) {
    const tokens = [];
    let prefix = String(series.prefix || "").trim();
    if (!prefix || isDefaultCertificatePrefix(prefix) || requestedPrefix) {
      prefix = requestedPrefix || fallbackPrefix || defaultCertPrefix;
    }
    if (prefix) tokens.push(prefix);
    if (series.includeRegionCode && regionCode) tokens.push(regionCode);
    if (series.includeYear) tokens.push(year);
    if (series.includeMonth) tokens.push(month);
    const padLen = Math.max(2, Number(series.paddingLength || 4));
    tokens.push(polSeq.padStart(padLen, "0"));
    if (series.suffix) tokens.push(String(series.suffix).trim());
    return tokens.join("-");
  }

  const prefix = requestedPrefix || fallbackPrefix || defaultCertPrefix;
  const reg = regionCode || (
    prefix.startsWith("ACD") || prefix === "AID" || prefix === "REM" ? "US" :
    prefix === "CMI" || prefix === "EL" ? "UK" :
    prefix === "F51" || prefix === "HYP" ? "IN" :
    prefix === "WICA" ? "SG" :
    prefix === "RTA" ? "AE" :
    prefix === "CN" ? "MY" : "GL"
  );
  return `${prefix}-${reg}-${year}-${polSeq.padStart(4, "0")}`;
}

/**
 * Resolves standard vehicle and asset identifiers across policy schemas
 */
export function resolveVehicleData(policy = {}) {
  const qd = policy.quoteData || {};
  const fd = qd.formData || {};
  const v1 = fd.vehicle || {};
  const v2 = policy.vehicleInfo || policy.vehicle || {};
  const v3 = policy.riskDetails || policy.data || {};

  // Check policy.vehicles array or JSON string
  let vList = [];
  if (Array.isArray(policy.vehicles)) {
    vList = policy.vehicles;
  } else if (typeof policy.vehicles === "string") {
    try {
      const parsed = JSON.parse(policy.vehicles);
      if (Array.isArray(parsed)) vList = parsed;
    } catch {}
  }

  let pData = null;
  if (typeof policy.data === "string") {
    try { pData = JSON.parse(policy.data); } catch {}
  } else if (typeof policy.data === "object" && policy.data) {
    pData = policy.data;
  }

  // Also check policy.data (JSON string or object) for drivers.vehicles or vehicles
  if (!vList.length && pData) {
    if (Array.isArray(pData?.drivers?.vehicles)) vList = pData.drivers.vehicles;
    else if (Array.isArray(pData?.vehicles)) vList = pData.vehicles;
    else if (Array.isArray(pData?.assets?.vehicles)) vList = pData.assets.vehicles;
    else if (pData?.vehicle) vList = [pData.vehicle];
  }

  const v4 = vList[0] || {};
  const cov = pData?.coverage || pData?.dwellingCoverage || {};

  const year = String(v4.year || v1.year || v2.year || v3.year || policy.vehicleYear || policy.year || "2024").trim();
  const make = String(v4.make || v1.make || v2.make || v3.make || policy.vehicleMake || policy.make || "Toyota").trim();
  const model = String(v4.model || v4.make_model || v1.model || v2.model || v3.model || policy.vehicleModel || policy.model || "Sedan").trim();
  const vin = String(v4.vin || v4.chassisNo || v1.vin || v2.vin || v3.vin || policy.vin || policy.vinNumber || policy.chassisNo || "—").trim();
  const regNo = String(v4.vehicleRegNo || v4.plate_no || v4.regNo || v1.regNo || v1.licensePlate || v2.regNo || v2.plateNumber || policy.vehicleRegNo || policy.plateNumber || policy.licensePlate || "—").trim();
  const engineNo = String(v4.engineNo || v4.engine_no || v1.engineNo || v2.engineNo || v3.engineNo || policy.engineNo || "—").trim();
  const cubicCapacity = String(v4.cubicCapacity || v4.cc || v1.cubicCapacity || v2.cubicCapacity || "").trim();
  const marketValue = Number(v4.marketValue || v4.sumInsured || policy.sumInsured || policy.sum_insured || 0);
  const coverType = String(v4.coverType || cov.coverType || policy.coverType || "Comprehensive").trim();
  const use = String(v4.use || v4.primaryUse || "Private Car").trim();
  const ncd = String(v4.ncd || pData?.ncdPercent || policy.ncdPercent || "0%").trim();
  const excess = String(cov.ownDamageExcess || cov.deductible || cov.collisionDeductible || policy.deductible || "400").trim();
  const workshopType = String(cov.workshopType || pData?.workshopType || "Panel Workshop").trim();
  const hasSpecialPerils = Boolean(cov.specialPerils);
  const hasTowing = Boolean(cov.towing);
  const paCoverage = cov.personalAccident || "";

  return {
    year,
    make,
    model,
    vin,
    regNo,
    engineNo,
    cubicCapacity,
    marketValue,
    coverType,
    use,
    ncd,
    excess,
    workshopType,
    hasSpecialPerils,
    hasTowing,
    paCoverage,
  };
}


/**
 * Renders broker digital signature and uploaded agency seal in certificates
 */
function renderCertificateSignAndSeal({ agency = {}, brokerName = "Authorized Broker", defaultTitle = "Authorized Signatory", isAcord = false }) {
  const signature = agency.docDigitalSignature || agency.digitalSignature || "";
  const seal = agency.docAgencySeal || agency.agencySeal || "";
  const sealScale = agency.docSealScale ?? agency.sealScale ?? 75;
  const sealOpacity = (agency.docSealOpacity ?? agency.sealOpacity ?? 85) / 100;
  const signatoryName = agency.docSignatoryName || agency.signatoryName || brokerName || "Authorized Signatory";
  const signatoryTitle = agency.docSignatoryTitle || agency.signatoryTitle || defaultTitle;
  const agencyTitle = agency.docHeaderAgencyName || agency.agencyName || "Authorized Brokerage";

  if (isAcord) {
    return `
      <div style="position: relative; display: flex; align-items: flex-end; justify-content: space-between; min-height: 44px; padding-top: 4px;">
        <div style="font-size: 7.5px; font-weight: 700;">
          <span>AUTHORIZED REPRESENTATIVE:</span>
          <div style="font-size: 8.5px; font-weight: 800; color: #000; margin-top: 2px;">${escapeHtml(signatoryName)}</div>
          <div style="font-size: 7px; color: #444;">${escapeHtml(signatoryTitle)}</div>
        </div>
        <div style="position: relative; display: flex; align-items: center; justify-content: flex-end; min-width: 140px; height: 42px;">
          ${signature ? `
            <img src="${signature}" alt="Authorized Signature" style="max-height: 38px; max-width: 130px; object-fit: contain; position: relative; z-index: 2;" />
          ` : ''}
          ${seal ? `
            <img src="${seal}" alt="Seal" style="position: absolute; right: 0; top: -6px; max-height: 48px; max-width: 48px; width: ${sealScale * 0.55}px; height: ${sealScale * 0.55}px; opacity: ${sealOpacity}; object-fit: contain; pointer-events: none; z-index: 1;" />
          ` : ''}
        </div>
      </div>
    `;
  }

  return `
    <div class="footer-sign">
      <div class="sign-box" style="position: relative;">
        <div style="font-size: 9.5px; font-weight: 800; text-transform: uppercase; color: #0284c7; letter-spacing: 0.3px;">
          Signed on Behalf of ${escapeHtml(agencyTitle)}
        </div>
        <div style="position: relative; min-height: 48px; display: flex; align-items: center;">
          ${signature ? `
            <img src="${signature}" alt="Digital Signature" style="max-height: 44px; max-width: 170px; object-fit: contain; position: relative; z-index: 2;" />
          ` : `
            <div style="height: 30px;"></div>
          `}
        </div>
        <div class="sign-line" style="margin-top: 4px; border-bottom: 1.5px solid #0f172a;"></div>
        <div class="sign-label" style="font-weight: 800; color: #0f172a;">${escapeHtml(signatoryName)}</div>
        <div class="sign-sub" style="font-weight: 600; color: #475569;">${escapeHtml(signatoryTitle)}</div>
      </div>

      <div class="sign-box" style="display: flex; flex-direction: column; justify-content: center; align-items: center; text-align: center; position: relative;">
        <div style="font-size: 9px; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: 0.3px;">
          Official Brokerage Stamp &amp; Seal
        </div>
        <div style="margin-top: 4px; min-height: 52px; display: flex; align-items: center; justify-content: center;">
          ${seal ? `
            <img src="${seal}" alt="Corporate Seal" style="max-height: 58px; max-width: 58px; width: ${sealScale * 0.65}px; height: ${sealScale * 0.65}px; opacity: ${sealOpacity}; object-fit: contain;" />
          ` : `
            <div style="width: 50px; height: 50px; border-radius: 50%; border: 1.5px dashed #0284c7; display: flex; align-items: center; justify-content: center; font-size: 8px; font-weight: 800; color: #0284c7;">
              SEAL
            </div>
          `}
        </div>
        <div style="font-size: 7.5px; color: #94a3b8; margin-top: 2px;">Digitally Authenticated</div>
      </div>
    </div>
  `;
}

/**
 * 🇺🇸 US / NORTH AMERICA — ACORD 25 CERTIFICATE OF LIABILITY INSURANCE
 */
export function generateAcord25CertificateHtml(policy = {}, client = {}, agency = {}, options = {}) {
  const certNo = resolveCertificateNumber(policy, agency, options, "ACD");
  const agencyName = agency.agencyName || agency.generalSettings?.agencyName || "PelSure Insurance Agency";
  const brokerName = agency.brokerName || agency.generalSettings?.brokerName || "Authorized Insurance Broker";
  const agencyPhone = agency.phone || agency.generalSettings?.phone || "(555) 019-2831";
  const agencyEmail = agency.email || agency.generalSettings?.email || "commercial@pelsure.com";
  const agencyAddress = agency.address || agency.generalSettings?.address || "100 Wall Street, Suite 2400, New York, NY 10005";
  const licenseNo = agency.licenseNo || agency.profile?.licenseNo || "NY-DOI-992817";

  const clientName = client.displayName || client.name || client.fullName || client.businessName || policy.clientName || "Valued Policyholder LLC";
  const clientAddress = [client.addressLine1 || client.address, client.city, client.state, client.postalCode].filter(Boolean).join(", ") || "123 Commercial Parkway, Suite 100";
  const clientEin = client.ein || client.ssn || client.taxId || "XX-XXX1928";

  const insurer = policy.insurer || policy.carrier || "Travelers Property Casualty / Chubb";
  const naicNo = policy.naicNo || "20303";
  const policyNo = policy.policyNumber || policy.policyNo || policy.id || "GL-US-2026-001804";
  const carrierPolicyNo = policy.carrierPolicyNo || policy.carrier_policy_no || policy.data?.carrierPolicyNo || "";
  const effDate = fmtDateUs(policy.effectiveDate || policy.startDate || new Date());
  const expDate = fmtDateUs(policy.expiryDate || policy.endDate || new Date(Date.now() + 365 * 86400000));

  const certHolderName = options.certificateHolderName || options.certHolder || "TO WHOM IT MAY CONCERN / CERTIFICATE HOLDER";
  const certHolderAddress = options.certificateHolderAddress || "As per written agreement or lease covenant";
  const hasAddlInsured = options.includeAddlInsured ?? true;
  const hasSubrWvd = options.includeSubrogationWaived ?? true;

  const certSettings = agency.certificateSettings || options.certSettings || {};
  const qrSettings = options.qrSettings || certSettings.qrSettings || agency.certificateSettings?.qrSettings || agency.qrSettings || {};
  const websiteUrl = options.websiteUrl || agency.website || agency.generalSettings?.website || agency.agencyWebsite;

  const qrInfo = resolveDocumentQr({
    phone: agencyPhone,
    policyNo: certNo,
    clientName,
    agencyName,
    docType: "ACORD 25 Certificate of Insurance",
    qrSettings,
    websiteUrl,
  });

  return `
    <div style="font-family: Arial, Helvetica, sans-serif; font-size: 8.5px; color: #000000; line-height: 1.2;">
      <!-- Header -->
      <table style="width: 100%; border-collapse: collapse; margin-bottom: 4px; border: 1.5px solid #000;">
        <tr>
          <td style="width: 65%; padding: 4px 6px; vertical-align: top; border-right: 1.5px solid #000;">
            <div style="font-size: 13px; font-weight: 900; letter-spacing: -0.2px;">ACORD &reg; CERTIFICATE OF LIABILITY INSURANCE</div>
            <div style="font-size: 7px; color: #333; margin-top: 2px;">
              THIS CERTIFICATE IS ISSUED AS A MATTER OF INFORMATION ONLY AND CONFERS NO RIGHTS UPON THE CERTIFICATE HOLDER. THIS CERTIFICATE DOES NOT AFFIRMATIVELY OR NEGATIVELY AMEND, EXTEND OR ALTER THE COVERAGE AFFORDED BY THE POLICIES BELOW. THIS CERTIFICATE OF INSURANCE DOES NOT CONSTITUTE A CONTRACT BETWEEN THE ISSUING INSURER(S), AUTHORIZED REPRESENTATIVE OR PRODUCER, AND THE CERTIFICATE HOLDER.
            </div>
          </td>
          <td style="width: 35%; padding: 4px 6px; vertical-align: top; text-align: right;">
            <div style="font-size: 8px; font-weight: 700;">DATE (MM/DD/YYYY): <strong>${fmtDateUs(new Date())}</strong></div>
            <div style="margin-top: 4px; display: flex; justify-content: flex-end; align-items: center; gap: 8px;">
              ${qrInfo?.svg ? `<div style="transform: scale(0.85);">${qrInfo.svg}</div>` : ""}
              <div style="text-align: right; font-size: 7.5px;">
                <strong>CERTIFICATE ID:</strong><br/>
                <span style="font-family: monospace; font-size: 9px; font-weight: 800;">${escapeHtml(certNo)}</span>
              </div>
            </div>
          </td>
        </tr>
      </table>

      <!-- Producer & Insured Bento Table -->
      <table style="width: 100%; border-collapse: collapse; margin-bottom: 4px; border: 1.5px solid #000;">
        <tr>
          <td style="width: 50%; padding: 4px 6px; vertical-align: top; border-right: 1.5px solid #000; border-bottom: 1.5px solid #000;">
            <div style="font-size: 7.5px; font-weight: 800; text-transform: uppercase;">PRODUCER / BROKERAGE:</div>
            <div style="font-size: 9.5px; font-weight: 700;">${escapeHtml(agencyName)}</div>
            <div style="font-size: 8px; color: #222;">${escapeHtml(agencyAddress)}</div>
            <div style="font-size: 8px; margin-top: 2px;">
              <strong>CONTACT:</strong> ${escapeHtml(brokerName)} &nbsp;|&nbsp; <strong>PHONE:</strong> ${escapeHtml(agencyPhone)}<br/>
              <strong>E-MAIL:</strong> ${escapeHtml(agencyEmail)} &nbsp;|&nbsp; <strong>PRODUCER LIC #:</strong> ${escapeHtml(licenseNo)}
            </div>
          </td>
          <td style="width: 50%; padding: 4px 6px; vertical-align: top; border-bottom: 1.5px solid #000;">
            <div style="font-size: 7.5px; font-weight: 800; text-transform: uppercase;">INSURER(S) AFFORDING COVERAGE:</div>
            <table style="width: 100%; font-size: 8px; border-collapse: collapse; margin-top: 2px;">
              <tr><td style="width: 70%;"><strong>INSURER A:</strong> ${escapeHtml(insurer)}</td><td style="width: 30%; text-align: right;"><strong>NAIC #:</strong> ${escapeHtml(naicNo)}</td></tr>
              <tr><td><strong>INSURER B:</strong> Travelers Excess &amp; Surplus Lines Co.</td><td style="text-align: right;"><strong>NAIC #:</strong> 29459</td></tr>
              <tr><td><strong>INSURER C:</strong> National Fire Insurance Co. of Hartford</td><td style="text-align: right;"><strong>NAIC #:</strong> 20478</td></tr>
            </table>
          </td>
        </tr>
        <tr>
          <td style="padding: 4px 6px; vertical-align: top; border-right: 1.5px solid #000;">
            <div style="font-size: 7.5px; font-weight: 800; text-transform: uppercase;">INSURED:</div>
            <div style="font-size: 10px; font-weight: 800;">${escapeHtml(clientName)}</div>
            <div style="font-size: 8.5px;">${escapeHtml(clientAddress)}</div>
            <div style="font-size: 8px; margin-top: 2px;"><strong>FEIN / TAX ID:</strong> ${escapeHtml(clientEin)}</div>
          </td>
          <td style="padding: 4px 6px; vertical-align: top; background: #fafafa;">
            <div style="font-size: 7.5px; font-weight: 800; text-transform: uppercase; color: #444;">COVERAGES CERTIFICATION:</div>
            <div style="font-size: 7.5px; color: #333; line-height: 1.2;">
              THIS IS TO CERTIFY THAT THE POLICIES OF INSURANCE LISTED BELOW HAVE BEEN ISSUED TO THE INSURED NAMED ABOVE FOR THE POLICY PERIOD INDICATED. NOTWITHSTANDING ANY REQUIREMENT, TERM OR CONDITION OF ANY CONTRACT OR OTHER DOCUMENT WITH RESPECT TO WHICH THIS CERTIFICATE MAY BE ISSUED OR MAY PERTAIN, THE INSURANCE AFFORDED BY THE POLICIES DESCRIBED HEREIN IS SUBJECT TO ALL THE TERMS, EXCLUSIONS AND CONDITIONS OF SUCH POLICIES. LIMITS SHOWN MAY HAVE BEEN REDUCED BY PAID CLAIMS.
            </div>
          </td>
        </tr>
      </table>

      <!-- ACORD 25 Main Table -->
      <table style="width: 100%; border-collapse: collapse; margin-bottom: 4px; border: 1.5px solid #000; font-size: 8px;">
        <thead>
          <tr style="background: #e2e8f0; font-weight: 800; text-align: center; border-bottom: 1.5px solid #000;">
            <th style="border: 1px solid #000; width: 4%;">INSR<br/>LTR</th>
            <th style="border: 1px solid #000; width: 28%; text-align: left; padding: 2px 4px;">TYPE OF INSURANCE</th>
            <th style="border: 1px solid #000; width: 5%;">ADDL<br/>INSR</th>
            <th style="border: 1px solid #000; width: 5%;">SUBR<br/>WVD</th>
            <th style="border: 1px solid #000; width: 18%;">POLICY NUMBER</th>
            <th style="border: 1px solid #000; width: 10%;">POLICY EFF<br/>(MM/DD/YYYY)</th>
            <th style="border: 1px solid #000; width: 10%;">POLICY EXP<br/>(MM/DD/YYYY)</th>
            <th style="border: 1px solid #000; width: 20%; text-align: right; padding: 2px 4px;">LIMITS ($ USD)</th>
          </tr>
        </thead>
        <tbody>
          <!-- Row 1: Commercial General Liability -->
          <tr>
            <td style="border: 1px solid #000; text-align: center; font-weight: 800;">A</td>
            <td style="border: 1px solid #000; padding: 3px 4px;">
              <strong>COMMERCIAL GENERAL LIABILITY</strong><br/>
              &check; CLAIMS-MADE &nbsp; &check; OCCUR<br/>
              <span style="font-size: 7px; color: #444;">GEN'L AGGREGATE LIMIT APPLIES PER: POLICY &check; PROJECT</span>
            </td>
            <td style="border: 1px solid #000; text-align: center; font-weight: 800;">${hasAddlInsured ? "Y" : "N"}</td>
            <td style="border: 1px solid #000; text-align: center; font-weight: 800;">${hasSubrWvd ? "Y" : "N"}</td>
            <td style="border: 1px solid #000; text-align: center; font-family: monospace; font-weight: 700;">${escapeHtml(carrierPolicyNo || policyNo)}${carrierPolicyNo ? `<br/><span style="font-size: 6.5px; color: #555;">Ref: ${escapeHtml(policyNo)}</span>` : ''}</td>
            <td style="border: 1px solid #000; text-align: center;">${effDate}</td>
            <td style="border: 1px solid #000; text-align: center;">${expDate}</td>
            <td style="border: 1px solid #000; padding: 2px 4px; text-align: right; font-size: 7.5px;">
              EACH OCCURRENCE: <strong>$1,000,000</strong><br/>
              DAMAGE TO RENTED PREMISES: <strong>$300,000</strong><br/>
              MED EXP (Any one person): <strong>$10,000</strong><br/>
              PERSONAL &amp; ADV INJURY: <strong>$1,000,000</strong><br/>
              GENERAL AGGREGATE: <strong>$2,000,000</strong><br/>
              PRODUCTS - COMP/OP AGG: <strong>$2,000,000</strong>
            </td>
          </tr>

          <!-- Row 2: Automobile Liability -->
          <tr>
            <td style="border: 1px solid #000; text-align: center; font-weight: 800;">A</td>
            <td style="border: 1px solid #000; padding: 3px 4px;">
              <strong>AUTOMOBILE LIABILITY</strong><br/>
              &check; ANY AUTO &nbsp; &check; ALL OWNED AUTOS &nbsp; &check; HIRED AUTOS
            </td>
            <td style="border: 1px solid #000; text-align: center; font-weight: 800;">${hasAddlInsured ? "Y" : "N"}</td>
            <td style="border: 1px solid #000; text-align: center; font-weight: 800;">${hasSubrWvd ? "Y" : "N"}</td>
            <td style="border: 1px solid #000; text-align: center; font-family: monospace;">BA-${policyNo.slice(-6)}</td>
            <td style="border: 1px solid #000; text-align: center;">${effDate}</td>
            <td style="border: 1px solid #000; text-align: center;">${expDate}</td>
            <td style="border: 1px solid #000; padding: 2px 4px; text-align: right; font-size: 7.5px;">
              COMBINED SINGLE LIMIT<br/>(Ea accident): <strong>$1,000,000</strong>
            </td>
          </tr>

          <!-- Row 3: Umbrella / Excess Liability -->
          <tr>
            <td style="border: 1px solid #000; text-align: center; font-weight: 800;">B</td>
            <td style="border: 1px solid #000; padding: 3px 4px;">
              <strong>UMBRELLA / EXCESS LIABILITY</strong><br/>
              &check; OCCUR &nbsp; DEDUCTIBLE: $0 &nbsp; RETENTION: $10,000
            </td>
            <td style="border: 1px solid #000; text-align: center; font-weight: 800;">${hasAddlInsured ? "Y" : "N"}</td>
            <td style="border: 1px solid #000; text-align: center; font-weight: 800;">${hasSubrWvd ? "Y" : "N"}</td>
            <td style="border: 1px solid #000; text-align: center; font-family: monospace;">UMB-${policyNo.slice(-6)}</td>
            <td style="border: 1px solid #000; text-align: center;">${effDate}</td>
            <td style="border: 1px solid #000; text-align: center;">${expDate}</td>
            <td style="border: 1px solid #000; padding: 2px 4px; text-align: right; font-size: 7.5px;">
              EACH OCCURRENCE: <strong>$5,000,000</strong><br/>
              AGGREGATE: <strong>$5,000,000</strong>
            </td>
          </tr>

          <!-- Row 4: Workers Compensation -->
          <tr>
            <td style="border: 1px solid #000; text-align: center; font-weight: 800;">C</td>
            <td style="border: 1px solid #000; padding: 3px 4px;">
              <strong>WORKERS COMPENSATION AND EMPLOYERS' LIABILITY</strong><br/>
              &check; STATUTORY LIMITS &nbsp; PROPRIETOR/PARTNER INCL
            </td>
            <td style="border: 1px solid #000; text-align: center;">N/A</td>
            <td style="border: 1px solid #000; text-align: center; font-weight: 800;">${hasSubrWvd ? "Y" : "N"}</td>
            <td style="border: 1px solid #000; text-align: center; font-family: monospace;">WC-${policyNo.slice(-6)}</td>
            <td style="border: 1px solid #000; text-align: center;">${effDate}</td>
            <td style="border: 1px solid #000; text-align: center;">${expDate}</td>
            <td style="border: 1px solid #000; padding: 2px 4px; text-align: right; font-size: 7.5px;">
              E.L. EACH ACCIDENT: <strong>$1,000,000</strong><br/>
              E.L. DISEASE - EA EMPLOYEE: <strong>$1,000,000</strong><br/>
              E.L. DISEASE - POLICY LIMIT: <strong>$1,000,000</strong>
            </td>
          </tr>
        </tbody>
      </table>

      <!-- Description of Operations / Locations / Vehicles -->
      <table style="width: 100%; border-collapse: collapse; margin-bottom: 4px; border: 1.5px solid #000;">
        <tr>
          <td style="padding: 4px 6px;">
            <div style="font-size: 7.5px; font-weight: 800; text-transform: uppercase;">DESCRIPTION OF OPERATIONS / LOCATIONS / VEHICLES (ACORD 101, Additional Remarks Schedule, may be attached if more space is required):</div>
            <div style="font-size: 8px; line-height: 1.35; margin-top: 2px; color: #111;">
              ${escapeHtml(options.remarks || `RE: Commercial operations, logistics and trade premises of the Named Insured. Certificate Holder is included as Additional Insured on General Liability, Automobile Liability, and Excess Liability policies on a primary and non-contributory basis where required by written contract. Waiver of Subrogation applies in favor of Certificate Holder on all policies as permitted by law.`)}
            </div>
          </td>
        </tr>
      </table>

      <!-- Certificate Holder & Cancellation Bottom Footer -->
      <table style="width: 100%; border-collapse: collapse; border: 1.5px solid #000;">
        <tr>
          <td style="width: 55%; padding: 4px 6px; vertical-align: top; border-right: 1.5px solid #000;">
            <div style="font-size: 7.5px; font-weight: 800; text-transform: uppercase;">CERTIFICATE HOLDER:</div>
            <div style="font-size: 9.5px; font-weight: 800; margin-top: 2px;">${escapeHtml(certHolderName)}</div>
            <div style="font-size: 8px; color: #222;">${escapeHtml(certHolderAddress)}</div>
          </td>
          <td style="width: 45%; padding: 4px 6px; vertical-align: top;">
            <div style="font-size: 7.5px; font-weight: 800; text-transform: uppercase;">CANCELLATION:</div>
            <div style="font-size: 7px; color: #333; line-height: 1.25; margin-top: 2px;">
              SHOULD ANY OF THE ABOVE DESCRIBED POLICIES BE CANCELLED BEFORE THE EXPIRATION DATE THEREOF, NOTICE WILL BE DELIVERED IN ACCORDANCE WITH THE POLICY PROVISIONS (${options.noticeDays || agency.certificateSettings?.defaultNoticeDays || 30} DAYS ADVANCE WRITTEN NOTICE).
            </div>
            ${renderCertificateSignAndSeal({ agency, brokerName, defaultTitle: "Authorized Representative", isAcord: true })}
          </td>
        </tr>
      </table>

      <div style="font-size: 6.5px; color: #666; margin-top: 4px; display: flex; justify-content: space-between;">
        <span>ACORD 25 (2016/03) &copy; 1988-2016 ACORD CORPORATION. All rights reserved.</span>
        <span>The ACORD name and logo are registered marks of ACORD</span>
      </div>
    </div>
  `;
}

/**
 * 🇺🇸 US / NORTH AMERICA — ACORD 28 EVIDENCE OF COMMERCIAL PROPERTY INSURANCE
 */
export function generateAcord28PropertyCertificateHtml(policy = {}, client = {}, agency = {}, options = {}) {
  const certNo = resolveCertificateNumber(policy, agency, options, "ACD28");
  const agencyName = agency.agencyName || agency.generalSettings?.agencyName || "PelSure Insurance Agency";
  const brokerName = agency.brokerName || agency.generalSettings?.brokerName || "Authorized Insurance Broker";
  const agencyPhone = agency.phone || agency.generalSettings?.phone || "(555) 019-2831";
  const agencyEmail = agency.email || agency.generalSettings?.email || "commercial@pelsure.com";
  const agencyAddress = agency.address || agency.generalSettings?.address || "100 Wall Street, Suite 2400, New York, NY 10005";
  const licenseNo = agency.licenseNo || agency.profile?.licenseNo || "NY-DOI-992817";

  const clientName = client.displayName || client.name || client.fullName || client.businessName || policy.clientName || "Valued Policyholder LLC";
  const clientAddress = [client.addressLine1 || client.address, client.city, client.state, client.postalCode].filter(Boolean).join(", ") || "123 Commercial Parkway, Suite 100";
  const clientEin = client.ein || client.ssn || client.taxId || "XX-XXX1928";

  const insurer = policy.insurer || policy.carrier || "Travelers Property Casualty / Chubb";
  const naicNo = policy.naicNo || "20303";
  const policyNo = policy.policyNumber || policy.policyNo || policy.id || "CP-US-2026-001804";
  const carrierPolicyNo = policy.carrierPolicyNo || policy.carrier_policy_no || policy.data?.carrierPolicyNo || "";
  const effDate = fmtDateUs(policy.effectiveDate || policy.startDate || new Date());
  const expDate = fmtDateUs(policy.expiryDate || policy.endDate || new Date(Date.now() + 365 * 86400000));

  const certHolderName = options.certificateHolderName || options.certHolder || "MORTGAGEE / ADDITIONAL INTEREST";
  const certHolderAddress = options.certificateHolderAddress || "Commercial Lending Dept, USA";
  const holderRole = options.holderRole || "Mortgagee & Loss Payee";
  const loanNo = options.loanNumber || options.loanNo || policy.loanNumber || "LN-9824-771";

  const certSettings = agency.certificateSettings || options.certSettings || {};
  const qrSettings = options.qrSettings || certSettings.qrSettings || agency.certificateSettings?.qrSettings || agency.qrSettings || {};
  const websiteUrl = options.websiteUrl || agency.website || agency.generalSettings?.website || agency.agencyWebsite;

  const qrInfo = resolveDocumentQr({
    phone: agencyPhone,
    policyNo: certNo,
    clientName,
    agencyName,
    docType: "ACORD 28 Evidence of Property Insurance",
    qrSettings,
    websiteUrl,
  });

  // Coverage limits
  const sumInsured = Number(policy.sumInsured || policy.propertySumInsured || policy.buildingSumInsured || 2500000);
  const buildingLimit = Number(policy.buildingLimit || (sumInsured > 500000 ? sumInsured * 0.7 : sumInsured));
  const contentsLimit = Number(policy.contentsLimit || policy.personalPropertyLimit || (sumInsured > 500000 ? sumInsured * 0.3 : 250000));
  const bidiLimit = Number(policy.bidiLimit || policy.businessIncomeLimit || 500000);
  const deductible = Number(policy.deductible || policy.propertyDeductible || 2500);

  return `
    <div style="font-family: Arial, Helvetica, sans-serif; font-size: 8.5px; color: #000000; line-height: 1.2;">
      <!-- Header -->
      <table style="width: 100%; border-collapse: collapse; margin-bottom: 4px; border: 1.5px solid #000;">
        <tr>
          <td style="width: 65%; padding: 4px 6px; vertical-align: top; border-right: 1.5px solid #000;">
            <div style="font-size: 13px; font-weight: 900; letter-spacing: -0.2px;">ACORD &reg; EVIDENCE OF COMMERCIAL PROPERTY INSURANCE</div>
            <div style="font-size: 7px; color: #333; margin-top: 2px;">
              THIS EVIDENCE OF COMMERCIAL PROPERTY INSURANCE IS ISSUED AS A MATTER OF INFORMATION ONLY AND CONFERS NO RIGHTS UPON THE ADDITIONAL INTEREST NAMED BELOW. THIS EVIDENCE DOES NOT AFFIRMATIVELY OR NEGATIVELY AMEND, EXTEND OR ALTER THE COVERAGE AFFORDED BY THE POLICIES BELOW. THIS EVIDENCE OF INSURANCE DOES NOT CONSTITUTE A CONTRACT BETWEEN THE ISSUING INSURER(S), AUTHORIZED REPRESENTATIVE OR PRODUCER, AND THE ADDITIONAL INTEREST.
            </div>
          </td>
          <td style="width: 35%; padding: 4px 6px; vertical-align: top; text-align: right;">
            <div style="font-size: 8px; font-weight: 700;">DATE (MM/DD/YYYY): <strong>${fmtDateUs(new Date())}</strong></div>
            <div style="margin-top: 4px; display: flex; justify-content: flex-end; align-items: center; gap: 8px;">
              ${qrInfo?.svg ? `<div style="transform: scale(0.85);">${qrInfo.svg}</div>` : ""}
              <div style="text-align: right; font-size: 7.5px;">
                <strong>EVIDENCE ID:</strong><br/>
                <span style="font-family: monospace; font-size: 9px; font-weight: 800;">${escapeHtml(certNo)}</span>
              </div>
            </div>
          </td>
        </tr>
      </table>

      <!-- Producer & Company Table -->
      <table style="width: 100%; border-collapse: collapse; margin-bottom: 4px; border: 1.5px solid #000;">
        <tr>
          <td style="width: 50%; padding: 4px 6px; vertical-align: top; border-right: 1.5px solid #000; border-bottom: 1.5px solid #000;">
            <div style="font-size: 7.5px; font-weight: 800; text-transform: uppercase;">PRODUCER / BROKERAGE:</div>
            <div style="font-size: 9.5px; font-weight: 700;">${escapeHtml(agencyName)}</div>
            <div style="font-size: 8px; color: #222;">${escapeHtml(agencyAddress)}</div>
            <div style="font-size: 8px; margin-top: 2px;">
              <strong>CONTACT:</strong> ${escapeHtml(brokerName)} &nbsp;|&nbsp; <strong>PHONE:</strong> ${escapeHtml(agencyPhone)}<br/>
              <strong>E-MAIL:</strong> ${escapeHtml(agencyEmail)} &nbsp;|&nbsp; <strong>PRODUCER LIC #:</strong> ${escapeHtml(licenseNo)}
            </div>
          </td>
          <td style="width: 50%; padding: 4px 6px; vertical-align: top; border-bottom: 1.5px solid #000;">
            <div style="font-size: 7.5px; font-weight: 800; text-transform: uppercase;">COMPANY NAME AND ADDRESS:</div>
            <div style="font-size: 9.5px; font-weight: 700;">${escapeHtml(insurer)}</div>
            <div style="font-size: 8px; color: #222;">Commercial Property Underwriting Division</div>
            <div style="font-size: 8px; margin-top: 2px;">
              <strong>NAIC NUMBER:</strong> ${escapeHtml(naicNo)} &nbsp;|&nbsp; <strong>POLICY #:</strong> <span style="font-family: monospace; font-weight: 700;">${escapeHtml(carrierPolicyNo || policyNo)}</span>
            </div>
          </td>
        </tr>
        <tr>
          <td style="padding: 4px 6px; vertical-align: top; border-right: 1.5px solid #000;">
            <div style="font-size: 7.5px; font-weight: 800; text-transform: uppercase;">NAMED INSURED AND ADDRESS:</div>
            <div style="font-size: 10px; font-weight: 800;">${escapeHtml(clientName)}</div>
            <div style="font-size: 8.5px;">${escapeHtml(clientAddress)}</div>
            <div style="font-size: 8px; margin-top: 2px;"><strong>FEIN / TAX ID:</strong> ${escapeHtml(clientEin)}</div>
          </td>
          <td style="padding: 4px 6px; vertical-align: top;">
            <div style="font-size: 7.5px; font-weight: 800; text-transform: uppercase;">LOAN / CONTRACT REFERENCE:</div>
            <div style="font-size: 9px; font-weight: 700; margin-top: 2px;">LOAN #: ${escapeHtml(loanNo)}</div>
            <div style="font-size: 8px; margin-top: 3px;">
              <strong>EFFECTIVE DATE:</strong> ${effDate} &nbsp;|&nbsp; <strong>EXPIRATION DATE:</strong> ${expDate}
            </div>
            <div style="font-size: 7.5px; color: #555; margin-top: 3px;">
              CONTINUED UNTIL TERMINATED IF CHECKED: &check; NO &nbsp; (ANNUAL TERM)
            </div>
          </td>
        </tr>
      </table>

      <!-- Commercial Property Location & Coverage Schedule -->
      <table style="width: 100%; border-collapse: collapse; margin-bottom: 4px; border: 1.5px solid #000; font-size: 8px;">
        <thead>
          <tr style="background: #e2e8f0; font-weight: 800; text-align: left; border-bottom: 1.5px solid #000;">
            <th style="border: 1px solid #000; padding: 3px 6px; width: 45%;">LOCATION / DESCRIPTION OF PROPERTY</th>
            <th style="border: 1px solid #000; padding: 3px 6px; width: 35%;">COVERAGE / PERILS / FORMS</th>
            <th style="border: 1px solid #000; padding: 3px 6px; width: 20%; text-align: right;">AMOUNT OF INSURANCE</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td style="border: 1px solid #000; padding: 4px 6px; vertical-align: top;">
              <strong>PREMISES # 1 &nbsp;|&nbsp; BUILDING # 1</strong><br/>
              ${escapeHtml(clientAddress)}<br/>
              <div style="font-size: 7.5px; color: #444; margin-top: 3px;">
                Occupancy: Commercial Mercantile / Office / Light Logistics<br/>
                Construction: Fire Resistive / Masonry Non-Combustible
              </div>
            </td>
            <td style="border: 1px solid #000; padding: 4px 6px; vertical-align: top;">
              <strong>BUILDING (Structure)</strong><br/>
              Causes of Loss: Special (Including Theft, Wind &amp; Hail)<br/>
              Valuation: Replacement Cost (Agreed Value &check; YES)<br/>
              Coinsurance: Agreed Value (Waived) &nbsp;|&nbsp; Deductible: $${deductible.toLocaleString()}
            </td>
            <td style="border: 1px solid #000; padding: 4px 6px; text-align: right; vertical-align: top; font-weight: 800; font-size: 9px;">
              $${buildingLimit.toLocaleString()}
            </td>
          </tr>
          <tr>
            <td style="border: 1px solid #000; padding: 4px 6px; vertical-align: top;">
              <strong>BUSINESS PERSONAL PROPERTY (Contents)</strong><br/>
              Furniture, Fixtures, Machinery, Equipment &amp; Stock
            </td>
            <td style="border: 1px solid #000; padding: 4px 6px; vertical-align: top;">
              Causes of Loss: Special Form<br/>
              Valuation: Replacement Cost &nbsp;|&nbsp; Deductible: $${deductible.toLocaleString()}
            </td>
            <td style="border: 1px solid #000; padding: 4px 6px; text-align: right; vertical-align: top; font-weight: 800; font-size: 9px;">
              $${contentsLimit.toLocaleString()}
            </td>
          </tr>
          <tr>
            <td style="border: 1px solid #000; padding: 4px 6px; vertical-align: top;">
              <strong>BUSINESS INCOME WITH EXTRA EXPENSE</strong><br/>
              Actual Loss Sustained up to 12 Months
            </td>
            <td style="border: 1px solid #000; padding: 4px 6px; vertical-align: top;">
              Causes of Loss: Special Form (72 Hour Waiting Period)
            </td>
            <td style="border: 1px solid #000; padding: 4px 6px; text-align: right; vertical-align: top; font-weight: 800; font-size: 9px;">
              $${bidiLimit.toLocaleString()}
            </td>
          </tr>
        </tbody>
      </table>

      <!-- Remarks / Special Conditions -->
      <table style="width: 100%; border-collapse: collapse; margin-bottom: 4px; border: 1.5px solid #000;">
        <tr>
          <td style="padding: 4px 6px;">
            <div style="font-size: 7.5px; font-weight: 800; text-transform: uppercase;">REMARKS (Including Special Conditions / Endorsements):</div>
            <div style="font-size: 8px; line-height: 1.35; margin-top: 2px; color: #111;">
              ${escapeHtml(options.remarks || `Special Commercial Property Floater attached. Ordinance or Law Coverage A, B & C included. Equipment Breakdown Coverage endorsed up to full Building & Contents limits. The Additional Interest named below is recognized as ${holderRole} as their interest may appear under written mortgage or contract.`)}
            </div>
          </td>
        </tr>
      </table>

      <!-- Additional Interest & Cancellation -->
      <table style="width: 100%; border-collapse: collapse; border: 1.5px solid #000;">
        <tr>
          <td style="width: 55%; padding: 4px 6px; vertical-align: top; border-right: 1.5px solid #000;">
            <div style="font-size: 7.5px; font-weight: 800; text-transform: uppercase;">ADDITIONAL INTEREST / MORTGAGEE / LOSS PAYEE:</div>
            <div style="font-size: 7.5px; margin-top: 2px; color: #444;">
              INTEREST: &check; <strong>${escapeHtml(holderRole)}</strong> &nbsp; LOAN #: <strong>${escapeHtml(loanNo)}</strong>
            </div>
            <div style="font-size: 9.5px; font-weight: 800; margin-top: 2px;">${escapeHtml(certHolderName)}</div>
            <div style="font-size: 8px; color: #222;">${escapeHtml(certHolderAddress)}</div>
          </td>
          <td style="width: 45%; padding: 4px 6px; vertical-align: top;">
            <div style="font-size: 7.5px; font-weight: 800; text-transform: uppercase;">CANCELLATION:</div>
            <div style="font-size: 7px; color: #333; line-height: 1.25; margin-top: 2px;">
              SHOULD ANY OF THE ABOVE DESCRIBED POLICIES BE CANCELLED BEFORE THE EXPIRATION DATE THEREOF, THE ISSUING INSURER WILL ENDEAVOR TO DELIVER ${options.noticeDays || agency.certificateSettings?.defaultNoticeDays || 30} DAYS ADVANCE WRITTEN NOTICE TO THE ADDITIONAL INTEREST NAMED ABOVE.
            </div>
            ${renderCertificateSignAndSeal({ agency, brokerName, defaultTitle: "Authorized Representative", isAcord: true })}
          </td>
        </tr>
      </table>

      <div style="font-size: 6.5px; color: #666; margin-top: 4px; display: flex; justify-content: space-between;">
        <span>ACORD 28 (2016/03) &copy; 1993-2016 ACORD CORPORATION. All rights reserved.</span>
        <span>The ACORD name and logo are registered marks of ACORD</span>
      </div>
    </div>
  `;
}

/**
 * 🇺🇸 US / NORTH AMERICA — ACORD 50 (2016/04) AUTO INSURANCE IDENTIFICATION CARD (2-UP WALLET / GLOVEBOX)
 */
export function generateAcord50AutoIdCardHtml(policy = {}, client = {}, agency = {}, options = {}) {
  const certNo = resolveCertificateNumber(policy, agency, options, "AID");
  const agencyName = agency.agencyName || agency.generalSettings?.agencyName || "PelSure Insurance Agency";
  const agencyPhone = agency.phone || agency.generalSettings?.phone || "(555) 019-2831";
  const agencyAddress = agency.address || agency.generalSettings?.address || "100 Wall Street, Suite 2400, New York, NY 10005";

  const clientName = client.displayName || client.name || client.fullName || client.businessName || policy.clientName || "Valued Policyholder";
  const clientAddress = [client.addressLine1 || client.address, client.city, client.state, client.postalCode].filter(Boolean).join(", ") || "123 Main Street, Suite 100";

  const insurer = policy.carrier || policy.insurer || "GEICO General Insurance Company";
  const naicNo = policy.naicNo || "22063";
  const policyNo = policy.carrierPolicyNo || policy.carrier_policy_no || policy.data?.carrierPolicyNo || policy.policyNumber || policy.policyNo || "POL-US-2026-0001";
  const brokerRef = policy.policyNumber || policy.policyNo || "POL-US-2026-0001";
  const effDate = fmtDateUs(policy.effectiveDate || policy.startDate || new Date());
  const expDate = fmtDateUs(policy.expiryDate || policy.endDate || new Date(Date.now() + 365 * 86400000));

  const veh = resolveVehicleData(policy);
  const stateCode = String(agency.regionState || client.state || "NY").toUpperCase();

  const qrSettings = options.qrSettings || agency.certificateSettings?.qrSettings || {};
  const qrInfo = resolveDocumentQr({
    phone: agencyPhone,
    policyNo: certNo,
    clientName,
    agencyName,
    docType: "ACORD 50 Auto ID Card",
    qrSettings,
    websiteUrl: agency.website,
  });

  const renderSingleCard = (copyType, badgeColor) => `
    <div style="width: 360px; min-height: 236px; border: 1.5px solid #000; border-radius: 4px; padding: 8px 10px; font-family: Arial, Helvetica, sans-serif; font-size: 8px; color: #000; box-sizing: border-box; display: flex; flex-direction: column; justify-content: space-between; background: #ffffff; position: relative;">
      <div>
        <!-- Top Bar -->
        <div style="display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 1.5px solid #000; padding-bottom: 3px; margin-bottom: 4px;">
          <div>
            <div style="font-size: 8.5px; font-weight: 900; letter-spacing: -0.2px;">STATE OF ${stateCode} FINANCIAL RESPONSIBILITY</div>
            <div style="font-size: 7.5px; font-weight: 800; color: #333333;">MOTOR VEHICLE IDENTIFICATION CARD</div>
          </div>
          <div style="text-align: right;">
            <span style="display: inline-block; background: ${badgeColor}; color: #ffffff; font-size: 6.5px; font-weight: 900; padding: 1.5px 5px; border-radius: 2px; text-transform: uppercase;">${copyType}</span>
            <div style="font-size: 6.5px; font-family: monospace; font-weight: bold; margin-top: 1.5px; color: #475569;">${certNo}</div>
          </div>
        </div>

        <!-- Carrier & Policy Row -->
        <div style="display: flex; justify-content: space-between; margin-bottom: 3px; font-size: 7.5px;">
          <div>
            <strong>INSURER:</strong> ${escapeHtml(insurer)}
          </div>
          <div>
            <strong>NAIC NO:</strong> <span style="font-family: monospace; font-weight: bold;">${escapeHtml(naicNo)}</span>
          </div>
        </div>

        <!-- Legal Policy & Dates Banner -->
        <div style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 2px; padding: 2.5px 5px; margin-bottom: 4px; display: flex; justify-content: space-between; align-items: center;">
          <div>
            <span style="font-size: 6.5px; color: #475569; display: block; font-weight: bold;">LEGAL POLICY NUMBER:</span>
            <span style="font-size: 9.5px; font-family: monospace; font-weight: 900; color: #000000;">${escapeHtml(policyNo)}</span>
          </div>
          <div style="text-align: right; font-size: 7px;">
            <span style="color: #475569; display: block; font-size: 6.5px; font-weight: bold;">EFFECTIVE DATES (12:01 AM):</span>
            <strong style="font-family: monospace; font-size: 7.5px;">${effDate} &rarr; ${expDate}</strong>
          </div>
        </div>

        <!-- Vehicle Details -->
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 4px; font-size: 7.5px; table-layout: fixed;">
          <tr>
            <td style="width: 32%; font-weight: bold; color: #334155; padding: 1px 0;">YEAR / MAKE / MODEL:</td>
            <td style="width: 68%; font-weight: 800; font-size: 8px; color: #000000; padding: 1px 0;">${escapeHtml(veh.year)} ${escapeHtml(veh.make)} ${escapeHtml(veh.model)}</td>
          </tr>
          <tr>
            <td style="font-weight: bold; color: #334155; padding: 1px 0;">VEHICLE ID (VIN):</td>
            <td style="font-family: monospace; font-weight: 900; font-size: 8px; letter-spacing: 0.3px; color: #000000; padding: 1px 0;">${escapeHtml(veh.vin)}</td>
          </tr>
          <tr>
            <td style="font-weight: bold; color: #334155; padding: 1px 0;">PLATE / REG NO:</td>
            <td style="font-family: monospace; font-weight: bold; color: #000000; padding: 1px 0;">${escapeHtml(veh.regNo)} (State: ${stateCode})</td>
          </tr>
        </table>

        <!-- Insured & Producer -->
        <div style="display: flex; justify-content: space-between; gap: 8px; font-size: 7px; border-top: 1px solid #e2e8f0; padding-top: 3px; margin-bottom: 3px;">
          <div style="width: 55%;">
            <strong style="color: #334155;">NAMED INSURED:</strong>
            <div style="font-weight: bold; font-size: 7.5px; color: #000000;">${escapeHtml(clientName)}</div>
            <div style="color: #475569; font-size: 6.5px; line-height: 1.15;">${escapeHtml(clientAddress)}</div>
          </div>
          <div style="width: 45%; text-align: right;">
            <strong style="color: #334155;">AGENCY / BROKER:</strong>
            <div style="font-weight: bold; color: #000000;">${escapeHtml(agencyName)}</div>
            <div style="color: #475569; font-size: 6.5px;">Tel: ${escapeHtml(agencyPhone)}</div>
            ${policyNo !== brokerRef ? `<div style="font-size: 6px; color: #64748b;">Ref: ${escapeHtml(brokerRef)}</div>` : ""}
          </div>
        </div>
      </div>

      <!-- Card Footer / Warning -->
      <div style="border-top: 1px dashed #000000; padding-top: 3px; margin-top: 3px; display: flex; justify-content: space-between; align-items: center; font-size: 6px;">
        <div style="flex: 1; color: #334155; line-height: 1.15; padding-right: 6px;">
          <strong>MANDATORY:</strong> Keep this card in the motor vehicle. Present upon demand to Law Enforcement or DMV. 24/7 Roadside &amp; Claims: <strong>${escapeHtml(agencyPhone)}</strong>.
        </div>
        <div style="flex-shrink: 0; width: 34px; height: 34px; display: flex; align-items: center; justify-content: flex-end;">
          ${qrInfo?.svg ? `<div style="transform: scale(0.65); transform-origin: right center;">${qrInfo.svg}</div>` : ""}
        </div>
      </div>
    </div>
  `;

  return `
    <div class="document-studio-sheet" style="font-family: Arial, Helvetica, sans-serif; background: #ffffff; color: #000000; padding: 24px; max-width: 800px; margin: auto;">
      <!-- Page Header Instructions -->
      <div style="border-bottom: 2px solid #000000; padding-bottom: 8px; margin-bottom: 16px; display: flex; justify-content: space-between; align-items: flex-end;">
        <div>
          <h2 style="font-size: 15px; font-weight: 900; margin: 0; color: #000000;">OFFICIAL STATE MOTOR VEHICLE PROOF OF INSURANCE</h2>
          <p style="font-size: 9px; color: #475569; margin: 2px 0 0 0;">ACORD 50 Standard Layout &bull; 2-Up Print Specification (Wallet &amp; Vehicle Cards)</p>
        </div>
        <div style="text-align: right; font-size: 8px; font-family: monospace;">
          <span>ISSUED: ${fmtDateUs(new Date())}</span><br/>
          <strong>DOC REF: ${certNo}</strong>
        </div>
      </div>

      <!-- Instruction Box -->
      <div style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 4px; padding: 8px 12px; margin-bottom: 20px; font-size: 8px; color: #334155; line-height: 1.35;">
        <strong>PRINTING &amp; STORAGE INSTRUCTIONS:</strong><br/>
        1. Print this document at 100% scale (no fit-to-page scaling) on standard Letter paper.<br/>
        2. Cut along the outer solid border lines to produce two wallet-sized identification cards.<br/>
        3. Place the <strong>Insured's Copy</strong> in the driver's wallet/handbag and place the <strong>Vehicle Copy</strong> inside the glove compartment of the insured vehicle.
      </div>

      <!-- 2-Up Cards Container -->
      <div style="display: flex; justify-content: space-between; align-items: stretch; gap: 16px; margin-bottom: 24px;">
        ${renderSingleCard("INSURED WALLET COPY", "#0284c7")}
        ${renderSingleCard("VEHICLE GLOVEBOX COPY", "#0f172a")}
      </div>

      <!-- Perforated Cut Line -->
      <div style="border-top: 1.5px dashed #94a3b8; margin: 28px 0 20px 0; position: relative; text-align: center;">
        <span style="background: #ffffff; padding: 0 16px; font-size: 8.5px; font-family: monospace; font-weight: bold; color: #64748b; position: relative; top: -8px; letter-spacing: 0.5px;">
          &#9986; &mdash;&mdash;&mdash; CUT HERE TO DETACH WALLET CARDS &mdash;&mdash;&mdash; &#9986;
        </span>
      </div>

      <!-- Emergency Accident Protocol Guide -->
      <div style="background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 4px; padding: 12px; font-size: 8px; color: #1e293b; line-height: 1.4;">
        <div style="font-weight: 800; font-size: 9px; margin-bottom: 4px; color: #0f172a;">WHAT TO DO IN CASE OF AN ACCIDENT:</div>
        <ol style="margin: 0; padding-left: 16px;">
          <li><strong>Safety First:</strong> Stop immediately, turn off ignition, turn on hazard lights, and check for injuries. Call 911 if medical help or police assistance is needed.</li>
          <li><strong>Exchange Information:</strong> Secure name, address, phone number, driver's license number, insurance company, policy number, and vehicle registration of all involved parties.</li>
          <li><strong>Document the Scene:</strong> Take photos of damage to all vehicles, skid marks, license plates, road conditions, and traffic signs. Do not admit fault or discuss liability.</li>
          <li><strong>Report Promptly:</strong> Notify your insurance agency at <strong>${escapeHtml(agencyPhone)}</strong> or call the carrier claims reporting hotline immediately to initiate coverage.</li>
        </ol>
      </div>

      <!-- Document Metadata Footer -->
      <div style="font-size: 7px; color: #64748b; margin-top: 16px; display: flex; justify-content: space-between; border-top: 1px solid #e2e8f0; padding-top: 6px;">
        <span>ACORD 50 (2016/04) &bull; State Insurance DOI Validated Format</span>
        <span>Authorized Broker Representative: ${escapeHtml(agency.signatoryName || agency.brokerName || "Principal Broker")}</span>
      </div>
    </div>
  `;
}

/**
 * 🇺🇸 US / NORTH AMERICA — ACORD 101 (2008/01) ADDITIONAL REMARKS SCHEDULE
 */
export function generateAcord101RemarksHtml(policy = {}, client = {}, agency = {}, options = {}) {
  const certNo = resolveCertificateNumber(policy, agency, options, "REM");
  const parentCertNo = options.parentCertNo || resolveCertificateNumber(policy, agency, options, "ACD");
  const agencyName = agency.agencyName || agency.generalSettings?.agencyName || "PelSure Insurance Agency";
  const brokerName = agency.brokerName || agency.generalSettings?.brokerName || "Authorized Insurance Broker";
  const agencyPhone = agency.phone || agency.generalSettings?.phone || "(555) 019-2831";
  const agencyAddress = agency.address || agency.generalSettings?.address || "100 Wall Street, Suite 2400, New York, NY 10005";

  const clientName = client.displayName || client.name || client.fullName || client.businessName || policy.clientName || "Valued Commercial Client LLC";
  const clientAddress = [client.addressLine1 || client.address, client.city, client.state, client.postalCode].filter(Boolean).join(", ") || "123 Commercial Parkway, Suite 100";

  const insurer = policy.carrier || policy.insurer || "Travelers Property Casualty / Chubb";
  const naicNo = policy.naicNo || "20303";
  const policyNo = policy.carrierPolicyNo || policy.carrier_policy_no || policy.policyNumber || policy.policyNo || "POL-US-2026-0001";
  const effDate = fmtDateUs(policy.effectiveDate || policy.startDate || new Date());
  const expDate = fmtDateUs(policy.expiryDate || policy.endDate || new Date(Date.now() + 365 * 86400000));

  const certHolderName = options.certificateHolderName || options.certHolder || "TO WHOM IT MAY CONCERN / CERTIFICATE HOLDER";
  const certHolderAddress = options.certificateHolderAddress || "Designated Contract Principal / Landlord / Financing Entity";

  const customRemarks = options.remarks || options.customRemarks || "All operations and premises of the Named Insured subject to policy terms, exclusions, and endorsements.";

  return `
    <div class="document-studio-sheet" style="font-family: Arial, Helvetica, sans-serif; font-size: 8.5px; color: #000000; line-height: 1.25; padding: 24px; max-width: 800px; margin: auto; border: 1.5px solid #000;">
      <!-- Header -->
      <table style="width: 100%; border-collapse: collapse; margin-bottom: 4px; border-bottom: 1.5px solid #000;">
        <tr>
          <td style="width: 70%; padding: 4px 6px; vertical-align: top;">
            <div style="font-size: 13px; font-weight: 900;">ACORD &reg; ADDITIONAL REMARKS SCHEDULE</div>
            <div style="font-size: 7.5px; color: #333; margin-top: 2px;">
              Continuation Sheet for Certificate of Insurance (ACORD 25 / ACORD 28)
            </div>
          </td>
          <td style="width: 30%; padding: 4px 6px; vertical-align: top; text-align: right;">
            <div style="font-size: 8px; font-weight: 700;">DATE (MM/DD/YYYY): <strong>${fmtDateUs(new Date())}</strong></div>
            <div style="font-size: 8px; font-family: monospace; font-weight: bold; margin-top: 3px;">SCHEDULE REF: ${certNo}</div>
            <div style="font-size: 7.5px; color: #64748b;">PARENT COI: ${parentCertNo}</div>
          </td>
        </tr>
      </table>

      <!-- Agency & Insured Table -->
      <table style="width: 100%; border-collapse: collapse; margin-bottom: 6px; border: 1px solid #000; font-size: 8px;">
        <tr style="background: #f1f5f9; border-bottom: 1px solid #000;">
          <th style="width: 50%; padding: 3px 6px; text-align: left; font-weight: 900; border-right: 1px solid #000;">PRODUCER (AGENCY / BROKERAGE)</th>
          <th style="width: 50%; padding: 3px 6px; text-align: left; font-weight: 900;">NAMED INSURED</th>
        </tr>
        <tr>
          <td style="padding: 4px 6px; vertical-align: top; border-right: 1px solid #000;">
            <strong style="font-size: 9px;">${escapeHtml(agencyName)}</strong><br/>
            ${escapeHtml(agencyAddress)}<br/>
            Phone: ${escapeHtml(agencyPhone)}
          </td>
          <td style="padding: 4px 6px; vertical-align: top;">
            <strong style="font-size: 9px;">${escapeHtml(clientName)}</strong><br/>
            ${escapeHtml(clientAddress)}
          </td>
        </tr>
      </table>

      <!-- Policy Info Grid -->
      <table style="width: 100%; border-collapse: collapse; margin-bottom: 8px; border: 1px solid #000; font-size: 8px;">
        <tr style="background: #f8fafc; border-bottom: 1px solid #000;">
          <th style="width: 35%; padding: 3px 6px; text-align: left; border-right: 1px solid #000;">CARRIER / UNDERWRITER</th>
          <th style="width: 15%; padding: 3px 6px; text-align: center; border-right: 1px solid #000;">NAIC CODE</th>
          <th style="width: 25%; padding: 3px 6px; text-align: left; border-right: 1px solid #000;">POLICY NUMBER</th>
          <th style="width: 25%; padding: 3px 6px; text-align: center;">EFFECTIVE DATES</th>
        </tr>
        <tr>
          <td style="padding: 4px 6px; border-right: 1px solid #000; font-weight: bold;">${escapeHtml(insurer)}</td>
          <td style="padding: 4px 6px; border-right: 1px solid #000; text-align: center; font-family: monospace; font-weight: bold;">${escapeHtml(naicNo)}</td>
          <td style="padding: 4px 6px; border-right: 1px solid #000; font-family: monospace; font-weight: bold;">${escapeHtml(policyNo)}</td>
          <td style="padding: 4px 6px; text-align: center; font-family: monospace;">${effDate} to ${expDate}</td>
        </tr>
      </table>

      <!-- Certificate Holder Reference -->
      <div style="background: #f8fafc; border: 1px solid #000; padding: 4px 6px; margin-bottom: 8px;">
        <div style="font-weight: 800; font-size: 7.5px; text-transform: uppercase;">DESIGNATED CERTIFICATE HOLDER / ADDITIONAL INTEREST:</div>
        <div style="font-weight: bold; font-size: 8.5px; margin-top: 1px;">${escapeHtml(certHolderName)}</div>
        <div style="font-size: 7.5px; color: #444;">${escapeHtml(certHolderAddress)}</div>
      </div>

      <!-- Additional Remarks Body -->
      <div style="border: 1px solid #000; min-height: 280px; padding: 8px 10px; margin-bottom: 8px; font-size: 8px; line-height: 1.35;">
        <div style="font-weight: 900; font-size: 9px; text-decoration: underline; margin-bottom: 6px;">SCHEDULE OF STATUTORY &amp; CONTRACTUAL ENDORSEMENTS:</div>

        <p style="margin: 0 0 6px 0;">
          <strong>1. ADDITIONAL INSURED ENDORSEMENTS (ISO CG 20 10 04 13 &amp; CG 20 37 04 13):</strong><br/>
          The Certificate Holder named herein, together with its officers, directors, partners, subsidiaries, employees, and designated principals, is added as an Additional Insured on a primary and non-contributory basis with respect to liability arising out of ongoing and completed operations performed by or on behalf of the Named Insured, in accordance with written contractual covenants.
        </p>

        <p style="margin: 0 0 6px 0;">
          <strong>2. WAIVER OF TRANSFER OF RIGHTS OF RECOVERY (WAIVER OF SUBROGATION &mdash; ISO CG 24 04 05 09):</strong><br/>
          The issuing Insurer agrees to waive all statutory and common-law rights of recovery (subrogation) against the Certificate Holder, its agents, and employees, for any claim arising out of operations conducted under contractual agreements between the parties.
        </p>

        <p style="margin: 0 0 6px 0;">
          <strong>3. PRIMARY AND NON-CONTRIBUTORY ENDORSEMENT (ISO CG 00 01):</strong><br/>
          Any insurance maintained by the Certificate Holder shall be excess and non-contributory to the coverage provided by the policies scheduled above.
        </p>

        <p style="margin: 0 0 6px 0;">
          <strong>4. SEVERABILITY OF INTERESTS (CROSS LIABILITY):</strong><br/>
          This insurance applies separately to each Insured against whom claim is made or suit is brought, except with respect to the limits of the Insurer's liability.
        </p>

        <p style="margin: 0 0 6px 0;">
          <strong>5. NOTICE OF CANCELLATION (30-DAY NOTICE):</strong><br/>
          Should any of the above described policies be cancelled or non-renewed before the expiration date thereof, the issuing insurer will endeavor to mail 30 days written notice (10 days for non-payment of premium) to the Certificate Holder.
        </p>

        <div style="background: #f1f5f9; border-left: 3px solid #0f172a; padding: 6px 8px; margin-top: 8px;">
          <strong>SPECIFIC OPERATIONS / PROJECT DESCRIPTION / LOCATION SCHEDULE:</strong><br/>
          ${escapeHtml(customRemarks)}
        </div>
      </div>

      <!-- Signature and Seal -->
      <table style="width: 100%; border-collapse: collapse; border: 1px solid #000;">
        <tr>
          <td style="width: 60%; padding: 6px 8px; vertical-align: top; border-right: 1px solid #000; font-size: 7px; color: #444;">
            <strong>ACORD FORM COMPLIANCE:</strong> The information contained in this schedule supplements and forms an integral part of the primary Certificate of Insurance identified above. All terms, conditions, limitations, and exclusions of the original policy contract remain in full force and effect.
          </td>
          <td style="width: 40%; padding: 6px 8px; vertical-align: bottom;">
            ${renderCertificateSignAndSeal({ agency, brokerName, defaultTitle: "Authorized Representative", isAcord: true })}
          </td>
        </tr>
      </table>

      <!-- Bottom Line -->
      <div style="font-size: 6.5px; color: #666; margin-top: 4px; display: flex; justify-content: space-between;">
        <span>ACORD 101 (2008/01) &copy; 2008 ACORD CORPORATION. All rights reserved.</span>
        <span>The ACORD name and logo are registered marks of ACORD</span>
      </div>
    </div>
  `;
}

/**
 * 🇬🇧 UK & COMMONWEALTH (UK / AU / NZ) — CERTIFICATE OF CURRENCY (COC)
 */
export function generateUkCommonwealthCocHtml(policy = {}, client = {}, agency = {}, options = {}) {
  const certNo = resolveCertificateNumber(policy, agency, options, "COC");
  const agencyName = agency.agencyName || agency.generalSettings?.agencyName || "PelSure Corporate Insurance Brokers Ltd";
  const brokerName = agency.brokerName || agency.generalSettings?.brokerName || "Managing Partner & Broker";
  const agencyPhone = agency.phone || agency.generalSettings?.phone || "+44 20 7946 0912";
  const agencyEmail = agency.email || agency.generalSettings?.email || "commercial@pelsure.co.uk";
  const regulator = "Financial Conduct Authority (FCA)";
  const fcaRef = agency.licenseNo || "FCA Ref: 948120 / Registered in England & Wales";

  const clientName = client.displayName || client.name || client.fullName || client.businessName || policy.clientName || "Valued Commercial Client Ltd";
  const clientAddress = [client.addressLine1 || client.address, client.city, client.state, client.postalCode, "United Kingdom"].filter(Boolean).join(", ");
  const companyNo = client.companyNo || client.crNo || client.taxId || "Company Reg No: 12948172";

  const insurer = policy.insurer || policy.carrier || "Allianz Insurance plc & Lloyd's Syndicates";
  const policyNo = policy.policyNumber || policy.policyNo || policy.id || "POL-UK-2026-001804";
  const carrierPolicyNo = policy.carrierPolicyNo || policy.carrier_policy_no || policy.quoteData?.carrierPolicyNo || policy.data?.carrierPolicyNo || "";
  const policyType = policy.policyType || "Commercial Combined Package";

  const qrInfo = resolveDocumentQr({
    phone: agencyPhone,
    policyNo: certNo,
    clientName,
    agencyName,
    docType: "Certificate of Currency",
  });

  return `
    <div class="doc-header">
      <div>
        <div class="agency-title">${escapeHtml(agencyName)}</div>
        <div class="agency-sub">
          <strong>${escapeHtml(brokerName)}</strong> · ${escapeHtml(fcaRef)}
          <br/>
          ${escapeHtml(agencyPhone)} · ${escapeHtml(agencyEmail)} · Authorised and Regulated by the ${escapeHtml(regulator)}
        </div>
      </div>
      <div style="display: flex; align-items: center; gap: 12px;">
        ${qrInfo?.svg ? `
          <div class="qr-badge-card">
            ${qrInfo.svg}
            <div>
              <div style="font-size: 8.5px; font-weight: 800; text-transform: uppercase; color: #0284c7; letter-spacing: 0.3px;">FCA Verified</div>
              <div style="font-size: 8px; color: #64748b; line-height: 1.2; margin-top: 1px;">Official Certificate<br/>of Currency</div>
            </div>
          </div>
        ` : ''}
        <div class="doc-badge">
          <div class="doc-type-title">Certificate of Currency</div>
          <div class="doc-ref">Ref: ${escapeHtml(certNo)}</div>
          <div class="agency-sub" style="margin-top: 2px;">Issued: <strong>${fmtDate(new Date())}</strong></div>
        </div>
      </div>
    </div>

    <div class="card" style="margin-bottom: 12px; background: #ffffff; border-left: 3px solid #0284c7;">
      <div style="font-size: 11px; font-weight: 800; color: #0f172a; text-transform: uppercase; margin-bottom: 3px;">To Whom It May Concern / Interested Parties</div>
      <p style="font-size: 10.5px; color: #334155; line-height: 1.45; margin: 0;">
        We act as Insurance Brokers for the Client named below and hereby confirm that current insurance protection has been arranged in accordance with the details set forth below. This document is issued as official evidence of cover under applicable UK &amp; Commonwealth statutory requirements.
      </p>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-title">Named Insured Particulars</div>
        <div class="field-row"><span class="field-label">Insured Entity:</span><span class="field-value font-bold">${escapeHtml(clientName)}</span></div>
        <div class="field-row"><span class="field-label">Trading Address:</span><span class="field-value">${escapeHtml(clientAddress)}</span></div>
        <div class="field-row"><span class="field-label">Statutory ID:</span><span class="field-value font-mono">${escapeHtml(companyNo)}</span></div>
      </div>

      <div class="card">
        <div class="card-title">Underwriting Security</div>
        <div class="field-row"><span class="field-label">Underwriter:</span><span class="field-value font-bold" style="color: #0284c7;">${escapeHtml(insurer)}</span></div>
        <div class="field-row"><span class="field-label">Master Policy No:</span><span class="field-value font-mono font-bold">${escapeHtml(carrierPolicyNo || policyNo)}</span></div>
        ${carrierPolicyNo ? `<div class="field-row"><span class="field-label">Brokerage System Ref:</span><span class="field-value font-mono text-muted" style="color: #64748b;">${escapeHtml(policyNo)}</span></div>` : ''}
        <div class="field-row"><span class="field-label">Class of Cover:</span><span class="field-value">${escapeHtml(policyType)}</span></div>
        <div class="field-row"><span class="field-label">Period of Insurance:</span><span class="field-value font-bold">${fmtDate(policy.effectiveDate || policy.startDate)} to ${fmtDate(policy.expiryDate || policy.endDate)}</span></div>
      </div>
    </div>

    <div class="card" style="margin-bottom: 12px;">
      <div class="card-title">Schedule of Indemnity &amp; Statutory Limits</div>
      <table style="width: 100%; border-collapse: collapse; font-size: 10.5px; margin-top: 4px;">
        <tr style="border-bottom: 1px solid #e2e8f0; padding: 4px 0;"><td style="color: #64748b; padding: 3px 0;">Employers' Liability (Statutory UK Compulsory Cover):</td><td style="text-align: right; font-weight: 700; color: #0f172a;">&pound;10,000,000 any one occurrence</td></tr>
        <tr style="border-bottom: 1px solid #e2e8f0;"><td style="color: #64748b; padding: 3px 0;">Public &amp; Products Liability (Third Party Property / Injury):</td><td style="text-align: right; font-weight: 700; color: #0f172a;">&pound;5,000,000 any one occurrence (in the aggregate)</td></tr>
        <tr style="border-bottom: 1px solid #e2e8f0;"><td style="color: #64748b; padding: 3px 0;">Commercial Property &amp; Business Interruption:</td><td style="text-align: right; font-weight: 700; color: #0f172a;">&pound;1,500,000 Reinstatement Value</td></tr>
        <tr><td style="color: #64748b; padding: 3px 0;">Territorial Limits &amp; Jurisdiction:</td><td style="text-align: right; font-weight: 600;">United Kingdom, EU &amp; Worldwide (Excl. US/CA)</td></tr>
      </table>
    </div>

    <div class="card" style="margin-bottom: 12px; background: #fafafa;">
      <div class="card-title">Principal &amp; Landlord Endorsement</div>
      <p style="font-size: 10px; color: #334155; line-height: 1.4; margin: 0;">
        ${escapeHtml(options.remarks || "The policy incorporates an Indemnity to Principal clause where required by written contract. Non-vitiation and waiver of subrogation provisions apply in favor of the interested parties/principals to the extent of their insurable interest.")}
      </p>
    </div>

    ${renderCertificateSignAndSeal({ agency, brokerName, defaultTitle: "Managing Partner & Authorized Signatory" })}
  `;
}

/**
 * 🇬🇧 UK & COMMONWEALTH — STATUTORY CERTIFICATE OF MOTOR INSURANCE (ROAD TRAFFIC ACT 1988)
 */
export function generateUkMotorCertificateHtml(policy = {}, client = {}, agency = {}, options = {}) {
  const certNo = resolveCertificateNumber(policy, agency, options, "CMI");
  const agencyName = agency.agencyName || agency.generalSettings?.agencyName || "PelSure Motor Broking Ltd";
  const brokerName = agency.brokerName || agency.generalSettings?.brokerName || "Authorised Insurance Broker";
  const agencyPhone = agency.phone || agency.generalSettings?.phone || "+44 20 7946 0912";
  const fcaRef = agency.licenseNo || "FCA Firm Ref: 948120 / Authorised & Regulated by the Financial Conduct Authority";

  const clientName = client.displayName || client.name || client.fullName || client.businessName || policy.clientName || "Valued Motor Policyholder";
  const clientAddress = [client.addressLine1 || client.address, client.city, client.state, client.postalCode, "United Kingdom"].filter(Boolean).join(", ");

  const insurer = policy.insurer || policy.carrier || "Aviva Insurance Limited / Allianz UK";
  const policyNo = policy.carrierPolicyNo || policy.carrier_policy_no || policy.quoteData?.carrierPolicyNo || policy.data?.carrierPolicyNo || policy.policyNumber || policy.policyNo || "POL-UK-2026-0001";
  const brokerRef = policy.policyNumber || policy.policyNo || "POL-UK-2026-0001";
  const effDate = fmtDate(policy.effectiveDate || policy.startDate || new Date());
  const expDate = fmtDate(policy.expiryDate || policy.endDate || new Date(Date.now() + 365 * 86400000));

  const veh = resolveVehicleData(policy);
  const permittedDrivers = options.permittedDrivers || "1. The Policyholder.\n2. Any person who is driving on the Policyholder's order or with the Policyholder's permission, provided that the person holds a valid UK/EU driving licence or has held and is not disqualified from holding or obtaining such a licence.";
  const permittedUse = options.permittedUse || "Use for social, domestic and pleasure purposes and use by the Policyholder in person in connection with the Policyholder's business.\nEXCLUDING: Use for hire or reward, racing, pace-making, reliability trials, speed testing, or use in any competition or trial off-road.";

  const qrSettings = options.qrSettings || agency.certificateSettings?.qrSettings || {};
  const qrInfo = resolveDocumentQr({
    phone: agencyPhone,
    policyNo: certNo,
    clientName,
    agencyName,
    docType: "Certificate of Motor Insurance",
    qrSettings,
    websiteUrl: agency.website,
  });

  return `
    <div class="document-studio-sheet" style="font-family: Arial, Helvetica, sans-serif; background: #ffffff; color: #000000; padding: 28px; max-width: 800px; margin: auto; border: 2px solid #000000; font-size: 9px; line-height: 1.3;">
      <!-- Top Statutory Notice -->
      <div style="border-bottom: 2px solid #000; padding-bottom: 8px; margin-bottom: 12px; display: flex; justify-content: space-between; align-items: flex-start;">
        <div>
          <div style="font-size: 16px; font-weight: 900; letter-spacing: -0.3px; color: #000;">CERTIFICATE OF MOTOR INSURANCE</div>
          <div style="font-size: 8px; color: #333; margin-top: 2px;">
            Issued in accordance with the provisions of Section 147 of the Road Traffic Act 1988 and the Motor Vehicles (Third Party Risks) Regulations 1972
          </div>
          <div style="font-size: 7.5px; color: #64748b; margin-top: 2px;">${escapeHtml(fcaRef)}</div>
        </div>
        <div style="text-align: right;">
          <span style="display: inline-block; background: #000; color: #fff; font-size: 8px; font-weight: 900; padding: 3px 8px; border-radius: 3px;">OFFICIAL RTA CERTIFICATE</span>
          <div style="font-size: 8px; font-family: monospace; font-weight: bold; margin-top: 4px;">CERT NO: ${certNo}</div>
        </div>
      </div>

      <!-- MID Notice Banner -->
      <div style="background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 4px; padding: 6px 10px; margin-bottom: 12px; display: flex; justify-content: space-between; align-items: center; font-size: 7.5px;">
        <div style="color: #1e293b;">
          <strong>MOTOR INSURANCE DATABASE (MID):</strong> Policy details have been submitted to the Motor Insurance Database (MID) operated by the Motor Insurers' Bureau (MIB). Law enforcement agencies consult MID to enforce continuous insurance. Check your vehicle registration on <strong>www.askmid.com</strong>.
        </div>
        ${qrInfo?.svg ? `<div style="transform: scale(0.7); shrink-0; margin-left: 8px;">${qrInfo.svg}</div>` : ""}
      </div>

      <!-- Key Attributes Table -->
      <table style="width: 100%; border-collapse: collapse; margin-bottom: 12px; border: 1px solid #000; font-size: 8.5px;">
        <tr style="border-bottom: 1px solid #000; background: #f8fafc;">
          <td style="width: 30%; padding: 6px 8px; font-weight: bold; border-right: 1px solid #000;">1. Certificate Number:</td>
          <td style="padding: 6px 8px; font-family: monospace; font-weight: bold;">${certNo}</td>
        </tr>
        <tr style="border-bottom: 1px solid #000;">
          <td style="padding: 6px 8px; font-weight: bold; border-right: 1px solid #000; background: #f8fafc;">2. Policy Number:</td>
          <td style="padding: 6px 8px; font-family: monospace; font-weight: 900; font-size: 10px; color: #0284c7;">
            ${escapeHtml(policyNo)}
            ${policyNo !== brokerRef ? `<span style="font-size: 8px; color: #64748b; font-weight: normal; margin-left: 8px;">(Broker File Ref: ${brokerRef})</span>` : ""}
          </td>
        </tr>
        <tr style="border-bottom: 1px solid #000;">
          <td style="padding: 6px 8px; font-weight: bold; border-right: 1px solid #000; background: #f8fafc;">3. Description of Vehicle:</td>
          <td style="padding: 6px 8px;">
            <strong>VRM (Registration Mark):</strong> <span style="font-family: monospace; font-size: 11px; font-weight: 900; background: #fef08a; padding: 2px 6px; border-radius: 2px; border: 1px solid #eab308;">${escapeHtml(veh.regNo)}</span><br/>
            <strong>Vehicle Spec:</strong> ${escapeHtml(veh.year)} ${escapeHtml(veh.make)} ${escapeHtml(veh.model)} &bull; <strong>VIN / Chassis:</strong> <span style="font-family: monospace;">${escapeHtml(veh.vin)}</span>
          </td>
        </tr>
        <tr style="border-bottom: 1px solid #000;">
          <td style="padding: 6px 8px; font-weight: bold; border-right: 1px solid #000; background: #f8fafc;">4. Name of Policyholder:</td>
          <td style="padding: 6px 8px;">
            <strong style="font-size: 9.5px;">${escapeHtml(clientName)}</strong><br/>
            <span style="color: #475569; font-size: 8px;">${escapeHtml(clientAddress)}</span>
          </td>
        </tr>
        <tr style="border-bottom: 1px solid #000;">
          <td style="padding: 6px 8px; font-weight: bold; border-right: 1px solid #000; background: #f8fafc;">5. Effective Date &amp; Time of Commencement:</td>
          <td style="padding: 6px 8px; font-family: monospace; font-weight: bold;">${effDate} at 00:01 hrs</td>
        </tr>
        <tr style="border-bottom: 1px solid #000;">
          <td style="padding: 6px 8px; font-weight: bold; border-right: 1px solid #000; background: #f8fafc;">6. Date of Expiry of Insurance:</td>
          <td style="padding: 6px 8px; font-family: monospace; font-weight: bold;">${expDate} at 23:59 hrs</td>
        </tr>
        <tr style="border-bottom: 1px solid #000;">
          <td style="padding: 6px 8px; font-weight: bold; border-right: 1px solid #000; vertical-align: top; background: #f8fafc;">7. Persons or Classes of Persons Entitled to Drive:</td>
          <td style="padding: 6px 8px; white-space: pre-line; line-height: 1.35;">${escapeHtml(permittedDrivers)}</td>
        </tr>
        <tr>
          <td style="padding: 6px 8px; font-weight: bold; border-right: 1px solid #000; vertical-align: top; background: #f8fafc;">8. Limitations as to Use:</td>
          <td style="padding: 6px 8px; white-space: pre-line; line-height: 1.35;">${escapeHtml(permittedUse)}</td>
        </tr>
      </table>

      <!-- Statutory Certification Statement -->
      <div style="background: #f8fafc; border: 1.5px solid #000; padding: 10px 12px; margin-bottom: 12px; font-size: 8px; line-height: 1.4;">
        <div style="font-weight: 900; font-size: 8.5px; margin-bottom: 4px;">STATUTORY CERTIFICATE UNDER THE ROAD TRAFFIC ACTS:</div>
        <p style="margin: 0; font-style: italic;">
          &ldquo;I hereby certify that the policy to which this certificate relates satisfies the requirements of the relevant law applicable in Great Britain, Northern Ireland, the Isle of Man, the Island of Guernsey, the Island of Jersey and the Island of Alderney.&rdquo;
        </p>
      </div>

      <!-- Third Party Rights & Breakdown Assistance Notice -->
      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 12px; font-size: 7.5px;">
        <div style="border: 1px solid #cbd5e1; border-radius: 4px; padding: 6px 8px;">
          <strong>ADVICE TO THIRD PARTIES:</strong><br/>
          Nothing contained in this Certificate affects your statutory right as a third party to make a claim under the Road Traffic Act 1988.
        </div>
        <div style="border: 1px solid #cbd5e1; border-radius: 4px; padding: 6px 8px;">
          <strong>24/7 UK BREAKDOWN &amp; CLAIMS:</strong><br/>
          To report an accident or request emergency roadside assistance, contact <strong>${escapeHtml(agencyPhone)}</strong> quoting Policy #${escapeHtml(policyNo)}.
        </div>
      </div>

      <!-- Sign-off & Seal -->
      <table style="width: 100%; border-collapse: collapse; border: 1px solid #000;">
        <tr>
          <td style="width: 60%; padding: 6px 8px; vertical-align: top; border-right: 1px solid #000; font-size: 7px; color: #444;">
            <strong>ISSUED ON BEHALF OF THE AUTHORISED INSURER:</strong><br/>
            ${escapeHtml(insurer)}<br/>
            Agency Broking Partner: ${escapeHtml(agencyName)} &bull; ${escapeHtml(agencyPhone)}
          </td>
          <td style="width: 40%; padding: 6px 8px; vertical-align: bottom;">
            ${renderCertificateSignAndSeal({ agency, brokerName, defaultTitle: "Authorised Signatory for Insurers", isAcord: true })}
          </td>
        </tr>
      </table>
    </div>
  `;
}


/**
 * 🇦🇪 UAE & MIDDLE EAST (GCC) — COMMERCIAL COVER NOTE & CERTIFICATE OF INSURANCE
 */
export function generateUaeGccCertificateHtml(rawPolicy = {}, rawClient = {}, rawAgency = {}, rawOptions = {}) {
  const policy = rawPolicy || {};
  const client = rawClient || {};
  const agency = rawAgency || {};
  const options = rawOptions || {};

  const certNo = resolveCertificateNumber(policy, agency, options, "CN");
  const certSettings = agency.certificateSettings || {};
  const agencyName = agency.agencyName || agency.generalSettings?.agencyName || "PelSure Gulf Insurance Brokers LLC";
  const brokerName = agency.brokerName || agency.generalSettings?.brokerName || "Licensed Insurance Broker";
  const agencyPhone = agency.phone || agency.generalSettings?.phone || "+971 4 391 0000";
  const agencyEmail = agency.email || agency.generalSettings?.email || "commercial@pelsure.ae";
  const regulator = "Central Bank of the UAE (CBUAE)";
  const cbuaeLic = agency.licenseNo || "CBUAE Broker License No: 99182 / Dubai DED Reg: 100293";
  const agencyTrn = agency.trn || "VAT TRN: 100492817200003";

  const clientName = client.displayName || client.name || client.fullName || client.businessName || policy.clientName || "Global Trading LLC";
  const clientAddress = [client.addressLine1 || client.address, client.city, "United Arab Emirates"].filter(Boolean).join(", ");
  const tradeLic = client.tradeLicenseNo || client.crNo || "Trade Lic No: 100234567";
  const clientTrn = client.vatRegNo || client.trn || "TRN: 10023456700003";

  const insurer = policy.insurer || policy.carrier || "AXA Gulf / Sukoon Insurance PJSC";
  const policyNo = policy.policyNumber || policy.policyNo || policy.id || "POL-UAE-2026-001804";
  const carrierPolicyNo = policy.carrierPolicyNo || policy.carrier_policy_no || policy.quoteData?.carrierPolicyNo || policy.data?.carrierPolicyNo || "";
  const policyType = policy.policyType || "Marine Cargo & Logistics All Risks";
  const sumInsured = policy.sumInsured || 1500000;

  const qrSettings = options.qrSettings || certSettings.qrSettings || agency.certificateSettings?.qrSettings || agency.qrSettings || {};
  const websiteUrl = options.websiteUrl || agency.website || agency.generalSettings?.website || agency.agencyWebsite;

  const qrInfo = resolveDocumentQr({
    phone: agencyPhone,
    policyNo: certNo,
    clientName,
    agencyName,
    docType: "UAE Insurance Certificate",
  });

  return `
    <div class="doc-header">
      <div>
        <div class="agency-title">${escapeHtml(agencyName)}</div>
        <div class="agency-sub">
          <strong>${escapeHtml(brokerName)}</strong> · ${escapeHtml(cbuaeLic)} · ${escapeHtml(agencyTrn)}
          <br/>
          ${escapeHtml(agencyPhone)} · ${escapeHtml(agencyEmail)} · Regulated by ${escapeHtml(regulator)}
        </div>
      </div>
      <div style="display: flex; align-items: center; gap: 12px;">
        ${qrInfo?.svg ? `
          <div class="qr-badge-card">
            ${qrInfo.svg}
            <div>
              <div style="font-size: 8.5px; font-weight: 800; text-transform: uppercase; color: #0284c7; letter-spacing: 0.3px;">Dubai Customs &amp; Ports</div>
              <div style="font-size: 8px; color: #64748b; line-height: 1.2; margin-top: 1px;">Instant Digital<br/>Verification</div>
            </div>
          </div>
        ` : ''}
        <div class="doc-badge">
          <div class="doc-type-title">Certificate of Insurance</div>
          <div style="font-size: 10px; font-weight: 700; color: #64748b;">شهادة تأمين رسمية ومذكرة تغطية</div>
          <div class="doc-ref">Docket: ${escapeHtml(certNo)}</div>
          <div class="agency-sub" style="margin-top: 2px;">Issue Date: <strong>${fmtDate(new Date())}</strong></div>
        </div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-title">Insured Enterprise (المؤمن له)</div>
        <div class="field-row"><span class="field-label">Company Name:</span><span class="field-value font-bold">${escapeHtml(clientName)}</span></div>
        <div class="field-row"><span class="field-label">Trade License / CR:</span><span class="field-value font-mono font-bold">${escapeHtml(tradeLic)}</span></div>
        <div class="field-row"><span class="field-label">Tax Registration (TRN):</span><span class="field-value font-mono">${escapeHtml(clientTrn)}</span></div>
        <div class="field-row"><span class="field-label">Registered Emirate:</span><span class="field-value">${escapeHtml(clientAddress)}</span></div>
      </div>

      <div class="card">
        <div class="card-title">Policy &amp; Underwriter (بيانات الوثيقة)</div>
        <div class="field-row"><span class="field-label">Underwriting Insurer:</span><span class="field-value font-bold" style="color: #0284c7;">${escapeHtml(insurer)}</span></div>
        <div class="field-row"><span class="field-label">Master Policy No:</span><span class="field-value font-mono font-bold">${escapeHtml(carrierPolicyNo || policyNo)}</span></div>
        ${carrierPolicyNo ? `<div class="field-row"><span class="field-label">Brokerage System Ref:</span><span class="field-value font-mono text-muted" style="color: #64748b;">${escapeHtml(policyNo)}</span></div>` : ''}
        <div class="field-row"><span class="field-label">Class of Coverage:</span><span class="field-value font-bold">${escapeHtml(policyType)}</span></div>
        <div class="field-row"><span class="field-label">Period of Insurance:</span><span class="field-value font-bold">${fmtDate(policy.effectiveDate || policy.startDate)} to ${fmtDate(policy.expiryDate || policy.endDate)}</span></div>
      </div>
    </div>

    <div class="card" style="margin-bottom: 12px;">
      <div class="card-title">Coverage Schedule &amp; Sum Insured (حدود التغطية)</div>
      <div class="field-row"><span class="field-label">Total Sum Insured / Limits:</span><span class="field-value font-bold" style="font-size: 13px; color: #0284c7;">AED ${Number(sumInsured).toLocaleString("en-AE")}</span></div>
      <div class="field-row"><span class="field-label">Deductible / Excess:</span><span class="field-value">AED 1,000 each and every loss (Standard Tariff)</span></div>
      <div class="field-row"><span class="field-label">Geographical Scope / Ports:</span><span class="field-value">Jebel Ali Port, UAE &amp; Worldwide Transit</span></div>
      <div class="field-row"><span class="field-label">Premium Payment Status:</span><span class="field-value"><strong style="color: #15803d;">Settled in Full (مدفوعة بالكامل)</strong></span></div>
    </div>

    <div class="card" style="margin-bottom: 12px; background: #fafafa;">
      <div class="card-title">Bank Hypothecation &amp; Loss Payee (المستفيد الأول)</div>
      <p style="font-size: 10px; color: #334155; line-height: 1.4; margin: 0;">
        ${escapeHtml(options.remarks || "First Loss Payee & Mortgagee interest noted in favor of: Commercial Bank / Dubai Port Authority as their financial interest may appear. Valid for customs clearance, port release, and government tender execution.")}
      </p>
    </div>

    ${renderCertificateSignAndSeal({ agency, brokerName, defaultTitle: "CBUAE Registered Broker & Signatory" })}
  `;
}

/**
 * 🇲🇾 MALAYSIA & 🇸🇬 SINGAPORE — PIAM / GIA STATUTORY COVER NOTE & CERTIFICATE OF CURRENCY
 */
export function generateMySgCertificateHtml(rawPolicy = {}, rawClient = {}, rawAgency = {}, rawOptions = {}) {
  const policy = rawPolicy || {};
  const client = rawClient || {};
  const agency = rawAgency || {};
  const options = rawOptions || {};

  const isSg = (agency.regionPreset?.currency === "SGD" || client.country === "Singapore" || options.format === "SG_MAS");
  const currencySymbol = isSg ? "S$" : "RM";
  const currencyCode = isSg ? "SGD" : "MYR";
  const regulatorName = isSg ? "Monetary Authority of Singapore (MAS)" : "Bank Negara Malaysia (BNM)";
  const association = isSg ? "General Insurance Association of Singapore (GIA)" : "Persatuan Insurans Am Malaysia (PIAM)";
  
  // ── STRICT LINE OF BUSINESS (LOB) ISOLATION ──
  const certType = String(options.certType || "").toUpperCase();
  const isExplicitMotorCert = [
    "PIAM_MOTOR", "GIA_MOTOR", "COC_MOTOR", "TPPD_CROSS", "FLEET_AUTH", 
    "MOTOR", "UK_MOTOR", "FORM_51", "RTA_MOTOR", "ACORD_50"
  ].includes(certType);

  const isExplicitNonMotorCert = [
    "PIAM_FIRE", "COC_BANK", "CAR_LIAB", "MARINE_CARGO", "SG_WICA", 
    "MARINE_LOG", "GIA_GENERAL", "COC_FINANCE", "IRDAI_64VB", "BANK_HYPOTH",
    "IAR_FIRE", "MARINE_TRANS", "CBUAE_COMM", "BANK_ASSIGN", "DED_MUNICIPAL",
    "EL_COMPULSORY", "FCA_COC", "PL_INDEMNITY", "ACORD_25", "ACORD_28", 
    "ACORD_101", "ADDL_INSURED", "ISO_COC", "CROSS_BORDER"
  ].includes(certType);

  const rawPolicyType = policy.policyType || policy.policy_type || policy.planName || "";
  const ptNorm = String(rawPolicyType || "").toLowerCase().trim();
  const isCarEngineering = ptNorm.includes("contractor") || ptNorm.includes("erection") || ptNorm.includes("(car)") || ptNorm.includes("car ") || ptNorm.includes(" car");

  const policyIsMotor = !isCarEngineering && (
    (/\b(motor|auto|vehicle|private\s*car|commercial\s*vehicle|motorcycle|bike|truck)\b/i).test(ptNorm)
  );

  // A certificate is treated as motor ONLY if explicitly requested, or if the policy is motor AND the user didn't pick a non-motor cert
  const isMotor = isExplicitMotorCert || (policyIsMotor && !isExplicitNonMotorCert);

  const certPrefix = options.prefix || (
    certType === "COC_MOTOR" || certType === "TPPD_CROSS" || certType === "COC_BANK" || certType === "CAR_LIAB" ? "COC" : "CN"
  );
  const certNo = resolveCertificateNumber(policy, agency, options, certPrefix);

  const agencyName = agency.agencyName || agency.generalSettings?.agencyName || (isSg ? "PelSure Insurance Brokers (S) Pte Ltd" : "PelSure Sdn Bhd");
  const brokerName = agency.brokerName || agency.generalSettings?.brokerName || "Authorized Corporate Broker";
  const agencyPhone = agency.phone || agency.generalSettings?.phone || (isSg ? "+65 6789 0123" : "+60 3 2180 9900");
  const agencyEmail = agency.email || agency.generalSettings?.email || "commercial@pelsure.com";
  const licenseNo = agency.licenseNo || (isSg ? "MAS License: CMS-109281" : "BNM License: 2024/BNM/BRK/9912");

  // Determine whether client is an individual or enterprise
  const clientType = String(client.clientType || client.type || "").toLowerCase();
  const hasBizName = Boolean((client.businessName || client.business_name || client.companyName) && String(client.businessName || client.business_name || "").trim().length > 0);
  const isCorporate = (clientType === "corporate" || clientType === "commercial" || (hasBizName && clientType !== "personal"));

  const clientName = isCorporate
    ? (client.businessName || client.business_name || client.companyName || client.displayName || client.name || "Valued Enterprise Sdn Bhd")
    : (client.displayName || client.name || client.fullName || client.full_name || policy.clientName || policy.client_name || "Valued Policyholder");

  const clientAddress = [client.addressLine1 || client.address_line_1 || client.address, client.city, client.state, client.postalCode || client.postal_code, isSg ? "Singapore" : "Malaysia"].filter(Boolean).join(", ");
  
  const regId = isCorporate
    ? (client.ssmNo || client.ssm_no || client.uen || client.registrationNumber || client.registration_number || client.idNumber || (isSg ? "UEN: 202410992K" : "SSM Reg: 202401099281 (150921-A)"))
    : (client.icNumber || client.ic_number || client.idNumber || client.id_number || client.nric || "—");

  const taxId = isCorporate
    ? (client.sstRegNo || client.sst_reg_no || client.gstRegNo || client.gst_reg_no || client.taxId || client.tax_id || (isSg ? "GST Reg: M9-0019281-X" : "SST Reg: B16-1808-3101299"))
    : (client.occupation || "Malaysian Resident / Insured Driver");

  const clientContact = [client.phone || client.mobile || policy.phone, client.email || policy.email].filter(Boolean).join(" · ");

  const insurer = policy.insurer || policy.carrier || policy.insurer_name || (isSg ? "Great Eastern / MSIG Insurance" : "Takaful Malaysia Berhad");
  const policyNo = policy.policyNumber || policy.policy_number || policy.policyNo || policy.policy_no || policy.id || "POL-MY-2026-0001";
  const carrierPolicyNo = policy.carrierPolicyNo || policy.carrier_policy_no || policy.quoteData?.carrierPolicyNo || policy.data?.carrierPolicyNo || "";
  
  let qdCert = policy.quoteData || policy.data || {};
  if (typeof qdCert === "string") {
    try { qdCert = JSON.parse(qdCert); } catch { qdCert = {}; }
  }
  if (!qdCert || typeof qdCert !== "object") qdCert = {};

  const defaultClassDesc = isMotor 
    ? "Comprehensive Private Motor Tariff" 
    : (certType === "MARINE_CARGO" || certType === "MARINE_LOG" ? "Marine Cargo & Transit Policy (Institute Cargo Clauses)" :
       certType === "CAR_LIAB" ? "Contractor's All Risks & Third-Party Liability" :
       "Commercial Fire & Special Perils Tariff Package");
  
  const resolvedClassType = (policy.policy_type && policy.policy_type !== "commercial" ? policy.policy_type : "") ||
                            (policy.policyType && policy.policyType !== "commercial" ? policy.policyType : "") ||
                            qdCert?.setup?.policyType ||
                            policy.policy_type ||
                            policy.policyType ||
                            defaultClassDesc;
  const policyType = resolvedClassType;
  const certCommercialPropertyItems = (
    (Array.isArray(policy.commercialPropertyItems) && policy.commercialPropertyItems) ? policy.commercialPropertyItems :
    (Array.isArray(qdCert?.commercialPropertyItems) && qdCert?.commercialPropertyItems) ? qdCert.commercialPropertyItems :
    (Array.isArray(qdCert?.propertyItems) && qdCert?.propertyItems) ? qdCert.propertyItems : []
  );
  let totalCommercialSi = 0;
  let bCommercialSum = 0;
  let pCommercialSum = 0;
  if (Array.isArray(certCommercialPropertyItems) && certCommercialPropertyItems.length > 0) {
    totalCommercialSi = certCommercialPropertyItems.reduce((acc, i) => acc + (Number(i?.sumInsured) || 0), 0);
    bCommercialSum = certCommercialPropertyItems.filter(i => i?.itemCategory === "building").reduce((acc, i) => acc + (Number(i?.sumInsured) || 0), 0);
    pCommercialSum = certCommercialPropertyItems.filter(i => i?.itemCategory !== "building").reduce((acc, i) => acc + (Number(i?.sumInsured) || 0), 0);
  }

  const certCommercialLocations = (
    (Array.isArray(policy.commercialLocations) && policy.commercialLocations) ? policy.commercialLocations :
    (Array.isArray(qdCert?.commercialLocations) && qdCert?.commercialLocations) ? qdCert.commercialLocations :
    (Array.isArray(qdCert?.locations) && qdCert?.locations) ? qdCert.locations : []
  );

  const explicitSi = Number(policy.totalPropertySi || policy.total_property_si || policy.sumInsured || policy.sum_insured || 0);
  const sumInsured = (totalCommercialSi > 0 ? totalCommercialSi : (explicitSi > 0 ? explicitSi : (isMotor ? 92000 : 1500000)));
  const veh = resolveVehicleData(policy);

  // ── TAILOR TITLES, SUBTITLES & UNDERTAKINGS ──
  const ptCert = String(policyType || "").toLowerCase().trim();
  const certFamily = getCommercialFamily(policyType);
  let docTypeTitle = "";
  let docSubtitle = "";
  let undertakingTitle = "";
  let undertakingBody = "";
  let statusBadgeLabel = "";

  if (certType === "COC_MOTOR") {
    docTypeTitle = "CERTIFICATE OF CURRENCY (MOTOR HIRE-PURCHASE)";
    docSubtitle = "PIAM Tariff Endorsement Clause 89 (Financier & Loss Payee)";
    undertakingTitle = "Evidence of Motor Comprehensive Insurance & Financier Interest";
    undertakingBody = "We hereby certify that comprehensive motor insurance is active and in full force for the motor vehicle described herein. The interest of the Hire-Purchase Financier named below is recorded as beneficial owner under PIAM Tariff Endorsement Clause 89 (Hire Purchase Endorsement). In the event of total loss or constructive total loss, claim settlements are payable to the financier.";
    statusBadgeLabel = "e-Cover Note Active & Clause 89 Recorded";
  } else if (certType === "TPPD_CROSS") {
    docTypeTitle = "CROSS-BORDER MOTOR TRANSIT & LIABILITY CERTIFICATE";
    docSubtitle = "Third-Party Property Damage (TPPD) & Territorial Scope";
    undertakingTitle = "Cross-Border Transit Undertaking (West Malaysia · Singapore · Thailand)";
    undertakingBody = "We hereby certify that the statutory third-party liability and comprehensive insurance under this policy extends to cross-border journeys across West Malaysia, the Republic of Singapore, and southern Thailand (within 80 km of the Malaysian border) in compliance with international transit agreements and customs port entry.";
    statusBadgeLabel = "Cross-Border Endorsement Active";
  } else if (certType === "FLEET_AUTH") {
    docTypeTitle = "COMMERCIAL FLEET & AUTHORIZED DRIVER ENDORSEMENT";
    docSubtitle = "Corporate Fleet Coverage & Authorized Operation Evidence";
    undertakingTitle = "Commercial Fleet Statutory Undertaking";
    undertakingBody = "We hereby certify that the vehicle described herein is covered under an authorized commercial/corporate policy schedule. Valid for corporate fleet operations, logistics delivery, and municipal transport inspections with authorized driver coverage.";
    statusBadgeLabel = "Fleet Authorization Active";
  } else if (certType === "COC_BANK" || certType === "COC_FINANCE") {
    docTypeTitle = "CERTIFICATE OF CURRENCY (MORTGAGEE / BANK LOSS PAYEE)";
    docSubtitle = "Official Evidence of Cover for Banking Institutions";
    undertakingTitle = "Bank Loss Payee Undertaking & Mortgage Clause";
    undertakingBody = "We hereby confirm that the undermentioned commercial insurance policy is in full force and effect. The interest of the Mortgagee / Financing Bank named below is recorded as First Loss Payee with standard statutory non-cancellation undertaking.";
    statusBadgeLabel = "Bank Clause Active & Noted";
  } else if (isMotor) {
    docTypeTitle = options.certTypeTitle || (isSg ? "GIA STATUTORY MOTOR COVER NOTE" : "PIAM STATUTORY MOTOR COVER NOTE");
    docSubtitle = isSg ? "Under Motor Vehicles (Third-Party Risks and Compensation) Act (Cap. 189)" : "Road Transport Act 1987 (Act 333) & JPJ MySIKAP Evidence";
    undertakingTitle = isSg ? "Statutory Undertaking — Motor Vehicles Third-Party Risks" : "Statutory Undertaking & JPJ Road Tax Evidence";
    undertakingBody = isSg
      ? "We hereby certify that this Cover Note is issued in accordance with the provisions of the Motor Vehicles (Third-Party Risks and Compensation) Act (Cap. 189). It certifies that an insurance policy covering the statutory liabilities required by law is in full force and effect."
      : "We hereby certify that this Cover Note is issued in accordance with the provisions of Part IV of the Road Transport Act 1987 (Act 333) and the Insurance Act 1996. It serves as official evidence of statutory motor insurance cover for Jabatan Pengangkutan Jalan (JPJ MySIKAP) road tax renewal and vehicle inspection pending delivery of the master policy schedule.";
    statusBadgeLabel = "e-Cover Note Active & Transmitted";
  } else if (certFamily === "credit" || ptCert.includes("trade credit") || ptCert.includes("credit insurance")) {
    docTypeTitle = options.certTypeTitle || "TRADE CREDIT INSURANCE & RECEIVABLES INDEMNITY CERTIFICATE";
    docSubtitle = isSg ? "Commercial Accounts Receivable Protection & Insolvency · MAS Compliant" : "Commercial Accounts Receivable Protection & Insolvency · BNM Compliant";
    undertakingTitle = "Trade Credit Receivables & Buyer Default Undertaking";
    undertakingBody = "We hereby certify that Trade Credit Insurance is active and in full force under the master policy schedule. This certificate guarantees indemnity against non-payment risks, commercial buyer insolvency, and protracted default on approved credit limits and sales terms.";
    statusBadgeLabel = "Credit Cover Active & Bound";
  } else if (certFamily === "money" || ptCert.includes("money")) {
    docTypeTitle = options.certTypeTitle || "STATUTORY MONEY INSURANCE & CASH-IN-TRANSIT COVER NOTE";
    docSubtitle = isSg ? "Transit & Locked Safe Security · MAS Statutory Evidence" : "Transit & Locked Safe Security · BNM Statutory Evidence";
    undertakingTitle = "Money-in-Transit & Safe Security Undertaking";
    undertakingBody = "We hereby certify that Money Insurance is in full force and effect covering loss of money in transit (AOT), within designated business banking routes, inside locked safes and strongrooms outside business hours, and damage to safe receptacles.";
    statusBadgeLabel = "Money & Safe Cover Bound";
  } else if (ptCert.includes("directors") || ptCert.includes("d&o") || ptCert.includes("management liability")) {
    docTypeTitle = options.certTypeTitle || "DIRECTORS & OFFICERS (D&O) LIABILITY CERTIFICATE OF CURRENCY";
    docSubtitle = isSg ? "Companies Act · Corporate Governance & Board Indemnity" : "Companies Act 2016 · Corporate Governance & Board Indemnity";
    undertakingTitle = "Executive Board Management & Defense Undertaking";
    undertakingBody = "We hereby certify that Directors & Officers Liability insurance is in full force and effect protecting past, present, and future directors and executive officers against wrongful acts, regulatory inquiries, investigation costs, and defense expenses incurred in their corporate managerial capacity.";
    statusBadgeLabel = "D&O Board Protection In-Force";
  } else if (ptCert.includes("professional indemnity") || ptCert.includes("errors & omissions") || ptCert.includes("pi")) {
    docTypeTitle = options.certTypeTitle || "PROFESSIONAL INDEMNITY (PI) CERTIFICATE OF CURRENCY";
    docSubtitle = "Civil Liability & Professional Negligence Indemnity Evidence";
    undertakingTitle = "Professional Duty of Care & Civil Liability Undertaking";
    undertakingBody = "We hereby certify that Professional Indemnity insurance is in full force and effect covering legal defense costs and compensatory damages arising from any negligent act, error, omission, or breach of professional duty in the conduct of professional practice.";
    statusBadgeLabel = "PI Civil Liability Active";
  } else if (ptCert.includes("malpractice") || ptCert.includes("clinical") || ptCert.includes("medical practitioner")) {
    docTypeTitle = options.certTypeTitle || "MEDICAL MALPRACTICE LIABILITY CERTIFICATE OF CURRENCY";
    docSubtitle = isSg ? "Singapore Medical Council (SMC) Registered Practice Evidence" : "Medical Act 1971 · Malaysian Medical Council (MMC) Registered Practice";
    undertakingTitle = "Medical Practitioner & Clinical Indemnity Undertaking";
    undertakingBody = "We hereby certify that Medical Malpractice Liability insurance is in full force and effect covering qualified medical practitioners and healthcare clinical staff against claims of bodily injury, misdiagnosis, or treatment negligence arising from professional healthcare services.";
    statusBadgeLabel = "MMC Healthcare Indemnity Active";
  } else if (ptCert.includes("employer's liability") || ptCert.includes("employers' liability")) {
    docTypeTitle = options.certTypeTitle || "EMPLOYER'S COMMON LAW LIABILITY CERTIFICATE OF INSURANCE";
    docSubtitle = "Occupational Safety & Common Law Employment Liability";
    undertakingTitle = "Employer's Common Law Liability Undertaking";
    undertakingBody = "We hereby certify that Employer's Liability insurance is in full force and effect indemnifying the insured against legal liability under common law and statute for damages in respect of bodily injury or disease sustained by employees arising out of and in the course of employment.";
    statusBadgeLabel = "Common Law EL Active";
  } else if (ptCert.includes("foreign") || ptCert.includes("fwcs") || ptCert.includes("skhppa")) {
    docTypeTitle = options.certTypeTitle || "FOREIGN WORKERS COMPENSATION SCHEME (FWCS / SKHPPA) CERTIFICATE";
    docSubtitle = "Immigration Act 1959/63 · Statutory Mandatory Foreign Worker Security";
    undertakingTitle = "Foreign Workers Statutory Immigration Undertaking";
    undertakingBody = "We hereby certify that Foreign Workers Compensation Scheme (FWCS) and Skim Kemasukan Hospital & Pembedahan Pekerja Asing (SKHPPA) insurance is in full force in compliance with the Ministry of Human Resources and Immigration Department of Malaysia statutory guidelines.";
    statusBadgeLabel = "Immigration & KSM Verified";
  } else if (certFamily === "workforce" || ptCert.includes("workmen") || ptCert.includes("wca") || ptCert.includes("wica")) {
    docTypeTitle = options.certTypeTitle || (isSg ? "WORK INJURY COMPENSATION (WICA) STATUTORY CERTIFICATE" : "STATUTORY WORKMEN'S COMPENSATION (WCA) CERTIFICATE");
    docSubtitle = isSg ? "Work Injury Compensation Act 2019 (WICA) · MOM Statutory Schedule" : "Workmen's Compensation Act 1952 (Act 273) · Statutory Labour Evidence";
    undertakingTitle = "Statutory Workforce & Labour Protection Undertaking";
    undertakingBody = isSg
      ? "We hereby certify that this Policy complies with the mandatory requirements of the Work Injury Compensation Act 2019 (WICA) and Ministry of Manpower (MOM) regulations for all declared employees and manual workers."
      : "We hereby certify that this Policy complies with the statutory requirements of the Workmen's Compensation Act 1952 (Act 273) for all covered workers and manual labourers, guaranteeing statutory medical expenses, permanent disability benefits, and death compensation.";
    statusBadgeLabel = "WCA Statutory Labour Compliant";
  } else if (certFamily === "bonds" || ptCert.includes("bond") || ptCert.includes("surety") || ptCert.includes("guarantee")) {
    docTypeTitle = options.certTypeTitle || "PERFORMANCE BOND & FINANCIAL GUARANTEE CERTIFICATE OF COVER";
    docSubtitle = "Statutory Tender & Contract Performance Surety Facility";
    undertakingTitle = "Performance Bond & Contract Surety Undertaking";
    undertakingBody = "We hereby confirm that an irrevocable Performance Bond / Guarantee facility has been duly established and executed in favour of the named Obligee/Beneficiary for the faithful performance of the contract covenants described herein.";
    statusBadgeLabel = "Bond Guarantee Executed & Bound";
  } else if (certFamily === "marine" || ptCert.includes("marine") || ptCert.includes("cargo") || certType === "MARINE_CARGO" || certType === "MARINE_LOG") {
    docTypeTitle = options.certTypeTitle || "MARINE CARGO & TRANSIT STATUTORY COVER NOTE";
    docSubtitle = isSg ? "PSA Singapore & Singapore Customs Clearance Evidence" : "Royal Malaysian Customs & Port Klang Clearance Evidence";
    undertakingTitle = "Marine Cargo Transit Statutory Declaration";
    undertakingBody = "We hereby certify that Marine Cargo & Transit insurance is in full force and effect under Institute Cargo Clauses (A) 1/1/82. This document is issued as official evidence of cover for customs import/export clearance and cargo port release pending master policy delivery.";
    statusBadgeLabel = "Marine Cover Active & Certified for Customs";
  } else if (certFamily === "engineering" || ptCert.includes("contractor") || ptCert.includes("erection") || ptCert.includes("(car)") || ptCert.includes("car ") || ptCert.includes(" car") || ptCert.includes("ear") || certType === "CAR_LIAB") {
    docTypeTitle = options.certTypeTitle || (ptCert.includes("erection") || ptCert.includes("ear") ? "ERECTION ALL RISKS (EAR) & TESTING CERTIFICATE OF INSURANCE" : "CONTRACTOR'S ALL RISKS (CAR) & PRINCIPAL INDEMNITY CERTIFICATE");
    docSubtitle = "JKR / CIDB Tender Compliant Engineering Cover Note";
    undertakingTitle = "Engineering Contract Works & Principal Indemnity Undertaking";
    undertakingBody = "We hereby certify that Engineering All Risks insurance is in full force and effect in compliance with Jabatan Kerja Raya (JKR) / CIDB statutory tender standards, incorporating Indemnity to Principal, Cross-Liability protection, and testing & maintenance coverage.";
    statusBadgeLabel = "CIDB / JKR Tender Compliant";
  } else if (certFamily === "healthcare" || ptCert.includes("group medical") || ptCert.includes("ghs") || ptCert.includes("gtl")) {
    docTypeTitle = options.certTypeTitle || "CORPORATE GROUP MEDICAL (GHS/GTL) EMPLOYEE BENEFIT CERTIFICATE";
    docSubtitle = "Corporate Employee Healthcare & Hospitalization Scheme Evidence";
    undertakingTitle = "Group Employee Healthcare & Hospitalization Undertaking";
    undertakingBody = "We hereby certify that Corporate Group Hospitalization and Surgical (GHS / GTL) insurance is active and in full force covering eligible employee lives for inpatient hospital care, surgical treatment, and outpatient medical benefits.";
    statusBadgeLabel = "Employee Panel Healthcare Active";
  } else if (ptCert.includes("package") || ptCert.includes("combined")) {
    docTypeTitle = options.certTypeTitle || "COMMERCIAL COMBINED PACKAGE MASTER CERTIFICATE OF CURRENCY";
    docSubtitle = "Multi-Location Property, Business Interruption & Endorsed Perils";
    undertakingTitle = "Commercial Combined Comprehensive Multi-Peril Undertaking";
    undertakingBody = "We hereby certify that comprehensive Commercial Combined Package coverage is in full force and effect covering multi-location property, plant, machinery, stock, business interruption, and endorsed liability perils.";
    statusBadgeLabel = "Package Cover Active & Bound";
  } else if (certFamily === "liability" || ptCert.includes("public liability") || ptCert.includes("product") || ptCert.includes("cgl")) {
    docTypeTitle = options.certTypeTitle || "COMMERCIAL PUBLIC & PRODUCTS LIABILITY CERTIFICATE OF CURRENCY";
    docSubtitle = "Commercial General Liability & Statutory Third-Party Indemnity";
    undertakingTitle = "Public & Products Third-Party Indemnity Undertaking";
    undertakingBody = "We hereby certify that Commercial General Liability insurance is in full force and effect indemnifying against legal liability for third-party accidental bodily injury and property damage occurring within territorial limits during the policy period.";
    statusBadgeLabel = "Public Liability Active & Bound";
  } else if (ptCert.includes("burglary") || ptCert.includes("theft")) {
    docTypeTitle = options.certTypeTitle || "BURGLARY & COMMERCIAL THEFT STATUTORY COVER NOTE";
    docSubtitle = "Business Contents, Stock & Forcible Entry Protection Evidence";
    undertakingTitle = "Commercial Burglary & Theft Undertaking";
    undertakingBody = "We hereby certify that Burglary & Theft insurance is in full force and effect covering business stock, contents, and equipment against loss or damage following violent and forcible entry or exit from the insured premises.";
    statusBadgeLabel = "Burglary Cover Active & Bound";
  } else if (ptCert.includes("iar") || ptCert.includes("industrial all risk")) {
    docTypeTitle = options.certTypeTitle || "INDUSTRIAL ALL RISK (IAR) COMPREHENSIVE PROPERTY CERTIFICATE";
    docSubtitle = "All Risks Physical Loss/Damage & Business Interruption Interim Cover";
    undertakingTitle = "Industrial All Risks Comprehensive Undertaking";
    undertakingBody = "We hereby certify that Industrial All Risk (IAR) insurance is in full force and effect covering physical loss or damage to commercial property, machinery, and stock, together with business interruption indemnity.";
    statusBadgeLabel = "IAR Comprehensive Cover Bound";
  } else if (ptCert.includes("fire") || ptCert.includes("peril") || certType === "PIAM_FIRE") {
    docTypeTitle = options.certTypeTitle || "PIAM STATUTORY COVER NOTE (FIRE & COMMERCIAL PROPERTY)";
    docSubtitle = isSg ? "Interim Official Evidence of Insurance · Revised Property Tariff" : "Insurance Act 1996 · Revised Fire Tariff Interim Cover Note";
    undertakingTitle = "Statutory Tariff Interim Cover Note";
    undertakingBody = "We hereby certify that the undermentioned commercial property insurance policy is in full force and effect under the Insurance Act 1996 and PIAM Revised Fire Tariff guidelines. This document serves as official interim evidence of cover for commercial property, plant, and stock.";
    statusBadgeLabel = "Standard Tariff Compliant";
  } else {
    docTypeTitle = options.certTypeTitle || (isSg ? "Certificate of Currency" : "PIAM Statutory Cover Note");
    docSubtitle = isSg ? "Interim Official Evidence of Insurance" : "Official Interim Cover Note & Evidence of Cover";
    undertakingTitle = "Statutory Undertaking & Proof of Coverage";
    undertakingBody = "We hereby certify that the undermentioned insurance policy is in full force and effect under the Insurance Act and statutory guidelines. This Certificate serves as official evidence of cover pending delivery of the master policy schedule.";
    statusBadgeLabel = "Standard Tariff Compliant";
  }

  const specializedCommercialSchedule = !isMotor 
    ? renderSpecializedCommercialScheduleHtml(policy, qdCert, currencyCode, currencySymbol)
    : "";

  const qrSettings = options.qrSettings || agency.certificateSettings?.qrSettings || agency.qrSettings || {};
  const websiteUrl = options.websiteUrl || agency.website || agency.generalSettings?.website || agency.agencyWebsite;

  const qrInfo = resolveDocumentQr({
    phone: agencyPhone,
    policyNo: certNo,
    clientName,
    agencyName,
    docType: isMotor ? "PIAM Motor Cover Note" : "Certificate of Currency & Cover Note",
    qrSettings,
    websiteUrl,
  });

  return `
    <div class="doc-header" style="display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; border-bottom: 2.5px solid #0f172a; padding-bottom: 12px; margin-bottom: 16px; width: 100%;">
      <div class="header-broker-info" style="flex: 1 1 52%; min-width: 280px; max-width: 55%; flex-shrink: 0;">
        <div class="agency-title" style="white-space: nowrap; font-size: 18px; font-weight: 800; color: #0f172a; letter-spacing: -0.3px;">${escapeHtml(agencyName)}</div>
        <div class="agency-sub" style="font-size: 10.5px; color: #475569; margin-top: 3px; line-height: 1.35; white-space: normal;">
          <strong>${escapeHtml(brokerName)}</strong> · ${escapeHtml(licenseNo)}
          <br/>
          ${escapeHtml(agencyPhone)} · ${escapeHtml(agencyEmail)} · Regulated by ${escapeHtml(regulatorName)} (${association})
        </div>
      </div>
      <div class="header-doc-info" style="flex: 0 1 48%; max-width: 48%; display: flex; align-items: flex-start; justify-content: flex-end; gap: 10px;">
        ${qrInfo?.svg ? `
          <div class="qr-badge-card" style="display: flex; align-items: center; gap: 6px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 3px 6px; flex-shrink: 0;">
            ${qrInfo.svg}
            <div>
              <div style="font-size: 8px; font-weight: 800; text-transform: uppercase; color: #0284c7; letter-spacing: 0.3px;">Statutory e-Check</div>
              <div style="font-size: 7.5px; color: #64748b; line-height: 1.2; margin-top: 1px;">Official Certificate<br/>&amp; Cover Note</div>
            </div>
          </div>
        ` : ''}
        <div class="doc-badge" style="text-align: right; max-width: 300px;">
          <div class="doc-type-title" style="font-size: 13.5px; font-weight: 800; color: #0284c7; text-transform: uppercase; letter-spacing: 0.3px; line-height: 1.25; white-space: normal; word-break: normal;">${escapeHtml(docTypeTitle)}</div>
          <div style="font-size: 9px; font-weight: 700; color: #64748b; margin-top: 1px;">${escapeHtml(docSubtitle)}</div>
          <div class="doc-ref" style="font-size: 11.5px; color: #0f172a; font-family: monospace; font-weight: 700; margin-top: 3px; background: #f1f5f9; padding: 2px 7px; border-radius: 4px; display: inline-block; border: 1px solid #cbd5e1; white-space: nowrap;">Ref: ${escapeHtml(certNo)}</div>
          <div class="agency-sub" style="margin-top: 2px; font-size: 9.5px;">Issued: <strong>${fmtDate(new Date())}</strong></div>
        </div>
      </div>
    </div>

    <div class="card" style="margin-bottom: 12px; background: #ffffff; border-left: 3.5px solid ${isMotor ? '#0284c7' : '#16a34a'};">
      <div style="font-size: 11px; font-weight: 800; color: #0f172a; text-transform: uppercase; margin-bottom: 3px;">
        ${escapeHtml(undertakingTitle)}
      </div>
      <p style="font-size: 10.5px; color: #334155; line-height: 1.45; margin: 0;">
        ${escapeHtml(undertakingBody)}
      </p>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-title">${isCorporate ? "Named Insured Enterprise" : "Named Insured Person"}</div>
        <div class="field-row">
          <span class="field-label">${isCorporate ? "Company Name:" : "Insured Name:"}</span>
          <span class="field-value font-bold">${escapeHtml(clientName)}</span>
        </div>
        <div class="field-row">
          <span class="field-label">${isCorporate ? (isSg ? "UEN / Reg No:" : "SSM Reg No:") : (isSg ? "NRIC / FIN No:" : "NRIC / MyKad No:")}</span>
          <span class="field-value font-mono font-bold">${escapeHtml(regId)}</span>
        </div>
        <div class="field-row">
          <span class="field-label">${isCorporate ? (isSg ? "GST Reg ID:" : "SST Reg ID:") : "Status / Occupation:"}</span>
          <span class="field-value ${isCorporate ? 'font-mono' : ''}">${escapeHtml(taxId)}</span>
        </div>
        ${clientContact ? `
          <div class="field-row">
            <span class="field-label">Contact Channels:</span>
            <span class="field-value" style="font-size: 10px;">${escapeHtml(clientContact)}</span>
          </div>
        ` : ''}
        <div class="field-row">
          <span class="field-label">${isCorporate ? "Business Address:" : "Residential / Risk Address:"}</span>
          <span class="field-value">${escapeHtml(clientAddress)}</span>
        </div>
      </div>

      <div class="card">
        <div class="card-title">Policy &amp; Underwriting Security</div>
        <div class="field-row">
          <span class="field-label">Principal Insurer:</span>
          <span class="field-value font-bold" style="color: #0284c7;">${escapeHtml(insurer)}</span>
        </div>
        <div class="field-row">
          <span class="field-label">Master Policy No:</span>
          <span class="field-value font-mono font-bold">${escapeHtml(carrierPolicyNo || policyNo)}</span>
        </div>
        ${carrierPolicyNo ? `
          <div class="field-row">
            <span class="field-label">Brokerage File Ref:</span>
            <span class="field-value font-mono text-muted" style="color: #64748b;">${escapeHtml(policyNo)}</span>
          </div>
        ` : ''}
        <div class="field-row">
          <span class="field-label">Class of Insurance:</span>
          <span class="field-value font-bold">${escapeHtml(policyType)}</span>
        </div>
        <div class="field-row">
          <span class="field-label">Period of Insurance:</span>
          <span class="field-value font-bold">${fmtDate(policy.effectiveDate || policy.effective_date || policy.startDate || policy.start_date)} to ${fmtDate(policy.expiryDate || policy.expiry_date || policy.endDate || policy.end_date)}</span>
        </div>
        <div class="field-row">
          <span class="field-label">Statutory Status:</span>
          <span class="field-value"><strong style="color: #15803d;">${escapeHtml(statusBadgeLabel)}</strong></span>
        </div>
      </div>
    </div>

    ${isMotor ? `
      <!-- SCHEDULE OF MOTOR VEHICLE PARTICULARS -->
      <div class="card" style="margin-bottom: 12px;">
        <div class="card-title" style="display: flex; justify-content: space-between; align-items: center;">
          <span>Schedule of Motor Vehicle Particulars</span>
          <span style="font-size: 9.5px; font-weight: 700; color: #0284c7; background: #e0f2fe; padding: 2px 7px; border-radius: 4px; font-family: monospace;">
            PLATE: ${escapeHtml(veh.regNo)}
          </span>
        </div>

        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px 16px;">
          <div class="field-row">
            <span class="field-label">Registration No (Plate):</span>
            <span class="field-value font-mono font-bold" style="font-size: 12px; color: #0f172a;">${escapeHtml(veh.regNo)}</span>
          </div>
          <div class="field-row">
            <span class="field-label">Make &amp; Model:</span>
            <span class="field-value font-bold">${escapeHtml(veh.year ? `${veh.year} ` : '')}${escapeHtml(veh.make)} ${escapeHtml(veh.model)}</span>
          </div>
          <div class="field-row">
            <span class="field-label">Chassis / VIN No:</span>
            <span class="field-value font-mono font-bold">${escapeHtml(veh.vin)}</span>
          </div>
          <div class="field-row">
            <span class="field-label">Engine Number:</span>
            <span class="field-value font-mono font-bold">${escapeHtml(veh.engineNo)}</span>
          </div>
          <div class="field-row">
            <span class="field-label">Engine Capacity:</span>
            <span class="field-value font-bold">${escapeHtml(veh.cubicCapacity ? `${veh.cubicCapacity} cc` : "1,498 cc")}</span>
          </div>
          <div class="field-row">
            <span class="field-label">Agreed Value / Sum Insured:</span>
            <span class="field-value font-bold" style="font-size: 12px; color: #0284c7;">${currencySymbol} ${Number(veh.marketValue || sumInsured || 92000).toLocaleString(isSg ? "en-SG" : "en-MY")}</span>
          </div>
          <div class="field-row">
            <span class="field-label">Type of Coverage:</span>
            <span class="field-value font-bold">${escapeHtml(veh.coverType)} (Private Car Tariff)</span>
          </div>
          <div class="field-row">
            <span class="field-label">No Claim Discount (NCD):</span>
            <span class="field-value font-bold" style="color: #15803d;">${escapeHtml(veh.ncd || "0%")} Entitlement</span>
          </div>
          <div class="field-row">
            <span class="field-label">Own Damage Excess:</span>
            <span class="field-value font-bold">${currencySymbol} ${escapeHtml(veh.excess || "400.00")}</span>
          </div>
          <div class="field-row">
            <span class="field-label">Limitations as to Use:</span>
            <span class="field-value">Private, Social, Domestic &amp; Pleasure</span>
          </div>
          <div class="field-row" style="grid-column: span 2;">
            <span class="field-label">Persons Entitled to Drive:</span>
            <span class="field-value">The Policyholder and any authorized person with a valid driving licence</span>
          </div>
        </div>

        <div style="display: flex; gap: 6px; flex-wrap: wrap; margin-top: 8px; padding-top: 6px; border-top: 1px solid #e2e8f0;">
          ${veh.hasSpecialPerils ? '<span class="pill pill-green">Special Perils (Flood/Storm): Included</span>' : ''}
          ${veh.hasTowing ? '<span class="pill pill-green">24/7 Roadside Towing: Active</span>' : ''}
          ${veh.paCoverage ? `<span class="pill pill-green">Driver PA: ${escapeHtml(veh.paCoverage)}</span>` : ''}
          <span class="pill pill-green">Panel Workshop: ${escapeHtml(veh.workshopType || "Authorized Panel")}</span>
          <span class="pill pill-green">Premium Status: Paid &amp; Bound in Full</span>
        </div>

        ${certType === "COC_MOTOR" ? `
          <div style="margin-top: 8px; padding: 6px 10px; background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 6px; font-size: 9.5px; color: #166534; line-height: 1.35;">
            <strong>FINANCIER / HIRE PURCHASE ENDORSEMENT (CLAUSE 89):</strong> It is noted and agreed that the Financier named herein is the owner of the vehicle under a Hire-Purchase Agreement. Any total loss / constructive loss claim proceeds shall be payable to the Financier.
          </div>
        ` : ''}

        ${certType === "TPPD_CROSS" ? `
          <div style="margin-top: 8px; padding: 6px 10px; background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 6px; font-size: 9.5px; color: #1e40af; line-height: 1.35;">
            <strong>CROSS-BORDER TERRITORIAL EXTENSION:</strong> Geographical scope includes West Malaysia, Republic of Singapore, and Southern Thailand (within 80km of the border). Compulsory third-party bodily injury and property damage limits active for customs and checkpoint entry.
          </div>
        ` : ''}

        ${certType === "FLEET_AUTH" ? `
          <div style="margin-top: 8px; padding: 6px 10px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 9.5px; color: #334155; line-height: 1.35;">
            <strong>FLEET AUTHORIZATION &amp; DISPATCH:</strong> Permitted for business transit, logistics, commercial carriage of goods, and authorized corporate driver operation across Malaysia.
          </div>
        ` : ''}
      </div>
    ` : specializedCommercialSchedule ? `
      <!-- SPECIALIZED COMMERCIAL SCHEDULE -->
      <div class="card" style="margin-bottom: 12px; padding: 10px 14px; background: #ffffff;">
        ${specializedCommercialSchedule}
      </div>
    ` : (certType === "MARINE_CARGO" || certType === "MARINE_LOG") ? `
      <!-- SCHEDULE OF MARINE CARGO & TRANSIT PARTICULARS -->
      <div class="card" style="margin-bottom: 12px;">
        <div class="card-title" style="display: flex; justify-content: space-between; align-items: center;">
          <span>Schedule of Marine Transit &amp; Cargo Particulars</span>
          <span style="font-size: 9.5px; font-weight: 700; color: #0284c7; background: #e0f2fe; padding: 2px 7px; border-radius: 4px; font-family: monospace;">
            VOYAGE / CONVEYANCE
          </span>
        </div>

        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px 16px;">
          <div class="field-row">
            <span class="field-label">Conveyance / Vessel Name:</span>
            <span class="field-value font-bold">${escapeHtml(policy.vesselName || policy.conveyance || "MV PelSure Ocean Express / Scheduled Freight Flight")}</span>
          </div>
          <div class="field-row">
            <span class="field-label">Voyage / Transit Route:</span>
            <span class="field-value font-bold">${escapeHtml(policy.voyage || "Port Klang (MYPKG) to Singapore (SGSIN) / Port of Discharge")}</span>
          </div>
          <div class="field-row">
            <span class="field-label">Bill of Lading / AWB Ref:</span>
            <span class="field-value font-mono font-bold">${escapeHtml(policy.blNumber || "BL-PKG-2026-09281")}</span>
          </div>
          <div class="field-row">
            <span class="field-label">Cargo Description:</span>
            <span class="field-value font-bold">${escapeHtml(policy.cargoDescription || "General Commercial Merchandise & Containerized Goods")}</span>
          </div>
          <div class="field-row">
            <span class="field-label">Marine Sum Insured (CIF + 10%):</span>
            <span class="field-value font-bold" style="font-size: 12px; color: #0284c7;">${currencySymbol} ${Number(sumInsured).toLocaleString(isSg ? "en-SG" : "en-MY")}</span>
          </div>
          <div class="field-row">
            <span class="field-label">Deductible / Average:</span>
            <span class="field-value font-bold">${currencySymbol} 1,000.00 each and every loss</span>
          </div>
          <div class="field-row" style="grid-column: span 2;">
            <span class="field-label">Applicable Marine Clauses:</span>
            <span class="field-value font-bold">Institute Cargo Clauses (A) 1/1/82, Institute War Clauses (Cargo), Institute Strikes Clauses (Cargo)</span>
          </div>
        </div>

        <div style="display: flex; gap: 6px; flex-wrap: wrap; margin-top: 8px; padding-top: 6px; border-top: 1px solid #e2e8f0;">
          <span class="pill pill-green">Customs Clearance: Approved</span>
          <span class="pill pill-green">Port Release: Authorized</span>
          <span class="pill pill-green">Surveyor: Lloyd's Agency / Panel Marine Adjuster</span>
          <span class="pill pill-green">Premium Status: Paid &amp; Bound</span>
        </div>
      </div>
    ` : certType === "CAR_LIAB" ? `
      <!-- SCHEDULE OF CONTRACT WORKS & PRINCIPAL INDEMNITY -->
      <div class="card" style="margin-bottom: 12px;">
        <div class="card-title" style="display: flex; justify-content: space-between; align-items: center;">
          <span>Schedule of Contract Works &amp; Principal Indemnity</span>
          <span style="font-size: 9.5px; font-weight: 700; color: #0284c7; background: #e0f2fe; padding: 2px 7px; border-radius: 4px; font-family: monospace;">
            JKR / CIDB WORKS
          </span>
        </div>

        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px 16px;">
          <div class="field-row" style="grid-column: span 2;">
            <span class="field-label">Contract / Project Title:</span>
            <span class="field-value font-bold">${escapeHtml(policy.projectTitle || policy.planName || "Civil Engineering, Structural Renovation & Infrastructure Works")}</span>
          </div>
          <div class="field-row" style="grid-column: span 2;">
            <span class="field-label">Contract Site Location:</span>
            <span class="field-value">${escapeHtml(clientAddress || "Designated Contract Site, Malaysia")}</span>
          </div>
          <div class="field-row">
            <span class="field-label">Principal / Employer:</span>
            <span class="field-value font-bold">${escapeHtml(options.certificateHolderName || "Jabatan Kerja Raya (JKR) / Project Principal")}</span>
          </div>
          <div class="field-row">
            <span class="field-label">Main Contractor:</span>
            <span class="field-value font-bold">${escapeHtml(clientName)}</span>
          </div>
          <div class="field-row">
            <span class="field-label">Section I (Contract Works):</span>
            <span class="field-value font-bold" style="font-size: 12px; color: #0284c7;">${currencySymbol} ${Number(sumInsured).toLocaleString(isSg ? "en-SG" : "en-MY")}</span>
          </div>
          <div class="field-row">
            <span class="field-label">Section II (Third Party Liability):</span>
            <span class="field-value font-bold" style="color: #0284c7;">${currencySymbol} 5,000,000 Any One Occurrence</span>
          </div>
          <div class="field-row" style="grid-column: span 2;">
            <span class="field-label">Endorsement Clauses Included:</span>
            <span class="field-value">Indemnity to Principal Clause, Cross Liability Clause, Waiver of Subrogation, 12 Months Defect Liability Period</span>
          </div>
        </div>

        <div style="display: flex; gap: 6px; flex-wrap: wrap; margin-top: 8px; padding-top: 6px; border-top: 1px solid #e2e8f0;">
          <span class="pill pill-green">Indemnity to Principal: Endorsed</span>
          <span class="pill pill-green">Cross Liability: Active</span>
          <span class="pill pill-green">Waiver of Subrogation: Granted</span>
          <span class="pill pill-green">Tender Status: Verified</span>
        </div>
      </div>
    ` : `
      <!-- SCHEDULE OF COMMERCIAL SUM INSURED & PERILS -->
      <div class="card" style="margin-bottom: 12px;">
        <div class="card-title">Schedule of Insured Property &amp; Tariff Perils</div>
        <div class="field-row">
          <span class="field-label">Situation of Risk / Premises:</span>
          <span class="field-value font-bold">${escapeHtml(
            Array.isArray(certCommercialLocations) && certCommercialLocations.length > 1
              ? certCommercialLocations.map((l, i) => `Site ${l.locationNumber || i + 1} (${l.locationName || `Site ${i + 1}`}): ${[l.riskAddress, l.riskCity, l.riskState].filter(Boolean).join(", ")}`).join(" · ")
              : (policy.riskAddress || clientAddress || "Designated Commercial Property, Malaysia")
          )}</span>
        </div>
        <div class="field-row">
          <span class="field-label">Total Sum Insured:</span>
          <span class="field-value font-bold" style="font-size: 13px; color: #0284c7;">${currencySymbol} ${Number(sumInsured).toLocaleString(isSg ? "en-SG" : "en-MY")}</span>
        </div>
        <div class="field-row">
          <span class="field-label">Property Breakdown:</span>
          <span class="field-value">${
            (bCommercialSum > 0 || pCommercialSum > 0)
              ? `Building: ${currencySymbol} ${bCommercialSum.toLocaleString(isSg ? "en-SG" : "en-MY")} · Plant, Machinery &amp; Stock: ${currencySymbol} ${pCommercialSum.toLocaleString(isSg ? "en-SG" : "en-MY")}`
              : `Building: ${currencySymbol} ${(Number(sumInsured) * 0.75).toLocaleString(isSg ? "en-SG" : "en-MY")} · Plant, Machinery &amp; Stock: ${currencySymbol} ${(Number(sumInsured) * 0.25).toLocaleString(isSg ? "en-SG" : "en-MY")}`
          }</span>
        </div>
        <div class="field-row">
          <span class="field-label">Insured Perils:</span>
          <span class="field-value">Standard Fire, Lightning, Domestic Explosion, Aircraft Damage, Bursting of Pipes, Storm, Tempest &amp; Flood</span>
        </div>
        <div class="field-row">
          <span class="field-label">Tariff Warranty &amp; Average:</span>
          <span class="field-value">Subject to PIAM Revised Fire Tariff Warranties &amp; 85% Condition of Average</span>
        </div>
        <div class="field-row">
          <span class="field-label">Territorial Limits:</span>
          <span class="field-value">${isSg ? "Republic of Singapore &amp; West Malaysia" : "Malaysia &amp; Territorial Waters"}</span>
        </div>
      </div>
    `}

    <div class="card" style="margin-bottom: 12px; background: #fafafa;">
      <div class="card-title">
        ${isMotor 
          ? (certType === "COC_MOTOR" ? "Hire-Purchase Financier (Clause 89) & Loss Payee Details" : "Financier / Certificate Holder Endorsements")
          : (certFamily === "bonds" || ptCert.includes("bond")
             ? "Principal Obligee / Beneficiary Endorsement Details"
             : (certFamily === "workforce" || ptCert.includes("workmen") || ptCert.includes("foreign") || ptCert.includes("employer")
                ? "Statutory Employer & Regulatory Body Endorsements"
                : (certFamily === "liability" || ptCert.includes("liability") || ptCert.includes("indemnity") || ptCert.includes("directors") || ptCert.includes("malpractice")
                   ? "Certificate Holder & Indemnified Party Endorsements"
                   : (certFamily === "credit" || ptCert.includes("credit")
                      ? "Named Buyers & Financing Institution Endorsements"
                      : (certFamily === "engineering" || ptCert.includes("contractor") || ptCert.includes("erection") || certType === "CAR_LIAB"
                         ? "Principal & Main Contractor Statutory Endorsements"
                         : (certFamily === "marine" || ptCert.includes("marine") || certType === "MARINE_CARGO"
                            ? "Consignee, Port Authority & Financial Interest Endorsements"
                            : "Mortgagee / Bank Loss Payee & Interested Parties"))))))}
      </div>
      <div class="field-row"><span class="field-label">Certificate Holder:</span><span class="field-value font-bold">${escapeHtml(options.certificateHolderName || (isMotor ? "To Whom It May Concern / Interested Parties" : "Mortgagee Bank / Interested Commercial Institution"))}</span></div>
      ${options.holderRole ? `<div class="field-row"><span class="field-label">Insurable Capacity:</span><span class="field-value font-bold" style="color: #0284c7;">${escapeHtml(options.holderRole)}</span></div>` : ''}
      ${options.certificateHolderAddress ? `<div class="field-row"><span class="field-label">Holder Address:</span><span class="field-value">${escapeHtml(options.certificateHolderAddress)}</span></div>` : ''}
      <div style="display: flex; gap: 8px; flex-wrap: wrap; margin-top: 6px; margin-bottom: 6px;">
        <span class="badge ${options.includeAddlInsured !== false ? 'badge-blue' : ''}">Additional Insured: ${options.includeAddlInsured !== false ? 'Included' : 'N/A'}</span>
        <span class="badge ${options.includeSubrogationWaived !== false ? 'badge-blue' : ''}">Waiver of Subrogation: ${options.includeSubrogationWaived !== false ? 'Applied' : 'N/A'}</span>
        <span class="badge ${options.includeLossPayee !== false ? 'badge-blue' : ''}">${isMotor ? 'Hire-Purchase / Loss Payee (Clause 89)' : 'Loss Payee / Mortgage Clause'}: ${options.includeLossPayee !== false ? 'Noted' : 'N/A'}</span>
        ${options.includeNonVitiation ? '<span class="badge badge-blue">Non-Vitiation Clause: Protected</span>' : ''}
        ${options.includeCrossLiability ? '<span class="badge badge-blue">Cross Liability: Included</span>' : ''}
      </div>
      <p style="font-size: 10px; color: #334155; line-height: 1.4; margin-top: 4px; margin-bottom: 0;">
        ${escapeHtml(options.remarks || (
          certType === "COC_MOTOR"
            ? `The interest of the named Financier (${options.certificateHolderName || "Auto Financing Institution"}) is recorded as owner of the motor vehicle under PIAM Clause 89. Notice of cancellation shall be provided in accordance with statutory requirements (${options.noticeDays || 30} Days Written Notice).`
            : certType === "TPPD_CROSS"
            ? `Cross-border vehicle insurance extension certified for West Malaysia, Singapore, and Thailand border areas with statutory indemnity limits.`
            : certFamily === "bonds" || ptCert.includes("bond")
            ? `Issued in favor of the named Obligee / Beneficiary for the faithful execution and fulfillment of the principal contract terms.`
            : certFamily === "workforce" || ptCert.includes("workmen") || ptCert.includes("foreign") || ptCert.includes("employer")
            ? `Valid statutory workforce certificate in compliance with statutory labour laws and employment regulatory standards.`
            : certFamily === "liability" || ptCert.includes("liability") || ptCert.includes("indemnity") || ptCert.includes("directors") || ptCert.includes("malpractice")
            ? `Certificate issued as official evidence of third-party civil / professional / corporate management liability coverage.`
            : certFamily === "credit" || ptCert.includes("credit")
            ? `Trade credit coverage valid for approved buyer accounts and designated credit terms.`
            : certFamily === "engineering" || ptCert.includes("contractor") || ptCert.includes("erection") || certType === "CAR_LIAB"
            ? `Indemnity to Principal and Cross-Liability clauses apply in favor of the Principal and Project Employer for the duration of the contract.`
            : certFamily === "marine" || ptCert.includes("marine") || certType === "MARINE_CARGO"
            ? `Valid for Royal Malaysian Customs clearance and Port Klang port terminal cargo release under Institute Cargo Clauses.`
            : isMotor
            ? `The interest of the certificate holder is noted on the motor policy schedule. Notice of cancellation: ${options.noticeDays || 30} Days Written Notice.`
            : `The interest of the named Financial Institution (${options.certificateHolderName || "Commercial Bank"}) as Mortgagee / First Loss Payee is noted on the policy schedule with standard statutory non-cancellation protection (${options.noticeDays || 30} Days Written Notice).`
        ))}
      </p>
    </div>

    ${renderCertificateSignAndSeal({ agency, brokerName, defaultTitle: isSg ? "Registered General Insurance Broker" : "Registered Corporate Insurance Broker" })}
  `;
}

/**
 * 🇮🇳 INDIA — IRDAI STATUTORY CERTIFICATE OF INSURANCE & INTERIM COVER NOTE
 */
export function generateIndiaIrdaiCertificateHtml(rawPolicy = {}, rawClient = {}, rawAgency = {}, rawOptions = {}) {
  const policy = rawPolicy || {};
  const client = rawClient || {};
  const agency = rawAgency || {};
  const options = rawOptions || {};

  const certNo = resolveCertificateNumber(policy, agency, options, "CN");
  const agencyName = agency.agencyName || agency.generalSettings?.agencyName || "PelSure Direct Insurance Brokers Pvt Ltd";
  const brokerName = agency.brokerName || agency.generalSettings?.brokerName || "Principal Officer & Broker";
  const agencyPhone = agency.phone || agency.generalSettings?.phone || "+91 99144 03242";
  const agencyEmail = agency.email || agency.generalSettings?.email || "commercial@pelsure.in";
  const irdaiLic = agency.licenseNo || "IRDAI Direct Broker Reg No: 912 (Valid till 2029) · CIN: U66000DL2024PTC19281";
  const gstin = agency.gstin || "GSTIN: 07AAACB1928F1Z5 · State Code: 07 (Delhi)";

  const clientName = client.displayName || client.name || client.fullName || client.businessName || policy.clientName || "Valued Enterprise Private Limited";
  const clientAddress = [client.addressLine1 || client.address, client.city, client.state, client.postalCode, "India"].filter(Boolean).join(", ");
  const clientPan = client.pan || "PAN: AABCP1928F";
  const clientGst = client.gstin || "GSTIN: 07AABCP1928F1Z2";

  const insurer = policy.insurer || policy.carrier || "HDFC ERGO General Insurance Company Limited";
  const policyNo = policy.policyNumber || policy.policyNo || policy.id || "POL-IN-2026-001804";
  const carrierPolicyNo = policy.carrierPolicyNo || policy.carrier_policy_no || policy.quoteData?.carrierPolicyNo || policy.data?.carrierPolicyNo || "";
  const policyType = policy.policyType || "Industrial All Risks & Standard Fire Package";
  const sumInsured = policy.sumInsured || 15000000;
  const sumInWords = fmtIndianCurrencyWords(sumInsured);

  const qrSettings = options.qrSettings || agency.certificateSettings?.qrSettings || agency.qrSettings || {};
  const websiteUrl = options.websiteUrl || agency.website || agency.generalSettings?.website || agency.agencyWebsite;

  const qrInfo = resolveDocumentQr({
    phone: agencyPhone,
    policyNo: certNo,
    clientName,
    agencyName,
    docType: "IRDAI Certificate & Cover Note",
    qrSettings,
    websiteUrl,
  });

  return `
    <div class="doc-header">
      <div>
        <div class="agency-title">${escapeHtml(agencyName)}</div>
        <div class="agency-sub">
          <strong>${escapeHtml(brokerName)}</strong> · ${escapeHtml(irdaiLic)}
          <br/>
          ${escapeHtml(gstin)} · ${escapeHtml(agencyPhone)} · ${escapeHtml(agencyEmail)}
        </div>
      </div>
      <div style="display: flex; align-items: center; gap: 12px;">
        ${qrInfo?.svg ? `
          <div class="qr-badge-card">
            ${qrInfo.svg}
            <div>
              <div style="font-size: 8.5px; font-weight: 800; text-transform: uppercase; color: #0284c7; letter-spacing: 0.3px;">IRDAI Portal Verified</div>
              <div style="font-size: 8px; color: #64748b; line-height: 1.2; margin-top: 1px;">Statutory Certificate<br/>&amp; Cover Note</div>
            </div>
          </div>
        ` : ''}
        <div class="doc-badge">
          <div class="doc-type-title">Certificate of Insurance</div>
          <div style="font-size: 9.5px; font-weight: 700; color: #64748b;">Official Interim Cover Note</div>
          <div class="doc-ref">Cover Note No: ${escapeHtml(certNo)}</div>
          <div class="agency-sub" style="margin-top: 2px;">Date of Issue: <strong>${fmtDate(new Date())}</strong></div>
        </div>
      </div>
    </div>

    <div class="card" style="margin-bottom: 12px; background: #ffffff; border-left: 3px solid #f97316;">
      <div style="font-size: 11px; font-weight: 800; color: #0f172a; text-transform: uppercase; margin-bottom: 3px;">Section 64VB Compliance Declaration (Insurance Act, 1938)</div>
      <p style="font-size: 10px; color: #334155; line-height: 1.45; margin: 0;">
        Certified that the full insurance premium has been collected and credited to the Insurer's designated account pursuant to <strong>Section 64VB of the Insurance Act, 1938</strong> prior to the assumption of risk. The undermentioned insurance policy is in full legal force and binding upon the insurer.
      </p>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-title">Insured Particulars &amp; Risk Location</div>
        <div class="field-row"><span class="field-label">Insured Name:</span><span class="field-value font-bold">${escapeHtml(clientName)}</span></div>
        <div class="field-row"><span class="field-label">Permanent Account No:</span><span class="field-value font-mono font-bold">${escapeHtml(clientPan)}</span></div>
        <div class="field-row"><span class="field-label">GST Identification No:</span><span class="field-value font-mono">${escapeHtml(clientGst)}</span></div>
        <div class="field-row"><span class="field-label">Risk / Factory Location:</span><span class="field-value">${escapeHtml(clientAddress)}</span></div>
      </div>

      <div class="card">
        <div class="card-title">Underwriting Security Particulars</div>
        <div class="field-row"><span class="field-label">General Insurance Co:</span><span class="field-value font-bold" style="color: #0284c7;">${escapeHtml(insurer)}</span></div>
        <div class="field-row"><span class="field-label">Policy / Docket No:</span><span class="field-value font-mono font-bold">${escapeHtml(carrierPolicyNo || policyNo)}</span></div>
        ${carrierPolicyNo ? `<div class="field-row"><span class="field-label">Brokerage System Ref:</span><span class="field-value font-mono text-muted" style="color: #64748b;">${escapeHtml(policyNo)}</span></div>` : ''}
        <div class="field-row"><span class="field-label">Class of Coverage:</span><span class="field-value font-bold">${escapeHtml(policyType)}</span></div>
        <div class="field-row"><span class="field-label">Period of Insurance:</span><span class="field-value font-bold">${fmtDate(policy.effectiveDate || policy.startDate)} (00:00 hrs) to ${fmtDate(policy.expiryDate || policy.expiryDate || policy.endDate)} (Midnight)</span></div>
      </div>
    </div>

    <div class="card" style="margin-bottom: 12px;">
      <div class="card-title">Sum Insured &amp; Valuation (Figures &amp; Words)</div>
      <div class="field-row"><span class="field-label">Total Sum Insured (₹):</span><span class="field-value font-bold" style="font-size: 13px; color: #0284c7;">₹ ${Number(sumInsured).toLocaleString("en-IN")}</span></div>
      <div class="field-row"><span class="field-label">Amount in Words:</span><span class="field-value font-bold" style="color: #0f172a;">${escapeHtml(sumInWords)}</span></div>
      <div class="field-row"><span class="field-label">Co-Insurance / Reinsurance:</span><span class="field-value">100% Primary Risk Assumption</span></div>
      <div class="field-row"><span class="field-label">Bank Hypothecation:</span><span class="field-value font-bold">Hypothecated to HDFC Bank / State Bank of India</span></div>
    </div>

    <div class="card" style="margin-bottom: 12px; background: #fafafa;">
      <div class="card-title">Statutory Duration &amp; Bank Endorsement</div>
      <p style="font-size: 10px; color: #334155; line-height: 1.4; margin: 0;">
        ${escapeHtml(options.remarks || "Statutory Validity: Valid for 60 days from date of issue or until delivery of the stamped master policy schedule, whichever is earlier. In the event of loss or damage, claim settlement proceeds shall be payable to the Financing Bank / Mortgagee in accordance with standard agreed bank clause.")}
      </p>
    </div>

    ${renderCertificateSignAndSeal({ agency, brokerName, defaultTitle: "Principal Officer & Authorized Signatory" })}
  `;
}

/**
 * 🇮🇳 INDIA — FORM 51 CERTIFICATE OF INSURANCE (RULE 141 OF CENTRAL MOTOR VEHICLES RULES, 1989)
 */
export function generateIndiaForm51CertificateHtml(rawPolicy = {}, rawClient = {}, rawAgency = {}, rawOptions = {}) {
  const policy = rawPolicy || {};
  const client = rawClient || {};
  const agency = rawAgency || {};
  const options = rawOptions || {};

  const certNo = resolveCertificateNumber(policy, agency, options, "F51");
  const agencyName = agency.agencyName || agency.generalSettings?.agencyName || "PelSure General Insurance Brokers Pvt Ltd";
  const brokerName = agency.brokerName || agency.generalSettings?.brokerName || "Principal Officer & Licensed Broker";
  const agencyPhone = agency.phone || agency.generalSettings?.phone || "+91 22 6100 8800";
  const irdaiRef = agency.licenseNo || "IRDAI/DB/782/2026 &bull; Valid Direct Broker";

  const clientName = client.displayName || client.name || client.fullName || client.businessName || policy.clientName || "Valued Vehicle Owner";
  const clientAddress = [client.addressLine1 || client.address, client.city, client.state, client.postalCode, "India"].filter(Boolean).join(", ");

  const insurer = policy.insurer || policy.carrier || "ICICI Lombard General Insurance Co. Ltd.";
  const irdaiRegNo = policy.carrierIrdaiNo || "IRDAI Regn. No. 115 &bull; CIN: L67200MH2000PLC129408";
  const policyNo = policy.carrierPolicyNo || policy.carrier_policy_no || policy.quoteData?.carrierPolicyNo || policy.data?.carrierPolicyNo || policy.policyNumber || policy.policyNo || "POL-IN-2026-0001";
  const brokerRef = policy.policyNumber || policy.policyNo || "POL-IN-2026-0001";
  const effDate = fmtDate(policy.effectiveDate || policy.startDate || new Date());
  const expDate = fmtDate(policy.expiryDate || policy.endDate || new Date(Date.now() + 365 * 86400000));

  const veh = resolveVehicleData(policy);
  const bankUtr = options.bankUtr || policy.bankUtr || "UTR-HDFC-2026-992182";
  const hypBank = options.hypothecationBank || policy.hypothecationBank || options.bankName || "State Bank of India / HDFC Bank Ltd";

  const qrSettings = options.qrSettings || agency.certificateSettings?.qrSettings || {};
  const qrInfo = resolveDocumentQr({
    phone: agencyPhone,
    policyNo: certNo,
    clientName,
    agencyName,
    docType: "Form 51 Motor Certificate",
    qrSettings,
    websiteUrl: agency.website,
  });

  return `
    <div class="document-studio-sheet" style="font-family: Arial, Helvetica, sans-serif; background: #ffffff; color: #000000; padding: 28px; max-width: 800px; margin: auto; border: 2px solid #000000; font-size: 9px; line-height: 1.3;">
      <!-- Header -->
      <div style="border-bottom: 2px solid #000; padding-bottom: 8px; margin-bottom: 12px; display: flex; justify-content: space-between; align-items: flex-start;">
        <div>
          <div style="font-size: 15px; font-weight: 900; letter-spacing: -0.2px; color: #000;">FORM 51 &mdash; CERTIFICATE OF INSURANCE</div>
          <div style="font-size: 8.5px; font-weight: bold; color: #333; margin-top: 1px;">
            [See Rule 141 of Central Motor Vehicles Rules, 1989]
          </div>
          <div style="font-size: 8px; color: #475569; margin-top: 2px;">
            ${escapeHtml(insurer)} &bull; ${escapeHtml(irdaiRegNo)}
          </div>
        </div>
        <div style="text-align: right;">
          <span style="display: inline-block; background: #000; color: #fff; font-size: 8px; font-weight: 900; padding: 3px 8px; border-radius: 3px;">RTO STATUTORY RECORD</span>
          <div style="font-size: 8px; font-family: monospace; font-weight: bold; margin-top: 4px;">CERT NO: ${certNo}</div>
        </div>
      </div>

      <!-- VAHAN E-Check & Compliance Notice -->
      <div style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 4px; padding: 6px 10px; margin-bottom: 12px; display: flex; justify-content: space-between; align-items: center; font-size: 7.5px;">
        <div>
          <strong>PARIVAHAN / VAHAN COMPLIANCE:</strong> In accordance with Rule 139 of CMVR 1989, electronic certificate particulars are verified and integrated with the central MoRTH / VAHAN repository.
        </div>
        ${qrInfo?.svg ? `<div style="transform: scale(0.7); shrink-0; margin-left: 8px;">${qrInfo.svg}</div>` : ""}
      </div>

      <!-- Main Attributes Table -->
      <table style="width: 100%; border-collapse: collapse; margin-bottom: 12px; border: 1px solid #000; font-size: 8.5px;">
        <tr style="border-bottom: 1px solid #000;">
          <td style="width: 32%; padding: 6px 8px; font-weight: bold; border-right: 1px solid #000; background: #f8fafc;">1. Certificate Number:</td>
          <td style="padding: 6px 8px; font-family: monospace; font-weight: bold;">${certNo}</td>
        </tr>
        <tr style="border-bottom: 1px solid #000;">
          <td style="padding: 6px 8px; font-weight: bold; border-right: 1px solid #000; background: #f8fafc;">2. Policy / Docket Number:</td>
          <td style="padding: 6px 8px; font-family: monospace; font-weight: 900; font-size: 10px; color: #0284c7;">
            ${escapeHtml(policyNo)}
            ${policyNo !== brokerRef ? `<span style="font-size: 8px; color: #64748b; font-weight: normal; margin-left: 8px;">(Broker File Ref: ${brokerRef})</span>` : ""}
          </td>
        </tr>
        <tr style="border-bottom: 1px solid #000;">
          <td style="padding: 6px 8px; font-weight: bold; border-right: 1px solid #000; vertical-align: top; background: #f8fafc;">3. Vehicle Particulars:</td>
          <td style="padding: 6px 8px;">
            <table style="width: 100%; border-collapse: collapse; font-size: 8px;">
              <tr>
                <td style="width: 50%; padding: 2px 0;"><strong>Registration Mark (RTO):</strong> <span style="font-family: monospace; font-weight: 900; font-size: 10px; color: #0f172a;">${escapeHtml(veh.regNo)}</span></td>
                <td style="width: 50%; padding: 2px 0;"><strong>Make &amp; Model:</strong> ${escapeHtml(veh.make)} ${escapeHtml(veh.model)}</td>
              </tr>
              <tr>
                <td style="padding: 2px 0;"><strong>Chassis Number (VIN):</strong> <span style="font-family: monospace; font-weight: bold;">${escapeHtml(veh.vin)}</span></td>
                <td style="padding: 2px 0;"><strong>Engine Number:</strong> <span style="font-family: monospace; font-weight: bold;">${escapeHtml(veh.engineNo)}</span></td>
              </tr>
              <tr>
                <td style="padding: 2px 0;"><strong>Year of Manufacture:</strong> ${escapeHtml(veh.year)}</td>
                <td style="padding: 2px 0;"><strong>Seating Capacity:</strong> 5 Persons (Including Driver)</td>
              </tr>
            </table>
          </td>
        </tr>
        <tr style="border-bottom: 1px solid #000;">
          <td style="padding: 6px 8px; font-weight: bold; border-right: 1px solid #000; background: #f8fafc;">4. Name &amp; Address of Insured Owner:</td>
          <td style="padding: 6px 8px;">
            <strong style="font-size: 9.5px;">${escapeHtml(clientName)}</strong><br/>
            <span style="color: #475569;">${escapeHtml(clientAddress)}</span>
          </td>
        </tr>
        <tr style="border-bottom: 1px solid #000;">
          <td style="padding: 6px 8px; font-weight: bold; border-right: 1px solid #000; background: #f8fafc;">5. Period of Insurance:</td>
          <td style="padding: 6px 8px; font-family: monospace; font-weight: bold;">
            From ${effDate} (00:00 hrs) to Midnight of ${expDate}
          </td>
        </tr>
        <tr style="border-bottom: 1px solid #000;">
          <td style="padding: 6px 8px; font-weight: bold; border-right: 1px solid #000; background: #f8fafc;">6. Geographical Area:</td>
          <td style="padding: 6px 8px; font-weight: bold;">INDIA</td>
        </tr>
        <tr style="border-bottom: 1px solid #000;">
          <td style="padding: 6px 8px; font-weight: bold; border-right: 1px solid #000; vertical-align: top; background: #f8fafc;">7. Persons Entitled to Drive:</td>
          <td style="padding: 6px 8px; font-size: 8px; line-height: 1.35;">
            Any person including the insured: Provided that a person driving holds an effective driving license at the time of the accident and is not disqualified from holding or obtaining such a license: Provided also that a person holding an effective Learner&rsquo;s License may also drive the vehicle and that such person satisfies the requirements of Rule 3 of the Central Motor Vehicles Rules, 1989.
          </td>
        </tr>
        <tr>
          <td style="padding: 6px 8px; font-weight: bold; border-right: 1px solid #000; vertical-align: top; background: #f8fafc;">8. Limitations as to Use:</td>
          <td style="padding: 6px 8px; font-size: 8px; line-height: 1.35;">
            The policy covers use of the vehicle for any purpose other than: a) Hire or reward, b) Carriage of goods (other than samples or personal luggage), c) Organized racing, pace-making, reliability trial or speed testing.
          </td>
        </tr>
      </table>

      <!-- Section 64VB Statutory Premium Compliance -->
      <div style="background: #f1f5f9; border: 1.5px solid #000; padding: 8px 10px; margin-bottom: 10px; font-size: 8px; line-height: 1.35;">
        <div style="font-weight: 900; font-size: 8.5px; margin-bottom: 2px;">COMPLIANCE WITH SECTION 64VB OF THE INSURANCE ACT, 1938:</div>
        <div>
          I/We hereby certify that the payment for the risk assumed under this Certificate and Policy has been fully collected prior to the inception of risk via <strong>Bank UTR / E-Payment Ref: ${escapeHtml(bankUtr)}</strong>.
        </div>
      </div>

      <!-- Financier / Hypothecation Note -->
      <div style="border: 1px solid #cbd5e1; border-radius: 4px; padding: 6px 8px; margin-bottom: 10px; font-size: 8px;">
        <strong>BANK HYPOTHECATION CLAUSE:</strong> The motor vehicle described herein is hypothecated to <strong>${escapeHtml(hypBank)}</strong>. Loss settlements if any are subject to Agreed Bank Clause.
      </div>

      <!-- Sign-off & Producer Info -->
      <table style="width: 100%; border-collapse: collapse; border: 1px solid #000;">
        <tr>
          <td style="width: 60%; padding: 6px 8px; vertical-align: top; border-right: 1px solid #000; font-size: 7px; color: #444;">
            <strong>ISSUED ON BEHALF OF:</strong> ${escapeHtml(insurer)}<br/>
            Direct Insurance Broker: <strong>${escapeHtml(agencyName)}</strong> &bull; ${escapeHtml(irdaiRef)}<br/>
            24/7 Motor Claims Toll-Free: <strong>1800 2666</strong> &bull; Agency Helpdesk: ${escapeHtml(agencyPhone)}
          </td>
          <td style="width: 40%; padding: 6px 8px; vertical-align: bottom;">
            ${renderCertificateSignAndSeal({ agency, brokerName, defaultTitle: "Principal Officer & Authorized Signatory", isAcord: true })}
          </td>
        </tr>
      </table>
    </div>
  `;
}


/**
 * 🌐 GLOBAL / UNIVERSAL COMMERCIAL CERTIFICATE OF CURRENCY
 */
export function generateGlobalCertificateHtml(rawPolicy = {}, rawClient = {}, rawAgency = {}, rawOptions = {}) {
  const policy = rawPolicy || {};
  const client = rawClient || {};
  const agency = rawAgency || {};
  const options = rawOptions || {};

  const certNo = resolveCertificateNumber(policy, agency, options, "COC");
  const agencyName = agency.agencyName || agency.generalSettings?.agencyName || "PelSure Insurance Agency";
  const brokerName = agency.brokerName || agency.generalSettings?.brokerName || "Authorized Insurance Broker";
  const agencyPhone = agency.phone || agency.generalSettings?.phone || "+1 800 555 0199";
  const agencyEmail = agency.email || agency.generalSettings?.email || "support@pelsure.com";
  const licenseNo = agency.licenseNo || agency.profile?.licenseNo || "Global License # 992817";
  const regulator = agency.regulator || agency.regionPreset?.regulator || "Insurance Regulatory Authority";
  const currency = agency.currency || agency.regionPreset?.currency || "USD";
  const currencySymbol = agency.currencySymbol || agency.regionPreset?.currencySymbol || "$";

  const clientName = client.displayName || client.name || client.fullName || client.businessName || policy.clientName || "Valued Policyholder";
  const clientAddress = [client.addressLine1 || client.address, client.city, client.state, client.postalCode, client.country].filter(Boolean).join(", ") || "Registered Insured Address";
  const insurer = policy.insurer || policy.carrier || "Insurance Carrier";
  const policyNo = policy.policyNumber || policy.policyNo || policy.id || "POL-SCHEDULE";
  const carrierPolicyNo = policy.carrierPolicyNo || policy.carrier_policy_no || policy.quoteData?.carrierPolicyNo || policy.data?.carrierPolicyNo || "";
  const policyType = policy.policyType || "General Commercial Insurance";
  const sumInsured = policy.sumInsured || policy.quoteData?.policy?.buildingSumInsured || policy.quoteData?.drivers?.vehicles?.[0]?.marketValue || 0;

  const qrSettings = options.qrSettings || agency.certificateSettings?.qrSettings || agency.qrSettings || {};
  const websiteUrl = options.websiteUrl || agency.website || agency.generalSettings?.website || agency.agencyWebsite;

  const qrInfo = resolveDocumentQr({
    phone: agencyPhone,
    policyNo: certNo,
    clientName,
    agencyName,
    docType: "Certificate of Currency",
    qrSettings,
    websiteUrl,
  });

  return `
    <div class="doc-header">
      <div>
        <div class="agency-title">${escapeHtml(agencyName)}</div>
        <div class="agency-sub">
          <strong>${escapeHtml(brokerName)}</strong> · License / ARN: ${escapeHtml(licenseNo)}
          <br/>
          ${escapeHtml(agencyPhone)} · ${escapeHtml(agencyEmail)} · Regulated by ${escapeHtml(regulator)}
        </div>
      </div>
      <div style="display: flex; align-items: center; gap: 12px;">
        ${qrInfo?.svg ? `
          <div class="qr-badge-card">
            ${qrInfo.svg}
            <div>
              <div style="font-size: 8.5px; font-weight: 800; text-transform: uppercase; color: #0284c7; letter-spacing: 0.3px;">Instant Verification</div>
              <div style="font-size: 8px; color: #64748b; line-height: 1.2; margin-top: 1px;">Official Certificate<br/>of Currency</div>
            </div>
          </div>
        ` : ''}
        <div class="doc-badge">
          <div class="doc-type-title">Certificate of Currency</div>
          <div class="doc-ref">Cert: ${escapeHtml(certNo)}</div>
          <div class="agency-sub" style="margin-top: 2px;">Issued: <strong>${fmtDate(new Date())}</strong></div>
        </div>
      </div>
    </div>

    <div class="card" style="margin-bottom: 14px; background: #ffffff;">
      <div style="font-size: 11px; font-weight: 700; color: #0f172a; text-transform: uppercase; margin-bottom: 4px;">To Whom It May Concern</div>
      <p style="font-size: 11px; color: #334155; line-height: 1.5;">
        This certificate is issued as a matter of information only and confers no rights upon the certificate holder. 
        We hereby certify that the undermentioned insurance policy is in full force and effect as at the date of this certificate.
      </p>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-title">Named Insured</div>
        <div class="field-row"><span class="field-label">Insured Name:</span><span class="field-value font-bold">${escapeHtml(clientName)}</span></div>
        <div class="field-row"><span class="field-label">Insured Address:</span><span class="field-value">${escapeHtml(clientAddress)}</span></div>
        <div class="field-row"><span class="field-label">Client Reference:</span><span class="field-value font-mono">${escapeHtml(client.clientNumber || client.id || "—")}</span></div>
      </div>

      <div class="card">
        <div class="card-title">Policy Particulars</div>
        <div class="field-row"><span class="field-label">Underwriting Insurer:</span><span class="field-value font-bold" style="color: #0284c7;">${escapeHtml(insurer)}</span></div>
        <div class="field-row"><span class="field-label">Master Policy No:</span><span class="field-value font-mono font-bold">${escapeHtml(carrierPolicyNo || policyNo)}</span></div>
        ${carrierPolicyNo ? `<div class="field-row"><span class="field-label">Brokerage System Ref:</span><span class="field-value font-mono text-muted" style="color: #64748b;">${escapeHtml(policyNo)}</span></div>` : ''}
        <div class="field-row"><span class="field-label">Class of Insurance:</span><span class="field-value">${escapeHtml(policyType)}</span></div>
        <div class="field-row"><span class="field-label">Period of Insurance:</span><span class="field-value font-bold">${fmtDate(policy.effectiveDate || policy.startDate)} to ${fmtDate(policy.expiryDate || policy.endDate)}</span></div>
        <div class="field-row"><span class="field-label">Policy Status:</span><span class="field-value"><span class="pill pill-green">Active &amp; Current</span></span></div>
      </div>
    </div>

    <div class="card" style="margin-bottom: 16px;">
      <div class="card-title">Coverage &amp; Limit of Indemnity</div>
      <div class="field-row"><span class="field-label">Total Sum Insured / Limit:</span><span class="field-value font-bold" style="font-size: 13px; color: #0284c7;">${sumInsured ? fmtMoney(sumInsured, currency, currencySymbol) : "As per Policy Terms & Conditions"}</span></div>
      <div class="field-row"><span class="field-label">Geographical Scope:</span><span class="field-value">Territorial Limits as specified in Policy Contract</span></div>
      <div class="field-row"><span class="field-label">Premium Payment Status:</span><span class="field-value"><strong style="color: #15803d;">Paid in Full</strong></span></div>
    </div>

    ${renderCertificateSignAndSeal({ agency, brokerName, defaultTitle: "Authorized Representative" })}

    <div class="disclaimer">
      This certificate confirms that the insurance policy described above is active as of ${fmtDate(new Date())}.
    </div>
  `;
}

/**
 * Main Multi-Region Certificate Dispatcher
 */
export function generateCertificateOfCurrencyHtml(rawPolicy = {}, rawClient = {}, rawAgency = {}, rawOptions = {}) {
  const policy = rawPolicy || {};
  const client = rawClient || {};
  const agency = rawAgency || {};
  const options = rawOptions || {};

  // Check direct certType / format overrides first
  const cType = String(options.certType || options.format || "").toUpperCase();
  if (cType.includes("ACORD_50") || cType.includes("AUTO_ID") || cType === "AID") {
    return generateAcord50AutoIdCardHtml(policy, client, agency, options);
  }
  if (cType.includes("ACORD_101") || cType.includes("REMARKS") || cType === "REM") {
    return generateAcord101RemarksHtml(policy, client, agency, options);
  }
  if (cType.includes("UK_MOTOR") || cType.includes("CMI") || cType.includes("MOTOR_CERT")) {
    return generateUkMotorCertificateHtml(policy, client, agency, options);
  }
  if (cType.includes("FORM_51") || cType.includes("F51") || cType.includes("IN_MOTOR")) {
    return generateIndiaForm51CertificateHtml(policy, client, agency, options);
  }

  // Explicit format passed in options or default settings
  const explicitFormat = options.format || agency.certificateSettings?.defaultFormat || agency.generalSettings?.certificateFormat;
  
  if (explicitFormat && explicitFormat !== "AUTO") {
    if (explicitFormat === "US_ACORD" || explicitFormat === "US") {
      if (options.certType === "ACORD_50" || String(options.format).includes("50")) {
        return generateAcord50AutoIdCardHtml(policy, client, agency, options);
      }
      if (options.certType === "ACORD_101" || String(options.format).includes("101")) {
        return generateAcord101RemarksHtml(policy, client, agency, options);
      }
      if (options.certType === "ACORD_28" || String(options.format).includes("28") || String(policy.policyType || "").toLowerCase().includes("property")) {
        return generateAcord28PropertyCertificateHtml(policy, client, agency, options);
      }
      return generateAcord25CertificateHtml(policy, client, agency, options);
    }
    if (explicitFormat === "UK_FCA" || explicitFormat === "UK" || explicitFormat === "AU") {
      if (options.certType === "UK_MOTOR" || options.certType === "CMI") {
        return generateUkMotorCertificateHtml(policy, client, agency, options);
      }
      return generateUkCommonwealthCocHtml(policy, client, agency, options);
    }
    if (explicitFormat === "UAE_CBUAE" || explicitFormat === "UAE" || explicitFormat === "GCC") return generateUaeGccCertificateHtml(policy, client, agency, options);
    if (explicitFormat === "MY_BNM" || explicitFormat === "MY") return generateMySgCertificateHtml(policy, client, agency, { ...options, format: "MY_BNM" });
    if (explicitFormat === "SG_MAS" || explicitFormat === "SG") return generateMySgCertificateHtml(policy, client, agency, { ...options, format: "SG_MAS" });
    if (explicitFormat === "IN_IRDAI" || explicitFormat === "IN") {
      if (options.certType === "FORM_51" || options.certType === "F51") {
        return generateIndiaForm51CertificateHtml(policy, client, agency, options);
      }
      return generateIndiaIrdaiCertificateHtml(policy, client, agency, options);
    }
    if (explicitFormat === "GLOBAL") return generateGlobalCertificateHtml(policy, client, agency, options);
  }

  // Strictly check region from agency and client
  const regionCode = String(agency.regionCode || agency.regionPreset?.code || agency.countryCode || "").toUpperCase();
  const regionName = String(agency.regionPreset?.name || agency.region || agency.country || client.country || "").toUpperCase();
  const currency = String(agency.currency || agency.regionPreset?.currency || "").toUpperCase();
  const isMotorPolicy = String(policy.policyType || "").toLowerCase().includes("motor") ||
                        String(policy.policyType || "").toLowerCase().includes("auto") ||
                        String(policy.policyType || "").toLowerCase().includes("vehicle");

  if (regionCode === "IN" || regionName.includes("INDIA") || currency === "INR") {
    if (options.certType === "FORM_51" || (options.certType === "AUTO" && isMotorPolicy)) {
      return generateIndiaForm51CertificateHtml(policy, client, agency, options);
    }
    return generateIndiaIrdaiCertificateHtml(policy, client, agency, options);
  }
  if (regionCode === "AE" || regionName.includes("EMIRATES") || regionName.includes("UAE") || regionName.includes("DUBAI") || currency === "AED") {
    return generateUaeGccCertificateHtml(policy, client, agency, options);
  }
  if (regionCode === "MY" || regionName.includes("MALAYSIA") || currency === "MYR") {
    return generateMySgCertificateHtml(policy, client, agency, { ...options, format: "MY_BNM" });
  }
  if (regionCode === "SG" || regionName.includes("SINGAPORE") || currency === "SGD") {
    return generateMySgCertificateHtml(policy, client, agency, { ...options, format: "SG_MAS" });
  }
  if (regionCode === "UK" || regionCode === "GB" || regionName.includes("UNITED KINGDOM") || regionName.includes("BRITAIN") || regionName.includes("AUSTRALIA") || currency === "GBP" || currency === "AUD") {
    if (options.certType === "UK_MOTOR" || (options.certType === "AUTO" && isMotorPolicy)) {
      return generateUkMotorCertificateHtml(policy, client, agency, options);
    }
    return generateUkCommonwealthCocHtml(policy, client, agency, options);
  }
  if (regionCode === "US" || regionName.includes("UNITED STATES") || regionName.includes("AMERICA") || currency === "USD") {
    if (options.certType === "ACORD_50") {
      return generateAcord50AutoIdCardHtml(policy, client, agency, options);
    }
    if (options.certType === "ACORD_101") {
      return generateAcord101RemarksHtml(policy, client, agency, options);
    }
    if (options.certType === "ACORD_28" || String(policy.policyType || "").toLowerCase().includes("property")) {
      return generateAcord28PropertyCertificateHtml(policy, client, agency, options);
    }
    return generateAcord25CertificateHtml(policy, client, agency, options);
  }

  return generateGlobalCertificateHtml(policy, client, agency, options);
}

/**
 * Generates 1-Click Complete Policy Pack HTML (Schedule + Receipt + Certificate + Emergency Protocol)
 */
export function generateCompletePolicyPackHtml(policy = {}, client = {}, agency = {}, transactions = []) {
  const scheduleHtml = generatePolicySummaryHtml(policy, client, agency, transactions);
  
  // Find or craft receipt transaction
  const primaryTx = (Array.isArray(transactions) && transactions.length > 0)
    ? transactions[0]
    : {
        transactionDate: policy.effectiveDate || new Date(),
        txType: "Policy Inception Premium",
        policyNo: policy.policyNumber || policy.policyNo,
        insurer: policy.insurer || policy.carrier,
        totalPayable: policy.totalPayable || policy.grossPremium || policy.premium || policy.annualPremium || 0,
        amount: policy.totalPayable || policy.grossPremium || policy.premium || policy.annualPremium || 0,
        paymentMethod: "Direct Carrier Settlement / Paid",
        status: "Completed",
      };
  const receiptHtml = generateTransactionReceiptHtml(primaryTx, client, agency);
  const certHtml = generateCertificateOfCurrencyHtml(policy, client, agency);

  return `
    <!-- PART 1: MASTER POLICY SCHEDULE -->
    <div class="policy-pack-section">
      ${scheduleHtml}
    </div>

    <!-- PAGE BREAK -->
    <div class="page-break" style="page-break-before: always; break-before: page; margin-top: 30px; border-top: 2px dashed #cbd5e1; padding-top: 24px;"></div>

    <!-- PART 2: PAYMENT RECEIPT VOUCHER -->
    <div class="policy-pack-section">
      ${receiptHtml}
    </div>

    <!-- PAGE BREAK -->
    <div class="page-break" style="page-break-before: always; break-before: page; margin-top: 30px; border-top: 2px dashed #cbd5e1; padding-top: 24px;"></div>

    <!-- PART 3: CERTIFICATE OF CURRENCY -->
    <div class="policy-pack-section">
      ${certHtml}
    </div>
  `;
}

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * 3-WAY BROKER CREDIT & DEBIT NOTE (CDN) FINANCIAL GENERATORS
 * ─────────────────────────────────────────────────────────────────────────────
 */

export function resolveDebitNoteNumber(policy = {}, agency = {}, options = {}) {
  if (options.dnRef || options.debitNoteNumber || options.referenceNumber || policy.debitNoteNumber || policy.invoiceNumber) {
    return String(options.dnRef || options.debitNoteNumber || options.referenceNumber || policy.debitNoteNumber || policy.invoiceNumber);
  }

  const regionCode = String(agency?.regionCode || agency?.regionPreset?.code || agency?.countryCode || "MY").toUpperCase();
  const series = agency?.documentNumbering?.invoice || agency?.documentNumbering?.debitNote || {
    prefix: "INV",
    startingNumber: 1,
    paddingLength: 4,
    includeYear: true,
    includeRegionCode: true,
  };
  const now = new Date();
  const year = String(now.getFullYear());
  const month = String(now.getMonth() + 1).padStart(2, "0");

  const polNumRaw = String(policy.policyNumber || policy.policyNo || policy.id || "1001").trim();
  const seqMatch = polNumRaw.match(/(\d+)(?!.*\d)/);
  const polSeq = seqMatch ? seqMatch[1] : "0001";

  const tokens = [];
  const prefix = String(series.prefix || "INV").trim();
  if (prefix) tokens.push(prefix);
  if (series.includeRegionCode && regionCode) tokens.push(regionCode);
  if (series.includeYear) tokens.push(year);
  if (series.includeMonth) tokens.push(month);
  const padLen = Math.max(2, Number(series.paddingLength || 4));
  tokens.push(polSeq.padStart(padLen, "0"));
  if (series.suffix) tokens.push(String(series.suffix).trim());
  return tokens.join("-");
}

export function resolveClosingStatementNumber(policy = {}, agency = {}, options = {}) {
  if (options.statementRef || options.closingStatementNumber || options.referenceNumber || policy.closingStatementNumber) {
    return String(options.statementRef || options.closingStatementNumber || options.referenceNumber || policy.closingStatementNumber);
  }

  const regionCode = String(agency?.regionCode || agency?.regionPreset?.code || agency?.countryCode || "MY").toUpperCase();
  const series = agency?.documentNumbering?.closingStatement || agency?.documentNumbering?.statement || {
    prefix: "CS",
    startingNumber: 1,
    paddingLength: 4,
    includeYear: true,
    includeRegionCode: true,
  };
  const now = new Date();
  const year = String(now.getFullYear());
  const month = String(now.getMonth() + 1).padStart(2, "0");

  const polNumRaw = String(policy.policyNumber || policy.policyNo || policy.id || "1001").trim();
  const seqMatch = polNumRaw.match(/(\d+)(?!.*\d)/);
  const polSeq = seqMatch ? seqMatch[1] : "0001";

  const tokens = [];
  const prefix = String(series.prefix || "CS").trim();
  if (prefix) tokens.push(prefix);
  if (series.includeRegionCode && regionCode) tokens.push(regionCode);
  if (series.includeYear) tokens.push(year);
  if (series.includeMonth) tokens.push(month);
  const padLen = Math.max(2, Number(series.paddingLength || 4));
  tokens.push(polSeq.padStart(padLen, "0"));
  if (series.suffix) tokens.push(String(series.suffix).trim());
  return tokens.join("-");
}

/**
 * 1. Client Debit Note (Official Tax Invoice)
 */
export function generateClientDebitNoteHtml(policy = {}, client = {}, agency = {}, options = {}) {
  const ctx = resolveAgencyContext(agency, policy);
  const regionCode = String(ctx.regionPreset?.code || agency?.regionCode || "MY").toUpperCase();
  const isUs = regionCode === "US";
  const isSg = regionCode === "SG";

  const agencyName = escapeHtml(ctx.agencyName || "PelSure General Insurance Agency");
  const agencyReg = escapeHtml(agency.licenseNo || agency.registrationNo || (isUs ? "LIC-US-99218" : isSg ? "BRK-SG-2026-9921" : "BRK-MY-2026-9921"));
  const agencyPhone = escapeHtml(ctx.agencyPhone || (isUs ? "(555) 019-2831" : "+60 3-8000 8899"));
  const agencyEmail = escapeHtml(ctx.agencyEmail || "accounts@pelsure.agency");
  const agencyAddress = escapeHtml(ctx.agencyAddress || (isUs ? "100 Wall Street, Suite 2400, New York, NY 10005" : isSg ? "8 Marina Boulevard, Marina Bay Financial Centre, Singapore 018981" : "Level 28, Menara PelSure, 50450 Kuala Lumpur, Malaysia"));
  
  const clientName = escapeHtml(client.name || client.displayName || client.fullName || client.full_name || policy.clientName || policy.client_name || "Valued Insured Client");
  const clientIdNo = escapeHtml(client.idNumber || client.id_number || client.icNumber || client.ic_number || client.ssmNo || client.ssm_no || client.registrationNumber || client.registration_number || client.nric || client.panNumber || client.taxId || client.tax_id || "—");
  const clientPhone = escapeHtml(client.phone || policy.phone || "—");
  const clientEmail = escapeHtml(client.email || policy.email || "—");
  const clientAddress = escapeHtml(client.address || policy.riskAddress || policy.risk_address || "—");

  const policyNo = escapeHtml(policy.policyNumber || policy.policy_number || policy.policyNo || policy.policy_no || "POL-2026-001");
  const carrierPolicyNo = escapeHtml(policy.carrierPolicyNo || policy.carrier_policy_no || policy.quoteData?.carrierPolicyNo || policy.data?.carrierPolicyNo || "");
  const carrier = escapeHtml(policy.carrier || policy.insurer || policy.insurer_name || "Underwriter General Insurance");
  const lob = escapeHtml(policy.policyType || policy.policy_type || policy.lineOfBusiness || policy.line_of_business || "Personal Motor Insurance");
  const effDate = fmtDate(policy.effectiveDate || policy.effective_date || policy.startDate || policy.start_date || new Date());
  const expDate = fmtDate(policy.expiryDate || policy.expiry_date || new Date());

  const dnRef = resolveDebitNoteNumber(policy, agency, options);
  const curr = options.currency || agency.currency || policy.currency || ctx.currency || "MYR";
  const sym = options.currencySymbol || agency.currencySymbol || ctx.currencySymbol || "RM";

  const safeNum = (v, fallback = 0) => {
    if (v === null || v === undefined || v === "") return fallback;
    const n = typeof v === "number" ? v : Number(String(v).replace(/[^0-9.-]+/g, ""));
    return Number.isFinite(n) ? n : fallback;
  };

  const grossPrem = safeNum(policy.grossPremium ?? policy.gross_premium ?? policy.premium ?? policy.premium_amount, 0);
  const rawTaxRate = safeNum(options.taxRate ?? agency.taxRate ?? (isUs ? 0.00 : ctx.taxRate || 0.08), 0.08);
  const taxRate = isUs ? 0.00 : rawTaxRate;
  const taxLabel = escapeHtml(options.taxLabel || agency.taxLabel || (isUs ? "Statutory Sales Tax" : ctx.taxLabel ? `${ctx.taxLabel} (${Math.round(taxRate * 100)}%)` : "SST (8%)"));
  const taxAmt = safeNum(policy.taxAmount ?? policy.tax_amount, grossPrem * taxRate);
  const stampDuty = safeNum(options.stampDuty, curr === "MYR" ? 10.00 : curr === "INR" ? 20.00 : 0.00);
  const totalPayable = grossPrem + taxAmt + stampDuty;

  const planType = String(policy.paymentPlan || policy.payment_plan || "LUMP_SUM").toUpperCase();
  const paymentTerms = escapeHtml(policy.paymentTerms || policy.payment_terms || (
    planType === "SEMI_ANNUAL" ? "Semi-Annual Split (2-Pay)" :
    planType === "QUARTERLY" ? "Quarterly Financing (4-Pay)" :
    planType === "MONTHLY_10" ? "Monthly Financing (10-Pay)" :
    planType.includes("MONTHLY") ? "Monthly Financing (12-Pay)" :
    "Full Annual Upfront (Lump Sum)"
  ));

  let installmentRows = [];
  if (Array.isArray(policy.installments) && policy.installments.length > 0) {
    installmentRows = policy.installments;
  } else if (Array.isArray(options.installments) && options.installments.length > 0) {
    installmentRows = options.installments;
  } else if (planType && planType !== "LUMP_SUM") {
    const count = planType === "QUARTERLY" ? 4 : planType === "SEMI_ANNUAL" ? 2 : planType === "MONTHLY_10" ? 10 : 12;
    const intervalMonths = planType === "QUARTERLY" ? 3 : planType === "SEMI_ANNUAL" ? 6 : 1;
    const perInst = Math.round((totalPayable / count) * 100) / 100;
    const baseEffective = new Date(policy.effectiveDate || policy.effective_date || policy.startDate || new Date());
    const isSettled = (policy.paymentStatus || policy.payment_status || "Settled") === "Settled";
    const paymentMethod = policy.paymentMethod || policy.payment_method || "Bank Wire / Transfer";

    for (let i = 1; i <= count; i++) {
      const d = new Date(baseEffective);
      d.setMonth(d.getMonth() + (i - 1) * intervalMonths);
      const amt = i === count ? Math.round((totalPayable - perInst * (count - 1)) * 100) / 100 : perInst;
      const isPaid = i === 1 && isSettled;
      installmentRows.push({
        installmentNo: `${policyNo}-INS-${String(i).padStart(2, "0")}`,
        sequence: i,
        dueDate: fmtDate(d),
        amount: amt,
        status: isPaid ? "Paid" : "Pending",
        notes: isPaid ? `Settled at Inception (${paymentMethod})` : `Scheduled Installment ${i} of ${count}`,
      });
    }
  }

  const trustBankName = escapeHtml(agency.bankName || (isUs ? "JPMorgan Chase Bank, N.A." : isSg ? "DBS Bank Ltd" : "Maybank Islamic Berhad"));
  const trustAccountNo = escapeHtml(agency.bankAccountNo || (isUs ? "9820-4102-8819" : isSg ? "003-9021-881" : "5140-1289-9921"));
  const trustAccountName = escapeHtml(agency.bankAccountName || `${agencyName} (Client Premium Trust Account)`);

  const statutoryNoticeText = isUs
    ? "Notice: Premium payment is required in accordance with policy inception terms. Failure to remit premium within the specified billing cycle may result in carrier notice of cancellation or lapse as permitted under applicable State Department of Insurance regulations."
    : isSg
    ? "Statutory Notice: Premium Payment Warranty under Section 25 of the Insurance Act (Cap. 142). Premium must be received within 60 days of cover inception to maintain valid coverage."
    : "Statutory Notice: Premium Warranty Clause applies. In accordance with Section 94 of the Insurance Act / Financial Services Act, payment must be remitted within the statutory credit period (60 days) to guarantee uninterrupted policy validity.";

  const qrSvg = generateQrCodeSvg(`https://pelsure.app/verify/dn/${dnRef}`, 64);

  return `
    <div class="document-studio-sheet" style="font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #ffffff; color: #0f172a; padding: 32px; max-width: 800px; margin: auto; border: 1px solid #e2e8f0; border-radius: 8px;">
      <!-- Header -->
      <div style="display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #00C0EB; padding-bottom: 16px; margin-bottom: 24px;">
        <div>
          <h1 style="font-size: 20px; font-weight: 800; color: #0f172a; margin: 0;">${agencyName}</h1>
          <p style="font-size: 11px; color: #64748b; margin: 2px 0 0 0;">Licensed Insurance Broking Firm • Reg. No: ${agencyReg}</p>
          <p style="font-size: 11px; color: #64748b; margin: 2px 0 0 0;">${agencyAddress} • Tel: ${agencyPhone}</p>
        </div>
        <div style="text-align: right;">
          <span style="display: inline-block; background: #00C0EB; color: #ffffff; font-weight: 800; font-size: 13px; padding: 4px 12px; border-radius: 4px; letter-spacing: 0.5px;">OFFICIAL DEBIT NOTE</span>
          <p style="font-size: 11px; font-family: monospace; font-weight: bold; color: #0f172a; margin: 6px 0 2px 0;">DN REF: ${dnRef}</p>
          <p style="font-size: 10px; color: #64748b; margin: 0;">Date: ${fmtDate(new Date())}</p>
        </div>
      </div>

      <!-- Bill To & Risk Details Grid -->
      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 24px; font-size: 12px;">
        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 14px;">
          <p style="font-size: 10px; font-weight: bold; text-transform: uppercase; color: #64748b; margin: 0 0 6px 0; letter-spacing: 0.5px;">BILLED TO (INSURED PARTICULARS)</p>
          <p style="font-size: 13px; font-weight: bold; color: #0f172a; margin: 0 0 4px 0;">${clientName}</p>
          <p style="margin: 0 0 2px 0; color: #334155;"><strong>ID / Reg No:</strong> ${clientIdNo}</p>
          <p style="margin: 0 0 2px 0; color: #334155;"><strong>Phone:</strong> ${clientPhone}</p>
          <p style="margin: 0 0 2px 0; color: #334155;"><strong>Email:</strong> ${clientEmail}</p>
          <p style="margin: 0; color: #334155;"><strong>Address:</strong> ${clientAddress}</p>
        </div>

        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 14px;">
          <p style="font-size: 10px; font-weight: bold; text-transform: uppercase; color: #64748b; margin: 0 0 6px 0; letter-spacing: 0.5px;">COVERAGE & POLICY SCHEDULE</p>
          <p style="margin: 0 0 4px 0; color: #334155;"><strong>Insurance Carrier:</strong> ${carrier}</p>
          <p style="margin: 0 0 4px 0; color: #334155;"><strong>Policy / Cover No:</strong> <span style="font-family: monospace; font-weight: bold; color: #00C0EB;">${carrierPolicyNo || policyNo}</span></p>
          ${carrierPolicyNo ? `<p style="margin: 0 0 4px 0; color: #64748b; font-size: 11px;"><strong>Broker File Ref:</strong> <span style="font-family: monospace;">${policyNo}</span></p>` : ''}
          <p style="margin: 0 0 4px 0; color: #334155;"><strong>Line of Business:</strong> ${lob}</p>
          <p style="margin: 0 0 4px 0; color: #334155;"><strong>Period of Cover:</strong> ${effDate} to ${expDate}</p>
          <p style="margin: 0; color: #334155;"><strong>Payment Term:</strong> ${paymentTerms}</p>
        </div>
      </div>

      <!-- Financial Table -->
      <table style="width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 20px;">
        <thead>
          <tr style="background: #0f172a; color: #ffffff;">
            <th style="padding: 10px 14px; text-align: left; border-radius: 4px 0 0 0;">Description of Risk & Charge</th>
            <th style="padding: 10px 14px; text-align: right; border-radius: 0 4px 0 0;">Amount (${curr})</th>
          </tr>
        </thead>
        <tbody>
          <tr style="border-bottom: 1px solid #e2e8f0;">
            <td style="padding: 10px 14px; color: #1e293b;">
              <strong>Gross Base Premium</strong><br/>
              <span style="font-size: 11px; color: #64748b;">Annual underwritten premium for ${lob} (${carrier})</span>
            </td>
            <td style="padding: 10px 14px; text-align: right; font-family: monospace; font-weight: 600;">${sym} ${grossPrem.toFixed(2)}</td>
          </tr>
          ${(taxAmt > 0 || !isUs) ? `
          <tr style="border-bottom: 1px solid #e2e8f0;">
            <td style="padding: 10px 14px; color: #1e293b;">
              <strong>Statutory ${taxLabel}</strong><br/>
              <span style="font-size: 11px; color: #64748b;">Statutory indirect service tax on gross premium</span>
            </td>
            <td style="padding: 10px 14px; text-align: right; font-family: monospace; font-weight: 600;">${sym} ${taxAmt.toFixed(2)}</td>
          </tr>
          ` : ''}
          ${stampDuty > 0 ? `
          <tr style="border-bottom: 1px solid #e2e8f0;">
            <td style="padding: 10px 14px; color: #1e293b;">
              <strong>Government Stamp Duty</strong><br/>
              <span style="font-size: 11px; color: #64748b;">Statutory stamp duty endorsement</span>
            </td>
            <td style="padding: 10px 14px; text-align: right; font-family: monospace; font-weight: 600;">${sym} ${stampDuty.toFixed(2)}</td>
          </tr>
          ` : ''}
          <tr style="background: #f8fafc;">
            <td style="padding: 12px 14px; font-weight: 800; font-size: 14px; color: #0f172a;">TOTAL CONTRACT VALUE (ANNUAL DEMAND)</td>
            <td style="padding: 12px 14px; text-align: right; font-weight: 800; font-size: 16px; color: #00C0EB; font-family: monospace;">${sym} ${totalPayable.toFixed(2)}</td>
          </tr>
        </tbody>
      </table>

      ${installmentRows.length > 0 ? `
      <!-- Agreed Installment Payment Schedule -->
      <div style="margin-bottom: 20px; border: 1px solid #e2e8f0; border-radius: 6px; overflow: hidden;">
        <div style="background: #f8fafc; padding: 10px 14px; border-bottom: 1px solid #e2e8f0; display: flex; justify-content: space-between; align-items: center;">
          <span style="font-size: 11px; font-weight: 800; color: #0f172a; text-transform: uppercase; letter-spacing: 0.5px;">AGREED INSTALLMENT PAYMENT SCHEDULE</span>
          <span style="font-size: 11px; font-weight: 600; color: #00C0EB; font-family: monospace;">${paymentTerms}</span>
        </div>
        <table style="width: 100%; border-collapse: collapse; font-size: 11px;">
          <thead>
            <tr style="background: #f1f5f9; color: #475569; border-bottom: 1px solid #e2e8f0;">
              <th style="padding: 8px 12px; text-align: left;">Installment #</th>
              <th style="padding: 8px 12px; text-align: left;">Due Date</th>
              <th style="padding: 8px 12px; text-align: left;">Terms & Notes</th>
              <th style="padding: 8px 12px; text-align: center;">Status</th>
              <th style="padding: 8px 12px; text-align: right;">Amount (${curr})</th>
            </tr>
          </thead>
          <tbody>
            ${installmentRows.map(inst => {
              const isPaid = (inst.status || '').toLowerCase() === 'paid';
              return `
                <tr style="border-bottom: 1px solid #f1f5f9;">
                  <td style="padding: 8px 12px; font-family: monospace; font-weight: 700; color: #0f172a;">${escapeHtml(inst.installmentNo || `INS-${String(inst.sequence || 1).padStart(2, '0')}`)}</td>
                  <td style="padding: 8px 12px; color: #334155;">${escapeHtml(inst.dueDate || (inst.due_date ? fmtDate(inst.due_date) : ''))}</td>
                  <td style="padding: 8px 12px; color: #64748b;">${escapeHtml(inst.notes || `Installment ${inst.sequence || 1}`)}</td>
                  <td style="padding: 8px 12px; text-align: center;">
                    <span style="display: inline-block; padding: 2px 8px; border-radius: 9999px; font-size: 10px; font-weight: 700; ${
                      isPaid 
                        ? 'background: #dcfce7; color: #166534; border: 1px solid #86efac;' 
                        : 'background: #fef9c3; color: #854d0e; border: 1px solid #fde047;'
                    }">
                      ${isPaid ? 'PAID' : 'PENDING'}
                    </span>
                  </td>
                  <td style="padding: 8px 12px; text-align: right; font-family: monospace; font-weight: 700; color: #0f172a;">${sym} ${Number(inst.amount).toFixed(2)}</td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
        <div style="background: #f8fafc; padding: 8px 14px; border-top: 1px solid #e2e8f0; display: flex; justify-content: space-between; font-size: 11px; color: #475569;">
          <span><strong>Paid to Date:</strong> <span style="font-family: monospace; font-weight: 700; color: #16a34a;">${sym} ${installmentRows.filter(i => (i.status || '').toLowerCase() === 'paid').reduce((s, i) => s + Number(i.amount), 0).toFixed(2)}</span></span>
          <span><strong>Balance Outstanding:</strong> <span style="font-family: monospace; font-weight: 700; color: #0284c7;">${sym} ${installmentRows.filter(i => (i.status || '').toLowerCase() !== 'paid').reduce((s, i) => s + Number(i.amount), 0).toFixed(2)}</span></span>
        </div>
      </div>
      ` : ''}

      <!-- Fiduciary Bank Details & QR -->
      <div style="display: flex; justify-content: space-between; align-items: center; background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 6px; padding: 14px; margin-bottom: 24px;">
        <div style="font-size: 11px; color: #334155;">
          <p style="font-weight: bold; color: #0f172a; margin: 0 0 4px 0; font-size: 12px;">🏦 STATUTORY CLIENT TRUST ACCOUNT (BANK INSTRUCTIONS):</p>
          <p style="margin: 0 0 2px 0;"><strong>Bank Name:</strong> ${trustBankName}</p>
          <p style="margin: 0 0 2px 0;"><strong>Account Name:</strong> ${trustAccountName}</p>
          <p style="margin: 0 0 2px 0;"><strong>Account Number:</strong> <span style="font-family: monospace; font-weight: bold; color: #0f172a; font-size: 13px;">${trustAccountNo}</span></p>
          <p style="margin: 0; color: #64748b;">*Please quote DN Ref: <strong>${dnRef}</strong> in your bank remittance payment description.</p>
        </div>
        <div style="text-align: center; shrink-0;">
          ${qrSvg}
          <span style="font-size: 9px; font-family: monospace; color: #64748b; display: block; margin-top: 4px;">SCAN TO VERIFY</span>
        </div>
      </div>

      <!-- Statutory Notice & Sign-off -->
      <div style="display: flex; justify-content: space-between; align-items: flex-end; font-size: 10px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 14px;">
        <div style="max-width: 450px;">
          <p style="margin: 0 0 4px 0;"><strong>Statutory Notice:</strong> ${statutoryNoticeText}</p>
          <p style="margin: 0;">This is a computer-generated official Debit Note. No signature required.</p>
        </div>
        <div style="text-align: right;">
          <div style="border-bottom: 1px solid #94a3b8; width: 140px; margin-bottom: 4px;"></div>
          <span style="font-weight: bold; color: #334155;">Authorized Signature</span>
          <p style="margin: 0; font-size: 9px;">${agencyName}</p>
        </div>
      </div>
    </div>
  `;
}

/**
 * 2. Insurer Premium Closing Statement (Bordereau Remittance with Commission Retention)
 */
export function generateInsurerClosingStatementHtml(policy = {}, client = {}, agency = {}, options = {}) {
  const agencyName = escapeHtml(agency.agencyName || agency.name || "PelSure General Insurance Agency");
  const agencyReg = escapeHtml(agency.licenseNo || "BRK-MY-2026-9921");
  const carrier = escapeHtml(policy.carrier || policy.insurer || policy.insurer_name || options.carrierName || "Allianz General Insurance");
  
  const clientName = escapeHtml(client.name || client.displayName || client.fullName || client.full_name || policy.clientName || policy.client_name || "Valued Insured Client");
  const policyNo = escapeHtml(policy.policyNumber || policy.policy_number || policy.policyNo || policy.policy_no || "POL-2026-001");
  const carrierPolicyNo = escapeHtml(policy.carrierPolicyNo || policy.carrier_policy_no || policy.quoteData?.carrierPolicyNo || policy.data?.carrierPolicyNo || "");
  const lob = escapeHtml(policy.policyType || policy.policy_type || policy.lineOfBusiness || policy.line_of_business || "Personal Motor Insurance");
  const effDate = fmtDate(policy.effectiveDate || policy.effective_date || policy.startDate || policy.start_date || new Date());
  const expDate = fmtDate(policy.expiryDate || policy.expiry_date || new Date());

  const csRef = resolveClosingStatementNumber(policy, agency, options);
  const curr = options.currency || agency.currency || policy.currency || "MYR";
  const sym = options.currencySymbol || agency.currencySymbol || (curr === "MYR" ? "RM" : curr === "INR" ? "₹" : curr === "SGD" ? "S$" : "$");

  const grossPrem = Number(policy.grossPremium ?? policy.gross_premium ?? policy.premium ?? policy.premium_amount ?? 1200);
  const taxRate = Number(options.taxRate || agency.taxRate || 0.08);
  const taxLabel = escapeHtml(options.taxLabel || agency.taxLabel || "Tax");
  const taxAmt = Number(policy.taxAmount ?? policy.tax_amount ?? (grossPrem * taxRate));
  const rawCommRate = Number(options.commissionRate ?? policy.commissionRate ?? policy.commission_rate ?? 0.125);
  const commRate = rawCommRate > 1 ? rawCommRate / 100 : rawCommRate;
  const commPct = Number((commRate * 100).toFixed(2));
  const commAmount = Number(policy.commissionAmount ?? policy.commission_amt ?? (grossPrem * commRate));
  const stampDuty = Number(options.stampDuty ?? (curr === "MYR" ? 10.00 : curr === "INR" ? 20.00 : 0.00));

  // Net Payable to Insurer = Gross Premium + Tax + Stamp Duty - Brokerage Commission
  const netDueToInsurer = grossPrem + taxAmt + stampDuty - commAmount;

  return `
    <div class="document-studio-sheet" style="font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #ffffff; color: #0f172a; padding: 32px; max-width: 800px; margin: auto; border: 1px solid #e2e8f0; border-radius: 8px;">
      <!-- Header -->
      <div style="display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #0f172a; padding-bottom: 16px; margin-bottom: 24px;">
        <div>
          <h1 style="font-size: 20px; font-weight: 800; color: #0f172a; margin: 0;">${agencyName}</h1>
          <p style="font-size: 11px; color: #64748b; margin: 2px 0 0 0;">Brokerage Treaty & Insurer Accounts Settlement</p>
          <p style="font-size: 11px; color: #64748b; margin: 2px 0 0 0;">License: ${agencyReg}</p>
        </div>
        <div style="text-align: right;">
          <span style="display: inline-block; background: #0f172a; color: #ffffff; font-weight: 800; font-size: 13px; padding: 4px 12px; border-radius: 4px;">INSURER CLOSING STATEMENT</span>
          <p style="font-size: 11px; font-family: monospace; font-weight: bold; color: #0f172a; margin: 6px 0 2px 0;">STATEMENT REF: ${csRef}</p>
          <p style="font-size: 10px; color: #64748b; margin: 0;">Date: ${fmtDate(new Date())}</p>
        </div>
      </div>

      <!-- Insurer & Settlement Details -->
      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 24px; font-size: 12px;">
        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 14px;">
          <p style="font-size: 10px; font-weight: bold; text-transform: uppercase; color: #64748b; margin: 0 0 6px 0;">REMITTANCE TO (UNDERWRITER)</p>
          <p style="font-size: 14px; font-weight: bold; color: #0f172a; margin: 0 0 4px 0;">${carrier}</p>
          <p style="margin: 0 0 2px 0; color: #334155;"><strong>Department:</strong> Agency / Broker Accounts Division</p>
          <p style="margin: 0; color: #334155;"><strong>Settlement Type:</strong> Direct Broker Net Remittance</p>
        </div>

        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 14px;">
          <p style="font-size: 10px; font-weight: bold; text-transform: uppercase; color: #64748b; margin: 0 0 6px 0;">INSURED & POLICY BORDEREAU</p>
          <p style="margin: 0 0 2px 0; color: #334155;"><strong>Insured Name:</strong> ${clientName}</p>
          <p style="margin: 0 0 2px 0; color: #334155;"><strong>Carrier Policy No:</strong> <span style="font-family: monospace; font-weight: bold;">${carrierPolicyNo || policyNo}</span></p>
          ${carrierPolicyNo ? `<p style="margin: 0 0 2px 0; color: #64748b; font-size: 11px;"><strong>Broker File Ref:</strong> <span style="font-family: monospace;">${policyNo}</span></p>` : ''}
          <p style="margin: 0 0 2px 0; color: #334155;"><strong>Line of Business:</strong> ${lob}</p>
          <p style="margin: 0; color: #334155;"><strong>Cover Period:</strong> ${effDate} → ${expDate}</p>
        </div>
      </div>

      <!-- Reconciliation Ledger Table -->
      <table style="width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 24px;">
        <thead>
          <tr style="background: #0f172a; color: #ffffff;">
            <th style="padding: 10px 14px; text-align: left;">Bordereau Transaction Breakdown</th>
            <th style="padding: 10px 14px; text-align: right;">Amount (${curr})</th>
          </tr>
        </thead>
        <tbody>
          <tr style="border-bottom: 1px solid #e2e8f0;">
            <td style="padding: 10px 14px; color: #1e293b;">Gross Underwritten Premium</td>
            <td style="padding: 10px 14px; text-align: right; font-family: monospace;">${sym} ${grossPrem.toFixed(2)}</td>
          </tr>
          <tr style="border-bottom: 1px solid #e2e8f0;">
            <td style="padding: 10px 14px; color: #1e293b;">Statutory Tax (${taxLabel})</td>
            <td style="padding: 10px 14px; text-align: right; font-family: monospace;">+ ${sym} ${taxAmt.toFixed(2)}</td>
          </tr>
          <tr style="border-bottom: 1px solid #e2e8f0;">
            <td style="padding: 10px 14px; color: #1e293b;">Government Stamp Duty</td>
            <td style="padding: 10px 14px; text-align: right; font-family: monospace;">+ ${sym} ${stampDuty.toFixed(2)}</td>
          </tr>
          <tr style="border-bottom: 1px solid #e2e8f0; background: #ecfdf5; color: #047857;">
            <td style="padding: 10px 14px; font-weight: bold;">
              LESS: Brokerage Commission Retained (${commPct}%)<br/>
              <span style="font-size: 10px; font-weight: normal;">Withheld pursuant to Broker Agency Agreement</span>
            </td>
            <td style="padding: 10px 14px; text-align: right; font-family: monospace; font-weight: bold;">- ${sym} ${commAmount.toFixed(2)}</td>
          </tr>
          <tr style="background: #f8fafc;">
            <td style="padding: 12px 14px; font-weight: 800; font-size: 14px; color: #0f172a;">NET AMOUNT REMITTED TO INSURER</td>
            <td style="padding: 12px 14px; text-align: right; font-weight: 800; font-size: 16px; color: #059669; font-family: monospace;">${sym} ${netDueToInsurer.toFixed(2)}</td>
          </tr>
        </tbody>
      </table>

      <!-- Sign-off & Treaty Compliance -->
      <div style="font-size: 10px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 16px; display: flex; justify-content: space-between; align-items: flex-end;">
        <div style="max-width: 450px;">
          <p style="margin: 0 0 4px 0;"><strong>Audit & Settlement Certification:</strong> We hereby certify that the gross premium received for Policy ${carrierPolicyNo || policyNo} has been deposited into the statutory Fiduciary Premium Account and commission retained in accordance with authorized tariff guidelines.</p>
        </div>
        <div style="text-align: right;">
          <div style="border-bottom: 1px solid #94a3b8; width: 140px; margin-bottom: 4px;"></div>
          <span style="font-weight: bold; color: #334155;">Broker Accounts Signatory</span>
          <p style="margin: 0; font-size: 9px;">${agencyName}</p>
        </div>
      </div>
    </div>
  `;
}

/**
 * 3. Commercial Placement Slip (ParticularSlip — Lloyd's / GIA / PIAM Format)
 */
export function generateBrokingPlacementSlipHtml(risk = {}, client = {}, agency = {}, options = {}) {
  const agencyName = escapeHtml(agency.agencyName || agency.name || "PelSure Commercial Lines Broking");
  const clientName = escapeHtml(client.name || risk.insuredName || "Corporate Insured Entity");
  const lob = escapeHtml(risk.lineOfBusiness || risk.policyType || "Industrial All Risks & Business Interruption");
  const period = escapeHtml(risk.periodOfCover || "12 Months from Inception");
  const limitOfLiability = escapeHtml(risk.limitOfLiability || risk.sumInsured || "As per attached Risk Schedule");
  const slipRef = `SLIP-${Date.now().toString().slice(-6)}`;

  return `
    <div class="document-studio-sheet" style="font-family: system-ui, sans-serif; background: #ffffff; color: #0f172a; padding: 32px; max-width: 800px; margin: auto; border: 1px solid #e2e8f0; border-radius: 8px; font-size: 12px;">
      <div style="border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 20px; display: flex; justify-content: space-between;">
        <div>
          <h1 style="font-size: 18px; font-weight: 800; margin: 0;">${agencyName}</h1>
          <p style="font-size: 11px; color: #64748b; margin: 2px 0 0 0;">COMMERCIAL PLACEMENT SLIP (MARKET TENDER)</p>
        </div>
        <div style="text-align: right;">
          <span style="font-family: monospace; font-weight: bold;">SLIP REF: ${slipRef}</span>
          <p style="font-size: 10px; color: #64748b; margin: 2px 0 0 0;">Date: ${fmtDate(new Date())}</p>
        </div>
      </div>

      <table style="width: 100%; border-collapse: collapse; margin-bottom: 24px;">
        <tbody>
          <tr style="border-bottom: 1px solid #e2e8f0;"><td style="width: 30%; padding: 8px; font-weight: bold; background: #f8fafc;">TYPE:</td><td style="padding: 8px;">${lob}</td></tr>
          <tr style="border-bottom: 1px solid #e2e8f0;"><td style="padding: 8px; font-weight: bold; background: #f8fafc;">INSURED:</td><td style="padding: 8px; font-weight: bold;">${clientName}</td></tr>
          <tr style="border-bottom: 1px solid #e2e8f0;"><td style="padding: 8px; font-weight: bold; background: #f8fafc;">PERIOD OF INSURANCE:</td><td style="padding: 8px;">${period}</td></tr>
          <tr style="border-bottom: 1px solid #e2e8f0;"><td style="padding: 8px; font-weight: bold; background: #f8fafc;">INTEREST INSURED:</td><td style="padding: 8px;">${escapeHtml(risk.interestInsured || "Building, Plant & Machinery, Stock in Trade, Consequential Loss")}</td></tr>
          <tr style="border-bottom: 1px solid #e2e8f0;"><td style="padding: 8px; font-weight: bold; background: #f8fafc;">SUM INSURED / LIMIT:</td><td style="padding: 8px; font-family: monospace; font-weight: bold; color: #00C0EB;">${limitOfLiability}</td></tr>
          <tr style="border-bottom: 1px solid #e2e8f0;"><td style="padding: 8px; font-weight: bold; background: #f8fafc;">LOCATION OF RISK:</td><td style="padding: 8px;">${escapeHtml(risk.riskLocation || "Designated premises as per schedule")}</td></tr>
          <tr style="border-bottom: 1px solid #e2e8f0;"><td style="padding: 8px; font-weight: bold; background: #f8fafc;">DEDUCTIBLE / EXCESS:</td><td style="padding: 8px;">${escapeHtml(risk.deductible || "Standard statutory tariff excess")}</td></tr>
          <tr style="border-bottom: 1px solid #e2e8f0;"><td style="padding: 8px; font-weight: bold; background: #f8fafc;">BROKERAGE COMMISSION:</td><td style="padding: 8px; font-weight: bold;">15.00% (Standard Commercial Lines Broking)</td></tr>
        </tbody>
      </table>

      ${(() => {
        const rawRiskData = risk.quoteData || risk.data || risk;
        return renderSpecializedCommercialScheduleHtml(risk, rawRiskData, options.currency || "MYR", options.currencySymbol || "$");
      })()}

      <div style="background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 6px; padding: 14px; margin-bottom: 24px;">
        <p style="font-weight: bold; margin: 0 0 8px 0;">UNDERWRITER QUOTATION & SUBSCRIPTION TABLE</p>
        <table style="width: 100%; border-collapse: collapse; font-size: 11px; background: #ffffff;">
          <thead>
            <tr style="background: #e2e8f0;">
              <th style="padding: 6px 8px; text-align: left;">Insurer / Underwriter</th>
              <th style="padding: 6px 8px; text-align: right;">Quoted Rate (%)</th>
              <th style="padding: 6px 8px; text-align: right;">Share Written (%)</th>
              <th style="padding: 6px 8px; text-align: center;">Role (Lead / Follower)</th>
              <th style="padding: 6px 8px; text-align: center;">Underwriter Stamp & Date</th>
            </tr>
          </thead>
          <tbody>
            <tr style="border-bottom: 1px solid #e2e8f0;">
              <td style="padding: 12px 8px; font-weight: bold;">1. Lead Underwriter</td>
              <td style="padding: 12px 8px; text-align: right; font-family: monospace;">—</td>
              <td style="padding: 12px 8px; text-align: right; font-family: monospace;">60.00%</td>
              <td style="padding: 12px 8px; text-align: center; color: #0284c7; font-weight: bold;">LEAD</td>
              <td style="padding: 12px 8px; text-align: center; color: #94a3b8;">__________________</td>
            </tr>
            <tr style="border-bottom: 1px solid #e2e8f0;">
              <td style="padding: 12px 8px; font-weight: bold;">2. Co-Insurer 1</td>
              <td style="padding: 12px 8px; text-align: right; font-family: monospace;">—</td>
              <td style="padding: 12px 8px; text-align: right; font-family: monospace;">20.00%</td>
              <td style="padding: 12px 8px; text-align: center; color: #64748b;">FOLLOWER</td>
              <td style="padding: 12px 8px; text-align: center; color: #94a3b8;">__________________</td>
            </tr>
            <tr>
              <td style="padding: 12px 8px; font-weight: bold;">3. Co-Insurer 2</td>
              <td style="padding: 12px 8px; text-align: right; font-family: monospace;">—</td>
              <td style="padding: 12px 8px; text-align: right; font-family: monospace;">20.00%</td>
              <td style="padding: 12px 8px; text-align: center; color: #64748b;">FOLLOWER</td>
              <td style="padding: 12px 8px; text-align: center; color: #94a3b8;">__________________</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div style="font-size: 10px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 12px; display: flex; justify-content: space-between;">
        <span>Prepared by: ${agencyName}</span>
        <span>Standard GIA / PIAM Market Placement Clause</span>
      </div>
    </div>
  `;
}

