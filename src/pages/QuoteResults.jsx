// src/pages/QuoteResults.jsx — PelSure
// Handles: plugin carriers (live quotes), no-plugin (manual), and add-carrier-at-results
import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft, ArrowRight, ArrowSquareOut, Buildings, Car,
  Check, CheckCircle, Clock, Plus, Shield, Spinner,
  Warning, X, FileText, PlusCircle, ArrowsDownUp, LockKey,
  Printer, ShareNetwork, CaretDown, CaretUp, ListChecks,
  ShieldCheck, Umbrella, UsersThree, Truck, ChartLineUp, Sparkle, WarningCircle,
  MagnifyingGlass, SortAscending, ArrowsIn, ArrowsOut, Funnel, Star,
  PencilSimple, CurrencyDollar, CalendarBlank,
  ArrowClockwise, CreditCard, Tag, FirstAid,
} from "@phosphor-icons/react";
import useAppStore from "../store/useAppStore";
import { useSettings } from "../SettingsContext";
import { useCurrency } from "../hooks/useCurrency";
import DateField, { addOneYear } from "../components/ui/DateField";
import DocumentPreviewModal from "../components/documents/DocumentPreviewModal.jsx";
import { generateQuoteProposalHtml, generateQuoteWhatsAppMessage, openPrintDocument } from "../utils/documentStudio.js";
import { calculateCommercialRating } from "../lib/rating/commercialRatingEngine.js";
import { showToast } from "../utils/showToast";
import { formatDisplayDate } from "../utils/formatDate.js";

const SORT_OPTIONS = [
  { id: "price_asc", label: "Price: Lowest to Highest" },
  { id: "price_desc", label: "Price: Highest to Lowest" },
  { id: "commission_desc", label: "Highest Broker Revenue" },
  { id: "rating_desc", label: "Highest Rating (★)" },
  { id: "name_asc", label: "Carrier Name (A → Z)" },
];

export const PAYMENT_PLANS = [
  { id: "LUMP_SUM",    label: "Full Upfront (100% Annual)", shortLabel: "Annual Upfront", count: 1,  divisor: 1,  unit: "yr",      frequency: "Single Payment",         terms: "Full Upfront (100% Annual)" },
  { id: "SEMI_ANNUAL", label: "Semi-Annual Split (2-Pay)",   shortLabel: "Semi-Annual",    count: 2,  divisor: 2,  unit: "half-yr", frequency: "2-Pay · 180 Days",       terms: "Semi-Annual Split (2-Pay)" },
  { id: "QUARTERLY",   label: "Quarterly Financing (4-Pay)", shortLabel: "Quarterly",      count: 4,  divisor: 4,  unit: "qtr",     frequency: "4-Pay · 90 Days",        terms: "Quarterly Financing (4-Pay)" },
  { id: "MONTHLY_12",  label: "Monthly Financing (12-Pay)",  shortLabel: "Monthly (12x)",  count: 12, divisor: 12, unit: "mo",      frequency: "12 Monthly Installments", terms: "Monthly Financing (12-Pay)" },
  { id: "MONTHLY_10",  label: "Monthly Financing (10-Pay)",  shortLabel: "Monthly (10x)",  count: 10, divisor: 10, unit: "mo",      frequency: "10 Monthly Installments", terms: "Monthly Financing (10-Pay)" },
];

export function resolvePaymentPlanFromFrequency(val) {
  if (!val) return "LUMP_SUM";
  const s = String(val).toUpperCase().trim();
  if (s.includes("QUARTER") || s === "QUARTERLY" || s.includes("4-PAY") || s.includes("4 PAY")) return "QUARTERLY";
  if (s.includes("MONTHLY_10") || s.includes("10-PAY") || s.includes("10 PAY") || s.includes("10 MONTH")) return "MONTHLY_10";
  if (s.includes("MONTH") || s === "MONTHLY" || s === "MONTHLY_12" || s.includes("12-PAY") || s.includes("12 PAY") || s.includes("12 MONTH")) return "MONTHLY_12";
  if (s.includes("SEMI") || s.includes("HALF") || s === "SEMI_ANNUAL" || (s.includes("2-PAY") && !s.includes("12-PAY")) || s.includes("2 PAY")) return "SEMI_ANNUAL";
  return "LUMP_SUM";
}

const PLUGIN_CARRIER_IDS = ["progressive", "zurich", "allianz"];

const CARRIER_SITES = {
  progressive:   "https://www.progressive.com",
  travelers:     "https://www.travelers.com",
  nationwide:    "https://www.nationwide.com",
  allstate:      "https://www.allstate.com",
  geico:         "https://www.geico.com",
  statefarm:     "https://www.statefarm.com",
  zurich:        "https://www.zurich.com",
  allianz:       "https://www.allianz.com",
  aig:           "https://www.aig.com",
  chubb:         "https://www.chubb.com",
  qbe:           "https://www.qbe.com",
  aviva:         "https://www.aviva.com",
  hartford:      "https://www.thehartford.com",
  liberty:       "https://www.libertymutual.com",
  travelers_com: "https://www.travelers.com",
};

const CARRIER_BENCHMARK_FACTORS = {
  "etiqa": 0.96,
  "takaful-malaysia": 0.95,
  "pacific-orient": 0.94,
  "tokio": 0.97,
  "tokio-marine": 0.97,
  "msig": 0.98,
  "kurnia": 0.99,
  "allianz": 1.00,
  "berjaya-sompo": 1.01,
  "rhb-insurance": 1.02,
  "axa-affin": 1.03,
  "generali": 1.03,
  "zurich": 1.04,
  "progressive": 0.96,
  "geico": 0.94,
  "statefarm": 1.02,
  "travelers": 1.01,
  "allstate": 1.03,
  "nationwide": 1.00,
  "bajaj": 0.94,
  "icici": 0.97,
  "hdfc": 1.02,
  "newindia": 0.95,
  "reliancegeneral": 0.96,
  "futuregeneral": 0.98,
  "directasia": 0.95,
  "income": 1.00,
  "directline": 1.00,
  "aviva": 0.98,
  "churchill": 0.99,
  "sainsburys": 1.01,
  "hastings": 0.96,
  "elephant": 0.95,
  "qbe": 0.98,
  "nrma": 1.02,
  "suncorp": 1.00,
};

const CARRIER_BENCHMARK_RATINGS = {
  "etiqa": "4.9",
  "allianz": "4.8",
  "zurich": "4.7",
  "msig": "4.8",
  "tokio": "4.8",
  "tokio-marine": "4.8",
  "berjaya-sompo": "4.7",
  "kurnia": "4.6",
  "rhb-insurance": "4.6",
  "takaful-malaysia": "4.7",
  "pacific-orient": "4.5",
  "progressive": "4.8",
  "geico": "4.7",
  "statefarm": "4.9",
  "bajaj": "4.7",
  "icici": "4.8",
  "hdfc": "4.9",
};

export const REGIONAL_CARRIER_DIRECTORIES = {
  MY: [
    { name: "Etiqa Insurance", id: "etiqa", website: "https://www.etiqa.com.my", defaultTax: 0.08 },
    { name: "Allianz General Malaysia", id: "allianz-my", website: "https://www.allianz.com.my", defaultTax: 0.08 },
    { name: "Takaful Malaysia", id: "takaful-malaysia", website: "https://www.takaful-malaysia.com.my", defaultTax: 0.08 },
    { name: "MSIG Malaysia", id: "msig-my", website: "https://www.msig.com.my", defaultTax: 0.08 },
    { name: "Tokio Marine Malaysia", id: "tokio-marine-my", website: "https://www.tokiomarine.com/my", defaultTax: 0.08 },
    { name: "Berjaya Sompo Insurance", id: "berjaya-sompo", website: "https://www.berjayasompo.com.my", defaultTax: 0.08 },
    { name: "Kurnia / AmGeneral", id: "kurnia", website: "https://www.kurnia.com", defaultTax: 0.08 },
    { name: "Zurich General Malaysia", id: "zurich-my", website: "https://www.zurich.com.my", defaultTax: 0.08 },
    { name: "Pacific & Orient Insurance", id: "pacific-orient", website: "https://www.poi.com.my", defaultTax: 0.08 },
    { name: "Lonpac Insurance", id: "lonpac", website: "https://www.lonpac.com", defaultTax: 0.08 },
    { name: "Chubb Insurance Malaysia", id: "chubb-my", website: "https://www.chubb.com/my", defaultTax: 0.08 },
    { name: "Generali Insurance Malaysia (AXA)", id: "generali-my", website: "https://www.generali.com.my", defaultTax: 0.08 },
    { name: "Liberty Insurance Malaysia", id: "liberty-my", website: "https://www.libertyinsurance.com.my", defaultTax: 0.08 },
    { name: "RHB Insurance", id: "rhb-insurance", website: "https://www.rhbgroup.com", defaultTax: 0.08 },
    { name: "QBE Insurance Malaysia", id: "qbe-my", website: "https://www.qbe.com/my", defaultTax: 0.08 },
    { name: "Tune Protect Malaysia", id: "tune-protect", website: "https://www.tuneprotect.com", defaultTax: 0.08 },
    { name: "Great Eastern General", id: "great-eastern-my", website: "https://www.greateasternlife.com/my", defaultTax: 0.08 },
  ],
  IN: [
    { name: "ICICI Lombard General Insurance", id: "icici-lombard", website: "https://www.icicilombard.com", defaultTax: 0.18 },
    { name: "HDFC ERGO General Insurance", id: "hdfc-ergo", website: "https://www.hdfcergo.com", defaultTax: 0.18 },
    { name: "Bajaj Allianz General Insurance", id: "bajaj-allianz", website: "https://www.bajajallianz.com", defaultTax: 0.18 },
    { name: "Tata AIG General Insurance", id: "tata-aig", website: "https://www.tataaig.com", defaultTax: 0.18 },
    { name: "New India Assurance", id: "new-india", website: "https://www.newindia.co.in", defaultTax: 0.18 },
    { name: "Oriental Insurance", id: "oriental-insurance", website: "https://www.orientalinsurance.org.in", defaultTax: 0.18 },
    { name: "National Insurance", id: "national-insurance", website: "https://nationalinsurance.nic.co.in", defaultTax: 0.18 },
    { name: "United India Insurance", id: "united-india", website: "https://uiic.co.in", defaultTax: 0.18 },
    { name: "Star Health & Allied Insurance", id: "star-health", website: "https://www.starhealth.in", defaultTax: 0.18 },
    { name: "SBI General Insurance", id: "sbi-general", website: "https://www.sbigeneral.in", defaultTax: 0.18 },
    { name: "Reliance General Insurance", id: "reliance-general", website: "https://www.reliancegeneral.co.in", defaultTax: 0.18 },
    { name: "Go Digit General Insurance", id: "go-digit", website: "https://www.godigit.com", defaultTax: 0.18 },
    { name: "Care Health Insurance", id: "care-health", website: "https://www.careinsurance.com", defaultTax: 0.18 },
    { name: "Acko General Insurance", id: "acko", website: "https://www.acko.com", defaultTax: 0.18 },
  ],
  SG: [
    { name: "Great Eastern General SG", id: "great-eastern-sg", website: "https://www.greateasternlife.com/sg", defaultTax: 0.09 },
    { name: "NTUC Income", id: "ntuc-income", website: "https://www.income.com.sg", defaultTax: 0.09 },
    { name: "AIA Singapore", id: "aia-sg", website: "https://www.aia.com.sg", defaultTax: 0.09 },
    { name: "Prudential Singapore", id: "prudential-sg", website: "https://www.prudential.com.sg", defaultTax: 0.09 },
    { name: "MSIG Singapore", id: "msig-sg", website: "https://www.msig.com.sg", defaultTax: 0.09 },
    { name: "Tokio Marine Singapore", id: "tokio-marine-sg", website: "https://www.tokiomarine.com/sg", defaultTax: 0.09 },
    { name: "Chubb Insurance Singapore", id: "chubb-sg", website: "https://www.chubb.com/sg", defaultTax: 0.09 },
    { name: "Liberty Insurance Singapore", id: "liberty-sg", website: "https://www.libertyinsurance.com.sg", defaultTax: 0.09 },
    { name: "Sompo Insurance Singapore", id: "sompo-sg", website: "https://www.sompo.com.sg", defaultTax: 0.09 },
    { name: "Singlife with Aviva", id: "singlife", website: "https://singlife.com", defaultTax: 0.09 },
    { name: "DirectAsia Singapore", id: "directasia-sg", website: "https://www.directasia.com", defaultTax: 0.09 },
    { name: "Allianz Singapore", id: "allianz-sg", website: "https://www.allianz.sg", defaultTax: 0.09 },
  ],
  UK: [
    { name: "Aviva UK", id: "aviva-uk", website: "https://www.aviva.co.uk", defaultTax: 0.12 },
    { name: "AXA Insurance UK", id: "axa-uk", website: "https://www.axa.co.uk", defaultTax: 0.12 },
    { name: "Allianz Insurance UK", id: "allianz-uk", website: "https://www.allianz.co.uk", defaultTax: 0.12 },
    { name: "Zurich Insurance UK", id: "zurich-uk", website: "https://www.zurich.co.uk", defaultTax: 0.12 },
    { name: "Direct Line Group", id: "direct-line", website: "https://www.directlinegroup.co.uk", defaultTax: 0.12 },
    { name: "RSA Insurance Group", id: "rsa-group", website: "https://www.rsagroup.com", defaultTax: 0.12 },
    { name: "Hiscox UK", id: "hiscox-uk", website: "https://www.hiscox.co.uk", defaultTax: 0.12 },
    { name: "Chubb European Group", id: "chubb-uk", website: "https://www.chubb.com/uk", defaultTax: 0.12 },
    { name: "QBE European Operations", id: "qbe-uk", website: "https://www.qbeeurope.com", defaultTax: 0.12 },
    { name: "Travelers Insurance UK", id: "travelers-uk", website: "https://www.travelers.co.uk", defaultTax: 0.12 },
  ],
  US: [
    { name: "Travelers", id: "travelers-us", website: "https://www.travelers.com", defaultTax: 0 },
    { name: "Liberty Mutual", id: "liberty-mutual", website: "https://www.libertymutual.com", defaultTax: 0 },
    { name: "Chubb", id: "chubb-us", website: "https://www.chubb.com", defaultTax: 0 },
    { name: "The Hartford", id: "the-hartford", website: "https://www.thehartford.com", defaultTax: 0 },
    { name: "Progressive Commercial", id: "progressive", website: "https://www.progressive.com", defaultTax: 0 },
    { name: "Nationwide", id: "nationwide", website: "https://www.nationwide.com", defaultTax: 0 },
    { name: "State Farm", id: "state-farm", website: "https://www.statefarm.com", defaultTax: 0 },
    { name: "Allstate", id: "allstate", website: "https://www.allstate.com", defaultTax: 0 },
    { name: "Berkshire Hathaway / GUARD", id: "guard", website: "https://www.guard.com", defaultTax: 0 },
    { name: "CNA Financial", id: "cna", website: "https://www.cna.com", defaultTax: 0 },
    { name: "Zurich North America", id: "zurich-na", website: "https://www.zurichna.com", defaultTax: 0 },
  ],
  UAE: [
    { name: "Orient Insurance PJSC", id: "orient-uae", website: "https://www.insuranceuae.com", defaultTax: 0.05 },
    { name: "Sukoon Insurance (Oman)", id: "sukoon-uae", website: "https://www.sukoon.com", defaultTax: 0.05 },
    { name: "Abu Dhabi National Insurance (ADNIC)", id: "adnic", website: "https://www.adnic.ae", defaultTax: 0.05 },
    { name: "Dubai Insurance Company", id: "dubai-insurance", website: "https://www.dubins.ae", defaultTax: 0.05 },
    { name: "Qatar Insurance (QIC)", id: "qic-uae", website: "https://www.qic-insured.com", defaultTax: 0.05 },
    { name: "Emirates Insurance Company", id: "emirates-insurance", website: "https://www.eminsco.com", defaultTax: 0.05 },
  ],
};

function resolveCarrierFactor(carrierId) {
  const cKey = String(carrierId || "").toLowerCase().trim();
  if (CARRIER_BENCHMARK_FACTORS[cKey]) return CARRIER_BENCHMARK_FACTORS[cKey];
  const charSum = cKey.split("").reduce((acc, c) => acc + c.charCodeAt(0), 0);
  return 0.95 + ((charSum % 11) * 0.01);
}

function resolveCarrierRating(carrierId) {
  const cKey = String(carrierId || "").toLowerCase().trim();
  if (CARRIER_BENCHMARK_RATINGS[cKey]) return CARRIER_BENCHMARK_RATINGS[cKey];
  const charSum = cKey.split("").reduce((acc, c) => acc + c.charCodeAt(0), 0);
  return (4.5 + ((charSum % 5) * 0.1)).toFixed(1);
}

function mockQuote(carrierId, quoteData, policyType = "", regionPreset = null) {
  // 1. Preserve already-bound or saved quote calculation if present
  if (Array.isArray(quoteData?.results)) {
    const existing = quoteData.results.find((r) => r?.carrierId === carrierId || String(r?.carrierName || "").toLowerCase() === String(carrierId || "").toLowerCase());
    if (existing && Number(existing.annual) > 0) {
      return existing;
    }
  }

  const lineKey = resolveQuoteLineKey(policyType, quoteData);
  const pType = String(policyType || quoteData?.policy?.policyType || quoteData?.setup?.policyType || "").toLowerCase();

  // Commercial Lines: Invoke Actuarial Rating Engine with region context
  if (lineKey === "commercial" || quoteData?.business || quoteData?.liability || quoteData?.assets?.buildings?.length || quoteData?.assets?.vehicles?.count) {
    return calculateCommercialRating(quoteData, carrierId, regionPreset);
  }

  const cKey = String(carrierId || "").toLowerCase().trim();
  const carrierFactor = resolveCarrierFactor(cKey);
  const starRating = resolveCarrierRating(cKey);

  let annual = 0;
  let deductible = "Nil";
  let highlights = [];

  if (pType.includes("medical") || pType.includes("health") || lineKey === "medical") {
    const sumInsured = Number(quoteData?.annualLimit || quoteData?.sum_insured || quoteData?.sumInsured || 1000000);
    const members = quoteData?.members || [];
    const membersCount = Math.max(1, members.length);
    const hasObese = members.some((m) => {
      const h = parseFloat(m.heightCm) / 100;
      const w = parseFloat(m.weightKg);
      return h > 0 && w > 0 && (w / (h * h)) >= 30;
    });
    const hasPED = members.some((m) => m.pedDisclosure && m.pedDisclosure !== "None");
    const hasSmoker = members.some((m) => m.smokerStatus && m.smokerStatus !== "Non-Smoker");

    const isMalaysiaQuote = String(regionPreset?.code || "").toUpperCase() === "MY" ||
      String(quoteData?.regionCode || quoteData?.countryCode || "").toUpperCase() === "MY" ||
      String(quoteData?.quoteRef || "").includes("-MY-") ||
      String(quoteData?.currencySymbol || "") === "RM";

    if (isMalaysiaQuote) {
      let baseRate = 0.0017 * carrierFactor;
      if (hasObese) baseRate *= 1.15;
      if (hasPED) baseRate *= 1.15;
      if (hasSmoker) baseRate *= 1.10;
      if (quoteData?.criticalIllnessRider) baseRate += 0.0003;

      annual = Math.max(1350, Math.round((Math.min(sumInsured, 1500000) * baseRate * (1 + (membersCount - 1) * 0.55) + 300) / 10) * 10);
      deductible = quoteData?.copaymentScheme || (quoteData?.deductible ? `RM ${quoteData.deductible} Excess` : "Zero Deductible (Full Cover)");
      highlights = [
        quoteData?.cashlessGl !== false ? "Cashless Guarantee Letter (GL) at 200+ Panel Hospitals" : "Panel Hospital Reimbursement",
        quoteData?.roomAndBoard?.includes("No Capping") ? "Single Bedded Private Room (As Charged)" : quoteData?.roomAndBoard || "Single Private Room",
        quoteData?.restorationBenefit ? "100% Unlimited Annual Limit Auto-Restoration" : "Restoration Benefit Available",
        quoteData?.criticalIllnessRider ? "36-45 Critical Illness Living Benefit Attached" : "Comprehensive Hospital & Surgical Protection",
      ];
    } else {
      let rate = 0.018 * carrierFactor;
      if (hasObese) rate *= 1.15;
      if (hasPED) rate *= 1.10;
      if (quoteData?.criticalIllnessRider) rate += 0.003;

      annual = Math.max(4500, Math.round((sumInsured * rate * (1 + (membersCount - 1) * 0.42)) / 100) * 100);
      deductible = quoteData?.deductible ? `${quoteData.deductible}` : "Nil Voluntary Deductible";
      highlights = [
        "10,000+ Cashless Hospital Network",
        quoteData?.roomAndBoard?.includes("No Capping") ? "No Room Rent Sub-limits" : quoteData?.roomAndBoard || "Single Private AC Room",
        quoteData?.restorationBenefit ? "100% Unlimited Sum Insured Restoration" : "Restoration Benefit Available",
        quoteData?.pedWaitingPeriod ? `PED Waiting: ${quoteData.pedWaitingPeriod}` : "Daycare & AYUSH Treatment Included",
      ];
    }
  } else if (pType.includes("personal accident") || pType.includes("pa")) {
    const isMalaysiaQuote = String(regionPreset?.code || "").toUpperCase() === "MY" ||
      String(quoteData?.regionCode || quoteData?.countryCode || "").toUpperCase() === "MY" ||
      String(quoteData?.quoteRef || "").includes("-MY-") ||
      String(quoteData?.currencySymbol || "") === "RM";
    const isSingaporeQuote = String(regionPreset?.code || "").toUpperCase() === "SG" ||
      String(quoteData?.regionCode || quoteData?.countryCode || "").toUpperCase() === "SG" ||
      String(quoteData?.quoteRef || "").includes("-SG-") ||
      String(quoteData?.currencySymbol || "") === "S$";
    const isIndiaQuote = String(regionPreset?.code || "").toUpperCase() === "IN" ||
      String(quoteData?.regionCode || quoteData?.countryCode || "").toUpperCase() === "IN" ||
      String(quoteData?.quoteRef || "").includes("-IN-") ||
      String(quoteData?.currencySymbol || "") === "₹";

    const defaultCsi = isMalaysiaQuote ? 250000 : isSingaporeQuote ? 250000 : isIndiaQuote ? 2500000 : 250000;
    const sumInsured = Number(quoteData?.deathBenefit || quoteData?.sum_insured || quoteData?.sumInsured || defaultCsi);
    const members = quoteData?.members || [];
    const highestClass = members.reduce((max, m) => {
      const c = String(m.occupationClass || "");
      if (c.includes("4")) return 4;
      if (c.includes("3")) return Math.max(max, 3);
      if (c.includes("2")) return Math.max(max, 2);
      return Math.max(max, 1);
    }, 1);

    const currencySymbol = isMalaysiaQuote ? "RM" : isSingaporeQuote ? "S$" : isIndiaQuote ? "₹" : "$";

    if (isMalaysiaQuote) {
      // Malaysian PA Tariff Benchmarks per RM 1,000 CSI (Allianz / Etiqa / Kurnia / Zurich standard)
      const myClassRatesPer1k = { 1: 0.95, 2: 1.40, 3: 2.40, 4: 4.50 };
      const ratePer1k = (myClassRatesPer1k[highestClass] || 1.0) * carrierFactor;
      let calculatedAnnual = (sumInsured / 1000) * ratePer1k;

      // Add loadings for selected riders
      if (quoteData?.doubleIndemnityPublic) calculatedAnnual += 25 * carrierFactor;
      if (quoteData?.doubleIndemnityOverseas) calculatedAnnual += 20 * carrierFactor;
      if (quoteData?.snatchTheftCover) calculatedAnnual += 15 * carrierFactor;
      if (quoteData?.infectiousDiseaseCover) calculatedAnnual += 20 * carrierFactor;
      if (quoteData?.tcmCover) calculatedAnnual += 18 * carrierFactor;
      if (quoteData?.mobilityAidsAmbulance) calculatedAnnual += 12 * carrierFactor;
      if (quoteData?.childEducation) calculatedAnnual += 15 * carrierFactor;

      annual = Math.max(100, Math.round(calculatedAnnual));
      deductible = "Nil";
      highlights = [
        quoteData?.territorialLimit || "24 Hours Worldwide Protection",
        "100% Payout on Accidental Death & 150% PTD",
        quoteData?.dailyHospitalIncome ? `Weekly TTD Income: ${currencySymbol} ${Number(quoteData.dailyHospitalIncome).toLocaleString()}/wk` : "Temporary Total Disability Weekly Cash",
        quoteData?.doubleIndemnityPublic ? "Double Indemnity on Public Transport & Commercial Flights" : (quoteData?.snatchTheftCover ? "Snatch Theft & ATM Robbery Cash Relief" : "Accidental Medical & T&CM Reimbursement"),
      ];
    } else if (isSingaporeQuote) {
      // Singapore PA Benchmarks per S$ 1,000 CSI
      const sgClassRatesPer1k = { 1: 1.10, 2: 1.60, 3: 2.60, 4: 4.80 };
      const ratePer1k = (sgClassRatesPer1k[highestClass] || 1.2) * carrierFactor;
      let calculatedAnnual = (sumInsured / 1000) * ratePer1k;
      if (quoteData?.doubleIndemnityPublic) calculatedAnnual += 30 * carrierFactor;
      if (quoteData?.infectiousDiseaseCover) calculatedAnnual += 25 * carrierFactor;
      annual = Math.max(120, Math.round(calculatedAnnual));
      deductible = "Nil";
      highlights = [
        quoteData?.territorialLimit || "24 Hours Worldwide Protection",
        "100% Capital Sum Insured on AD & 150% PTD",
        quoteData?.dailyHospitalIncome ? `Weekly TTD Income: ${currencySymbol} ${Number(quoteData.dailyHospitalIncome).toLocaleString()}/wk` : "Temporary Total Disability Weekly Cash",
        quoteData?.doubleIndemnityPublic ? "Double Indemnity on Public Conveyance (MRT / Buses / Flights)" : "Accidental Medical Reimbursement",
      ];
    } else if (isIndiaQuote) {
      // India PA Benchmarks per Lakh (100,000)
      const classRates = { 1: 180, 2: 260, 3: 420, 4: 680 };
      const ratePerLakh = Math.round((classRates[highestClass] || 200) * carrierFactor);
      annual = Math.max(1800, Math.round((sumInsured / 100000) * ratePerLakh));
      deductible = "Nil";
      highlights = [
        quoteData?.territorialLimit || "24x7 Worldwide Accidental Protection",
        "100% Payout on Accidental Death & 150% PTD",
        quoteData?.dailyHospitalIncome ? `Weekly TTD Income: ₹${Number(quoteData.dailyHospitalIncome).toLocaleString()}/wk` : "Temporary Total Disability Weekly Cash",
        quoteData?.childEducation ? "Child Education Support for 2 Children" : "Accidental Medical Reimbursement",
      ];
    } else {
      // US, UK, and Global PA / AD&D standard
      const globalClassRatesPer1k = { 1: 1.20, 2: 1.75, 3: 2.90, 4: 5.20 };
      const ratePer1k = (globalClassRatesPer1k[highestClass] || 1.3) * carrierFactor;
      let calculatedAnnual = (sumInsured / 1000) * ratePer1k;
      if (quoteData?.doubleIndemnityPublic) calculatedAnnual += 25 * carrierFactor;
      annual = Math.max(120, Math.round(calculatedAnnual));
      deductible = "Nil";
      highlights = [
        quoteData?.territorialLimit || "24 Hours Worldwide Accidental Protection",
        "100% Payout on Accidental Death & Dismemberment (AD&D)",
        quoteData?.dailyHospitalIncome ? `Weekly Disability Indemnity: ${currencySymbol} ${Number(quoteData.dailyHospitalIncome).toLocaleString()}/wk` : "Temporary Total Disability Income",
        "Repatriation of Remains & Medical Evacuation Included",
      ];
    }
  } else if (pType.includes("travel")) {
    const travellers = Math.max(1, (quoteData?.travellers || []).length);
    const departure = quoteData?.departureDate;
    const returnDate = quoteData?.returnDate;
    let days = 14;
    if (departure && returnDate) {
      const d1 = new Date(departure);
      const d2 = new Date(returnDate);
      if (!isNaN(d1.getTime()) && !isNaN(d2.getTime()) && d2 >= d1) {
        days = Math.ceil((d2 - d1) / (1000 * 60 * 60 * 24)) + 1;
      }
    }
    const dest = String(quoteData?.destination || "").toLowerCase();
    let perDayRate = 120;
    if (dest.includes("usa") || dest.includes("canada")) perDayRate = 260;
    else if (dest.includes("schengen") || dest.includes("europe")) perDayRate = 180;
    else if (dest.includes("asia")) perDayRate = 110;

    annual = Math.max(950, Math.round(perDayRate * carrierFactor * days * travellers));
    deductible = quoteData?.deductible ? `$${quoteData.deductible} Excess` : "$50 Medical Excess";
    highlights = [
      `Emergency Medical Evacuation ($${Number(quoteData?.medicalCover || 250000).toLocaleString()})`,
      "Trip Cancellation & Missed Connection Cover",
      quoteData?.passportLoss ? "Passport & Baggage Loss Reimbursement" : "Baggage Delay (>6 hrs) Benefit",
      "Schengen & Consular Compliant Schedule",
    ];
  } else if (pType.includes("life") || pType.includes("term")) {
    const sumAssured = Number(quoteData?.sumAssured || quoteData?.sum_assured || 10000000);
    const isSmoker = Boolean(quoteData?.smoker);
    const baseFactor = (isSmoker ? 0.00155 : 0.00092) * carrierFactor;
    annual = Math.max(5000, Math.round((sumAssured * baseFactor) / 500) * 500);
    deductible = "Nil";
    highlights = [
      "Guaranteed Level Premium Throughout Term",
      quoteData?.criticalIllnessRider ? "64-Condition Critical Illness Living Rider" : "Terminal Illness Accelerated 100% Advance",
      quoteData?.waiverOfPremium ? "Waiver of Premium on Total Disability" : "Section 80C/10(10D) Tax Exemption",
      `Policy Term: ${quoteData?.policyTerm || '30 Years'}`,
    ];
  } else if (lineKey === "motorcycle") {
    const sumInsured = Number(quoteData?.vehicle?.sumInsured || quoteData?.vehicles?.[0]?.sumInsured || quoteData?.sumInsured || 15000);
    const ncdStr = String(quoteData?.coverage?.ncd || quoteData?.vehicle?.ncd || quoteData?.ncd || "0").replace("%", "");
    const ncdPct = (parseFloat(ncdStr) || 0) / 100;
    const baseRate = 0.038;
    const grossBase = Math.round(sumInsured * baseRate);
    const ncdDiscount = Math.round(grossBase * ncdPct);
    const afterNcd = grossBase - ncdDiscount;
    annual = Math.max(350, Math.round(afterNcd * carrierFactor));
    deductible = quoteData?.coverage?.collision || quoteData?.deductible || "100";
    highlights = [
      "Comprehensive Own Damage + Third Party",
      "24x7 Roadside Assistance & Towing",
      "Zero Depreciation Rider Available",
    ];
  } else if (lineKey === "dwellingFire") {
    const sumInsured = Number(quoteData?.property?.buildingSumInsured || quoteData?.sumInsured || 500000);
    const baseRate = 0.0006;
    annual = Math.max(250, Math.round(sumInsured * baseRate * carrierFactor));
    deductible = quoteData?.deductible || "Standard Excess";
    highlights = [
      "Structure + Contents Fire & Special Perils",
      "Earthquake & Flood (STFI) Inception",
      "Public Liability & Burglary Protection",
    ];
  } else {
    // ── Motor Vehicle / Auto: Deterministic Tariff Calculation ───────────────
    const vehicle = quoteData?.vehicles?.[0] || quoteData?.vehicle || {};
    const sumInsured = Number(
      vehicle.sumInsured ||
      vehicle.marketValue ||
      quoteData?.sumInsured ||
      quoteData?.coverage?.sumInsured ||
      quoteData?.coverage?.liability?.propertyDamage ||
      50000
    );
    const cc = parseInt(String(vehicle.cubicCapacity || vehicle.engineCc || quoteData?.cubicCapacity || "1500").replace(/\D/g, ""), 10) || 1500;
    const ncdStr = String(quoteData?.coverage?.ncd || vehicle.ncd || quoteData?.ncd || "0").replace("%", "");
    const ncdPct = (parseFloat(ncdStr) || 0) / 100;

    let baseRatePct = 0.026;
    if (cc > 2000) baseRatePct = 0.032;
    else if (cc > 1600) baseRatePct = 0.028;
    else if (cc < 1200) baseRatePct = 0.022;

    const grossBase = Math.round(sumInsured * baseRatePct);
    const ncdDiscount = Math.round(grossBase * ncdPct);
    const afterNcd = grossBase - ncdDiscount;
    annual = Math.max(450, Math.round(afterNcd * carrierFactor));
    deductible = quoteData?.coverage?.collision || quoteData?.deductible || "500";
    highlights = [
      "Roadside assistance included",
      "Accident forgiveness after 3 years",
      "Multi-policy discount available",
    ];
  }

  const monthly = Math.max(1, Math.round(annual / 12));
  const primaryRef = quoteData?.setup?.refNum || quoteData?.refNum || "QUO-2026";
  const carrierRefSuffix = cKey.replace(/[^a-z0-9]/g, "").toUpperCase().slice(0, 4) || "001";

  return {
    carrierId,
    monthly,
    annual,
    deductible,
    rating: starRating,
    highlights,
    quoteRef: `${primaryRef}-${carrierRefSuffix}`,
    validUntil: formatDisplayDate(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)),
    fetchedAt: quoteData?.fetchedAt || new Date().toISOString(),
  };
}

function looksLikeUuid(value) {
  const text = String(value || "").trim();
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(text);
}

function getBrokerQuoteReference(draftOrData) {
  const reference = (
    draftOrData?.quoteRef ||
    draftOrData?.quoteData?.quoteRef ||
    draftOrData?.quoteData?.setup?.refNum ||
    draftOrData?.quoteData?.refNum ||
    null
  );

  return reference && !looksLikeUuid(reference) ? String(reference).trim() : null;
}

function normalizeTransactionType(value, fallback = "New Business") {
  const raw = String(value ?? "").trim();
  const key = raw.toLowerCase().replace(/\s+/g, " ");

  if (!key) return fallback;
  if (key === "new business") return "New Business";
  if (key === "endorsement") return "Endorsement";
  if (key === "requote" || key === "requoted") return "Requote";
  if (key === "rebound" || key === "reinstatement") return "Rebound";
  if (key === "renewal") return "Renewal";
  if (key === "correction" || key === "edited") return "Correction";
  if (key === "cancellation") return "Cancellation";
  if (key === "carrier change") return "Carrier Change";

  return raw || fallback;
}

function resolveCommissionAction(transactionType, premiumDelta) {
  const normalized = normalizeTransactionType(transactionType, "New Business");

  if (normalized === "Endorsement") {
    return Number(premiumDelta) === 0 ? "skip" : "delta";
  }
  if (normalized === "Cancellation") return "reversal";
  if (normalized === "New Business" || normalized === "Renewal" || normalized === "Carrier Change") return "full";
  return "skip";
}


const CARD_CLS  = "rounded-xl border border-border/70 bg-card shadow-xs overflow-hidden";
const BTN_GHOST = "inline-flex items-center gap-1.5 h-9 px-4 rounded-sm border border-border bg-background text-sm font-medium text-foreground hover:bg-muted transition-colors cursor-pointer";
const INPUT_CLS = "flex h-9 w-full rounded-sm border border-border bg-input px-3 text-sm text-foreground placeholder:text-muted-foreground outline-none focus:border-primary/60 transition-colors";

// ─── Skeleton ────────────────────────────────────────────────────────────────
function FetchingCard({ name }) {
  return (
    <div className={CARD_CLS + " flex items-center gap-3 px-4 py-4"}>
      <Spinner size={16} className="animate-spin shrink-0 text-muted-foreground" />
      <div className="flex flex-col gap-1 flex-1">
        <div className="h-3 w-24 rounded bg-muted" />
        <div className="h-2 w-32 rounded bg-muted opacity-60" />
      </div>
      <span className="text-xs text-muted-foreground">Fetching from {name}…</span>
    </div>
  );
}

function resolveQuoteLineKey(policyType, quoteData) {
  const raw = String(policyType || quoteData?.policy?.policyType || quoteData?.setup?.policyType || "").toLowerCase();
  if (raw.includes("motorcycle")) return "motorcycle";
  if (raw.includes("motor") || raw.includes("auto") || raw.includes("vehicle") || raw.includes("car")) return "motorVehicle";
  if (raw.includes("medical") || raw.includes("health")) return "medical";
  if (raw.includes("personal accident") || raw.includes("pa")) return "pa";
  if (raw.includes("travel")) return "travel";
  if (raw.includes("life") || raw.includes("term")) return "life";
  if (raw.includes("dwelling") || raw.includes("homeowner") || raw.includes("houseowner") || raw.includes("householder")) return "dwellingFire";
  if (
    raw.includes("commercial") ||
    raw.includes("business") ||
    raw.includes("fire") ||
    raw.includes("liability") ||
    raw.includes("package") ||
    raw.includes("fleet") ||
    raw.includes("marine") ||
    raw.includes("iar") ||
    raw.includes("industrial") ||
    raw.includes("burglary") ||
    raw.includes("theft") ||
    raw.includes("workmen") ||
    raw.includes("director") ||
    raw.includes("cyber") ||
    raw.includes("goods") ||
    quoteData?.business !== undefined ||
    quoteData?.liability !== undefined ||
    quoteData?.assets?.buildings !== undefined
  ) {
    return "commercial";
  }
  return "generic";
}

function resolveSpecificPolicyType(candidate) {
  if (!candidate) return null;
  const str = String(candidate).trim();
  const lower = str.toLowerCase();
  if (["commercial", "commercial lines", "commerciallines", "business", "auto"].includes(lower)) {
    return null;
  }
  return str;
}

function resolveQuoteCommissionPreview({ commissionRules, carrier, policyType, result, preview, transactionType, existingPolicy, regionPreset, settings }) {
  const lineKey = resolveQuoteLineKey(policyType, result);
  const lineLabelMap = {
    commercial: "Commercial Package",
    motorVehicle: "Motor Vehicle",
    motorcycle: "Motorcycle",
    dwellingFire: "Fire & Perils",
    medical: "Medical & Health",
    pa: "Personal Accident",
    travel: "Travel",
    life: "Life / Term",
    generic: "General Insurance",
  };
  const lineLabel = lineLabelMap[lineKey] || lineKey;

  const rawGrossPremium = Number(result?.annual || (result?.monthly ? result.monthly * 12 : 0) || 0) || 0;
  const hasGrossOverride = preview?.overrideGrossPremium !== undefined && preview?.overrideGrossPremium !== null && String(preview.overrideGrossPremium).trim() !== "" && Number(preview.overrideGrossPremium) >= 0;
  const grossPremium = hasGrossOverride ? Number(preview.overrideGrossPremium) : rawGrossPremium;

  const previousPremium = Number(existingPolicy?.premium ?? existingPolicy?.annualPremium ?? preview?.previousPremium ?? 0) || 0;
  const previousCommissionAmount = Number(existingPolicy?.commissionAmount ?? existingPolicy?.commissionAmt ?? preview?.previousCommissionAmount ?? 0) || 0;
  const premiumDelta = grossPremium - previousPremium;
  const normalizedTransactionType = normalizeTransactionType(transactionType, existingPolicy?.id ? "Endorsement" : "New Business");
  
  const presetTaxRate = regionPreset?.taxRate ?? 0;
  const presetTaxLabel = regionPreset?.taxLabel ?? "Tax";
  const defaultTaxRate = settings?.customTaxRate !== undefined && settings?.customTaxRate !== "" && Number.isFinite(Number(settings.customTaxRate))
    ? Number(settings.customTaxRate)
    : (commissionRules?.taxRate !== undefined && commissionRules?.taxRate !== 0
        ? Number(commissionRules.taxRate)
        : presetTaxRate);
  
  const hasTaxRateOverride = preview?.overrideTaxRate !== undefined && preview?.overrideTaxRate !== null && String(preview.overrideTaxRate).trim() !== "" && Number.isFinite(Number(preview.overrideTaxRate));
  const taxRate = hasTaxRateOverride ? Number(preview.overrideTaxRate) : defaultTaxRate;
  const taxLabel = preview?.overrideTaxLabel || settings?.customTaxLabel || (commissionRules?.taxLabel && commissionRules.taxLabel !== "SST" ? commissionRules.taxLabel : presetTaxLabel);
  
  const defaultTaxAmount = Math.round(grossPremium * taxRate);
  const hasTaxAmountOverride = preview?.overrideTaxAmount !== undefined && preview?.overrideTaxAmount !== null && String(preview.overrideTaxAmount).trim() !== "" && Number.isFinite(Number(preview.overrideTaxAmount));
  const taxAmount = hasTaxAmountOverride ? Number(preview.overrideTaxAmount) : defaultTaxAmount;

  const defaultStampDuty = Number(regionPreset?.stampDuty ?? (regionPreset?.code === "MY" ? 10 : 0));
  const hasStampDutyOverride = preview?.overrideStampDuty !== undefined && preview?.overrideStampDuty !== null && String(preview.overrideStampDuty).trim() !== "" && Number.isFinite(Number(preview.overrideStampDuty));
  const stampDuty = hasStampDutyOverride ? Number(preview.overrideStampDuty) : defaultStampDuty;

  const defaultTotalPayable = grossPremium + taxAmount + stampDuty;
  const hasTotalPayableOverride = preview?.overrideTotalPayable !== undefined && preview?.overrideTotalPayable !== null && String(preview.overrideTotalPayable).trim() !== "" && Number.isFinite(Number(preview.overrideTotalPayable));
  const totalPayable = hasTotalPayableOverride ? Number(preview.overrideTotalPayable) : defaultTotalPayable;

  const overrides = Array.isArray(commissionRules?.insurerOverrides) ? commissionRules.insurerOverrides : [];
  const carrierKeys = [carrier?.id, carrier?.name].filter(Boolean).map((value) => String(value).trim().toLowerCase());
  const exactOverride = overrides.find((row) => {
    const insurer = String(row?.insurer || row?.insurerName || "").trim().toLowerCase();
    const line = String(row?.line || row?.lineType || "").trim();
    return insurer && carrierKeys.includes(insurer) && line === lineKey;
  });

  const fallbackCommercialRate = lineKey === "commercial" || lineKey === "dwellingFire" ? 0.15 : (lineKey === "motorVehicle" ? 0.10 : 0.10);
  const baseRatePct = exactOverride && Number.isFinite(Number(exactOverride.rate))
    ? Number(exactOverride.rate) * 100
    : Number(commissionRules?.defaultRates?.[lineKey] ?? commissionRules?.defaultRates?.generic ?? fallbackCommercialRate) * 100;

  const hasManualOverride = preview?.overrideRate !== undefined && preview?.overrideRate !== null && String(preview.overrideRate).trim() !== "";
  const effectiveRatePct = hasManualOverride ? Number(preview.overrideRate) : baseRatePct;
  const commissionAction = resolveCommissionAction(normalizedTransactionType, premiumDelta);
  const commissionBasisPremium = commissionAction === "delta" ? premiumDelta : grossPremium;
  
  const defaultCommissionAmount = Math.round((commissionBasisPremium * (Number(effectiveRatePct) || 0)) / 100);
  const hasCommissionAmountOverride = preview?.overrideCommissionAmount !== undefined && preview?.overrideCommissionAmount !== null && String(preview.overrideCommissionAmount).trim() !== "" && Number.isFinite(Number(preview.overrideCommissionAmount));

  const commissionAmount = commissionAction === "skip"
    ? 0
    : commissionAction === "reversal"
      ? -Math.abs(Number(preview?.commissionAmount ?? previousCommissionAmount ?? Math.round((previousPremium * (Number(effectiveRatePct) || 0)) / 100)))
      : hasCommissionAmountOverride
        ? Number(preview.overrideCommissionAmount)
        : defaultCommissionAmount;

  const overrideCarrierRef = preview?.overrideCarrierRef || result?.quoteRef || null;

  return {
    lineKey,
    lineLabel,
    transactionType: normalizedTransactionType,
    commissionAction,
    grossPremium,
    previousPremium,
    previousCommissionAmount,
    premiumDelta,
    commissionBasisPremium,
    taxLabel,
    taxRate,
    taxAmount,
    stampDuty,
    totalPayable,
    baseRatePct,
    effectiveRatePct,
    commissionAmount,
    shouldCreateCommissionRow: commissionAction !== "skip",
    overrideRate: preview?.overrideRate ?? "",
    overrideNote: preview?.overrideNote ?? "",
    overrideGrossPremium: preview?.overrideGrossPremium ?? "",
    overrideTaxRate: preview?.overrideTaxRate ?? "",
    overrideTaxAmount: preview?.overrideTaxAmount ?? "",
    overrideStampDuty: preview?.overrideStampDuty ?? "",
    overrideTotalPayable: preview?.overrideTotalPayable ?? "",
    overrideCommissionAmount: preview?.overrideCommissionAmount ?? "",
    overrideCarrierRef: preview?.overrideCarrierRef ?? "",
    overrideDeductible: preview?.overrideDeductible ?? "",
    overrideApplied: Boolean(hasManualOverride || hasGrossOverride || hasTaxAmountOverride || hasStampDutyOverride || hasTotalPayableOverride || preview?.overrideCarrierRef),
  };
}

function CommissionSummarySection({
  symbol,
  commissionRules,
  carrier,
  policyType,
  result,
  preview,
  transactionType,
  existingPolicy,
  onPreviewChange,
  onUpdateQuote,
  regionPreset,
  settings,
}) {
  const summary = resolveQuoteCommissionPreview({ commissionRules, carrier, policyType, result, preview, transactionType, existingPolicy, regionPreset, settings });

  const handleGrossChange = (val) => {
    const num = Number(val);
    if (!isNaN(num) && num >= 0) {
      const taxRate = summary.taxRate;
      const calcTax = Math.round(num * taxRate);
      const stamp = summary.stampDuty;
      const total = num + calcTax + stamp;
      onPreviewChange({
        overrideGrossPremium: val,
        overrideTaxAmount: String(calcTax),
        overrideTotalPayable: String(total),
      });
      if (typeof onUpdateQuote === "function") {
        onUpdateQuote(carrier.id || carrier.carrierId, {
          annual: num,
          monthly: Math.round(num / 12),
        });
      }
    } else {
      onPreviewChange({ overrideGrossPremium: val });
    }
  };

  const handleTaxAmountChange = (val) => {
    const num = Number(val);
    const gross = summary.grossPremium;
    const stamp = summary.stampDuty;
    const total = (!isNaN(num) && num >= 0) ? gross + num + stamp : gross + stamp;
    onPreviewChange({
      overrideTaxAmount: val,
      overrideTotalPayable: String(total),
    });
  };

  const handleStampDutyChange = (val) => {
    const num = Number(val);
    const gross = summary.grossPremium;
    const tax = summary.taxAmount;
    const total = (!isNaN(num) && num >= 0) ? gross + tax + num : gross + tax;
    onPreviewChange({
      overrideStampDuty: val,
      overrideTotalPayable: String(total),
    });
  };

  const handleResetOverrides = () => {
    onPreviewChange({
      overrideGrossPremium: "",
      overrideTaxRate: "",
      overrideTaxAmount: "",
      overrideStampDuty: "",
      overrideTotalPayable: "",
      overrideRate: "",
      overrideCommissionAmount: "",
      overrideNote: "",
      overrideCarrierRef: "",
      overrideDeductible: "",
    });
    if (typeof onUpdateQuote === "function") {
      onUpdateQuote(carrier.id || carrier.carrierId, {
        annual: result?.annual,
        monthly: result?.monthly,
        quoteRef: result?.quoteRef,
      });
    }
  };

  return (
    <div className="rounded-xl border border-border/80 bg-card p-4 sm:p-5 flex flex-col gap-4 shadow-xs h-full justify-between">
      {/* Title Bar */}
      <div className="flex items-center justify-between gap-3 border-b border-border/60 pb-3 flex-wrap">
        <div>
          <div className="flex items-center gap-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">Underwriter Slip &amp; Terms Adjuster</h4>
            {summary.overrideApplied && (
              <span className="rounded-sm border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10.5px] font-semibold text-amber-400">
                Custom Overrides Active
              </span>
            )}
          </div>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            Modify quotation figures directly. All terms calculate live and save in pure SQLite.
          </p>
        </div>

        {summary.overrideApplied && (
          <button
            type="button"
            onClick={handleResetOverrides}
            className="text-[11px] font-semibold text-muted-foreground hover:text-foreground underline transition-colors cursor-pointer border-none bg-transparent"
          >
            Reset to Tariff Defaults
          </button>
        )}
      </div>

      {/* Interactive Form Fields Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {/* Carrier Slip / Quote Ref */}
        <div className="space-y-1">
          <label className="text-[11px] font-semibold text-muted-foreground">Carrier Quote Ref / Slip No.</label>
          <input
            type="text"
            value={preview?.overrideCarrierRef ?? result?.quoteRef ?? ""}
            placeholder="e.g. ETIQ/QTN/2026/0491"
            onChange={(e) => {
              onPreviewChange({ overrideCarrierRef: e.target.value });
              if (typeof onUpdateQuote === "function") {
                onUpdateQuote(carrier.id || carrier.carrierId, { quoteRef: e.target.value });
              }
            }}
            className="w-full h-8.5 rounded-lg border border-border bg-background/80 px-2.5 text-xs font-mono text-foreground outline-none focus:border-primary transition-colors shadow-2xs"
          />
        </div>

        {/* Annual Gross Premium */}
        <div className="space-y-1">
          <label className="text-[11px] font-semibold text-muted-foreground">Annual Gross Premium ({symbol})</label>
          <input
            type="number"
            min="0"
            step="1"
            value={preview?.overrideGrossPremium ?? summary.grossPremium ?? ""}
            placeholder={String(summary.grossPremium)}
            onChange={(e) => handleGrossChange(e.target.value)}
            className="w-full h-8.5 rounded-lg border border-border bg-background/80 px-2.5 text-xs font-mono font-bold text-foreground outline-none focus:border-primary transition-colors shadow-2xs"
          />
        </div>

        {/* Tax Amount */}
        <div className="space-y-1">
          <label className="text-[11px] font-semibold text-muted-foreground">{summary.taxLabel} Tax Amount ({symbol})</label>
          <input
            type="number"
            min="0"
            step="1"
            value={preview?.overrideTaxAmount ?? summary.taxAmount ?? ""}
            placeholder={String(summary.taxAmount)}
            onChange={(e) => handleTaxAmountChange(e.target.value)}
            className="w-full h-8.5 rounded-lg border border-border bg-background/80 px-2.5 text-xs font-mono text-foreground outline-none focus:border-primary transition-colors shadow-2xs"
          />
        </div>

        {/* Statutory Stamp Duty */}
        <div className="space-y-1">
          <label className="text-[11px] font-semibold text-muted-foreground">Stamp Duty ({symbol})</label>
          <input
            type="number"
            min="0"
            step="1"
            value={preview?.overrideStampDuty ?? summary.stampDuty ?? ""}
            placeholder={String(summary.stampDuty)}
            onChange={(e) => handleStampDutyChange(e.target.value)}
            className="w-full h-8.5 rounded-lg border border-border bg-background/80 px-2.5 text-xs font-mono text-foreground outline-none focus:border-primary transition-colors shadow-2xs"
          />
        </div>

        {/* Total Client Payable */}
        <div className="space-y-1">
          <label className="text-[11px] font-semibold text-primary">Total Client Payable ({symbol})</label>
          <input
            type="number"
            min="0"
            step="1"
            value={preview?.overrideTotalPayable ?? summary.totalPayable ?? ""}
            placeholder={String(summary.totalPayable)}
            onChange={(e) => onPreviewChange({ overrideTotalPayable: e.target.value })}
            className="w-full h-8.5 rounded-lg border border-primary/50 bg-primary/10 px-2.5 text-xs font-mono font-extrabold text-primary outline-none focus:border-primary transition-colors shadow-2xs"
          />
        </div>

        {/* Broker Commission Rate (%) */}
        <div className="space-y-1">
          <label className="text-[11px] font-semibold text-emerald-400">Broker Commission Rate (%)</label>
          <input
            type="number"
            min="0"
            step="0.1"
            value={preview?.overrideRate ?? summary.effectiveRatePct.toFixed(2)}
            placeholder={summary.baseRatePct.toFixed(2)}
            onChange={(e) => {
              const rate = parseFloat(e.target.value) || 0;
              const commAmt = Math.round(summary.grossPremium * (rate / 100));
              onPreviewChange({
                overrideRate: e.target.value,
                overrideCommissionAmount: String(commAmt),
              });
            }}
            className="w-full h-8.5 rounded-lg border border-border bg-background/80 px-2.5 text-xs font-mono text-emerald-400 font-bold outline-none focus:border-primary transition-colors shadow-2xs"
          />
        </div>

        {/* Deductible / Excess Clause */}
        <div className="space-y-1 sm:col-span-2 lg:col-span-3">
          <div className="flex items-center justify-between">
            <label className="text-[11px] font-semibold text-muted-foreground">Claim Excess / Deductible Clause</label>
            <span className="text-[10px] text-muted-foreground">Paid by client on each claim event</span>
          </div>
          <input
            type="text"
            value={preview?.overrideDeductible ?? result?.deductible ?? ""}
            placeholder="e.g. RM1,000 Standard Commercial Excess"
            onChange={(e) => {
              onPreviewChange({ overrideDeductible: e.target.value });
              if (typeof onUpdateQuote === "function") {
                onUpdateQuote(carrier.id || carrier.carrierId, { deductible: e.target.value });
              }
            }}
            className="w-full h-8.5 rounded-lg border border-border bg-background/80 px-2.5 text-xs text-foreground outline-none focus:border-primary transition-colors shadow-2xs"
          />
        </div>
      </div>

      {/* Helper Strip */}
      <div className="pt-2 border-t border-border/50 flex items-center justify-between text-[11px] text-muted-foreground">
        <span>Broker Revenue: <strong className="text-emerald-400 font-mono font-bold">+{symbol}{Number(summary?.commissionAmount || 0).toLocaleString()} ({(Number(summary?.effectiveRatePct) || 0).toFixed(1)}%)</strong></span>
        <span>Net Carrier Settlement: <strong className="text-foreground font-mono font-bold">{symbol}{Math.max(0, (Number(summary?.grossPremium) || 0) - (Number(summary?.commissionAmount) || 0)).toLocaleString()}</strong></span>
      </div>
    </div>
  );
}

function getCategoryBadge(category) {
  const cat = String(category || "").toLowerCase();
  if (cat.includes("medical malpractice") || cat.includes("malpractice") || cat.includes("clinical")) {
    return {
      icon: FirstAid,
      bg: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
      label: "Medical Malpractice",
    };
  }
  if (cat.includes("property") || cat.includes("asset")) {
    return {
      icon: Buildings,
      bg: "bg-blue-500/10 text-blue-400 border-blue-500/20",
      label: "Property & Assets",
    };
  }
  if (cat.includes("general liability") || cat.includes("public liability")) {
    return {
      icon: ShieldCheck,
      bg: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
      label: "General Liability",
    };
  }
  if (cat.includes("umbrella") || cat.includes("excess")) {
    return {
      icon: Umbrella,
      bg: "bg-purple-500/10 text-purple-400 border-purple-500/20",
      label: "Umbrella Excess",
    };
  }
  if (cat.includes("work") || cat.includes("wica") || cat.includes("employer")) {
    return {
      icon: UsersThree,
      bg: "bg-amber-500/10 text-amber-400 border-amber-500/20",
      label: "Work Injury / EL",
    };
  }
  if (cat.includes("fleet") || cat.includes("vehicle")) {
    return {
      icon: Truck,
      bg: "bg-cyan-500/10 text-cyan-400 border-cyan-500/20",
      label: "Fleet Vehicles",
    };
  }
  if (cat.includes("business interruption") || cat.includes("income") || cat.includes("profit")) {
    return {
      icon: ChartLineUp,
      bg: "bg-rose-500/10 text-rose-400 border-rose-500/20",
      label: "Business Interruption",
    };
  }
  return {
    icon: Sparkle,
    bg: "bg-indigo-500/10 text-indigo-400 border-indigo-500/20",
    label: category || "Special Rider",
  };
}

function CommercialScheduleBreakdown({ breakdown, symbol, deductibleText = "RM1,000" }) {
  if (!breakdown?.items?.length) return null;

  return (
    <div className="rounded-xl border border-border/80 bg-card overflow-hidden shadow-xs flex flex-col h-full justify-between">
      <div>
        {/* Header Bar */}
        <div className="px-4 py-3 border-b border-border/60 bg-muted/20 flex items-center justify-between">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-foreground">Actuarial Rating Basis</span>
            <p className="text-[10.5px] text-muted-foreground mt-0.5">
              {breakdown.items.length} line schedule{breakdown.items.length !== 1 ? "s" : ""} · Benchmark factor {(breakdown.carrierMultiplier || 1.0).toFixed(2)}x
            </p>
          </div>
          <div className="text-right">
            <span className="text-[11px] font-semibold text-muted-foreground mr-1">Subtotal:</span>
            <span className="text-xs font-bold font-mono text-foreground">
              {symbol}{breakdown.rawSubtotal.toLocaleString()}
            </span>
          </div>
        </div>

        {/* Table Container */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-border/40 bg-muted/10 text-[10.5px] font-semibold text-muted-foreground">
                <th className="py-2.5 px-3">Coverage Line</th>
                <th className="py-2.5 px-3">Risk Basis &amp; Insured Limits</th>
                <th className="py-2.5 px-3 text-right">Calculated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/30">
              {breakdown.items.map((item, idx) => (
                <tr key={idx} className="hover:bg-muted/10 transition-colors">
                  <td className="py-2.5 px-3 font-medium text-foreground text-xs whitespace-nowrap">
                    {item.category || "Coverage Schedule"}
                  </td>
                  <td className="py-2.5 px-3 text-muted-foreground text-[11.5px] leading-snug">
                    {item.description}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono font-semibold text-foreground text-xs tabular-nums whitespace-nowrap">
                    {symbol}{item.premium.toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Underwriting Parameters Card */}
        <div className="p-3 border-t border-border/60 bg-muted/10 space-y-2 text-xs">
          <div className="flex items-center justify-between text-muted-foreground">
            <span>Rating Model</span>
            <span className="font-semibold text-foreground">Multi-Peril Actuarial Schedule</span>
          </div>
          <div className="flex items-center justify-between text-muted-foreground">
            <span>Carrier Benchmark Multiplier</span>
            <span className="font-mono font-semibold text-foreground">{(breakdown.carrierMultiplier || 1.0).toFixed(2)}x</span>
          </div>
          <div className="flex items-center justify-between text-muted-foreground">
            <span>Underwriting Risk Experience</span>
            <span className="font-semibold text-emerald-400">Standard Clean Risk (0% Surcharge)</span>
          </div>
        </div>
      </div>

      {/* Claim Excess Guide Box (Explains Deductible / Excess Clause) */}
      <div className="p-3 border-t border-border/60 bg-primary/5 rounded-b-xl flex items-start gap-2.5 text-[11px] text-muted-foreground leading-relaxed">
        <ShieldCheck size={16} className="text-primary shrink-0 mt-0.5" />
        <div>
          <span className="font-bold text-foreground">Claim Excess (Deductible): </span>
          The policyholder bears the initial <strong className="text-foreground font-mono">{deductibleText}</strong> of each valid claim incident before carrier indemnity reimbursement takes effect.
        </div>
      </div>
    </div>
  );
}

// ─── Plugin quote card ────────────────────────────────────────────────────────
function QuoteCard({
  result,
  name,
  selected,
  onSelect,
  symbol,
  primaryQuoteRef,
  policyType,
  commissionRules,
  preview,
  transactionType,
  existingPolicy,
  onPreviewChange,
  onUpdateQuote,
  regionPreset,
  settings,
  isLowestRate = false,
  forceExpand = null,
  paymentPlan = "LUMP_SUM",
  isCompareChecked = false,
  onToggleCompare = null,
}) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [isEditingCarrierRef, setIsEditingCarrierRef] = useState(false);
  const effectiveCarrierRef = preview?.overrideCarrierRef || result?.quoteRef || null;
  const [tempCarrierRef, setTempCarrierRef] = useState(effectiveCarrierRef || "");

  useEffect(() => {
    if (forceExpand !== null && forceExpand !== undefined) {
      setIsExpanded(forceExpand);
    }
  }, [forceExpand]);

  const handleSaveCarrierRef = () => {
    const trimmed = tempCarrierRef.trim();
    if (trimmed) {
      onPreviewChange({ overrideCarrierRef: trimmed });
      if (typeof onUpdateQuote === "function") {
        onUpdateQuote(result?.carrierId || name, { quoteRef: trimmed });
      }
    }
    setIsEditingCarrierRef(false);
  };

  const carrierRef = effectiveCarrierRef;
  const breakdown = result?.commercialBreakdown;

  const { excessAmount, excessClause } = useMemo(() => {
    const raw = String(preview?.overrideDeductible || result?.deductible || "1,000");
    const numMatch = raw.match(/[\d,.]+/);
    const cleanNum = numMatch ? numMatch[0] : "1,000";
    return {
      excessAmount: cleanNum,
      excessClause: raw,
    };
  }, [preview?.overrideDeductible, result?.deductible]);

  const summary = useMemo(() => {
    return resolveQuoteCommissionPreview({
      commissionRules,
      carrier: { id: result?.carrierId || result?.quoteRef || null, name },
      policyType,
      result,
      preview,
      transactionType,
      existingPolicy,
      regionPreset,
      settings,
    });
  }, [commissionRules, result, name, policyType, preview, transactionType, existingPolicy, regionPreset, settings]);

  return (
    <div
      className={`rounded-xl border transition-all duration-200 overflow-hidden shadow-xs ${
        selected
          ? "border-primary bg-primary/[0.04] ring-1 ring-primary/60 shadow-md shadow-primary/5"
          : "border-border/70 bg-card hover:border-border"
      }`}
    >
      {/* ── Executive Header & Metric Strip ── */}
      <div className="p-4 sm:p-5 flex flex-col gap-3.5">
        {/* Top Info Bar */}
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <div
              className="flex h-9 w-9 items-center justify-center rounded-lg shrink-0 border border-primary/20 bg-primary/10 text-primary"
            >
              <Buildings size={18} weight="bold" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm sm:text-base font-bold text-foreground">{name}</h3>
                {isLowestRate && (
                  <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-sm bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1">
                    <Check size={11} weight="bold" /> Lowest Rate
                  </span>
                )}
                {selected && (
                  <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-sm bg-primary/10 text-primary border border-primary/20 flex items-center gap-1">
                    <CheckCircle size={12} weight="fill" /> Selected
                  </span>
                )}
              </div>
              <div className="text-[11px] text-muted-foreground mt-0.5 flex items-center gap-1.5 flex-wrap">
                <span>Quote Ref: <span className="font-mono text-foreground font-medium">{primaryQuoteRef || "—"}</span></span>
                <span>· Slip Ref:</span>
                {isEditingCarrierRef ? (
                  <span className="inline-flex items-center gap-1">
                    <input
                      type="text"
                      value={tempCarrierRef}
                      onChange={(e) => setTempCarrierRef(e.target.value)}
                      placeholder="e.g. ETIQ/2026/0491"
                      className="h-6 px-1.5 rounded border border-primary bg-background font-mono text-[11px] text-foreground outline-none w-36 shadow-xs"
                      autoFocus
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleSaveCarrierRef();
                        if (e.key === "Escape") setIsEditingCarrierRef(false);
                      }}
                    />
                    <button
                      type="button"
                      onClick={handleSaveCarrierRef}
                      className="h-6 w-6 inline-flex items-center justify-center rounded bg-primary text-primary-foreground cursor-pointer border-none shadow-xs"
                      title="Save Carrier Ref"
                    >
                      <Check size={11} weight="bold" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsEditingCarrierRef(false)}
                      className="h-6 w-6 inline-flex items-center justify-center rounded bg-muted text-muted-foreground cursor-pointer border-none"
                      title="Cancel"
                    >
                      <X size={11} />
                    </button>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 font-mono text-foreground bg-muted/30 px-1.5 py-0.5 rounded border border-border/40">
                    <span>{carrierRef || "—"}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setTempCarrierRef(carrierRef || "");
                        setIsEditingCarrierRef(true);
                      }}
                      className="p-0.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer border-none bg-transparent transition-colors"
                      title="Edit Carrier Reference"
                    >
                      <PencilSimple size={11} />
                    </button>
                  </span>
                )}
                <span>· Valid: {result.validUntil || "30 days"}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0 ml-auto">
            {typeof onToggleCompare === "function" && (
              <label
                onClick={(e) => e.stopPropagation()}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-semibold cursor-pointer transition-colors select-none ${
                  isCompareChecked
                    ? "bg-primary/15 border-primary/40 text-primary shadow-2xs"
                    : "bg-muted/40 border-border text-muted-foreground hover:text-foreground hover:bg-muted"
                }`}
                title={isCompareChecked ? "Included in carrier comparison" : "Check to compare side by side"}
              >
                <input
                  type="checkbox"
                  checked={Boolean(isCompareChecked)}
                  onChange={(e) => onToggleCompare(e.target.checked)}
                  className="accent-primary h-3.5 w-3.5 cursor-pointer rounded"
                />
                <span>Compare</span>
              </label>
            )}

            <span className="text-xs font-semibold text-muted-foreground flex items-center gap-1">
              <Star size={13} weight="fill" className="text-amber-400" />
              <span className="font-bold text-foreground">{result.rating || "4.8"}</span>
            </span>
          </div>
        </div>

        {/* ── Apple-Style Segmented KPI Dock ── */}
        <div className="mt-1 rounded-xl bg-muted/30 border border-border/70 p-2 sm:p-2.5 flex items-center justify-between gap-2 flex-wrap xl:flex-nowrap">
          {/* Segmented Metric Items with Clean Hairline Dividers */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-border/60 flex-1 min-w-0">
            
            {/* Total Client Payable / Inception Due */}
            <div className="px-3 sm:px-4 py-1.5 min-w-[130px]">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                {paymentPlan && paymentPlan !== "LUMP_SUM" ? "Inception Due (1st Pay)" : "Total Client Payable"}
              </span>
              <p className="text-base sm:text-lg font-extrabold text-foreground tabular-nums tracking-tight font-mono">
                {(() => {
                  if (paymentPlan && paymentPlan !== "LUMP_SUM") {
                    const planCfg = PAYMENT_PLANS.find((p) => p.id === paymentPlan) || PAYMENT_PLANS[0];
                    const instAmt = Math.round((summary.totalPayable / (planCfg.divisor || planCfg.count || 1)) * 100) / 100;
                    return `${symbol}${instAmt.toLocaleString()}`;
                  }
                  return `${symbol}${summary.totalPayable.toLocaleString()}`;
                })()}
              </p>
              <p className="text-[10.5px] text-muted-foreground">
                {paymentPlan && paymentPlan !== "LUMP_SUM"
                  ? `Annual: ${symbol}${summary.totalPayable.toLocaleString()}`
                  : `Incl. ${summary.taxLabel} & duty`}
              </p>
            </div>

            {/* Annual Gross */}
            <div className="px-3 sm:px-4 py-1.5 min-w-[120px]">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Annual Gross</span>
              <p className="text-sm sm:text-base font-bold text-foreground/90 tabular-nums font-mono">
                {symbol}{summary.grossPremium.toLocaleString()}
              </p>
              <p className="text-[10.5px] text-muted-foreground">
                {(() => {
                  if (!paymentPlan || paymentPlan === "LUMP_SUM") {
                    return "100% Upfront Annual";
                  }
                  const planCfg = PAYMENT_PLANS.find((p) => p.id === paymentPlan) || PAYMENT_PLANS[0];
                  const instAmt = Math.round((summary.grossPremium / (planCfg.divisor || planCfg.count || 1)) * 100) / 100;
                  return `${symbol}${instAmt.toLocaleString()}/${planCfg.unit || "mo"} (${planCfg.count}-Pay)`;
                })()}
              </p>
            </div>

            {/* Taxes & Duty */}
            <div className="px-3 sm:px-4 py-1.5 min-w-[110px]">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Taxes &amp; Duty</span>
              <p className="text-sm sm:text-base font-bold text-foreground/90 tabular-nums font-mono">
                +{symbol}{(summary.taxAmount + summary.stampDuty).toLocaleString()}
              </p>
              <p className="text-[10.5px] text-muted-foreground">{summary.taxLabel} + Duty</p>
            </div>

            {/* Broker Margin */}
            <div className="px-3 sm:px-4 py-1.5 min-w-[120px]">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">Broker Margin</span>
              <p className="text-sm sm:text-base font-bold text-emerald-400 tabular-nums font-mono">
                {symbol}{summary.commissionAmount.toLocaleString()}
              </p>
              <p className="text-[10.5px] text-muted-foreground">{summary.effectiveRatePct.toFixed(1)}% rate</p>
            </div>

            {/* Excess / Deductible */}
            <div className="px-3 sm:px-4 py-1.5 min-w-[130px]" title={`Claim Excess / Deductible Clause: ${excessClause}`}>
              <div className="flex items-center gap-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Claim Excess</span>
                <span className="text-[9.5px] text-muted-foreground/80 font-normal">(Deductible)</span>
              </div>
              <p className="text-sm sm:text-base font-bold text-foreground tabular-nums font-mono">
                {symbol}{excessAmount}
              </p>
              <p className="text-[10.5px] text-muted-foreground">Client out-of-pocket</p>
            </div>

          </div>

          {/* Action Dock (Cleanly Anchored on Right with Divider) */}
          <div className="pl-3 sm:pl-4 border-t sm:border-t-0 sm:border-l border-border/60 flex items-center gap-2 shrink-0 self-center ml-auto">
            <button
              type="button"
              onClick={() => setIsExpanded(!isExpanded)}
              className="inline-flex items-center justify-center gap-1.5 h-8.5 px-3 rounded-lg border border-border bg-background hover:bg-muted text-xs font-semibold text-foreground transition-all cursor-pointer shadow-2xs shrink-0"
            >
              <span>{isExpanded ? "Hide Terms" : "View & Adjust"}</span>
              {isExpanded ? <CaretUp size={12} weight="bold" /> : <CaretDown size={12} weight="bold" />}
            </button>
            <button
              type="button"
              onClick={onSelect}
              className={`inline-flex items-center justify-center gap-1.5 h-8.5 px-4 rounded-lg text-xs font-bold transition-all cursor-pointer shadow-xs shrink-0 ${
                selected
                  ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                  : "bg-primary hover:bg-primary/90 text-primary-foreground"
              }`}
            >
              {selected ? (
                <>
                  <CheckCircle size={13} weight="fill" />
                  Selected
                </>
              ) : (
                <>
                  Bind <ArrowRight size={11} weight="bold" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* ── Side-by-Side Broking Workspace ── */}
      {isExpanded && (
        <div className="border-t border-border bg-muted/10 p-4 sm:p-5 flex flex-col gap-4 animate-in fade-in-50 duration-200">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
            {/* Left / Primary: Interactive Underwriter Slip & Terms Adjuster */}
            <div className={breakdown?.items?.length ? "xl:col-span-7 flex flex-col" : "xl:col-span-12"}>
              <CommissionSummarySection
                symbol={symbol}
                commissionRules={commissionRules}
                carrier={{ id: result?.carrierId || result?.quoteRef || null, name }}
                policyType={policyType}
                result={result}
                preview={preview}
                transactionType={transactionType}
                existingPolicy={existingPolicy}
                onPreviewChange={onPreviewChange}
                onUpdateQuote={onUpdateQuote}
                regionPreset={regionPreset}
                settings={settings}
              />
            </div>

            {/* Right: Actuarial Coverage & Rating Schedule */}
            {breakdown?.items?.length > 0 && (
              <div className="xl:col-span-5 flex flex-col">
                <CommercialScheduleBreakdown breakdown={breakdown} symbol={symbol} deductibleText={`${symbol}${excessAmount}`} />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Manual carrier card ──────────────────────────────────────────────────────
function ManualCarrierCard({ carrier, onEnterQuote }) {
  const site = carrier.website || CARRIER_SITES[carrier.id] || null;
  return (
    <div className={CARD_CLS + " flex items-center justify-between gap-3 px-4 py-4"}>
      <div className="flex items-center gap-3">
        <div className="flex h-8 w-8 items-center justify-center rounded-sm bg-muted shrink-0">
          <Buildings size={14} className="text-muted-foreground" />
        </div>
        <div>
          <p className="text-sm font-semibold text-foreground">{carrier.name}</p>
          <p className="text-xs text-muted-foreground">
            {carrier.isCustom ? "Custom Underwriter" : "Direct Market Insurer"} — submit slip or enter quote manually
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {site && (
          <a href={site} target="_blank" rel="noreferrer"
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-sm border border-border bg-background text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer no-underline">
            Visit Site <ArrowSquareOut size={12} />
          </a>
        )}
        <button type="button" onClick={() => onEnterQuote(carrier)}
          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-sm border border-border bg-background text-xs font-medium text-foreground hover:bg-muted transition-colors cursor-pointer">
          <Plus size={12} /> Enter Quote
        </button>
      </div>
    </div>
  );
}

// ─── Enterprise Add Carrier modal (Streamlined Apple Pro Design) ─────────────
function AddCarrierModal({ onAdd, onClose, regionPreset, symbol = "$", defaultRegion = null }) {
  const currentRegion = defaultRegion || regionPreset?.code || "MY";
  const [selectedRegion, setSelectedRegion] = useState(currentRegion);
  const [carrierName, setCarrierName] = useState("");
  const [planName, setPlanName] = useState("Comprehensive Underwriter Cover");
  const [site, setSite] = useState("");
  const [carrierQuoteRef, setCarrierQuoteRef] = useState("");
  const [carrierPolicyNo, setCarrierPolicyNo] = useState("");
  const [annualPremium, setAnnualPremium] = useState("");
  const [monthlyPremium, setMonthlyPremium] = useState("");
  const [taxRatePct, setTaxRatePct] = useState(() => {
    if (currentRegion === "IN") return 18;
    if (currentRegion === "SG") return 9;
    if (currentRegion === "UK") return 12;
    if (currentRegion === "MY") return 8;
    if (currentRegion === "UAE") return 5;
    return 0;
  });
  const [taxAmount, setTaxAmount] = useState("");
  const [stampDuty, setStampDuty] = useState(() => {
    if (currentRegion === "IN") return 100;
    if (currentRegion === "MY") return 10;
    return 0;
  });
  const [totalPayable, setTotalPayable] = useState("");
  const [commissionRatePct, setCommissionRatePct] = useState(10);
  const [commissionAmount, setCommissionAmount] = useState("");
  const [deductible, setDeductible] = useState(() => {
    if (currentRegion === "MY") return "RM1,000 Standard Commercial Excess";
    if (currentRegion === "IN") return "₹10,000 Standard Commercial Excess";
    if (currentRegion === "SG") return "S$1,000 Standard Commercial Excess";
    if (currentRegion === "UK") return "£500 Standard Commercial Excess";
    if (currentRegion === "UAE") return "AED 1,000 Standard Commercial Excess";
    return "$1,000 Standard Commercial Excess";
  });
  const [validUntil, setValidUntil] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return d.toISOString().split("T")[0];
  });
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");

  const effectiveSymbol = useMemo(() => {
    if (selectedRegion === "MY") return "RM";
    if (selectedRegion === "IN") return "₹";
    if (selectedRegion === "SG") return "S$";
    if (selectedRegion === "UK") return "£";
    if (selectedRegion === "UAE") return "AED ";
    return symbol || "$";
  }, [selectedRegion, symbol]);

  const directoryCarriers = REGIONAL_CARRIER_DIRECTORIES[selectedRegion] || [];

  const handleRegionSwitch = (reg) => {
    setSelectedRegion(reg);
    let newTax = 0;
    let newDuty = 0;
    let newExcess = "Standard Excess";
    if (reg === "IN") { newTax = 18; newDuty = 100; newExcess = "₹10,000 Standard Commercial Excess"; }
    else if (reg === "SG") { newTax = 9; newDuty = 0; newExcess = "S$1,000 Standard Commercial Excess"; }
    else if (reg === "UK") { newTax = 12; newDuty = 0; newExcess = "£500 Standard Commercial Excess"; }
    else if (reg === "MY") { newTax = 8; newDuty = 10; newExcess = "RM1,000 Standard Commercial Excess"; }
    else if (reg === "UAE") { newTax = 5; newDuty = 0; newExcess = "AED 1,000 Standard Commercial Excess"; }
    else { newTax = 0; newDuty = 0; newExcess = "$1,000 Standard Commercial Excess"; }

    setTaxRatePct(newTax);
    setStampDuty(newDuty);
    setDeductible(newExcess);

    if (annualPremium) {
      const gross = Number(annualPremium) || 0;
      const tax = Math.round(gross * (newTax / 100) * 100) / 100;
      setTaxAmount(String(tax));
      setTotalPayable(String(gross + tax + newDuty));
    }
  };

  const handleSelectDirectoryCarrier = (item) => {
    setCarrierName(item.name);
    if (item.website) setSite(item.website);
    if (typeof item.defaultTax === "number") {
      const pct = Math.round(item.defaultTax * 100);
      setTaxRatePct(pct);
      if (annualPremium) {
        const gross = Number(annualPremium) || 0;
        const tax = Math.round(gross * item.defaultTax * 100) / 100;
        setTaxAmount(String(tax));
        const stamp = Number(stampDuty) || 0;
        setTotalPayable(String(gross + tax + stamp));
      }
    }
    if (!carrierQuoteRef) {
      const prefix = item.name.split(" ")[0].toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4) || "UW";
      setCarrierQuoteRef(`${prefix}/QT/${new Date().getFullYear()}/${Math.floor(1000 + Math.random() * 9000)}`);
    }
    setError("");
  };

  const handleAnnualChange = (val) => {
    setAnnualPremium(val);
    if (val !== "" && Number(val) >= 0) {
      const gross = Number(val);
      const m = Math.round((gross / 12) * 100) / 100;
      setMonthlyPremium(String(m));
      const tax = Math.round(gross * (Number(taxRatePct) / 100) * 100) / 100;
      setTaxAmount(String(tax));
      const stamp = Number(stampDuty) || 0;
      setTotalPayable(String(gross + tax + stamp));
      const comm = Math.round(gross * (Number(commissionRatePct) / 100) * 100) / 100;
      setCommissionAmount(String(comm));
    } else {
      setMonthlyPremium("");
      setTaxAmount("");
      setTotalPayable("");
      setCommissionAmount("");
    }
  };

  const handleMonthlyChange = (val) => {
    setMonthlyPremium(val);
    if (val !== "" && Number(val) >= 0) {
      const gross = Math.round(Number(val) * 12);
      setAnnualPremium(String(gross));
      const tax = Math.round(gross * (Number(taxRatePct) / 100) * 100) / 100;
      setTaxAmount(String(tax));
      const stamp = Number(stampDuty) || 0;
      setTotalPayable(String(gross + tax + stamp));
      const comm = Math.round(gross * (Number(commissionRatePct) / 100) * 100) / 100;
      setCommissionAmount(String(comm));
    }
  };

  const handleTaxPctChange = (val) => {
    setTaxRatePct(val);
    const gross = Number(annualPremium) || 0;
    const tax = Math.round(gross * (Number(val) / 100) * 100) / 100;
    setTaxAmount(String(tax));
    const stamp = Number(stampDuty) || 0;
    setTotalPayable(String(gross + tax + stamp));
  };

  const handleTaxAmountChange = (val) => {
    setTaxAmount(val);
    const gross = Number(annualPremium) || 0;
    const stamp = Number(stampDuty) || 0;
    setTotalPayable(String(gross + (Number(val) || 0) + stamp));
  };

  const handleStampDutyChange = (val) => {
    setStampDuty(val);
    const gross = Number(annualPremium) || 0;
    const tax = Number(taxAmount) || 0;
    setTotalPayable(String(gross + tax + (Number(val) || 0)));
  };

  const handleCommissionRateChange = (val) => {
    setCommissionRatePct(val);
    const gross = Number(annualPremium) || 0;
    setCommissionAmount(String(Math.round(gross * (Number(val) / 100) * 100) / 100));
  };

  const handleSave = () => {
    if (!carrierName.trim()) {
      setError("Carrier name is required");
      return;
    }
    const gross = Number(annualPremium) || (Number(monthlyPremium) ? Number(monthlyPremium) * 12 : 0);
    if (!gross || gross <= 0) {
      setError("Gross annual premium is required");
      return;
    }

    const carrierId = "direct_" + Date.now();
    const cleanQuoteRef = carrierQuoteRef.trim() || `DIR-${Date.now().toString().slice(-6)}`;
    const monthlyNum = Number(monthlyPremium) || Math.round(gross / 12);
    const taxAmtNum = taxAmount !== "" ? Number(taxAmount) : Math.round(gross * (Number(taxRatePct) / 100) * 100) / 100;
    const stampNum = stampDuty !== "" ? Number(stampDuty) : (selectedRegion === "IN" ? 100 : selectedRegion === "MY" ? 10 : 0);
    const totalNum = totalPayable !== "" ? Number(totalPayable) : (gross + taxAmtNum + stampNum);
    const commPctNum = Number(commissionRatePct) || 10;
    const commAmtNum = commissionAmount !== "" ? Number(commissionAmount) : Math.round(gross * (commPctNum / 100) * 100) / 100;

    const newCarrier = {
      id: carrierId,
      name: carrierName.trim(),
      website: site.trim() || null,
      enabled: true,
      isCustom: true,
      planName: planName.trim() || "Comprehensive Underwriter Cover",
      grossPremium: gross,
      annual: gross,
      monthly: monthlyNum,
      taxAmount: taxAmtNum,
      stampDuty: stampNum,
      totalPayable: totalNum,
      carrierPolicyNo: carrierPolicyNo.trim() || null,
      quoteRef: cleanQuoteRef,
      deductible: deductible.trim() || "—",
      validUntil: validUntil || "—",
      notes: notes.trim() || null,
      rating: "—",
    };

    const newResult = {
      carrierId,
      carrierName: carrierName.trim(),
      planName: planName.trim() || "Comprehensive Underwriter Cover",
      monthly: monthlyNum,
      annual: gross,
      grossPremium: gross,
      taxRate: Number(taxRatePct) / 100,
      taxAmount: taxAmtNum,
      stampDuty: stampNum,
      totalPayable: totalNum,
      commissionRate: commPctNum,
      commissionAmount: commAmtNum,
      deductible: deductible.trim() || "—",
      rating: "—",
      highlights: notes ? [notes] : ["Direct Underwriter Submission"],
      quoteRef: cleanQuoteRef,
      validUntil: validUntil || "—",
      fetchedAt: new Date().toISOString(),
      isManual: true,
      carrierPolicyNo: carrierPolicyNo.trim() || null,
      notes: notes.trim() || null,
    };

    const newCommissionOverride = {
      overrideGrossPremium: gross,
      overrideTaxRate: Number(taxRatePct) / 100,
      overrideTaxAmount: taxAmtNum,
      overrideStampDuty: stampNum,
      overrideTotalPayable: totalNum,
      overrideCommissionRate: commPctNum,
      overrideCommissionAmount: commAmtNum,
      overrideCarrierRef: cleanQuoteRef,
      overrideDeductible: deductible.trim() || "—",
      overrideCarrierPolicyNo: carrierPolicyNo.trim() || null,
    };

    onAdd({
      carrier: newCarrier,
      result: newResult,
      commissionOverride: newCommissionOverride,
    });
    onClose();
  };

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const LBL = "text-xs font-semibold text-foreground/80 mb-1 block";

  const modalJsx = (
    <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-150" onClick={onClose}>
      <div className="w-full max-w-2xl rounded-xl border border-border bg-card shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-150" onClick={(e) => e.stopPropagation()}>
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-muted/20 shrink-0">
          <div>
            <p className="text-base font-bold text-foreground">Add Direct Underwriter Quote</p>
            <p className="text-xs text-muted-foreground mt-0.5">Intake manual underwriter quotation slips and bind directly into your workspace</p>
          </div>
          <button type="button" onClick={onClose} className="flex h-8 w-8 items-center justify-center rounded-md hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer border-none bg-transparent">
            <X size={16} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {/* Streamlined Carrier & Auto-Region Header (Apple Pro) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className={LBL}>Carrier / Insurer Name *</label>
              
              {/* Minimal inline region switcher - automatically selects quote region */}
              <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <span className="text-[10.5px]">Region:</span>
                <div className="inline-flex items-center rounded-md border border-border bg-muted/40 p-0.5 shadow-2xs">
                  {Object.keys(REGIONAL_CARRIER_DIRECTORIES).map((reg) => (
                    <button
                      key={reg}
                      type="button"
                      onClick={() => handleRegionSwitch(reg)}
                      className={`px-2 py-0.5 rounded text-[10.5px] font-bold cursor-pointer transition-all border-none ${
                        selectedRegion === reg
                          ? "bg-background text-foreground shadow-2xs font-extrabold"
                          : "text-muted-foreground hover:text-foreground bg-transparent"
                      }`}
                      title={`Switch to ${reg} licensed carriers directory`}
                    >
                      {reg}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Carrier Name Input with clear button */}
            <div className="relative">
              <input
                autoFocus
                className={`${INPUT_CLS} pr-8`}
                value={carrierName}
                onChange={(e) => { setCarrierName(e.target.value); setError(""); }}
                placeholder={`Select licensed ${selectedRegion} carrier below or type insurer name`}
              />
              {carrierName && (
                <button
                  type="button"
                  onClick={() => { setCarrierName(""); setSite(""); }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground text-xs p-1 cursor-pointer bg-transparent border-none"
                  title="Clear"
                >
                  <X size={13} />
                </button>
              )}
            </div>
            {error && <span className="text-[11px] text-destructive block font-medium">{error}</span>}

            {/* Fast Quick-Pick Chips for Active Region */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 pt-0.5 no-scrollbar">
              <span className="text-[10.5px] font-semibold text-muted-foreground shrink-0 flex items-center gap-1">
                <CheckCircle size={12} className="text-primary" /> Licensed ({selectedRegion}):
              </span>
              {directoryCarriers.slice(0, 10).map((c) => {
                const isSelected = carrierName === c.name;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleSelectDirectoryCarrier(c)}
                    className={`inline-flex items-center gap-1 shrink-0 h-6.5 px-2.5 rounded-full text-[11px] font-medium cursor-pointer transition-all border ${
                      isSelected
                        ? "bg-primary text-primary-foreground border-primary font-bold shadow-2xs"
                        : "bg-muted/40 border-border/70 text-foreground/90 hover:bg-muted hover:border-border hover:text-foreground"
                    }`}
                  >
                    {isSelected && <Check size={10} weight="bold" />}
                    <span>{c.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Form Fields Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
            {/* Carrier Quote Ref / Slip No */}
            <div>
              <label className={LBL}>Carrier Quote Ref / Slip No.</label>
              <input
                className={INPUT_CLS}
                value={carrierQuoteRef}
                onChange={(e) => setCarrierQuoteRef(e.target.value)}
                placeholder="e.g. TM-QT-884920 or ETIQ/2026/0491"
              />
            </div>

            {/* Carrier Master Policy No */}
            <div>
              <label className={LBL}>Carrier Master Policy No. (if issued)</label>
              <input
                className={INPUT_CLS}
                value={carrierPolicyNo}
                onChange={(e) => setCarrierPolicyNo(e.target.value)}
                placeholder="e.g. POL/2026/0890 (optional/pending)"
              />
            </div>

            {/* Plan Name / Coverage Tier */}
            <div className="col-span-1 sm:col-span-2">
              <label className={LBL}>Plan Name / Coverage Tier</label>
              <input
                className={INPUT_CLS}
                value={planName}
                onChange={(e) => setPlanName(e.target.value)}
                placeholder="e.g. Comprehensive Commercial Package, All Risks, Special Perils"
              />
            </div>

            {/* Annual Gross Premium */}
            <div>
              <label className={LBL}>Annual Gross Premium ({effectiveSymbol}) *</label>
              <input
                className={INPUT_CLS}
                type="number"
                min="0"
                step="1"
                value={annualPremium}
                onChange={(e) => handleAnnualChange(e.target.value)}
                placeholder="e.g. 1200"
              />
            </div>

            {/* Monthly Premium */}
            <div>
              <label className={LBL}>Monthly Premium ({effectiveSymbol})</label>
              <input
                className={INPUT_CLS}
                type="number"
                min="0"
                step="1"
                value={monthlyPremium}
                onChange={(e) => handleMonthlyChange(e.target.value)}
                placeholder="Auto-calculated (Gross / 12)"
              />
            </div>

            {/* Regional Tax % & Tax Amount */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className={LBL}>Tax Rate (%)</label>
                <input
                  className={INPUT_CLS}
                  type="number"
                  min="0"
                  step="0.1"
                  value={taxRatePct}
                  onChange={(e) => handleTaxPctChange(e.target.value)}
                  placeholder="8"
                />
              </div>
              <div>
                <label className={LBL}>Tax Amount ({effectiveSymbol})</label>
                <input
                  className={INPUT_CLS}
                  type="number"
                  min="0"
                  step="1"
                  value={taxAmount}
                  onChange={(e) => handleTaxAmountChange(e.target.value)}
                  placeholder="Auto"
                />
              </div>
            </div>

            {/* Stamp Duty */}
            <div>
              <label className={LBL}>Stamp Duty ({effectiveSymbol})</label>
              <input
                className={INPUT_CLS}
                type="number"
                min="0"
                step="1"
                value={stampDuty}
                onChange={(e) => handleStampDutyChange(e.target.value)}
                placeholder="10"
              />
            </div>

            {/* Total Client Payable */}
            <div>
              <label className={LBL}>Total Client Payable ({effectiveSymbol})</label>
              <input
                className={`${INPUT_CLS} font-bold text-primary`}
                type="number"
                min="0"
                step="1"
                value={totalPayable}
                onChange={(e) => setTotalPayable(e.target.value)}
                placeholder="Gross + Tax + Duty"
              />
            </div>

            {/* Commission Rate & Amount */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className={LBL}>Broker Comm (%)</label>
                <input
                  className={INPUT_CLS}
                  type="number"
                  min="0"
                  step="0.5"
                  value={commissionRatePct}
                  onChange={(e) => handleCommissionRateChange(e.target.value)}
                  placeholder="10"
                />
              </div>
              <div>
                <label className={LBL}>Comm Amount ({effectiveSymbol})</label>
                <input
                  className={INPUT_CLS}
                  type="number"
                  min="0"
                  step="1"
                  value={commissionAmount}
                  onChange={(e) => setCommissionAmount(e.target.value)}
                  placeholder="Auto"
                />
              </div>
            </div>

            {/* Deductible / Excess */}
            <div>
              <label className={LBL}>Deductible / Excess Clause</label>
              <input
                className={INPUT_CLS}
                value={deductible}
                onChange={(e) => setDeductible(e.target.value)}
                placeholder="e.g. RM1,000 Standard Commercial Excess"
              />
            </div>

            {/* Valid Until */}
            <div>
              <label className={LBL}>Quote Valid Until</label>
              <DateField value={validUntil} onChange={setValidUntil} />
            </div>

            {/* Notes / Highlights */}
            <div className="col-span-1 sm:col-span-2">
              <label className={LBL}>Underwriting Terms / Coverage Notes</label>
              <input
                className={INPUT_CLS}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Special loading applied, Includes roadside assist, 0% excess endorsement"
              />
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between gap-3 px-6 py-3.5 border-t border-border bg-muted/10 shrink-0">
          <p className="text-xs text-muted-foreground">Values are saved directly in pure SQL with full binding fidelity.</p>
          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} className={BTN_GHOST}>Cancel</button>
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 h-9 px-5 rounded-md text-xs font-semibold cursor-pointer border-none hover:opacity-90 transition-opacity"
              style={{ background: "hsl(var(--primary))", color: "var(--primary-foreground)" }}
            >
              <Check size={14} weight="bold" /> Save &amp; Add Carrier
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalJsx, document.body) : modalJsx;
}

// ─── Manual quote entry modal ─────────────────────────────────────────────────
function ManualEntryModal({ carrier, symbol, onSave, onClose }) {
  const [monthly,    setMonthly]    = useState("");
  const [annual,     setAnnual]     = useState("");
  const [deductible, setDeductible] = useState("");
  const [planName,   setPlanName]   = useState("");
  const [quoteRef,   setQuoteRef]   = useState("");
  const [validUntil, setValidUntil] = useState("");
  const [note,       setNote]       = useState("");

  const handleMonthlyChange = (v) => {
    setMonthly(v);
    if (v !== "" && Number(v) >= 0) {
      setAnnual(String(Math.round(Number(v) * 12)));
    } else if (v === "") {
      setAnnual("");
    }
  };

  const handleAnnualChange = (v) => {
    setAnnual(v);
    if (v !== "" && Number(v) >= 0) {
      setMonthly(String(Math.round((Number(v) / 12) * 100) / 100));
    } else if (v === "") {
      setMonthly("");
    }
  };

  const hasPremium = (monthly !== "" && Number(monthly) > 0) || (annual !== "" && Number(annual) > 0);

  const handleSave = () => {
    const monthlyNum = parseFloat(monthly) || (parseFloat(annual) ? parseFloat(annual) / 12 : 0);
    const annualNum = parseFloat(annual) || (parseFloat(monthly) ? parseFloat(monthly) * 12 : 0);
    if (!monthlyNum && !annualNum) return;

    onSave({
      carrierId:  carrier.id,
      planName:   planName || "Standard",
      monthly:    monthlyNum,
      annual:     annualNum,
      deductible: deductible || "—",
      rating:     "—",
      highlights: note ? [note] : [planName ? `Plan: ${planName}` : "Manually entered quote"],
      quoteRef:   quoteRef || "MANUAL-" + Date.now(),
      validUntil: validUntil || "—",
      fetchedAt:  new Date().toISOString(),
      isManual:   true,
    });
  };

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const LBL = "text-xs font-medium text-muted-foreground mb-1 block";
  const modalJsx = (
    <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-150" onClick={onClose}>
      <div className="w-full max-w-md rounded-xl border border-border bg-card shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <div>
            <p className="text-sm font-semibold text-foreground">Enter Quote — {carrier.name}</p>
            <p className="text-xs text-muted-foreground mt-0.5">Got a quote from their site? Enter it here.</p>
          </div>
          <button type="button" onClick={onClose} className="flex h-7 w-7 items-center justify-center rounded-sm hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer border-none bg-transparent"><X size={14} /></button>
        </div>
        <div className="px-5 py-4 grid grid-cols-2 gap-3">
          <div>
            <label className={LBL}>Annual Premium ({symbol}) *</label>
            <input className={INPUT_CLS} type="number" value={annual} onChange={(e) => handleAnnualChange(e.target.value)} placeholder="e.g. 12000" />
          </div>
          <div>
            <label className={LBL}>Monthly Premium ({symbol})</label>
            <input className={INPUT_CLS} type="number" value={monthly} onChange={(e) => handleMonthlyChange(e.target.value)} placeholder="e.g. 1000" />
          </div>
          <div>
            <label className={LBL}>Plan / Tier Name</label>
            <input className={INPUT_CLS} value={planName} onChange={(e) => setPlanName(e.target.value)} placeholder="e.g. Comprehensive, Silver" />
          </div>
          <div>
            <label className={LBL}>Deductible / Excess ({symbol})</label>
            <input className={INPUT_CLS} value={deductible} onChange={(e) => setDeductible(e.target.value)} placeholder="e.g. 500" />
          </div>
          <div>
            <label className={LBL}>Quote Reference</label>
            <input className={INPUT_CLS} value={quoteRef} onChange={(e) => setQuoteRef(e.target.value)} placeholder="From carrier site" />
          </div>
          <div>
            <label className={LBL}>Valid Until</label>
            <DateField value={validUntil} onChange={setValidUntil} />
          </div>
          <div className="col-span-2">
            <label className={LBL}>Notes / Coverage highlight</label>
            <input className={INPUT_CLS} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. includes roadside, 0% dep, nil excess" />
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-border">
          <button type="button" onClick={onClose} className={BTN_GHOST}>Cancel</button>
          <button type="button" onClick={handleSave} disabled={!hasPremium}
            className="inline-flex items-center gap-1.5 h-9 px-5 rounded-sm text-sm font-medium cursor-pointer border-none hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed"
            style={{ background: "hsl(var(--primary))", color: "var(--primary-foreground)" }}>
            <Check size={13} /> Save Quote
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalJsx, document.body) : modalJsx;
}

// ─── Empty state ──────────────────────────────────────────────────────────────
function EmptyCarriers({ onAdd, onBack }) {
  return (
    <div className="flex flex-col items-center justify-center flex-1 gap-6 py-16 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-muted">
        <Buildings size={28} className="text-muted-foreground" />
      </div>
      <div>
        <p className="text-base font-semibold text-foreground">No carriers in this quote</p>
        <p className="text-sm text-muted-foreground mt-1 max-w-xs">
          No carriers were selected in the setup step.<br />
          Add carriers here and enter their quotes manually.
        </p>
      </div>
      <div className="flex items-center gap-3">
        <button type="button" onClick={onBack} className={BTN_GHOST}>
          <ArrowLeft size={14} /> Back to Quote
        </button>
        <button type="button" onClick={onAdd}
          className="inline-flex items-center gap-2 h-9 px-5 rounded-sm text-sm font-medium cursor-pointer border-none hover:opacity-90"
          style={{ background: "hsl(var(--primary))", color: "var(--primary-foreground)" }}>
          <Plus size={14} /> Add Carrier
        </button>
      </div>
    </div>
  );
}

// ─── Compare Modal ────────────────────────────────────────────────────────────
function CompareModal({
  carriers,
  results,
  selectedCompareIds = [],
  onToggleCompare,
  symbol,
  onSelect,
  onClose,
  primaryQuoteRef,
  paymentPlan = "LUMP_SUM",
}) {
  const planCfg = PAYMENT_PLANS.find((p) => p.id === paymentPlan) || PAYMENT_PLANS[0];
  const divisor = planCfg.divisor || planCfg.count || 1;
  const unit = planCfg.unit || "mo";
  const planLabel = planCfg.shortLabel || planCfg.label;

  const compareSet = new Set(Array.isArray(selectedCompareIds) ? selectedCompareIds : []);

  const quoted = carriers
    .filter((c) => compareSet.size === 0 || compareSet.has(c.id))
    .filter((c) => results[c.id]?.monthly || results[c.id]?.annual)
    .map((c) => {
      const r = results[c.id] || {};
      const annual = Number(r.annual) || (Number(r.monthly) ? r.monthly * 12 : 0);
      const installment = Math.round((annual / divisor) * 100) / 100;
      return { ...c, ...r, installment, annual };
    })
    .filter((c) => c.installment > 0)
    .sort((a, b) => a.installment - b.installment);

  const displayedQuoted = quoted;

  const displayMin = displayedQuoted[0]?.installment || 0;
  const displayMax = displayedQuoted[displayedQuoted.length - 1]?.installment || 0;
  const displaySavingInstallment = displayMax - displayMin;
  const displaySavingAnnual = displaySavingInstallment * divisor;

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const modalJsx = (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-black/75 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        className="w-full max-w-3xl rounded-xl border border-border bg-card shadow-2xl overflow-hidden flex flex-col"
        style={{ maxHeight: "88vh" }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-muted/30 shrink-0">
          <div>
            <h2 className="text-base font-bold text-foreground">Carrier Quote Comparison</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Comparing {displayedQuoted.length} selected carrier quote{displayedQuoted.length !== 1 ? "s" : ""} · {planCfg.label}
              {displaySavingInstallment > 0 ? ` · Save up to ${symbol}${displaySavingInstallment.toLocaleString()}/${unit} (${symbol}${displaySavingAnnual.toLocaleString()}/yr)` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-md hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        {/* Comparison Header Bar */}
        <div className="flex items-center justify-between gap-3 px-6 py-2.5 bg-muted/20 border-b border-border/70 flex-wrap shrink-0">
          <div className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
            Comparing <strong className="text-foreground font-semibold">{displayedQuoted.length}</strong> selected carrier quote{displayedQuoted.length !== 1 ? "s" : ""}
          </div>

          <div className="text-[11px] text-muted-foreground">
            {displaySavingInstallment > 0 ? (
              <span className="text-emerald-500 font-semibold">
                Difference: {symbol}{displaySavingInstallment.toLocaleString()}/{unit} ({symbol}{displaySavingAnnual.toLocaleString()}/yr)
              </span>
            ) : null}
          </div>
        </div>

        {/* Carrier Cards List */}
        <div className="flex-1 overflow-y-auto p-6 flex flex-col gap-4">
          {displayedQuoted.map((carrier, i) => {
            const pct = displayMax > 0 ? Math.max(15, Math.round((carrier.installment / displayMax) * 100)) : 100;
            const isBest = i === 0;
            const isWorst = i === displayedQuoted.length - 1 && displayedQuoted.length > 1;
            const isMid = !isBest && !isWorst;

            let barGradient = "linear-gradient(90deg, #38bdf8, #6366f1)";
            if (isBest) barGradient = "linear-gradient(90deg, #10b981, #059669)";
            else if (isWorst) barGradient = "linear-gradient(90deg, #f59e0b, #ef4444)";

            return (
              <div
                key={carrier.id}
                className={`rounded-lg border p-4.5 flex flex-col gap-3 transition-all ${
                  isBest
                    ? "border-emerald-500/40 bg-emerald-500/5 shadow-xs"
                    : isWorst
                    ? "border-rose-500/30 bg-rose-500/5 shadow-xs"
                    : "border-border/80 bg-background/50 hover:border-border hover:bg-muted/10"
                }`}
              >
                {/* Row 1: Carrier & Pricing */}
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="text-base font-bold text-foreground">{carrier.name}</span>
                    {isBest && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                        <Check size={11} weight="bold" /> Lowest Rate
                      </span>
                    )}
                    {isWorst && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-400 border border-rose-500/30">
                        Highest Rate
                      </span>
                    )}
                    {isMid && (
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                        Standard Option
                      </span>
                    )}
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-lg font-extrabold text-foreground">
                      {symbol}{carrier.installment.toLocaleString()}
                      <span className="text-xs font-normal text-muted-foreground">/{unit}</span>
                    </div>
                    <div className="text-xs font-medium text-muted-foreground">
                      {symbol}{carrier.annual.toLocaleString()}/yr · {planLabel}
                    </div>
                  </div>
                </div>

                {/* Row 2: Relative Premium Bar */}
                <div className="flex flex-col gap-1">
                  <div className="w-full bg-muted/60 rounded-full h-2.5 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-700"
                      style={{
                        width: `${pct}%`,
                        background: barGradient,
                      }}
                    />
                  </div>
                  {isBest && displaySavingInstallment > 0 && (
                    <div className="text-[11px] font-medium text-emerald-400 text-right mt-0.5">
                      Save {symbol}{displaySavingInstallment.toLocaleString()}/{unit} compared to highest quote
                    </div>
                  )}
                  {isWorst && displaySavingInstallment > 0 && (
                    <div className="text-[11px] font-medium text-rose-400/90 text-right mt-0.5">
                      +{symbol}{displaySavingInstallment.toLocaleString()}/{unit} premium difference
                    </div>
                  )}
                </div>

                {/* Row 3: Meta & Action */}
                <div className="flex items-center justify-between gap-3 pt-1 border-t border-border/50 text-xs text-muted-foreground">
                  <div className="flex items-center gap-3.5 flex-wrap">
                    {carrier.deductible && carrier.deductible !== "—" && (
                      <span>Deductible: <strong className="text-foreground">{symbol}{carrier.deductible}</strong></span>
                    )}
                    {primaryQuoteRef && <span>Quote Ref: <strong className="text-foreground font-mono">{primaryQuoteRef}</strong></span>}
                    {carrier.validUntil && carrier.validUntil !== "—" && (
                      <span>Valid: <strong className="text-foreground">{carrier.validUntil}</strong></span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onSelect(carrier.id);
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 h-8 px-4 rounded-md text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 transition-all cursor-pointer shrink-0 shadow-xs"
                  >
                    <CheckCircle size={13} weight="bold" /> Select & Bind
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-border bg-muted/20 shrink-0 flex items-center justify-between">
          <p className="text-xs text-muted-foreground">Selecting a carrier will auto-fill the bind confirmation details.</p>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center h-8 px-4 rounded-md border border-border bg-background text-xs font-medium text-foreground hover:bg-muted cursor-pointer transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalJsx, document.body) : modalJsx;
}

// ─── Bind Success Modal ───────────────────────────────────────────────────────
function BindSuccessModal({ policy, symbol, onGo }) {
  const modalJsx = (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-black/75 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="w-full max-w-sm rounded-lg border bg-card shadow-2xl overflow-hidden"
        style={{ borderColor: "#22c55e" }}>
        <div className="flex flex-col items-center gap-3 px-6 py-8 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full"
            style={{ background: "color-mix(in srgb, #22c55e 15%, transparent)" }}>
            <CheckCircle size={32} weight="fill" style={{ color: "#22c55e" }} />
          </div>
          <div>
            <p className="text-base font-bold text-foreground">
  {policy.isNew ? "Policy Bound!" : "Policy Updated!"}
</p>
            <p className="text-sm text-muted-foreground mt-1">
              {policy.carrier} — {symbol}{policy.monthly?.toLocaleString()}/mo
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">Ref: {policy.ref}</p>
          </div>
          <p className="text-xs text-muted-foreground">Redirecting to All Policies…</p>
        </div>
        <div className="px-6 pb-5">
          <button type="button" onClick={onGo}
            className="w-full inline-flex items-center justify-center gap-2 h-9 rounded-sm text-sm font-medium cursor-pointer border-none hover:opacity-90"
            style={{ background: "#22c55e", color: "white" }}>
            <ArrowRight size={13} /> Go to Policies Now
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalJsx, document.body) : modalJsx;
}

// ─── Bind Policy Modal (New Business, Edit Flow & Payment Plan Selection) ─────
function BindPolicyModal({
  onConfirm,
  onClose,
  carrier,
  result,
  symbol = "$",
  isEditFlow = false,
  initialCarrierPolicyNo = "",
  initialQuoteRef = "",
  initialPaymentPlan = "LUMP_SUM",
  initialEffectiveDate = "",
  initialExpiryDate = "",
}) {
  const [selectedTx, setSelectedTx] = useState(isEditFlow ? "Endorsement" : "New Business");
  const [isTxOpen, setIsTxOpen] = useState(false);
  const txRef = useRef(null);

  const [carrierPolicyNo, setCarrierPolicyNo] = useState(initialCarrierPolicyNo || result?.carrierPolicyNo || "");
  const [carrierQuoteRef, setCarrierQuoteRef] = useState(initialQuoteRef || result?.overrideCarrierRef || result?.quoteRef || "");
  
  const [effectiveDate, setEffectiveDate] = useState(() => initialEffectiveDate || result?.effectiveDate || new Date().toISOString().split("T")[0]);
  const [expiryDate, setExpiryDate] = useState(() => initialExpiryDate || result?.expiryDate || addOneYear(effectiveDate));

  const handleEffectiveDateChange = (newVal) => {
    setEffectiveDate(newVal);
    if (newVal) {
      setExpiryDate(addOneYear(newVal));
    }
  };

  const [paymentPlan, setPaymentPlan] = useState(initialPaymentPlan || "LUMP_SUM");
  const [isPlanOpen, setIsPlanOpen] = useState(false);
  const planRef = useRef(null);

  const [paymentMethod, setPaymentMethod] = useState("Bank Wire / Transfer");
  const [isMethodOpen, setIsMethodOpen] = useState(false);
  const methodRef = useRef(null);

  const [paymentStatus, setPaymentStatus] = useState("Settled");
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [paymentRef, setPaymentRef] = useState("");

  const TX_OPTIONS = [
    { value: "New Business",   label: "New Business",        tag: "Inception" },
    { value: "Renewal",        label: "Policy Renewal",      tag: "Annual" },
    { value: "Endorsement",    label: "Endorsement",         tag: "Mid-Term" },
    { value: "Rebound",        label: "Rebound Policy",      tag: "Retention" },
    { value: "Requoted",       label: "Requoted Switch",     tag: "Carrier Switch" },
    { value: "Reinstatement",  label: "Reinstatement",       tag: "Reactivate" },
    { value: "Edited",         label: "Schedule Correction", tag: "Data Fix" },
    { value: "Cancellation",   label: "Policy Cancellation", tag: "Termination" },
  ];

  const PAYMENT_METHODS = [
    { value: "Bank Wire / Transfer", label: "Bank Wire / Transfer", tag: "Wire" },
    { value: "Credit / Debit Card", label: "Credit / Debit Card", tag: "Card" },
    { value: "FPX Online Banking", label: "FPX Online Banking", tag: "Online" },
    { value: "Cheque", label: "Cheque", tag: "Physical" },
    { value: "Cash", label: "Cash Payment", tag: "Counter" },
    { value: "Direct Insurer Portal / Link", label: "Direct Insurer Portal", tag: "Portal" },
    { value: "Pending Invoicing", label: "Pending Invoicing / Client Credit", tag: "Credit" },
  ];

  // Outside click and escape listener
  useEffect(() => {
    function handleClickOutside(event) {
      if (txRef.current && !txRef.current.contains(event.target)) {
        setIsTxOpen(false);
      }
      if (planRef.current && !planRef.current.contains(event.target)) {
        setIsPlanOpen(false);
      }
      if (methodRef.current && !methodRef.current.contains(event.target)) {
        setIsMethodOpen(false);
      }
    }
    function handleKeyDown(event) {
      if (event.key === "Escape") {
        if (isTxOpen) setIsTxOpen(false);
        else if (isPlanOpen) setIsPlanOpen(false);
        else if (isMethodOpen) setIsMethodOpen(false);
        else onClose();
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isTxOpen, isPlanOpen, isMethodOpen, onClose]);

  const carrierName = carrier?.name || "Selected Carrier";
  const quoteRef = carrierQuoteRef || result?.quoteRef || "Quote";
  const premium = result?.annual || carrier?.annual || carrier?.grossPremium || 0;
  const totalPayable = Number(result?.overrideTotalPayable) || Number(result?.totalPayable) || Number(carrier?.totalPayable) || Number(premium) || 0;
  const planName = result?.planName || carrier?.planName || "Comprehensive Underwriter Cover";

  const currentPlan = PAYMENT_PLANS.find((p) => p.id === paymentPlan) || PAYMENT_PLANS[0];
  const installmentAmount = currentPlan.count > 0 ? Math.round((totalPayable / currentPlan.count) * 100) / 100 : totalPayable;
  const currentTx = TX_OPTIONS.find((t) => t.value === selectedTx) || TX_OPTIONS[0];

  const modalContent = (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6"
      style={{ background: "rgba(0,0,0,0.75)", backdropFilter: "blur(6px)" }}
    >
      <div className="w-full max-w-lg sm:max-w-xl rounded-xl border border-border bg-card shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-muted/20 shrink-0">
          <div>
            <h2 className="text-base font-bold text-foreground">Confirm Policy Binding</h2>
            <p className="text-xs text-muted-foreground mt-0.5">Finalize underwriter references, transaction type, and payment schedule</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-md hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer border-none bg-transparent transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3.5">
          {/* Carrier & Premium Inset Summary */}
          <div className="p-3.5 rounded-lg border border-border bg-muted/30 flex items-center justify-between gap-4">
            <div className="space-y-0.5 min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-foreground truncate">{carrierName}</span>
                <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 shrink-0">
                  Verified
                </span>
              </div>
              <p className="text-xs text-muted-foreground truncate">
                {planName} · Ref: <span className="font-mono text-foreground font-medium">{quoteRef}</span>
              </p>
            </div>

            <div className="text-right shrink-0">
              <span className="text-[11px] text-muted-foreground block">Total Client Payable</span>
              <span className="text-lg font-bold text-primary font-mono block leading-tight">
                {symbol}{Number(totalPayable).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
              <span className="text-[10.5px] text-muted-foreground block">
                Gross: {symbol}{Number(premium).toLocaleString()}
              </span>
            </div>
          </div>

          {/* Underwriter References Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {/* Carrier Quote Reference */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground block">
                Carrier Quote Reference / Slip No.
              </label>
              <input
                type="text"
                value={carrierQuoteRef}
                onChange={(e) => setCarrierQuoteRef(e.target.value)}
                placeholder="e.g. ETIQ/2026/0491 or TM-QT-884920"
                className="w-full h-10 rounded-md border border-border bg-input/40 hover:bg-input/60 focus:bg-background focus:border-primary/80 focus:ring-1 focus:ring-primary/20 px-3.5 text-xs sm:text-sm font-mono text-foreground placeholder:text-muted-foreground outline-none transition-all shadow-2xs"
              />
            </div>

            {/* Carrier Master Policy Number */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-foreground block">
                  Carrier Master Policy No.
                </label>
                <span className="text-[11px] text-muted-foreground font-normal">Optional</span>
              </div>
              <input
                type="text"
                value={carrierPolicyNo}
                onChange={(e) => setCarrierPolicyNo(e.target.value)}
                placeholder="e.g. POL/2026/0890 or MSIG/2026/0100"
                className="w-full h-10 rounded-md border border-border bg-input/40 hover:bg-input/60 focus:bg-background focus:border-primary/80 focus:ring-1 focus:ring-primary/20 px-3.5 text-xs sm:text-sm font-mono text-foreground placeholder:text-muted-foreground outline-none transition-all shadow-2xs"
              />
            </div>
          </div>

          {/* Policy Inception & Expiry Period (Custom Enterprise DateField Calendar) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1 border-t border-border/60">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground block">
                Policy Inception Date (Cover Start) *
              </label>
              <DateField
                value={effectiveDate}
                onChange={handleEffectiveDateChange}
                placeholder="Select inception date"
                className="w-full h-10 rounded-md border border-border bg-input/40 hover:bg-input/60 focus-visible:bg-background focus-visible:border-primary/80 transition-all shadow-2xs text-xs sm:text-sm font-mono text-foreground"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground block">
                Policy Expiry Date (Period End) *
              </label>
              <DateField
                value={expiryDate}
                onChange={setExpiryDate}
                placeholder="Select expiry date"
                className="w-full h-10 rounded-md border border-border bg-input/40 hover:bg-input/60 focus-visible:bg-background focus-visible:border-primary/80 transition-all shadow-2xs text-xs sm:text-sm font-mono text-foreground"
              />
            </div>
          </div>

          {/* ── Transaction Type Custom Dropdown ── */}
          <div className="space-y-1.5 pt-1 border-t border-border/60">
            <label className="text-xs font-semibold text-foreground block">
              Transaction Type
            </label>

            <div className="relative" ref={txRef}>
              <button
                type="button"
                onClick={() => {
                  setIsTxOpen(!isTxOpen);
                  setIsPlanOpen(false);
                  setIsMethodOpen(false);
                }}
                className="w-full h-10 px-3.5 rounded-md border border-border bg-input/40 hover:bg-input/60 focus:bg-background focus:border-primary/80 flex items-center justify-between text-xs sm:text-sm transition-all cursor-pointer shadow-2xs"
              >
                <span className="font-medium text-foreground">{currentTx.label}</span>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-medium text-muted-foreground bg-muted/60 px-2 py-0.5 rounded">({currentTx.tag})</span>
                  <CaretDown size={13} className={`text-muted-foreground transition-transform duration-150 ${isTxOpen ? "rotate-180" : ""}`} />
                </div>
              </button>

              {isTxOpen && (
                <div
                  className="absolute left-0 top-full mt-1.5 w-full rounded-lg border border-border bg-card shadow-2xl z-[100] p-1 overflow-hidden animate-in fade-in zoom-in-95 duration-100"
                  style={{ backgroundColor: "hsl(var(--card))" }}
                >
                  <div className="max-h-52 overflow-y-auto space-y-0.5 custom-scrollbar">
                    {TX_OPTIONS.map((opt) => {
                      const isOptSelected = selectedTx === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => {
                            setSelectedTx(opt.value);
                            setIsTxOpen(false);
                          }}
                          className={`w-full flex items-center justify-between px-3 py-2 rounded-md text-xs sm:text-sm text-left cursor-pointer border-none transition-colors ${
                            isOptSelected
                              ? "bg-primary/15 text-primary font-semibold"
                              : "text-foreground hover:bg-muted/60"
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <span>{opt.label}</span>
                            <span className="text-[10.5px] text-muted-foreground font-normal">({opt.tag})</span>
                          </div>
                          {isOptSelected && (
                            <Check size={14} weight="bold" className="text-primary" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* ── Payment Plan Custom Dropdown ── */}
          <div className="space-y-1.5 pt-1 border-t border-border/60">
            <label className="text-xs font-semibold text-foreground block">
              Payment Plan
            </label>

            <div className="relative" ref={planRef}>
              <button
                type="button"
                onClick={() => {
                  setIsPlanOpen(!isPlanOpen);
                  setIsTxOpen(false);
                  setIsMethodOpen(false);
                }}
                className="w-full h-10 px-3.5 rounded-md border border-border bg-input/40 hover:bg-input/60 focus:bg-background focus:border-primary/80 flex items-center justify-between text-xs sm:text-sm transition-all cursor-pointer shadow-2xs"
              >
                <span className="font-medium text-foreground">{currentPlan.label}</span>
                <div className="flex items-center gap-2.5">
                  <span className="font-mono font-semibold text-primary text-xs sm:text-sm">
                    {currentPlan.count > 1 ? `${currentPlan.count}x ${symbol}${installmentAmount.toLocaleString()}` : `${symbol}${totalPayable.toLocaleString()}`}
                  </span>
                  <CaretDown size={13} className={`text-muted-foreground transition-transform duration-150 ${isPlanOpen ? "rotate-180" : ""}`} />
                </div>
              </button>

              {isPlanOpen && (
                <div
                  className="absolute left-0 top-full mt-1.5 w-full rounded-lg border border-border bg-card shadow-2xl z-[100] p-1 overflow-hidden animate-in fade-in zoom-in-95 duration-100"
                  style={{ backgroundColor: "hsl(var(--card))" }}
                >
                  <div className="max-h-52 overflow-y-auto space-y-0.5 custom-scrollbar">
                    {PAYMENT_PLANS.map((plan) => {
                      const isSelected = paymentPlan === plan.id;
                      const perAmt = Math.round((totalPayable / plan.count) * 100) / 100;
                      return (
                        <button
                          key={plan.id}
                          type="button"
                          onClick={() => {
                            setPaymentPlan(plan.id);
                            setIsPlanOpen(false);
                          }}
                          className={`w-full flex items-center justify-between px-3 py-2 rounded-md text-xs sm:text-sm text-left cursor-pointer border-none transition-colors ${
                            isSelected
                              ? "bg-primary/15 text-primary font-semibold"
                              : "text-foreground hover:bg-muted/60"
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <span>{plan.label}</span>
                            <span className="text-[10.5px] text-muted-foreground font-normal">({plan.frequency})</span>
                          </div>
                          <div className="flex items-center gap-2.5">
                            <span className="font-mono text-xs font-semibold">
                              {plan.count > 1 ? `${plan.count}x ${symbol}${perAmt.toLocaleString()}` : `${symbol}${totalPayable.toLocaleString()}`}
                            </span>
                            {isSelected && (
                              <Check size={14} weight="bold" className="text-primary" />
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Installment Schedule Preview (Only when multi-pay financing is selected) */}
            {paymentPlan !== "LUMP_SUM" && (
              <div className="p-3.5 rounded-lg border border-border/70 bg-muted/20 space-y-2 mt-2.5">
                <div className="flex items-center justify-between text-xs font-semibold text-foreground">
                  <span>{currentPlan.count}-Pay Installment Milestones</span>
                  <span className="text-[10px] font-mono text-muted-foreground bg-muted/50 px-1.5 py-0.5 rounded border border-border/40">Auto-saved to policy_installments</span>
                </div>
                <div className="grid grid-cols-2 gap-2 max-h-36 overflow-y-auto custom-scrollbar pt-0.5">
                  {Array.from({ length: currentPlan.count }).map((_, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between px-2.5 py-1.5 rounded-md bg-background/70 border border-border/50 text-xs"
                    >
                      <span className="text-[11px] font-mono text-muted-foreground">
                        INS-{String(idx + 1).padStart(2, "0")} {idx === 0 ? "(Inception)" : `(+${idx * (paymentPlan === "QUARTERLY" ? 3 : paymentPlan === "SEMI_ANNUAL" ? 6 : 1)}m)`}
                      </span>
                      <span className="font-mono font-bold text-foreground">
                        {symbol}{installmentAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* ── Payment Collection & Settlement Details ── */}
          <div className="pt-2 border-t border-border/60 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-foreground">
                Payment Collection &amp; Settlement
              </span>
              {paymentPlan !== "LUMP_SUM" && (
                <span className="text-[11px] font-mono text-primary font-bold">
                  Inception Due: {symbol}{installmentAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (1 of {currentPlan.count})
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {/* Payment Method Custom Dropdown */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground block">
                  Payment Method / Channel
                </label>
                <div className="relative" ref={methodRef}>
                  <button
                    type="button"
                    onClick={() => {
                      setIsMethodOpen(!isMethodOpen);
                      setIsTxOpen(false);
                      setIsPlanOpen(false);
                    }}
                    className="w-full h-10 px-3.5 rounded-md border border-border bg-input/40 hover:bg-input/60 focus:bg-background focus:border-primary/80 flex items-center justify-between text-xs sm:text-sm transition-all cursor-pointer shadow-2xs"
                  >
                    <span className="font-medium text-foreground truncate">
                      {PAYMENT_METHODS.find((m) => m.value === paymentMethod)?.label || paymentMethod}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0 ml-1">
                      <span className="text-[10.5px] font-medium text-muted-foreground bg-muted/60 px-1.5 py-0.5 rounded">
                        {PAYMENT_METHODS.find((m) => m.value === paymentMethod)?.tag}
                      </span>
                      <CaretDown size={13} className={`text-muted-foreground transition-transform duration-150 ${isMethodOpen ? "rotate-180" : ""}`} />
                    </div>
                  </button>

                  {isMethodOpen && (
                    <div
                      className="absolute left-0 top-full mt-1.5 w-full rounded-lg border border-border bg-card shadow-2xl z-[100] p-1 overflow-hidden animate-in fade-in zoom-in-95 duration-100"
                      style={{ backgroundColor: "hsl(var(--card))" }}
                    >
                      <div className="max-h-48 overflow-y-auto space-y-0.5 custom-scrollbar">
                        {PAYMENT_METHODS.map((m) => {
                          const isSel = paymentMethod === m.value;
                          return (
                            <button
                              key={m.value}
                              type="button"
                              onClick={() => {
                                setPaymentMethod(m.value);
                                setIsMethodOpen(false);
                              }}
                              className={`w-full flex items-center justify-between px-3 py-2 rounded-md text-xs sm:text-sm text-left cursor-pointer border-none transition-colors ${
                                isSel
                                  ? "bg-primary/15 text-primary font-semibold"
                                  : "text-foreground hover:bg-muted/60"
                              }`}
                            >
                              <span>{m.label}</span>
                              <div className="flex items-center gap-1.5">
                                <span className="text-[10px] text-muted-foreground font-normal">({m.tag})</span>
                                {isSel && <Check size={14} weight="bold" className="text-primary" />}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Collection Status Toggle */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground block">
                  Collection Status
                </label>
                <div className="grid grid-cols-2 gap-1.5 h-10 p-1 rounded-md border border-border bg-input/40">
                  <button
                    type="button"
                    onClick={() => setPaymentStatus("Settled")}
                    className={`flex items-center justify-center gap-1.5 rounded text-xs font-semibold cursor-pointer border-none transition-all ${
                      paymentStatus === "Settled"
                        ? "bg-emerald-500/20 text-emerald-400 font-bold shadow-2xs border border-emerald-500/30"
                        : "text-muted-foreground hover:text-foreground bg-transparent"
                    }`}
                  >
                    <Check size={12} weight="bold" />
                    <span>Settled (Paid)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentStatus("Pending Payment")}
                    className={`flex items-center justify-center gap-1.5 rounded text-xs font-semibold cursor-pointer border-none transition-all ${
                      paymentStatus === "Pending Payment"
                        ? "bg-amber-500/20 text-amber-400 font-bold shadow-2xs border border-amber-500/30"
                        : "text-muted-foreground hover:text-foreground bg-transparent"
                    }`}
                  >
                    <span>Invoice Sent</span>
                  </button>
                </div>
              </div>

              {/* Payment Date */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground block">
                  {paymentStatus === "Settled" ? "Payment / Collection Date" : "Expected Payment / Due Date"}
                </label>
                <DateField
                  value={paymentDate}
                  onChange={setPaymentDate}
                  placeholder="Select payment date"
                  className="w-full h-10 rounded-md border border-border bg-input/40 hover:bg-input/60 focus-visible:bg-background focus-visible:border-primary/80 transition-all shadow-2xs text-xs sm:text-sm font-mono text-foreground"
                />
              </div>

              {/* Bank Reference / Payment Note */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-foreground block">
                    Bank Reference / Voucher No.
                  </label>
                  <span className="text-[11px] text-muted-foreground font-normal">Optional</span>
                </div>
                <input
                  type="text"
                  value={paymentRef}
                  onChange={(e) => setPaymentRef(e.target.value)}
                  placeholder="e.g. WIRE-884920, CHQ-1049, or slip ref"
                  className="w-full h-10 rounded-md border border-border bg-input/40 hover:bg-input/60 focus:bg-background focus:border-primary/80 px-3.5 text-xs sm:text-sm font-mono text-foreground placeholder:text-muted-foreground outline-none transition-all shadow-2xs"
                />
              </div>
            </div>

            {paymentPlan !== "LUMP_SUM" && (
              <div className="px-3 py-2 rounded-md bg-muted/30 border border-border/60 text-[11px] text-muted-foreground flex items-center justify-between">
                <span>
                  Initial receipt in Cash &amp; Receipts: <strong className="text-foreground">{symbol}{installmentAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong> ({paymentStatus === "Settled" ? "Settled" : "Pending"})
                </span>
                <span className="font-mono text-[10.5px]">
                  {currentPlan.count - 1} remaining in installments
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-end gap-2.5 px-6 py-4 border-t border-border bg-muted/10 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="h-9.5 px-4 rounded-md border border-border bg-background hover:bg-muted text-xs font-semibold text-foreground transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onConfirm({
              txEvent: selectedTx,
              carrierPolicyNo: carrierPolicyNo.trim(),
              carrierQuoteRef: carrierQuoteRef.trim(),
              effectiveDate,
              expiryDate,
              paymentPlan,
              paymentMethod,
              paymentStatus,
              paymentDate,
              paymentReference: paymentRef.trim(),
              installmentAmount,
            })}
            className="inline-flex items-center gap-2 h-9.5 px-5 rounded-md text-xs font-semibold cursor-pointer border-none hover:opacity-90 transition-opacity bg-primary text-primary-foreground shadow-sm"
          >
            <Check size={14} weight="bold" /> Confirm &amp; Bind Policy
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalContent, document.body) : modalContent;
}

// ─── Root ─────────────────────────────────────────────────────────────────────
export default function QuoteResults({ onBack, setActivePage: setActivePageProp }) {
  const policyDraft        = useAppStore((s) => s.policyDraft);
  const quoteData   = policyDraft?.quoteData || {};
  const policyType =
    resolveSpecificPolicyType(quoteData?.setup?.policyType) ||
    resolveSpecificPolicyType(quoteData?.policy?.policyType) ||
    resolveSpecificPolicyType(policyDraft?.policyType) ||
    quoteData?.setup?.policyType ||
    policyDraft?.policyType ||
    "auto";
  const setPolicyDraft     = useAppStore((s) => s.setPolicyDraft ?? s.setDraftContext);
  const addPolicy    = useAppStore((s) => s.addPolicy);
  const updatePolicy = useAppStore((s) => s.updatePolicy);
  const updateSection = (key, data) => {
    // ...rest of existing code
  };
  const setActivePageStore = useAppStore((s) => s.setActivePage);
  const setActivePage      = setActivePageProp ?? setActivePageStore;
  const { commissionRules, regionPreset, settings } = useSettings();
  const { fmt, symbol } = useCurrency();

  const primaryQuoteRef = getBrokerQuoteReference(policyDraft) || getBrokerQuoteReference(quoteData) || null;
  const allCarriers = (quoteData?.setup?.carriers || quoteData?.carriers || []).filter((c) => c.enabled);

  const [extraCarriers,       setExtraCarriers]       = useState(() => policyDraft?.extraCarriers || []);
  const [showCompare,         setShowCompare]         = useState(false);
  const [showShareModal,      setShowShareModal]      = useState(false);
  const [binding,             setBinding]             = useState(false);
  const [boundPolicy,         setBoundPolicy]         = useState(null);
  const [showAddCarrier,      setShowAddCarrier]      = useState(false);
  const [modalCarrier,        setModalCarrier]        = useState(null);
  const [manualResults,       setManualResults]       = useState(() => policyDraft?.manualResults || {});
  const [selectedId,          setSelectedId]          = useState(null);
  const initialResults = useMemo(() => {
    const saved = {};
    if (Array.isArray(quoteData?.results)) {
      quoteData.results.forEach((r) => {
        if (r && (r.carrierId || r.carrierName)) {
          const k = r.carrierId || r.carrierName;
          saved[k] = r;
        }
      });
    }
    return saved;
  }, [quoteData?.results]);

  const [fetchStates,         setFetchStates]         = useState(() => {
    const states = {};
    if (Array.isArray(quoteData?.results) && quoteData.results.length > 0) {
      quoteData.results.forEach((r) => {
        const k = r?.carrierId || r?.carrierName;
        if (k) states[k] = "done";
      });
    }
    return states;
  });
  const [results,             setResults]             = useState(initialResults);
  const [showBindTypeModal,   setShowBindTypeModal]   = useState(false);
  const [commissionPreviewById, setCommissionPreviewById] = useState(() => policyDraft?.commissionPreviewById || {});
  const bindInFlightRef = useRef(false);

  const [selectedPaymentPlan, setSelectedPaymentPlan] = useState(() => {
    return (
      policyDraft?.paymentPlan ||
      policyDraft?.selectedPaymentPlan ||
      resolvePaymentPlanFromFrequency(
        policyDraft?.paymentFrequency ||
        policyDraft?.coverageDetails?.paymentFrequency ||
        quoteData?.paymentFrequency ||
        quoteData?.setup?.paymentFrequency ||
        "Annual"
      )
    );
  });
  const [isPlanDropdownOpen, setIsPlanDropdownOpen] = useState(false);
  const planDropdownRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (planDropdownRef.current && !planDropdownRef.current.contains(e.target)) {
        setIsPlanDropdownOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        setIsPlanDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const handlePaymentPlanChange = (planId) => {
    setSelectedPaymentPlan(planId);
    setIsPlanDropdownOpen(false);
    const planObj = PAYMENT_PLANS.find((p) => p.id === planId) || PAYMENT_PLANS[0];

    const currentDraft = useAppStore.getState().policyDraft || policyDraft || {};
    const updatedDraft = {
      ...currentDraft,
      paymentPlan: planId,
      paymentFrequency: planObj.frequency,
      paymentTerms: planObj.terms,
      quoteData: {
        ...(currentDraft.quoteData || {}),
        paymentPlan: planId,
        paymentFrequency: planObj.frequency,
        paymentTerms: planObj.terms,
      },
    };

    if (typeof setPolicyDraft === "function") {
      setPolicyDraft(updatedDraft);
    }
  };

  useEffect(() => {
    const resolved =
      policyDraft?.paymentPlan ||
      resolvePaymentPlanFromFrequency(
        policyDraft?.paymentFrequency ||
        policyDraft?.coverageDetails?.paymentFrequency ||
        quoteData?.paymentFrequency ||
        quoteData?.setup?.paymentFrequency
      );
    if (resolved && resolved !== selectedPaymentPlan) {
      setSelectedPaymentPlan(resolved);
    }
  }, [policyDraft?.paymentPlan, policyDraft?.paymentFrequency, quoteData?.paymentFrequency]);

  const clients = useAppStore((s) => s.clients ?? []);
  const activeClient = clients.find((c) => String(c.id) === String(policyDraft?.clientId)) || {
    displayName: policyDraft?.clientName || "Valued Client",
    phone: policyDraft?.clientPhone || "",
    email: policyDraft?.clientEmail || "",
  };

  const agencyConfig = useMemo(() => ({
    ...(settings || {}),
    ...(settings?.generalSettings || {}),
    ...(settings?.brandingSettings || {}),
    generalSettings: settings?.generalSettings || {},
    brandingSettings: settings?.brandingSettings || {},
    certificateSettings: settings?.certificateSettings || {},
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
      settings?.brokerName ||
      settings?.generalSettings?.brokerName ||
      settings?.profile?.name ||
      settings?.profile?.fullName ||
      settings?.brandingSettings?.brokerName ||
      "Authorized Insurance Broker",
    phone:
      settings?.docHeaderContact ||
      settings?.phone ||
      settings?.generalSettings?.phone ||
      settings?.profile?.phone ||
      settings?.brandingSettings?.phone ||
      (regionPreset?.phoneCode ? `${regionPreset.phoneCode} 12-345 6789` : "+60 12-345 6789"),
    email:
      settings?.docHeaderEmail ||
      settings?.email ||
      settings?.generalSettings?.email ||
      settings?.profile?.email ||
      settings?.brandingSettings?.email ||
      "support@pelsure.com",
    address:
      settings?.docHeaderAddress ||
      settings?.address ||
      settings?.generalSettings?.address ||
      settings?.profile?.address ||
      settings?.brandingSettings?.address ||
      "",
    website:
      settings?.website ||
      settings?.generalSettings?.website ||
      settings?.brandingSettings?.website ||
      "",
    docHeaderAgencyName: settings?.docHeaderAgencyName || settings?.agencyName,
    docSignatoryName: settings?.docSignatoryName || settings?.brokerName,
    docHeaderContact: settings?.docHeaderContact || settings?.phone,
    docHeaderEmail: settings?.docHeaderEmail || settings?.email,
    docHeaderAddress: settings?.docHeaderAddress || settings?.address,
    docHeaderRegulatorNotice: settings?.docHeaderRegulatorNotice || (settings?.regulator ? `Regulated by ${settings.regulator}` : "Regulated by BNM"),
    docDigitalSignature: settings?.docDigitalSignature || "",
    docAgencySeal: settings?.docAgencySeal || "",
    docSealScale: settings?.docSealScale ?? 90,
    docSealOpacity: settings?.docSealOpacity ?? 85,
    docFooterDisclaimer: settings?.docFooterDisclaimer || "",
    docHeaderStyle: settings?.docHeaderStyle || "dual",
  }), [settings, regionPreset, symbol]);

  const getQuoteProposalPayload = () => {
    const combinedResults = { ...results, ...manualResults };
    const currentPlan = PAYMENT_PLANS.find((p) => p.id === selectedPaymentPlan) || PAYMENT_PLANS[0];

    // Determine target recommended carrier: user's selectedId takes precedence, otherwise lowest annual rate
    let lowestId = null;
    let lowestAnnual = Infinity;
    Object.entries(combinedResults).forEach(([id, res]) => {
      const ann = Number(res?.annual || (res?.monthly ? res.monthly * 12 : Infinity));
      if (ann < lowestAnnual) {
        lowestAnnual = ann;
        lowestId = id;
      }
    });

    const targetRecommendedId = selectedId || lowestId;

    const formattedResults = Object.entries(combinedResults).map(([id, res]) => {
      const c = effectiveCarriers.find((car) => car.id === id);
      const commSummary = resolveQuoteCommissionPreview({
        commissionRules,
        carrier: c,
        policyType,
        result: res,
        preview: commissionPreviewById[id] || {},
        transactionType: "New Business",
        existingPolicy: null,
        regionPreset,
        settings,
      });

      const gross = commSummary.grossPremium;
      const instAmt = currentPlan.divisor > 1 ? Math.round((gross / currentPlan.divisor) * 100) / 100 : gross;

      return {
        carrierId: id,
        carrierName: c?.name || id,
        annual: res?.annual || (res?.monthly ? res.monthly * 12 : 0),
        monthly: res?.monthly || (res?.annual ? Math.round(res.annual / 12) : 0),
        installmentAmount: instAmt,
        paymentPlan: selectedPaymentPlan,
        paymentFrequency: currentPlan.frequency,
        paymentTerms: currentPlan.terms,
        deductible: res?.deductible,
        coverages: res?.coverages,
        grossPremium: commSummary.grossPremium,
        taxAmount: commSummary.taxAmount,
        taxLabel: commSummary.taxLabel,
        totalPayable: commSummary.totalPayable,
        commercialBreakdown: res?.commercialBreakdown,
        isRecommended: targetRecommendedId ? id === targetRecommendedId : false,
      };
    });

    // Sort to put the recommended carrier first in the proposal payload
    formattedResults.sort((a, b) => (b.isRecommended ? 1 : 0) - (a.isRecommended ? 1 : 0));

    return {
      ...policyDraft,
      quoteRef: primaryQuoteRef,
      policyType:
        resolveSpecificPolicyType(quoteData?.setup?.policyType) ||
        resolveSpecificPolicyType(quoteData?.policy?.policyType) ||
        resolveSpecificPolicyType(policyDraft?.policyType) ||
        quoteData?.setup?.policyType ||
        policyDraft?.policyType ||
        "Commercial Combined Package",
      paymentPlan: selectedPaymentPlan,
      paymentFrequency: currentPlan.frequency,
      paymentTerms: currentPlan.terms,
      currency: regionPreset?.currency || "MYR",
      currencySymbol: symbol || regionPreset?.currencySymbol || "RM",
      clientName: activeClient?.displayName || policyDraft?.clientName || "Valued Client",
      clientPhone: activeClient?.phone || policyDraft?.clientPhone || "",
      clientEmail: activeClient?.email || policyDraft?.clientEmail || "",
      quoteData: {
        ...quoteData,
        paymentPlan: selectedPaymentPlan,
        paymentFrequency: currentPlan.frequency,
        paymentTerms: currentPlan.terms,
        results: formattedResults.length > 0 ? formattedResults : undefined,
      },
    };
  };

  const handlePrintProposal = () => {
    const quotePayload = getQuoteProposalPayload();
    const html = generateQuoteProposalHtml(quotePayload, activeClient, agencyConfig);
    const clientName = activeClient?.displayName || activeClient?.name || policyDraft?.clientName || "";
    const printTitle = [primaryQuoteRef || "Quotation", clientName, "Quotation Proposal"].filter(Boolean).join(" - ");
    openPrintDocument(html, printTitle);
  };

  const effectiveCarriers = [...extraCarriers, ...allCarriers];
  const pluginCarriers = effectiveCarriers.filter((c) => !c.isCustom || PLUGIN_CARRIER_IDS.includes(c.id));
  const manualCarriersAll = effectiveCarriers.filter((c) => c.isCustom && !PLUGIN_CARRIER_IDS.includes(c.id));

  const availableQuotedCarrierIds = useMemo(() => {
    const combined = { ...results, ...manualResults };
    return effectiveCarriers
      .filter((c) => combined[c.id]?.monthly || combined[c.id]?.annual)
      .map((c) => c.id);
  }, [effectiveCarriers, results, manualResults]);

  // All compare checkboxes start empty by default
  const [selectedCompareIds, setSelectedCompareIds] = useState([]);

  const handleToggleCompare = (carrierId, checked) => {
    setSelectedCompareIds((prev) => {
      if (checked) {
        return prev.includes(carrierId) ? prev : [...prev, carrierId];
      } else {
        return prev.filter((id) => id !== carrierId);
      }
    });
  };

  const isAllCompareChecked = useMemo(() => {
    if (effectiveCarriers.length === 0) return false;
    return effectiveCarriers.every((c) => selectedCompareIds.includes(c.id));
  }, [effectiveCarriers, selectedCompareIds]);

  const handleToggleCompareAll = (checked) => {
    if (checked) {
      setSelectedCompareIds(effectiveCarriers.map((c) => c.id));
    } else {
      setSelectedCompareIds([]);
    }
  };

  useEffect(() => {
    pluginCarriers.forEach((carrier) => {
      if (fetchStates[carrier.id] === "done" || results[carrier.id]) return;
      setFetchStates((p) => ({ ...p, [carrier.id]: "loading" }));
      setTimeout(() => {
        setResults((p) => {
          if (p[carrier.id]) return p;
          return { ...p, [carrier.id]: mockQuote(carrier.id, quoteData, policyType, regionPreset) };
        });
        setFetchStates((p) => ({ ...p, [carrier.id]: "done" }));
      }, 400);
    });
  }, [effectiveCarriers.length, policyType]);

  const handleAddCarrier = async (entry) => {
    if (entry?.carrier) {
      setExtraCarriers((p) => [entry.carrier, ...p.filter((c) => c.id !== entry.carrier.id)]);
      if (entry.result) {
        setManualResults((p) => ({ ...p, [entry.carrier.id]: entry.result }));
      }
      if (entry.commissionOverride) {
        setCommissionPreviewById((p) => ({ ...p, [entry.carrier.id]: entry.commissionOverride }));
      }
      setSelectedId(entry.carrier.id);

      // Synchronize in policyDraft context for tab navigation resilience
      if (typeof setPolicyDraft === "function" && policyDraft) {
        setPolicyDraft({
          ...policyDraft,
          extraCarriers: [entry.carrier, ...(policyDraft?.extraCarriers || []).filter((c) => c?.id !== entry.carrier.id)],
          manualResults: { ...(policyDraft?.manualResults || {}), [entry.carrier.id]: entry.result },
          commissionPreviewById: { ...(policyDraft?.commissionPreviewById || {}), [entry.carrier.id]: entry.commissionOverride },
          quoteData: {
            ...quoteData,
            results: [
              entry.result,
              ...(quoteData?.results || []).filter((r) => r?.carrierId !== entry.carrier.id),
            ],
            setup: {
              ...(quoteData?.setup || {}),
              carriers: [
                entry.carrier,
                ...(quoteData?.setup?.carriers || []).filter((c) => c?.id !== entry.carrier.id),
              ],
            },
          },
        });
      }

      // Pure SQL persistence to SQLite quote_drafts table
      try {
        const restoredDraftId = policyDraft?.restoredDraftId;
        const qRef = primaryQuoteRef || quoteData?.quoteRef || policyDraft?.quoteRef;
        const { dbUpdateQuoteDraft, dbGetQuoteDrafts } = await import("../db/queries");
        const drafts = await dbGetQuoteDrafts();
        const target = drafts.find((d) =>
          (restoredDraftId && String(d.id) === String(restoredDraftId)) ||
          (qRef && (d.quoteRef === qRef || d.refNum === qRef))
        );
        if (target) {
          let currentData = {};
          try {
            currentData = typeof target.data === "string" ? JSON.parse(target.data || "{}") : (target.data || {});
          } catch {
            currentData = {};
          }
          const updatedExtraCarriers = [...(currentData.extraCarriers || []).filter((c) => c?.id !== entry.carrier.id), entry.carrier];
          const updatedResults = [...(currentData.results || []).filter((r) => r?.carrierId !== entry.carrier.id), entry.result];
          const updatedPayload = {
            ...currentData,
            extraCarriers: updatedExtraCarriers,
            results: updatedResults,
            manualResults: { ...(currentData.manualResults || {}), [entry.carrier.id]: entry.result },
            commissionOverrides: { ...(currentData.commissionOverrides || {}), [entry.carrier.id]: entry.commissionOverride },
          };
          await dbUpdateQuoteDraft(target.id, {
            carriers: target.carriers ? `${target.carriers}, ${entry.carrier.name}` : entry.carrier.name,
            data: JSON.stringify(updatedPayload),
            updatedAt: new Date().toISOString(),
          });
        }
      } catch (err) {
        console.warn("[QuoteResults] Note on sqlite quote draft carrier persist:", err);
      }
    } else {
      setExtraCarriers((p) => [...p, entry]);
      setModalCarrier(entry);
    }
  };
  const handleSaveManual  = (result) => { setManualResults((p) => ({ ...p, [modalCarrier.id]: result })); setModalCarrier(null); };
  const handlePreviewChange = (carrierId, patch) => {
    setCommissionPreviewById((current) => ({
      ...current,
      [carrierId]: {
        ...(current[carrierId] || {}),
        ...patch,
      },
    }));
  };

  const resolveBindPremium = (result) => {
    const annual = Number(result?.annual);
    if (Number.isFinite(annual) && annual > 0) return annual;

    const monthly = Number(result?.monthly);
    if (Number.isFinite(monthly) && monthly > 0) return monthly * 12;

    const quotePremium = Number(
      quoteData?.premium ??
      quoteData?.annualPremium ??
      quoteData?.grossPremium ??
      quoteData?.netPremium ??
      0
    );
    return Number.isFinite(quotePremium) && quotePremium > 0 ? quotePremium : 0;
  };

  const bindLocked = binding || Boolean(boundPolicy) || bindInFlightRef.current;
  const bindButtonDisabled = bindLocked || showBindTypeModal;

  // ── Step 1: intercept bind — check client policies first ────────────────
  const handleBind = () => {
    if (!selectedId) return;
    if (bindButtonDisabled) return;

    const result  = { ...results[selectedId], ...manualResults[selectedId] };
    const carrier = effectiveCarriers.find((c) => c.id === selectedId);
    const premium = resolveBindPremium(result);
    if (!premium || !carrier) {
      console.warn("handleBind: missing result or carrier", { selectedId, result, carrier });
      return;
    }

    // Always open BindPolicyModal to allow broker to confirm transaction and enter carrier policy number
    setShowBindTypeModal(true);
  };

  // Step 2 — actual save after type is chosen or skipped for new
  const executeBind = async (arg1, arg2) => {
    let txEvent = "New Business";
    let carrierPolicyNo = null;
    let carrierQuoteRef = null;
    let paymentPlan = selectedPaymentPlan || "LUMP_SUM";
    let paymentMethod = "Bank Wire / Transfer";
    let paymentStatus = "Settled";
    let paymentDate = new Date().toISOString().split("T")[0];
    let paymentReference = "";
    let installmentAmount = null;
    let effectiveDate = null;
    let expiryDate = null;

    if (arg1 && typeof arg1 === "object") {
      txEvent = arg1.txEvent || "New Business";
      carrierPolicyNo = arg1.carrierPolicyNo || null;
      carrierQuoteRef = arg1.carrierQuoteRef || null;
      paymentPlan = arg1.paymentPlan || selectedPaymentPlan || "LUMP_SUM";
      paymentMethod = arg1.paymentMethod || "Bank Wire / Transfer";
      paymentStatus = arg1.paymentStatus || "Settled";
      paymentDate = arg1.paymentDate || new Date().toISOString().split("T")[0];
      paymentReference = arg1.paymentReference || "";
      installmentAmount = arg1.installmentAmount || null;
      effectiveDate = arg1.effectiveDate || null;
      expiryDate = arg1.expiryDate || null;
    } else {
      txEvent = arg1 || "New Business";
      carrierPolicyNo = arg2 || null;
    }

    if (bindLocked || bindInFlightRef.current) return;
    bindInFlightRef.current = true;
    setShowBindTypeModal(false);
    setBinding(true);

    const result  = { ...results[selectedId], ...manualResults[selectedId] };
    const carrier = effectiveCarriers.find((c) => c.id === selectedId);
    const premium = resolveBindPremium(result);

    if (!premium || !carrier) {
      console.warn("executeBind: missing result or carrier", { selectedId, result, carrier });
      bindInFlightRef.current = false;
      setBinding(false);
      return;
    }

  const store = useAppStore.getState();
  const today = new Date();
  const defaultExpiry = new Date(
    new Date().setFullYear(today.getFullYear() + 1)
  )
    .toISOString()
    .split("T")[0];

  const boundQuoteRef = carrierQuoteRef || result.quoteRef || "Quote";
  const txNote =
    txEvent === "New Business"
      ? `Bound via Quote Comparison. Ref: ${boundQuoteRef}${paymentPlan !== "LUMP_SUM" ? ` (${paymentPlan} Installments)` : ""}`
      : txEvent === "Endorsement"
      ? `Policy updated via endorsement from quote ${boundQuoteRef}`
      : txEvent === "Requoted"
      ? `Policy requoted and updated from quote ${boundQuoteRef}`
      : txEvent === "Rebound"
      ? `Policy rebound with same carrier from quote ${boundQuoteRef}`
      : txEvent === "Renewal"
      ? `Policy renewed from quote ${boundQuoteRef}`
      : txEvent === "Cancellation"
      ? `Policy cancelled from quote ${boundQuoteRef}`
      : txEvent === "Reinstatement"
      ? `Policy reinstated from quote ${boundQuoteRef}`
      : `Policy updated via quote ${boundQuoteRef}`;

  const details = {
    driversAdded:   [],
    driversRemoved: [],
    addonsAdded:    [],
    addonsRemoved:  [],
    coverageChanges: [],
  };

  const editingIdRaw = policyDraft?.editingPolicy?.id || null;
  const matchedEditingPolicy = editingIdRaw
    ? (store.policies || []).find((p) => p && String(p.id) === String(editingIdRaw)) || policyDraft?.editingPolicy || null
    : null;
  const isEditFlow = Boolean(editingIdRaw && (policyDraft?.needsTxTypePrompt === true || matchedEditingPolicy));
  const editingId = isEditFlow ? editingIdRaw : null;
  const existing  = editingId
    ? store.policies.find((p) => String(p.id) === String(editingId))
    : null;

  const client =
    (policyDraft?.clientId &&
      store.clients.find((c) => c.id === policyDraft.clientId)) ||
    null;

  const fallbackClientId =
    store.clients.find(
      (c) =>
        (policyDraft?.clientName && c.displayName === policyDraft.clientName) ||
        (policyDraft?.clientName && c.businessName === policyDraft.clientName) ||
        (policyDraft?.clientName && c.fullName === policyDraft.clientName)
    )?.id || null;

  const policyNumber =
    existing?.policyNumber ||
    policyDraft?.editingPolicy?.policyNumber ||
    "";

  const quotePolicy   = quoteData.policy   || {};
  const quoteBusiness = quoteData.business || {};

  const finalPolicyType =
    resolveSpecificPolicyType(quoteData?.setup?.policyType) ||
    resolveSpecificPolicyType(quotePolicy.policyType) ||
    resolveSpecificPolicyType(policyDraft?.policyType) ||
    resolveSpecificPolicyType(existing?.policyType) ||
    quoteData?.setup?.policyType ||
    quotePolicy.policyType ||
    policyDraft?.policyType ||
    existing?.policyType ||
    "auto";

  const finalEffective =
    effectiveDate ||
    quotePolicy.effectiveDate ||
    quoteBusiness.effectiveDate ||
    existing?.effectiveDate ||
    new Date().toISOString().split("T")[0];

  const finalExpiry =
    expiryDate ||
    quotePolicy.expiryDate ||
    quoteBusiness.expiryDate ||
    existing?.expiryDate ||
    defaultExpiry;

  const commissionPreview = resolveQuoteCommissionPreview({
    commissionRules,
    carrier,
    policyType: finalPolicyType,
    result,
    preview: commissionPreviewById[selectedId] || {},
    regionPreset,
    settings,
  });
  const expectedReceiveDate = new Date(
    today.getTime() + Number(commissionRules?.expectedReceiveDays ?? 30) * 24 * 60 * 60 * 1000
  ).toISOString().split("T")[0];

    const resolvedCarrierPolicyNo = (carrierPolicyNo && carrierPolicyNo.trim()) || carrier?.carrierPolicyNo || result?.carrierPolicyNo || existing?.carrierPolicyNo || policyDraft?.carrierPolicyNo || null;

  const isMotorPolicy = (/motor|auto|vehicle|car|bike|truck/i).test(finalPolicyType);

  const effectiveOwnDamageExcess =
    quoteData.coverage?.ownDamageExcess ||
    quoteData.coverage?.collision ||
    quoteData.coverage?.collisionDeductible ||
    (typeof quoteData.coverage?.deductible === "number" ? quoteData.coverage?.deductible : null) ||
    null;

  const effectiveDeductible =
    commissionPreviewById[selectedId]?.overrideDeductible ||
    result?.overrideDeductible ||
    effectiveOwnDamageExcess ||
    result?.deductible ||
    carrier?.deductible ||
    quoteData.coverage?.deductible ||
    null;

  const effectiveUnderwritingTerms =
    result?.notes ||
    carrier?.notes ||
    result?.highlights?.[0] ||
    null;

  const effectivePlanName =
    result?.planName ||
    carrier?.planName ||
    quoteData?.planName ||
    "Comprehensive Underwriter Cover";

  const snapshotQuoteData = {
    ...quoteData,
    policyType: finalPolicyType,
    setup: {
      ...(quoteData.setup || {}),
      policyType: finalPolicyType,
    },
    carrierPolicyNo: resolvedCarrierPolicyNo,
    deductible: effectiveDeductible,
    underwritingTerms: effectiveUnderwritingTerms,
    planName: effectivePlanName,
    carrierQuoteRef: boundQuoteRef || carrier?.quoteRef || result?.quoteRef || null,
    validUntil: result?.validUntil || carrier?.validUntil || null,
    propertyType: quoteData.policy?.propertyType ?? quoteData.propertyType ?? null,
    roofType: quoteData.policy?.roofType ?? quoteData.roofType ?? null,
    isStrata: quoteData.policy?.isStrata ?? quoteData.isStrata ?? false,
    riskAddress: quoteData.policy?.riskAddress ?? quoteData.riskAddress ?? "",
    riskCity: quoteData.policy?.riskCity ?? quoteData.riskCity ?? "",
    riskState: quoteData.policy?.riskState ?? quoteData.riskState ?? "",
    riskPostal: quoteData.policy?.riskPostal ?? quoteData.policy?.postalCode ?? quoteData.riskPostal ?? quoteData.postalCode ?? "",
    riskCountry: quoteData.policy?.riskCountry ?? quoteData.policy?.country ?? quoteData.riskCountry ?? quoteData.country ?? "",
    coverNoteNo: quoteData.policy?.coverNoteNo ?? quoteData.coverNoteNo ?? "",
    stampDuty: quoteData.policy?.stampDuty ?? quoteData.stampDuty ?? 0,
    // Commercial fields
    industry: isMotorPolicy ? "" : (quoteData.business?.industry ?? ""),
    annualRevenue: isMotorPolicy ? "" : (quoteData.business?.annualRevenue ?? ""),
    employeeCount: isMotorPolicy ? "" : (quoteData.business?.employeeCount ?? ""),
    businessDescription: isMotorPolicy ? "" : (quoteData.business?.operations ?? ""),
    policy: {
      ...(quoteData.policy || {}),
      policyType: finalPolicyType,
      propertyType: isMotorPolicy ? null : (quoteData.policy?.propertyType ?? null),
      roofType: isMotorPolicy ? null : (quoteData.policy?.roofType ?? null),
      isStrata: isMotorPolicy ? false : (quoteData.policy?.isStrata ?? false),
      riskAddress: quoteData.policy?.riskAddress ?? "",
      riskCity: quoteData.policy?.riskCity ?? "",
      riskState: quoteData.policy?.riskState ?? "",
      riskPostal: quoteData.policy?.riskPostal ?? quoteData.policy?.postalCode ?? "",
      postalCode: quoteData.policy?.postalCode ?? quoteData.policy?.riskPostal ?? "",
      riskCountry: quoteData.policy?.riskCountry ?? quoteData.policy?.country ?? "",
      coverNoteNo: quoteData.policy?.coverNoteNo ?? "",
      stampDuty: quoteData.policy?.stampDuty ?? 0,
    },
    assets: isMotorPolicy ? {
      vehicles: quoteData.drivers?.vehicles || quoteData.vehicles || [],
    } : {
      ...(quoteData.assets || {}),
      buildings: quoteData.assets?.buildings ?? [],
      fleetVehicles: quoteData.assets?.vehicles?.count ?? "",
      fleetValue: quoteData.assets?.vehicles?.totalValue ?? "",
      equipmentValue: quoteData.assets?.equipment?.value ?? "",
      equipmentDetails: quoteData.assets?.equipment?.description ?? "",
      stockValue: quoteData.assets?.stock?.value ?? "",
      stockDescription: quoteData.assets?.stock?.description ?? "",
    },
    liability: isMotorPolicy ? {} : {
      ...(quoteData.liability || {}),
      glLimit: quoteData.liability?.glLimit ?? "",
      umbrellaLimit: quoteData.liability?.umbrellaLimit ?? "",
      hasUmbrella: quoteData.liability?.hasUmbrella ?? false,
      workersComp: quoteData.liability?.hasWc ?? false,
      wcClass: quoteData.liability?.wcClass ?? "",
      wcPayroll: quoteData.liability?.wcPayroll ?? "",
      employersLiability: quoteData.liability?.employersLiability ?? false,
      priorClaims: quoteData.liability?.claimsHistory ?? "None in 5 years",
      claimsDetails: quoteData.liability?.claimsDetails ?? "",
    },
    coverage: {
      ...(quoteData.coverage || {}),
      ...(isMotorPolicy ? {
        ownDamageExcess: effectiveOwnDamageExcess || quoteData.coverage?.ownDamageExcess || effectiveDeductible,
        collision: effectiveOwnDamageExcess || quoteData.coverage?.collision || effectiveDeductible,
        collisionDeductible: effectiveOwnDamageExcess || quoteData.coverage?.collisionDeductible || effectiveDeductible,
      } : {
        propertyDamage: quoteData.coverage?.propertyDamage ?? false,
        businessIncome: quoteData.coverage?.businessIncome ?? false,
        cyberLiability: quoteData.coverage?.cyberLiability ?? false,
        professionalLiability: quoteData.coverage?.professionalLiab ?? false,
        productLiability: quoteData.coverage?.productLiability ?? false,
        fidelityGuarantee: quoteData.coverage?.fidelityGuarantee ?? false,
        equipmentBreakdown: quoteData.coverage?.equipmentBD ?? false,
        inlandMarine: quoteData.coverage?.inlandMarine ?? false,
        moneyInsurance: quoteData.coverage?.moneyInsurance ?? false,
        goodsInTransit: quoteData.coverage?.goodsInTransit ?? false,
        directorsOfficers: quoteData.coverage?.directorsOfficers ?? false,
        perils: quoteData.coverage?.perils ?? null,
        burglary: quoteData.coverage?.burglary ?? null,
        earthquake: quoteData.coverage?.earthquake ?? null,
        flood: quoteData.coverage?.flood ?? null,
        lossOfRent: quoteData.coverage?.lossOfRent ?? null,
        altAccommodation: quoteData.coverage?.altAccommodation ?? null,
        plateGlass: quoteData.coverage?.plateGlass ?? false,
        publicLiability: quoteData.coverage?.publicLiability ?? null,
        accidentalDamage: quoteData.coverage?.accidentalDamage ?? false,
      }),
      deductible: effectiveDeductible,
    },
  };

  const isExpired = finalExpiry && new Date(finalExpiry) < new Date();
  const snapshotId = editingId || `POL-${Date.now()}`;
  const snapshotClientId =
    existing?.clientId ||
    policyDraft?.clientId ||
    (policyDraft?.quoteData && (policyDraft.quoteData.clientId || policyDraft.quoteData.client_id)) ||
    client?.id ||
    fallbackClientId ||
    null;

  const snapshot = {
    id: snapshotId,
    clientId: snapshotClientId,
    clientName:
      existing?.clientName ||
      policyDraft?.clientName ||
      (policyDraft?.quoteData && (policyDraft.quoteData.clientName || policyDraft.quoteData.client_name || policyDraft.quoteData.client || policyDraft.quoteData.clientName)) ||
      client?.displayName ||
      client?.businessName ||
      client?.fullName ||
      "Unknown",

    carrier: carrier.name,
    insurer: carrier.name,
    insurerName: carrier.name,
    policyNumber,
    policyNo: policyNumber,
    carrierPolicyNo: resolvedCarrierPolicyNo,
    coverNoteNo:
      snapshotQuoteData.policy?.coverNoteNo ||
      snapshotQuoteData.coverNoteNo ||
      snapshotQuoteData.setup?.coverNoteNo ||
      existing?.coverNoteNo ||
      null,
    endorsementNo:
      snapshotQuoteData.policy?.endorsementNo ||
      snapshotQuoteData.endorsementNo ||
      existing?.endorsementNo ||
      null,
    policyHandler:
      existing?.policyHandler ||
      policyDraft?.policyHandler ||
      snapshotQuoteData.policyHandler ||
      snapshotQuoteData.policy?.policyHandler ||
      snapshotQuoteData.setup?.policyHandler ||
      settings?.brokerName ||
      settings?.generalSettings?.brokerName ||
      settings?.profile?.name ||
      settings?.agencyName ||
      "Licensed Broker",
    quoteRef: boundQuoteRef,
    planName: effectivePlanName,
    planType: snapshotQuoteData.planType ?? snapshotQuoteData.policy?.planType ?? existing?.planType ?? paymentPlan,
    paymentPlan: paymentPlan,
    paymentFrequency:
      paymentPlan === "LUMP_SUM"
        ? "Annual"
        : paymentPlan === "QUARTERLY"
        ? "Quarterly"
        : paymentPlan === "SEMI_ANNUAL"
        ? "Semi-Annual"
        : "Monthly",
    paymentMethod: paymentMethod || "Bank Wire / Transfer",
    paymentStatus: paymentStatus || "Settled",
    paymentDate: paymentDate || new Date().toISOString().split("T")[0],
    paymentReference: paymentReference || "",
    inceptionAmount: paymentPlan !== "LUMP_SUM" && installmentAmount ? installmentAmount : undefined,
    paymentTerms:
      paymentPlan === "LUMP_SUM"
        ? "Full Upfront (Annual)"
        : paymentPlan === "QUARTERLY"
        ? "Quarterly Financing (4-Pay)"
        : paymentPlan === "SEMI_ANNUAL"
        ? "Semi-Annual Split (2-Pay)"
        : paymentPlan === "MONTHLY_10"
        ? "Monthly Financing (10-Pay)"
        : "Monthly Financing (12-Pay)",

    policyType:    finalPolicyType,
    effectiveDate: finalEffective,
    expiryDate:    finalExpiry,
    status:        isExpired ? "Expired" : "Active",

    premium,
    annualPremium: premium,
    grossPremium: carrier.grossPremium || commissionPreview.grossPremium || carrier.annual || premium,
    taxAmount: carrier.taxAmount ?? commissionPreview.taxAmount ?? (premium * (commissionPreview.taxRate || 0.08)),
    stampDuty: carrier.stampDuty ?? commissionPreview.stampDuty ?? 10,
    totalPayable: carrier.totalPayable ?? commissionPreview.totalPayable ?? (premium + (carrier.taxAmount ?? (premium * 0.08)) + 10),

    // commission preview for bind-time commission row creation
    commissionRate: commissionPreview.effectiveRatePct,
    commissionAmount: commissionPreview.commissionAmount,
    commissionReceived:   existing?.commissionReceived ?? false,
    commissionReceivedOn: existing?.commissionReceivedOn ?? null,

    deductible: effectiveDeductible,
    notes: existing?.notes || policyDraft?.notes || (effectiveUnderwritingTerms ? `${txNote} | Terms: ${effectiveUnderwritingTerms}` : txNote),

    quoteData: snapshotQuoteData,
    data: snapshotQuoteData,
    setup:      snapshotQuoteData.setup      ?? existing?.setup      ?? null,
    policyData: snapshotQuoteData.policy     ?? existing?.policyData ?? null,
    business:   snapshotQuoteData.business   ?? existing?.business   ?? null,
    assets:     snapshotQuoteData.assets     ?? existing?.assets     ?? null,
    liability:  snapshotQuoteData.liability  ?? existing?.liability  ?? null,
    drivers:    snapshotQuoteData.drivers    ?? existing?.drivers    ?? null,
    vehicles:   snapshotQuoteData.drivers?.vehicles ?? snapshotQuoteData.vehicles ?? existing?.vehicles ?? null,
    incidents:  snapshotQuoteData.incidents  ?? existing?.incidents  ?? null,
    coverage:   snapshotQuoteData.coverage   ?? existing?.coverage   ?? null,
    ncdPercent: snapshotQuoteData.policy?.ncdPercent ?? snapshotQuoteData.policy?.ncd ?? existing?.ncdPercent ?? 0,
    ncdAmount: snapshotQuoteData.policy?.ncdAmount ?? existing?.ncdAmount ?? 0,
    netPremium: carrier.netPremium || carrier.annual || premium,
    totalDue: carrier.totalPayable ?? commissionPreview.totalPayable ?? (premium + (carrier.taxAmount ?? (premium * 0.08)) + 10),
    workshopType: snapshotQuoteData.coverage?.workshopType ?? snapshotQuoteData.policy?.workshopType ?? existing?.workshopType ?? null,
    geoLimit: snapshotQuoteData.coverage?.geoLimit ?? snapshotQuoteData.policy?.geoLimit ?? existing?.geoLimit ?? null,
    occupiedAs: snapshotQuoteData.policy?.occupiedAs ?? existing?.occupiedAs ?? null,
    interestInsured: snapshotQuoteData.policy?.interestInsured ?? existing?.interestInsured ?? null,
    territorialLimit: snapshotQuoteData.policy?.territorialLimit ?? existing?.territorialLimit ?? null,
    motorAdditionalNote: snapshotQuoteData.policy?.motorAdditionalNote ?? existing?.motorAdditionalNote ?? null,
    members: snapshotQuoteData.members ?? existing?.members ?? null,
    annualLimit: snapshotQuoteData.annualLimit ?? existing?.annualLimit ?? 0,
    deathBenefit: snapshotQuoteData.deathBenefit ?? existing?.deathBenefit ?? 0,
    tripType: snapshotQuoteData.tripType ?? existing?.tripType ?? null,
    destination: snapshotQuoteData.destination ?? existing?.destination ?? null,
    departureDate: snapshotQuoteData.departureDate ?? existing?.departureDate ?? null,
    returnDate: snapshotQuoteData.returnDate ?? existing?.returnDate ?? null,
    policyTerm: snapshotQuoteData.policyTerm ?? existing?.policyTerm ?? null,
    sumAssured: snapshotQuoteData.sumAssured ?? existing?.sumAssured ?? 0,
    propertyType: snapshotQuoteData.propertyType ?? snapshotQuoteData.policy?.propertyType ?? existing?.propertyType ?? null,
    roofType: snapshotQuoteData.roofType ?? snapshotQuoteData.policy?.roofType ?? existing?.roofType ?? null,
    floors: snapshotQuoteData.policy?.floors ?? existing?.floors ?? null,
    yearBuilt: snapshotQuoteData.policy?.yearBuilt ?? existing?.yearBuilt ?? null,
    riskAddress: snapshotQuoteData.riskAddress || snapshotQuoteData.policy?.riskAddress || snapshotQuoteData.business?.riskAddress || existing?.riskAddress || null,
    dwellingCoverage: snapshotQuoteData.coverage ?? existing?.dwellingCoverage ?? null,
    businessName: snapshotQuoteData.business?.businessName || snapshotQuoteData.business?.name || snapshotQuoteData.business?.companyName || existing?.businessName || null,
    industryType: snapshotQuoteData.business?.industry || snapshotQuoteData.business?.industryType || existing?.industryType || null,
    annualRevenue: snapshotQuoteData.business?.annualRevenue || existing?.annualRevenue || 0,
    employeeCount: snapshotQuoteData.business?.employeeCount || existing?.employeeCount || 0,
    buildings: snapshotQuoteData.assets?.buildings || existing?.buildings || null,
    riskLocation: snapshotQuoteData.business?.riskLocation || existing?.riskLocation || null,

    source: "quote",

    _commissionDraft: {
      clientId: snapshotClientId,
      policyId: snapshotId,
      carrier: carrier.name,
      insurer: carrier.name,
      policyType: finalPolicyType,
      lineType: commissionPreview.lineKey,
      grossPremium: commissionPreview.grossPremium,
      taxLabel: commissionPreview.taxLabel,
      taxRate: commissionPreview.taxRate,
      taxAmount: commissionPreview.taxAmount,
      totalPayable: commissionPreview.totalPayable,
      commissionRate: commissionPreview.effectiveRatePct,
      commissionAmount: commissionPreview.commissionAmount,
      overrideNote: commissionPreview.overrideNote || "",
      status: "pending",
      expectedReceiveDate,
      createdAt: today.toISOString(),
      bindDate: today.toISOString(),
      bindEvent: txEvent,
      quoteRef: result.quoteRef || null,
      previewSource: commissionPreview.overrideApplied ? "manual override" : commissionPreview.baseRatePct !== commissionPreview.effectiveRatePct ? "insurer override" : "line default",
    },

    _event:   txEvent,
    _note:    txNote,
    _details: details,
  };

  const commissionDraft = snapshot._commissionDraft;
  if (!snapshot.clientId || !commissionDraft?.clientId || !commissionDraft?.policyId) {
    console.error("[QuoteResults] invalid bind payload", {
      txEvent,
      selectedId,
      editingId,
      snapshot,
      commissionDraft,
    });
    showToast("Bind payload is invalid. Please reopen the quote and try again.", "error");
    setBinding(false);
    return;
  }

  if (!snapshot.clientId && !snapshot.clientName) {
    console.error("executeBind: missing clientId and clientName, aborting bind", { snapshot, policyDraft });
    showToast("Client is missing for this policy. Please open the client and start a new quote again.", "error");
    setBinding(false);
    return;
  }

  // If clientId is missing but clientName exists, attempt to find matching client
  if (!snapshot.clientId && snapshot.clientName) {
    const matchedClient = store.clients?.find((c) =>
      c.displayName === snapshot.clientName ||
      c.businessName === snapshot.clientName ||
      c.fullName === snapshot.clientName
    );
    if (matchedClient?.id) {
      snapshot.clientId = matchedClient.id;
    } else {
      console.warn("executeBind: client name provided but no matching client found", { clientName: snapshot.clientName });
      showToast("Could not resolve a client for this policy. Please select or create the client before binding.", "error");
      setBinding(false);
      return;
    }
  }

  try {
    if (editingId && typeof updatePolicy === "function") {
      await updatePolicy(editingId, {
        ...snapshot,
        _event: txEvent || snapshot._event || "Endorsement",
        _note: txNote || snapshot._note || "Policy updated",
      });
    } else if (typeof addPolicy === "function") {
      const insertedPolicy = await addPolicy({
        ...snapshot,
        _event: txEvent || snapshot._event || "New Business",
        _note: txNote || snapshot._note || "Policy created",
      });
      if (insertedPolicy?.policyNumber) {
        snapshot.policyNumber = insertedPolicy.policyNumber;
        snapshot.policyNo = insertedPolicy.policyNo || insertedPolicy.policyNumber;
      }
    } else {
      const insertedPolicy = await store.addPolicy?.({
        ...snapshot,
        _event: txEvent || snapshot._event || "New Business",
        _note: txNote || snapshot._note || "Policy created",
      });
      if (insertedPolicy?.policyNumber) {
        snapshot.policyNumber = insertedPolicy.policyNumber;
        snapshot.policyNo = insertedPolicy.policyNo || insertedPolicy.policyNumber;
      }
    }

    // Sync Installment Schedule in pure SQLite & Zustand if financing plan selected
    if (paymentPlan && paymentPlan !== "LUMP_SUM") {
      try {
        const { dbGetInstallmentsByPolicyId, dbGenerateInstallments } = await import("../db/queries");
        let instList = await dbGetInstallmentsByPolicyId(snapshot.id);
        if (!Array.isArray(instList) || instList.length === 0) {
          instList = await dbGenerateInstallments({
            policyId: snapshot.id,
            policyNumber: snapshot.policyNumber || snapshot.policyNo,
            clientId: snapshot.clientId,
            planType: paymentPlan,
            totalAmount: Number(snapshot.totalPayable) || Number(snapshot.grossPremium) || Number(premium),
            startDate: finalEffective,
            commissionRate: Number(snapshot.commissionRate) || 0,
            taxRate: Number(commissionPreview.taxRate) || 0,
            initialPaymentStatus: paymentStatus === "Settled" ? "Paid" : "Pending",
            initialPaidDate: paymentDate || finalEffective,
          });
        }
        if (Array.isArray(instList) && instList.length > 0) {
          useAppStore.setState((s) => ({
            installments: [
              ...(s.installments || []).filter((i) => i.policyId !== snapshot.id),
              ...instList,
            ],
          }));
        }
      } catch (instErr) {
        console.warn("[QuoteResults] Failed to sync policy installments:", instErr);
      }
    }

    try {
      const { dbGetPolicies, dbGetTransactions, dbGetCommissions, dbGetJournalEntries } = await import("../db/queries");
      const [allPols, allTxns, allComms, allJournals] = await Promise.all([
        dbGetPolicies(),
        dbGetTransactions(),
        dbGetCommissions(),
        dbGetJournalEntries ? dbGetJournalEntries(200) : [],
      ]);
      useAppStore.setState({
        policies: Array.isArray(allPols) && allPols.length > 0 ? allPols : useAppStore.getState().policies,
        transactions: Array.isArray(allTxns) && allTxns.length > 0 ? allTxns : useAppStore.getState().transactions,
        commissions: Array.isArray(allComms) && allComms.length > 0 ? allComms : useAppStore.getState().commissions,
        ...(Array.isArray(allJournals) && allJournals.length > 0 ? { journalEntries: allJournals } : {}),
      });
    } catch (sliceErr) {
      console.warn("[QuoteResults] post-bind slice refresh warning:", sliceErr);
    }

    try {
      const restoredDraftId = policyDraft?.restoredDraftId;
      const quoteRef = snapshot.quoteRef || snapshot.refNum || quoteData?.quoteRef || quoteData?.setup?.refNum;
      const { dbUpdateQuoteDraft } = await import("../db/queries");
      const drafts = useAppStore.getState().quoteDrafts || [];
      const boundGrossPremium = carrier.grossPremium || carrier.annual || premium || 0;
      for (const d of drafts) {
        if ((restoredDraftId && String(d.id) === String(restoredDraftId)) || (quoteRef && (d.quoteRef === quoteRef || d.refNum === quoteRef))) {
          await dbUpdateQuoteDraft(d.id, {
            status: "Bound",
            boundPolicyId: snapshot.id,
            winningCarrier: carrier.name,
            carriers: carrier.name,
            grossPremium: boundGrossPremium || d.grossPremium,
          }).catch((err) => console.warn("[QuoteResults] dbUpdateQuoteDraft error:", err));
        }
      }
      useAppStore.setState((s) => ({
        quoteDrafts: (s.quoteDrafts || []).map((d) =>
          ((restoredDraftId && String(d.id) === String(restoredDraftId)) || (quoteRef && (d.quoteRef === quoteRef || d.refNum === quoteRef)))
            ? {
                ...d,
                status: "Bound",
                boundPolicyId: snapshot.id,
                winningCarrier: carrier.name,
                insurer: carrier.name,
                carriers: carrier.name,
                grossPremium: boundGrossPremium || d.grossPremium,
              }
            : d
        )
      }));
      if (policyDraft?.leadId) {
        try {
          const updateLead = useAppStore.getState().updateLead;
          if (typeof updateLead === "function") {
            await updateLead(policyDraft.leadId, {
              status: "Won",
              convertedPolicyId: snapshot.id,
            });
          }
        } catch (leadSyncErr) {
          console.warn("[QuoteResults] lead sync error:", leadSyncErr);
        }
      }
    } catch (bindDraftErr) {
      console.warn("[QuoteResults] bind draft sync warning:", bindDraftErr);
    }

    if (typeof setPolicyDraft === "function" && policyDraft) {
      setPolicyDraft({ ...policyDraft, needsTxTypePrompt: false, editingPolicy: null });
    }

    setBoundPolicy({
      carrier: carrier.name,
      monthly: result.monthly,
      ref:     snapshot.policyNumber,
      isNew:   !editingId,
    });
  } catch (e) {
    console.error("[QuoteResults] bind failed", {
      txEvent,
      editingId,
      selectedId,
      snapshot,
      error: e,
    });
    const message = e?.message || "Unknown error";
    showToast(message.startsWith("Bind failed:") ? message : `Bind failed: ${message}`, "error");
  } finally {
    bindInFlightRef.current = false;
    setBinding(false);
  }
};

  const [carrierSearch, setCarrierSearch] = useState("");
  const [activeFilterPill, setActiveFilterPill] = useState("all"); // "all" | "lowest" | "top_rated" | "plugin" | "manual"
  const [sortBy, setSortBy] = useState("price_asc"); // "price_asc" | "price_desc" | "commission_desc" | "rating_desc" | "name_asc"
  const [isSortOpen, setIsSortOpen] = useState(false);
  const [allExpanded, setAllExpanded] = useState(false);
  const sortRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(event) {
      if (sortRef.current && !sortRef.current.contains(event.target)) {
        setIsSortOpen(false);
      }
    }
    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setIsSortOpen(false);
      }
    }
    if (isSortOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isSortOpen]);

  const allResults     = { ...results, ...manualResults };
  const selectedResult = allResults[selectedId];
  const hasSelection   = Boolean(selectedId && selectedResult);
  const totalFetched   = Object.values(fetchStates).filter((s) => s === "done").length;
  const allLoaded      = pluginCarriers.length === 0 || totalFetched === pluginCarriers.length;

  const lowestPriceId = useMemo(() => {
    let minId = null;
    let minAnnual = Infinity;
    Object.entries(allResults).forEach(([id, res]) => {
      const ann = Number(res?.annual || (res?.monthly ? res.monthly * 12 : Infinity));
      if (ann < minAnnual) {
        minAnnual = ann;
        minId = id;
      }
    });
    return minId;
  }, [allResults]);

  const priceStats = useMemo(() => {
    const prices = Object.values(allResults)
      .map((r) => Number(r?.annual || (r?.monthly ? r.monthly * 12 : 0)))
      .filter((p) => p > 0);
    if (!prices.length) return { min: 0, max: 0, avg: 0 };
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    const avg = prices.reduce((a, b) => a + b, 0) / prices.length;
    return { min, max, avg };
  }, [allResults]);

  const getCarrierMetrics = useCallback((carrier) => {
    const result = allResults[carrier.id];
    const annual = Number(result?.annual || (result?.monthly ? result.monthly * 12 : 0));
    const rating = Number(result?.rating || resolveCarrierRating(carrier.id));
    const commSummary = resolveQuoteCommissionPreview({
      commissionRules,
      carrier,
      policyType,
      result,
      preview: commissionPreviewById[carrier.id] || {},
      transactionType: "New Business",
      existingPolicy: null,
      regionPreset,
      settings,
    });
    return {
      annual,
      rating,
      commissionAmount: commSummary.commissionAmount || 0,
      name: carrier.name,
      isPlugin: !carrier.isCustom || PLUGIN_CARRIER_IDS.includes(carrier.id),
      hasResult: Boolean(result),
    };
  }, [allResults, commissionRules, policyType, commissionPreviewById, regionPreset, settings]);

  const filterAndSortCarriers = useCallback((carriersList) => {
    return carriersList
      .filter((carrier) => {
        // Search filter
        if (carrierSearch.trim()) {
          const q = carrierSearch.toLowerCase().trim();
          if (!carrier.name.toLowerCase().includes(q)) return false;
        }
        // Source segmented filter
        const m = getCarrierMetrics(carrier);
        if (activeFilterPill === "plugin") {
          return m.isPlugin;
        }
        if (activeFilterPill === "manual") {
          return !m.isPlugin;
        }
        return true;
      })
      .sort((a, b) => {
        const ma = getCarrierMetrics(a);
        const mb = getCarrierMetrics(b);
        if (sortBy === "price_asc") {
          return (ma.annual || Infinity) - (mb.annual || Infinity);
        }
        if (sortBy === "price_desc") {
          return (mb.annual || 0) - (ma.annual || 0);
        }
        if (sortBy === "commission_desc") {
          return mb.commissionAmount - ma.commissionAmount;
        }
        if (sortBy === "rating_desc") {
          return mb.rating - ma.rating;
        }
        if (sortBy === "name_asc") {
          return ma.name.localeCompare(mb.name);
        }
        return 0;
      });
  }, [carrierSearch, activeFilterPill, sortBy, getCarrierMetrics]);

  const displayedPluginCarriers = useMemo(() => filterAndSortCarriers(pluginCarriers), [filterAndSortCarriers, pluginCarriers]);
  const displayedManualCarriers = useMemo(() => filterAndSortCarriers(manualCarriersAll), [filterAndSortCarriers, manualCarriersAll]);
  const totalFilteredCount = displayedPluginCarriers.length + displayedManualCarriers.length;

  return (
    <div className="flex h-full flex-col bg-background overflow-hidden">

      {/* Header */}
      <div className="shrink-0 border-b border-border bg-card px-6 py-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button type="button" onClick={onBack}
            className="flex h-9 w-9 items-center justify-center rounded-sm border border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
            title={
              policyDraft?.sourcePage === "AutoQuote"
                ? (String(policyDraft?.policyType || "").toLowerCase().includes("dwelling") || String(policyDraft?.policyType || "").toLowerCase().includes("householder") ? "Back to Dwelling Quote" : "Back to Motor Quote")
                : policyDraft?.sourcePage === "CommercialLines"
                ? "Back to Commercial Lines Quote"
                : "Back to Quote Form"
            }
          >
            <ArrowLeft size={16} />
          </button>
          <div>
            <h1 className="text-base font-bold text-foreground">Quote Results</h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              {effectiveCarriers.length} carrier{effectiveCarriers.length !== 1 ? "s" : ""}
              {pluginCarriers.length > 0 ? ` · ${pluginCarriers.length} comparative quotes` : ""}
              {manualCarriersAll.length > 0 ? ` · ${manualCarriersAll.length} direct underwriter submissions` : ""}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {availableQuotedCarrierIds.length >= 2 && (
            <button
              type="button"
              onClick={() => {
                if (selectedCompareIds.length >= 2) {
                  setShowCompare(true);
                }
              }}
              disabled={selectedCompareIds.length < 2}
              className={`inline-flex items-center gap-1.5 h-9 px-4 rounded-lg text-sm font-semibold transition-all border-none ${
                selectedCompareIds.length >= 2
                  ? "bg-primary text-primary-foreground hover:opacity-90 cursor-pointer shadow-xs"
                  : "bg-muted text-muted-foreground opacity-60 cursor-not-allowed"
              }`}
              title={
                selectedCompareIds.length >= 2
                  ? `Compare ${selectedCompareIds.length} selected carrier quotes`
                  : "Select at least 2 carriers using checkboxes to compare side by side"
              }
            >
              <ArrowsDownUp size={14} weight="bold" /> Compare ({selectedCompareIds.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowShareModal(true)}
            className={BTN_GHOST}
            title="Share quotation with client via WhatsApp or preview"
          >
            <ShareNetwork size={14} /> Share Quote
          </button>
          <button
            type="button"
            onClick={handlePrintProposal}
            className={BTN_GHOST}
            title="Print Proposal / Save as PDF"
          >
            <Printer size={14} /> Print Proposal
          </button>
          <button type="button" onClick={() => setShowAddCarrier(true)} className={BTN_GHOST}>
            <Plus size={14} /> Add Carrier
          </button>
          {hasSelection && (
            <button type="button" onClick={handleBind} disabled={bindButtonDisabled}
              className="inline-flex items-center gap-2 h-9 px-5 rounded-sm text-sm font-medium border border-primary bg-primary text-primary-foreground shadow-sm hover:opacity-90 cursor-pointer disabled:cursor-not-allowed disabled:opacity-60">
              <CheckCircle size={15} weight="fill" /> {boundPolicy ? "Bound / Policy Created" : binding ? "Binding…" : `Bind with ${effectiveCarriers.find((c) => c.id === selectedId)?.name}`} <ArrowRight size={13} />
            </button>
          )}
        </div>
      </div>

      {/* ── Enterprise Carrier Filters & Sort Bar ── */}
      {effectiveCarriers.length > 0 && (
        <div className="shrink-0 border-b border-border bg-card/60 px-6 py-2.5 flex items-center justify-between gap-3 flex-wrap">
          {/* Left: Search Bar & Filter Pills */}
          <div className="flex items-center gap-2.5 flex-wrap flex-1 min-w-[300px]">
            {/* Search Input */}
            <div className="relative w-56 max-w-full">
              <MagnifyingGlass size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
              <input
                type="text"
                value={carrierSearch}
                onChange={(e) => setCarrierSearch(e.target.value)}
                placeholder="Filter carriers by name..."
                className="h-8 w-full rounded-lg border border-border bg-background pl-8 pr-7 text-xs text-foreground placeholder:text-muted-foreground outline-none focus:border-primary transition-colors"
              />
              {carrierSearch && (
                <button
                  type="button"
                  onClick={() => setCarrierSearch("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer p-0.5"
                >
                  <X size={12} />
                </button>
              )}
            </div>

            {/* Source Segmented Control */}
            <div className="inline-flex p-0.5 rounded-lg bg-muted/60 border border-border/80 shrink-0">
              <button
                type="button"
                onClick={() => setActiveFilterPill("all")}
                className={`h-7 px-3 rounded-md text-xs font-semibold transition-all cursor-pointer border-none ${
                  activeFilterPill === "all"
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground bg-transparent"
                }`}
              >
                All Quotes ({effectiveCarriers.length})
              </button>

              {pluginCarriers.length > 0 && manualCarriersAll.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => setActiveFilterPill("manual")}
                    className={`h-7 px-3 rounded-md text-xs font-semibold transition-all cursor-pointer border-none ${
                      activeFilterPill === "manual"
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground bg-transparent"
                    }`}
                  >
                    Direct Submissions ({manualCarriersAll.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveFilterPill("plugin")}
                    className={`h-7 px-3 rounded-md text-xs font-semibold transition-all cursor-pointer border-none ${
                      activeFilterPill === "plugin"
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground bg-transparent"
                    }`}
                  >
                    Market Rates ({pluginCarriers.length})
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Right: Payment Schedule / Billing Dropdown, Sort Popover & Expand All Toggle */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Custom Solid Opaque Payment Schedule Dropdown */}
            <div className="relative" ref={planDropdownRef}>
              <button
                type="button"
                onClick={() => setIsPlanDropdownOpen(!isPlanDropdownOpen)}
                className="flex items-center gap-1.5 h-8 px-3 rounded-lg border border-border bg-background hover:bg-muted text-xs font-semibold text-foreground transition-colors cursor-pointer shadow-xs"
              >
                <CreditCard size={14} className="text-primary" />
                <span className="text-muted-foreground font-normal">Billing:</span>
                <span>{PAYMENT_PLANS.find((p) => p.id === selectedPaymentPlan)?.shortLabel || "Billing Mode"}</span>
                <CaretDown size={11} weight="bold" className={`transition-transform ${isPlanDropdownOpen ? "rotate-180" : ""}`} />
              </button>

              {isPlanDropdownOpen && (
                <div className="absolute right-0 top-full mt-1.5 w-64 bg-card border border-border rounded-xl shadow-2xl z-[100] py-1 px-1 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                  <div className="px-3 py-1.5 text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground border-b border-border/60">
                    Payment & Financing Schedule
                  </div>
                  {PAYMENT_PLANS.map((plan) => (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => handlePaymentPlanChange(plan.id)}
                      className={`w-full flex items-center justify-between px-3 py-2 text-xs rounded-lg transition-colors cursor-pointer text-left border-none ${
                        selectedPaymentPlan === plan.id
                          ? "bg-primary/15 text-primary font-bold"
                          : "text-foreground hover:bg-muted/70"
                      }`}
                    >
                      <div className="flex flex-col">
                        <span>{plan.label}</span>
                        <span className="text-[10px] text-muted-foreground font-normal">{plan.frequency}</span>
                      </div>
                      {selectedPaymentPlan === plan.id && <Check size={13} weight="bold" className="text-primary" />}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Custom Solid Opaque Sort Dropdown */}
            <div className="relative" ref={sortRef}>
              <button
                type="button"
                onClick={() => setIsSortOpen(!isSortOpen)}
                className="flex items-center gap-1.5 h-8 px-3 rounded-lg border border-border bg-background hover:bg-muted text-xs font-semibold text-foreground transition-colors cursor-pointer shadow-xs"
              >
                <SortAscending size={14} className="text-primary" />
                <span className="text-muted-foreground font-normal">Sort:</span>
                <span>{SORT_OPTIONS.find((o) => o.id === sortBy)?.label.split(":")[0] || "Price"}</span>
                <CaretDown size={11} weight="bold" className={`transition-transform ${isSortOpen ? "rotate-180" : ""}`} />
              </button>

              {isSortOpen && (
                <div className="absolute right-0 top-full mt-1.5 w-60 bg-card border border-border rounded-xl shadow-2xl z-[100] py-1 px-1 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                  <div className="px-3 py-1.5 text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground border-b border-border/60">
                    Sort Carriers By
                  </div>
                  {SORT_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setSortBy(opt.id);
                        setIsSortOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-3 py-2 text-xs rounded-lg transition-colors cursor-pointer text-left border-none ${
                        sortBy === opt.id
                          ? "bg-primary/15 text-primary font-bold"
                          : "text-foreground hover:bg-muted/70"
                      }`}
                    >
                      <span>{opt.label}</span>
                      {sortBy === opt.id && <Check size={13} weight="bold" className="text-primary" />}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Expand/Collapse All Button */}
            <button
              type="button"
              onClick={() => setAllExpanded(!allExpanded)}
              className="flex items-center gap-1.5 h-8 px-3 rounded-lg border border-border bg-background hover:bg-muted text-xs font-semibold text-foreground transition-colors cursor-pointer shadow-xs"
              title={allExpanded ? "Collapse all breakdowns" : "Expand all breakdowns"}
            >
              {allExpanded ? <ArrowsIn size={13} /> : <ArrowsOut size={13} />}
              <span>{allExpanded ? "Collapse All" : "Expand All"}</span>
            </button>
          </div>
        </div>
      )}

      {/* Body */}
      <div className="flex-1 overflow-y-auto px-6 py-5 flex flex-col gap-5">

        {effectiveCarriers.length === 0 && (
          <EmptyCarriers onAdd={() => setShowAddCarrier(true)} onBack={onBack} />
        )}

        {/* Empty filter result prompt */}
        {effectiveCarriers.length > 0 && totalFilteredCount === 0 && (
          <div className="p-8 text-center bg-card border border-border/80 rounded-xl flex flex-col items-center justify-center gap-3">
            <Funnel size={28} className="text-muted-foreground" />
            <div>
              <h3 className="text-sm font-bold text-foreground">No carriers match your filter</h3>
              <p className="text-xs text-muted-foreground mt-0.5">Try clearing your search query or switching to "All Carriers".</p>
            </div>
            <button
              type="button"
              onClick={() => { setCarrierSearch(""); setActiveFilterPill("all"); }}
              className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        )}

        {/* Direct Underwriter Submissions (Prioritized at Top) */}
        {displayedManualCarriers.length > 0 && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <FileText size={14} className="text-primary" />
              <p className="text-sm font-semibold text-foreground">Direct Underwriter Submissions ({displayedManualCarriers.length})</p>
              <span className="text-[11px] px-2 py-0.5 rounded-sm font-semibold text-primary bg-primary/10 border border-primary/20">
                Direct Underwriter / Manual
              </span>
            </div>
            {displayedManualCarriers.map((carrier) => {
              const manual = manualResults[carrier.id];
              if (manual) {
                return (
                  <QuoteCard
                    key={carrier.id}
                    result={manual}
                    name={carrier.name + " (Direct Underwriter)"}
                    symbol={symbol}
                    primaryQuoteRef={primaryQuoteRef}
                    commissionRules={commissionRules}
                    preview={commissionPreviewById[carrier.id] || {}}
                    onPreviewChange={(patch) => handlePreviewChange(carrier.id, patch)}
                    policyType={policyType}
                    selected={selectedId === carrier.id}
                    onSelect={() => setSelectedId(selectedId === carrier.id ? null : carrier.id)}
                    regionPreset={regionPreset}
                    settings={settings}
                    paymentPlan={selectedPaymentPlan}
                    isLowestRate={lowestPriceId === carrier.id}
                    forceExpand={allExpanded}
                    isCompareChecked={selectedCompareIds.includes(carrier.id)}
                    onToggleCompare={(checked) => handleToggleCompare(carrier.id, checked)}
                  />
                );
              }
              return <ManualCarrierCard key={carrier.id} carrier={carrier} onEnterQuote={setModalCarrier} />;
            })}
          </div>
        )}

        {/* Market Comparative Quotes */}
        {displayedPluginCarriers.length > 0 && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <Shield size={14} style={{ color: "hsl(var(--primary))" }} />
                <p className="text-sm font-semibold text-foreground">Market Comparative Quotes ({displayedPluginCarriers.length})</p>
                <span className="text-[11px] px-2 py-0.5 rounded-sm font-medium"
                  style={{ background: "color-mix(in srgb, hsl(var(--primary)) 12%, transparent)", color: "hsl(var(--primary))" }}>
                  Actuarial Benchmark Rating
                </span>
                {!allLoaded && (
                  <span className="text-xs text-muted-foreground">{totalFetched}/{pluginCarriers.length} fetched…</span>
                )}
              </div>

              <label
                className={`ml-auto inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-semibold cursor-pointer transition-colors select-none ${
                  isAllCompareChecked
                    ? "bg-primary/15 border-primary/40 text-primary shadow-2xs"
                    : "bg-muted/40 border-border text-muted-foreground hover:text-foreground hover:bg-muted"
                }`}
                title={isAllCompareChecked ? "Deselect all quotes from comparison" : "Select all quotes for comparison"}
              >
                <input
                  type="checkbox"
                  checked={isAllCompareChecked}
                  onChange={(e) => handleToggleCompareAll(e.target.checked)}
                  className="accent-primary h-3.5 w-3.5 cursor-pointer rounded"
                />
                <span className="whitespace-nowrap">Compare All</span>
              </label>
            </div>
            {displayedPluginCarriers.map((carrier) => {
              const state  = fetchStates[carrier.id];
              const result = results[carrier.id];
              if (!state || state === "loading" || !result) return <FetchingCard key={carrier.id} name={carrier.name} />;
              return (
                <QuoteCard
                  key={carrier.id}
                  result={result}
                  name={carrier.name}
                  symbol={symbol}
                  primaryQuoteRef={primaryQuoteRef}
                  commissionRules={commissionRules}
                  preview={commissionPreviewById[carrier.id] || {}}
                  onPreviewChange={(patch) => handlePreviewChange(carrier.id, patch)}
                  policyType={policyType}
                  selected={selectedId === carrier.id}
                  onSelect={() => setSelectedId(selectedId === carrier.id ? null : carrier.id)}
                  regionPreset={regionPreset}
                  settings={settings}
                  paymentPlan={selectedPaymentPlan}
                  isLowestRate={lowestPriceId === carrier.id}
                  forceExpand={allExpanded}
                  isCompareChecked={selectedCompareIds.includes(carrier.id)}
                  onToggleCompare={(checked) => handleToggleCompare(carrier.id, checked)}
                />
              );
            })}
          </div>
        )}

        {/* Add more nudge */}
        {effectiveCarriers.length > 0 && (
          <button type="button" onClick={() => setShowAddCarrier(true)}
            className="flex items-center justify-center gap-2 w-full py-3 rounded-sm border border-dashed border-border text-sm text-muted-foreground hover:border-primary/40 hover:text-foreground hover:bg-muted/20 transition-colors cursor-pointer bg-transparent">
            <PlusCircle size={15} /> Add another carrier to compare
          </button>
        )}

        {/* Sticky selection bar */}
        {hasSelection && (() => {
          const currentPlan = PAYMENT_PLANS.find((p) => p.id === selectedPaymentPlan) || PAYMENT_PLANS[0];
          const selGross = selectedResult?.annual || (selectedResult?.monthly ? selectedResult.monthly * 12 : 0);
          const selInst = currentPlan.divisor > 1 ? Math.round((selGross / currentPlan.divisor) * 100) / 100 : selGross;

          return (
            <div className="sticky bottom-4 flex items-center justify-between gap-4 rounded-sm border border-emerald-500/20 bg-emerald-950 p-4 shadow-sm z-30">
              <div className="flex items-center gap-3">
                <CheckCircle size={18} style={{ color: "#22c55e" }} weight="fill" />
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    {effectiveCarriers.find((c) => c.id === selectedId)?.name} selected
                    {selectedResult?.isManual ? " (direct underwriter)" : " (live market quote)"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {currentPlan.divisor > 1 ? (
                      <span className="text-emerald-400 font-semibold">{symbol}{selInst.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}/{currentPlan.unit} ({currentPlan.count}-Pay) · </span>
                    ) : null}
                    {symbol}{selGross.toLocaleString()}/yr · Ref: {selectedResult?.quoteRef || primaryQuoteRef || "Quotation"}
                  </p>
                </div>
              </div>
              <button type="button" onClick={handleBind}
                disabled={bindButtonDisabled}
                className="inline-flex items-center gap-2 h-9 px-5 rounded-sm text-sm font-medium border border-primary bg-primary text-primary-foreground shadow-sm hover:opacity-90 cursor-pointer disabled:cursor-not-allowed disabled:opacity-60">
                {boundPolicy ? "Bound / Policy Created" : binding ? "Binding…" : "Bind & Create Policy"} <ArrowRight size={13} />
              </button>
            </div>
          );
        })()}
      </div>

      {/* ── Modals ── */}
      {boundPolicy && (
        <BindSuccessModal
          policy={boundPolicy}
          symbol={symbol}
          onGo={() => { setBoundPolicy(null); setBinding(false); setActivePage("Policies"); }}
        />
      )}
      {showBindTypeModal && (
        <BindPolicyModal
          carrier={effectiveCarriers.find((c) => c.id === selectedId)}
          result={{
            ...results[selectedId],
            ...manualResults[selectedId],
            ...(commissionPreviewById[selectedId] || {}),
          }}
          symbol={symbol}
          isEditFlow={Boolean(policyDraft?.editingPolicy?.id)}
          initialCarrierPolicyNo={policyDraft?.editingPolicy?.carrierPolicyNo || policyDraft?.editingPolicy?.data?.carrierPolicyNo || ""}
          initialQuoteRef={commissionPreviewById[selectedId]?.overrideCarrierRef || results[selectedId]?.quoteRef || manualResults[selectedId]?.quoteRef || primaryQuoteRef || ""}
          initialPaymentPlan={selectedPaymentPlan}
          initialEffectiveDate={policyDraft?.effectiveDate || quoteData?.policy?.effectiveDate || quoteData?.business?.effectiveDate || ""}
          initialExpiryDate={policyDraft?.expiryDate || quoteData?.policy?.expiryDate || quoteData?.business?.expiryDate || ""}
          onConfirm={(bindPayload) => {
            setShowBindTypeModal(false);
            void executeBind(bindPayload);
          }}
          onClose={() => setShowBindTypeModal(false)}
        />
      )}
      {showCompare && (
        <CompareModal
          carriers={effectiveCarriers}
          results={{ ...results, ...manualResults }}
          selectedCompareIds={selectedCompareIds}
          onToggleCompare={handleToggleCompare}
          symbol={symbol}
          paymentPlan={selectedPaymentPlan}
          onSelect={(id) => setSelectedId(id === selectedId ? null : id)}
          onClose={() => setShowCompare(false)}
          primaryQuoteRef={primaryQuoteRef}
        />
      )}
      {showAddCarrier && (
        <AddCarrierModal
          onAdd={handleAddCarrier}
          onClose={() => setShowAddCarrier(false)}
          regionPreset={regionPreset}
          symbol={symbol}
          defaultRegion={
            policyDraft?.regionCode ||
            policyDraft?.region ||
            quoteData?.regionCode ||
            quoteData?.region ||
            quoteData?.setup?.region ||
            regionPreset?.code ||
            settings?.regionCode ||
            "MY"
          }
        />
      )}
      {modalCarrier && (
        <ManualEntryModal carrier={modalCarrier} symbol={symbol} onSave={handleSaveManual} onClose={() => setModalCarrier(null)} />
      )}
      {showShareModal && (
        <DocumentPreviewModal
          isOpen={showShareModal}
          onClose={() => setShowShareModal(false)}
          mode="quote"
          title={[primaryQuoteRef || "Quotation", activeClient?.displayName || activeClient?.name || policyDraft?.clientName, "Quotation Proposal"].filter(Boolean).join(" - ")}
          quote={getQuoteProposalPayload()}
          client={activeClient}
          agency={agencyConfig}
          htmlContent={generateQuoteProposalHtml(getQuoteProposalPayload(), activeClient, agencyConfig)}
          whatsappText={generateQuoteWhatsAppMessage(getQuoteProposalPayload(), activeClient, agencyConfig)}
          recipientPhone={activeClient?.phone || policyDraft?.clientPhone || ""}
        />
      )}
    </div>
  );
}