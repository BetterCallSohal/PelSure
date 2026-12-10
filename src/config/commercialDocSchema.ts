/**
 * src/config/commercialDocSchema.ts
 *
 * PelSure Enterprise Multi-Class Document Intelligence & Field Taxonomy System
 * Master catalog of:
 * 1. 18+ Commercial Lines Policy Classes & Underwriting Families
 * 2. Multi-Region Field Identifiers & Synonyms (MY, SG, IN, UAE, US, UK, PH, GLOBAL)
 * 3. Deep Carrier Document Extraction Patterns & Synonym Dictionaries for:
 *    - All 18+ Commercial Lines (Property, Casualty, Workforce, Engineering, Marine, Bonds, Money, Credit, PI, D&O, MedMal, Group Medical)
 *    - Motor / Auto Lines (Vehicle particulars, NCD, usage, coverage types, regional tariffs)
 *    - Generic Retail Lines (Medical/Health, Personal Accident, Travel Itineraries, Life & Term)
 * 4. Dropdown Normalization Rules matching UI Components 1:1
 * 5. Deterministic Document Classifiers & Multi-Risk Extractors
 */

export type CommercialFamily =
  | "property_package"
  | "marine"
  | "workforce"
  | "engineering"
  | "bonds"
  | "healthcare"
  | "money"
  | "credit"
  | "liability_gl"
  | "liability_pi"
  | "liability_do"
  | "liability_medmal";

export interface CommercialClassMeta {
  code: string;
  label: string;
  family: CommercialFamily;
  synonyms: string[];
  primaryRiskKeys: string[];
}

/**
 * 1. Master Classification of all 18+ Commercial Policy Types
 */
export const COMMERCIAL_CLASSES: Record<string, CommercialClassMeta> = {
  // ── Property & Multi-Peril Family ──
  "Commercial Combined Package": {
    code: "COM_COMBINED",
    label: "Commercial Combined Package",
    family: "property_package",
    synonyms: [
      "COMMERCIAL COMBINED",
      "BUSINESS COMBINED",
      "PACKAGE POLICY",
      "BIZSMART",
      "BIZPROTECTOR",
      "SMARTBUSINESS",
      "BUSINESS SHIELD",
      "SMART RETAIL SHIELD",
      "COMMERCIAL PACKAGE",
      "MULTI-PERIL COMMERCIAL",
      "BUSINESSOWNERS POLICY",
      "BOP",
      "COMMERCIAL PACKAGE POLICY",
      "CPP",
    ],
    primaryRiskKeys: ["buildingValue", "stockValue", "machineryValue", "publicLiabilityLimit"],
  },
  "Commercial Fire & Allied Perils": {
    code: "FIRE_PERILS",
    label: "Commercial Fire & Allied Perils",
    family: "property_package",
    synonyms: [
      "FIRE & ALLIED PERILS",
      "COMMERCIAL FIRE",
      "STANDARD FIRE AND SPECIAL PERILS",
      "STANDARD FIRE & SPECIAL PERILS",
      "SFSP",
      "FIRE POLICY",
      "FIRE MATERIAL DAMAGE",
      "FIRE TARIFF",
      "TAKAFUL KEBAKARAN",
      "INSURANS KEBAKARAN",
      "BHARAT GRIHA RAKSHA",
      "BHARAT SOOKSHMA UDYAM",
      "BHARAT SOOKSHMA UDYAM SURAKSHA",
      "BHARAT LAGHU UDYAM",
      "BHARAT LAGHU UDYAM SURAKSHA",
      "COMMERCIAL PROPERTY & FIRE",
    ],
    primaryRiskKeys: ["buildingValue", "stockValue", "machineryValue", "constructionType"],
  },
  "Industrial All Risk (IAR)": {
    code: "IAR",
    label: "Industrial All Risk (IAR)",
    family: "property_package",
    synonyms: [
      "INDUSTRIAL ALL RISK",
      "INDUSTRIAL ALL RISKS",
      "IAR POLICY",
      "IAR SCHEDULE",
      "PROPERTY ALL RISKS",
      "PROPERTY ALL RISK",
      "PAR POLICY",
      "PAR SCHEDULE",
      "COMMERCIAL ALL RISK",
      "MATERIAL DAMAGE & BUSINESS INTERRUPTION",
    ],
    primaryRiskKeys: ["materialDamageSI", "businessInterruptionValue", "grossProfitSI", "indemnityPeriodMonths"],
  },
  "Burglary & Theft": {
    code: "BURGLARY",
    label: "Burglary & Theft",
    family: "property_package",
    synonyms: [
      "BURGLARY",
      "BURGLARY & THEFT",
      "BURGLARY INSURANCE",
      "THEFT INSURANCE",
      "ROBBERY AND BURGLARY",
      "TAKAFUL KECURIAN",
      "BURGLARY (FIRST LOSS)",
    ],
    primaryRiskKeys: ["stockValue", "firstLossPct", "securityAlarm", "safeSpecs"],
  },
  "Commercial Property & Business Interruption": {
    code: "PROPERTY_BI",
    label: "Commercial Property & Business Interruption",
    family: "property_package",
    synonyms: [
      "COMMERCIAL PROPERTY & BUSINESS INTERRUPTION",
      "PROPERTY & BUSINESS INTERRUPTION",
      "CONSEQUENTIAL LOSS",
      "FIRE CONSEQUENTIAL LOSS",
      "GROSS PROFIT INSURANCE",
    ],
    primaryRiskKeys: ["buildingValue", "businessInterruptionValue", "indemnityPeriodMonths"],
  },

  // ── Casualty & General Liability Family ──
  "Public & Products Liability": {
    code: "PUBLIC_PRODUCTS_LIABILITY",
    label: "Public & Products Liability",
    family: "liability_gl",
    synonyms: [
      "PUBLIC LIABILITY",
      "PRODUCT LIABILITY",
      "PUBLIC & PRODUCT LIABILITY",
      "PUBLIC AND PRODUCTS LIABILITY",
      "GENERAL LIABILITY",
      "THIRD PARTY LIABILITY",
      "LIABILITI AWAM",
    ],
    primaryRiskKeys: ["publicLiabilityLimit", "productsLiabilityLimit", "annualRevenue", "territorialScope"],
  },
  "Commercial General Liability (CGL)": {
    code: "CGL",
    label: "Commercial General Liability (CGL)",
    family: "liability_gl",
    synonyms: [
      "COMMERCIAL GENERAL LIABILITY",
      "CGL",
      "CGL POLICY",
      "COMPREHENSIVE GENERAL LIABILITY",
      "OCCURRENCE CGL",
      "CLAIMS-MADE CGL",
    ],
    primaryRiskKeys: ["occurrenceLimit", "aggregateLimit", "productsLiabilityLimit", "retroactiveDate"],
  },

  // ── Workforce & Statutory Protection Family ──
  "Workmen's Compensation": {
    code: "WORKMENS_COMP",
    label: "Workmen's Compensation",
    family: "workforce",
    synonyms: [
      "WORKMEN'S COMPENSATION",
      "WORKMEN COMPENSATION",
      "WORKMANS COMPENSATION",
      "WORK INJURY COMPENSATION",
      "WICA",
      "WICA 2019",
      "WIC",
      "EMPLOYEES COMPENSATION",
      "EMPLOYEES' COMPENSATION",
      "WORKERS COMPENSATION",
      "WORKERS' COMP",
      "PAMPASAN PEKERJA",
      "AKTA PAMPASAN PEKERJA 1952",
    ],
    primaryRiskKeys: ["totalHeadcount", "totalAnnualWageroll", "clericalWageroll", "manualWageroll"],
  },
  "Employer's Liability": {
    code: "EMPLOYERS_LIABILITY",
    label: "Employer's Liability",
    family: "workforce",
    synonyms: [
      "EMPLOYER'S LIABILITY",
      "EMPLOYERS LIABILITY",
      "EL POLICY",
      "COMMON LAW LIABILITY",
      "LIABILITI MAJIKAN",
      "EMPLOYERS' LIABILITY COMPULSORY",
    ],
    primaryRiskKeys: ["commonLawLiabilityLimit", "totalAnnualWageroll", "totalHeadcount"],
  },
  "Foreign Workers (FWCS / SKHPPA)": {
    code: "FOREIGN_WORKERS",
    label: "Foreign Workers (FWCS / SKHPPA)",
    family: "workforce",
    synonyms: [
      "FWCS",
      "SKHPPA",
      "FOREIGN WORKER",
      "FOREIGN WORKERS COMPENSATION SCHEME",
      "SKIM PAMPASAN PEKERJA ASING",
      "SKIM KEMASUKAN HOSPITAL & PEMBEDAHAN PEKERJA ASING",
      "WORK PERMIT INSURANCE",
      "FOREIGN WORKER MEDICAL",
      "IMMIGRATION SECURITY BOND",
      "FOREIGN WORKER GUARANTEE",
    ],
    primaryRiskKeys: ["foreignHeadcount", "workPermitNumbers", "totalHeadcount"],
  },

  // ── Construction & Engineering Family ──
  "Contractor's All Risk (CAR)": {
    code: "CAR",
    label: "Contractor's All Risk (CAR)",
    family: "engineering",
    synonyms: [
      "CONTRACTOR'S ALL RISK",
      "CONTRACTORS ALL RISKS",
      "CONTRACTOR ALL RISK",
      "CAR POLICY",
      "CONTRACT WORKS",
      "CIVIL ENGINEERING RISKS",
      "BUILDER'S RISK",
      "BUILDERS RISK",
      "INSURANS SEMUA RISIKO KONTRAKTOR",
    ],
    primaryRiskKeys: ["contractTitle", "siteAddress", "contractWorksValue", "principalName", "mainContractorName"],
  },
  "Erection All Risks (EAR)": {
    code: "EAR",
    label: "Erection All Risks (EAR)",
    family: "engineering",
    synonyms: [
      "ERECTION ALL RISKS",
      "ERECTION ALL RISK",
      "EAR POLICY",
      "PLANT & MACHINERY ERECTION",
      "MACHINERY INSTALLATION",
      "INSURANS SEMUA RISIKO PEMASANGAN",
      "TESTING & COMMISSIONING",
    ],
    primaryRiskKeys: ["contractTitle", "cpmPlantValue", "testingPeriodMonths", "siteAddress"],
  },

  // ── Marine Cargo & Transit Family ──
  "Marine Cargo": {
    code: "MARINE_CARGO",
    label: "Marine Cargo",
    family: "marine",
    synonyms: [
      "MARINE CARGO",
      "GOODS IN TRANSIT",
      "MARINE TRANSIT",
      "CARGO OPEN COVER",
      "SINGLE VOYAGE CARGO",
      "INLAND TRANSIT",
      "INLAND MARINE",
      "OCEAN MARINE",
      "FREIGHT FORWARDING INSURANCE",
      "TAKAFUL KARGO MARIN",
      "INSTITUTE CARGO CLAUSES",
    ],
    primaryRiskKeys: ["vesselName", "voyageFromPort", "voyageToDestination", "billOfLadingAwbNo", "limitPerConveyance"],
  },

  // ── Bonds & Guarantees Family ──
  "Performance Bond": {
    code: "PERFORMANCE_BOND",
    label: "Performance Bond",
    family: "bonds",
    synonyms: [
      "PERFORMANCE BOND",
      "CONTRACT PERFORMANCE BOND",
      "SURETY BOND",
      "BANK GUARANTEE / BOND",
      "BON PELAKSANAAN",
      "JAMINAN KONTRAK",
      "TENDER BOND",
      "BID BOND",
      "ADVANCE PAYMENT BOND",
      "RETENTION BOND",
    ],
    primaryRiskKeys: ["beneficiaryName", "contractRefNumber", "guaranteeAmount", "guaranteePercentage"],
  },

  // ── Crime & Money Family ──
  "Money Insurance": {
    code: "MONEY",
    label: "Money Insurance",
    family: "money",
    synonyms: [
      "MONEY INSURANCE",
      "CASH IN TRANSIT",
      "MONEY IN TRANSIT",
      "MONEY IN SAFE",
      "CASH IN SAFE",
      "TAKAFUL WANG",
      "BURGLARY & MONEY",
      "COMMERCIAL CRIME",
    ],
    primaryRiskKeys: ["transitLimitAot", "safeLimitOutsideHours", "safeLimitInsideHours", "annualEstimatedCarrying"],
  },

  // ── Trade Credit Family ──
  "Trade Credit Insurance": {
    code: "TRADE_CREDIT",
    label: "Trade Credit Insurance",
    family: "credit",
    synonyms: [
      "TRADE CREDIT",
      "CREDIT INSURANCE",
      "ACCOUNTS RECEIVABLE INSURANCE",
      "EXPORT CREDIT INSURANCE",
      "DEBTOR INSURANCE",
    ],
    primaryRiskKeys: ["insurableTurnover", "indemnityPercentage", "waitingPeriodMonths", "maxCreditDays"],
  },

  // ── Financial & Professional Lines Family ──
  "Professional Indemnity (PI)": {
    code: "PROFESSIONAL_INDEMNITY",
    label: "Professional Indemnity (PI)",
    family: "liability_pi",
    synonyms: [
      "PROFESSIONAL INDEMNITY",
      "PI INSURANCE",
      "ERRORS & OMISSIONS",
      "E&O",
      "PROFESSIONAL LIABILITY",
      "INDEMNITI PROFESIONAL",
      "ERRORS AND OMISSIONS",
    ],
    primaryRiskKeys: ["limitOfIndemnityAnyOneClaim", "limitOfIndemnityAggregate", "retroactiveDate", "annualFeeTurnover"],
  },
  "Directors & Officers (D&O)": {
    code: "DNO",
    label: "Directors & Officers (D&O)",
    family: "liability_do",
    synonyms: [
      "DIRECTORS & OFFICERS",
      "DIRECTORS AND OFFICERS",
      "D&O",
      "MANAGEMENT LIABILITY",
      "BOARD LIABILITY",
      "EXECUTIVE RISK",
    ],
    primaryRiskKeys: ["limitOfLiabilityAggregate", "totalCompanyAssets", "corporateStructure", "retroactiveDate"],
  },
  "Medical Malpractice Liability": {
    code: "MED_MALPRACTICE",
    label: "Medical Malpractice Liability",
    family: "liability_medmal",
    synonyms: [
      "MEDICAL MALPRACTICE",
      "MED MAL",
      "MEDICAL INDEMNITY",
      "HEALTHCARE LIABILITY",
      "CLINICAL NEGLIGENCE",
      "DOCTORS INDEMNITY",
      "HOSPITAL PROFESSIONAL LIABILITY",
    ],
    primaryRiskKeys: ["indemnityLimitPerPractitioner", "aggregateLimitClinic", "doctorRoster", "retroactiveDate"],
  },

  // ── Corporate Health & Benefits Family ──
  "Corporate Group Medical (GHS/GTL)": {
    code: "GROUP_MEDICAL",
    label: "Corporate Group Medical (GHS/GTL)",
    family: "healthcare",
    synonyms: [
      "GROUP MEDICAL",
      "GROUP HOSPITAL & SURGICAL",
      "GHS",
      "GROUP TERM LIFE",
      "GTL",
      "GROUP PA",
      "GROUP HEALTHCARE",
      "CORPORATE EMPLOYEE BENEFIT",
      "EMPLOYEE CENSUS",
      "CORPORATE GROUP HEALTH & DENTAL",
      "CORPORATE GROUP MEDICAL (DHA/DOH)",
    ],
    primaryRiskKeys: ["eligibleHeadcount", "roomAndBoardLimitPerDay", "annualOverallHospitalLimit", "gtlSumAssured"],
  },
};

/**
 * 2. Multi-Region Document Terminology Matrix
 */
export const REGIONAL_TERMS: Record<string, {
  businessRegLabels: string[];
  taxIdLabels: string[];
  identityLabels: string[];
  taxTypes: string[];
  currencySymbol: string;
}> = {
  MY: {
    businessRegLabels: ["SSM NO", "NO PENDAFTARAN", "NO. PENDAFTARAN", "ROC NO", "ROB NO", "BUSINESS REG NO", "CO REG NO"],
    taxIdLabels: ["SST NO", "NO SST", "SALES TAX REG", "SERVICE TAX REG", "CUSTOMS SST"],
    identityLabels: ["NRIC", "NO K/P", "NO. K/P", "MYKAD", "PASSPORT"],
    taxTypes: ["SST", "SERVICE TAX", "STAMP DUTY"],
    currencySymbol: "RM",
  },
  SG: {
    businessRegLabels: ["UEN", "UNIQUE ENTITY NUMBER", "ACRA REG NO", "BUSINESS REG NO", "ROB/ROC"],
    taxIdLabels: ["GST REG NO", "GST REGISTRATION", "TAX REF"],
    identityLabels: ["NRIC", "FIN", "SINGAPORE NRIC", "PASSPORT"],
    taxTypes: ["GST"],
    currencySymbol: "S$",
  },
  IN: {
    businessRegLabels: ["CIN", "LLPIN", "REGISTRATION NO", "COMPANY REGISTRATION NUMBER", "MSME NO", "UDYAM NO"],
    taxIdLabels: ["GSTIN", "GST NUMBER", "PAN", "COMPANY PAN", "TAN"],
    identityLabels: ["AADHAAR", "PAN", "PASSPORT", "VOTER ID"],
    taxTypes: ["GST", "CGST", "SGST", "IGST", "STAMP DUTY"],
    currencySymbol: "₹",
  },
  UAE: {
    businessRegLabels: ["TRADE LICENSE NO", "COMMERCIAL REGISTRATION NO", "CR NO", "DED LICENSE NO", "ESTABLISHMENT NO"],
    taxIdLabels: ["TRN", "TAX REGISTRATION NUMBER", "VAT TRN"],
    identityLabels: ["EMIRATES ID", "PASSPORT NO", "RESIDENCE VISA NO"],
    taxTypes: ["VAT"],
    currencySymbol: "AED",
  },
  US: {
    businessRegLabels: ["STATE ENTITY ID", "SECRETARY OF STATE FILING", "CORPORATION ID", "LLC NUMBER"],
    taxIdLabels: ["EIN", "FEIN", "FEDERAL EMPLOYER IDENTIFICATION", "FEDERAL TAX ID"],
    identityLabels: ["SSN", "PASSPORT", "STATE DRIVER LICENSE"],
    taxTypes: ["SURPLUS LINES TAX", "STAMPING FEE"],
    currencySymbol: "$",
  },
  UK: {
    businessRegLabels: ["COMPANIES HOUSE NO", "COMPANY REGISTRATION NUMBER", "CRN", "REGISTERED IN ENGLAND & WALES"],
    taxIdLabels: ["VAT NUMBER", "VAT REGISTRATION NO", "GB VAT"],
    identityLabels: ["NATIONAL INSURANCE NO", "NINO", "PASSPORT"],
    taxTypes: ["IPT", "INSURANCE PREMIUM TAX"],
    currencySymbol: "£",
  },
  PH: {
    businessRegLabels: ["SEC REGISTRATION NO", "DTI REGISTRATION NO", "CDA REGISTRATION NO", "BUSINESS PERMIT"],
    taxIdLabels: ["BIR TIN", "TIN NUMBER", "TAX IDENTIFICATION NUMBER"],
    identityLabels: ["PHILID", "UMID", "PASSPORT"],
    taxTypes: ["VAT", "PREMIUM TAX", "DST", "DOCUMENTARY STAMP TAX"],
    currencySymbol: "₱",
  },
  GLOBAL: {
    businessRegLabels: ["REGISTRATION NO", "REG. NO", "BUSINESS REG", "COMPANY ID", "CORPORATE REGISTRATION"],
    taxIdLabels: ["TAX ID", "VAT ID", "GST ID", "TAX REG NO"],
    identityLabels: ["ID NUMBER", "PASSPORT", "NATIONAL ID"],
    taxTypes: ["TAX", "STAMP DUTY", "VAT", "GST"],
    currencySymbol: "$",
  },
};

/**
 * 3. Master Field Extraction Dictionary & Context Anchors
 */
export interface FieldPatternDef {
  key: string;
  section: string;
  type: "text" | "number" | "currency" | "date" | "dropdown" | "boolean";
  anchors: string[];
  patterns: RegExp[];
  cleaner?: (val: string) => any;
}

export const COMMERCIAL_FIELD_DICTIONARY: FieldPatternDef[] = [
  // ── Business Identity ──
  {
    key: "businessName",
    section: "business",
    type: "text",
    anchors: ["NAME OF INSURED", "INSURED NAME", "ASSURED", "NAMED INSURED", "PROPOSER", "COMPANY NAME", "FIRM NAME", "APPLICANT"],
    patterns: [
      /(?:NAME\s+OF\s+INSURED|NAMED\s+INSURED|ASSURED|PROPOSER|COMPANY\s+NAME)[\s:.-]+([A-Z0-9\s.,&'()-]{3,80})/i,
      /(?:POLICYHOLDER|ACCOUNT\s+NAME)[\s:.-]+([A-Z0-9\s.,&'()-]{3,80})/i,
    ],
  },
  {
    key: "businessRegistration",
    section: "business",
    type: "text",
    anchors: ["SSM", "UEN", "CIN", "TRADE LICENSE", "CR NO", "EIN", "COMPANIES HOUSE", "COMPANY REG NO", "REGISTRATION NO", "NO PENDAFTARAN"],
    patterns: [
      /(?:SSM|UEN|CIN|CR|EIN|CRN|COMPANY\s+REG(?:ISTRATION)?(?:\s+NO)?|BUSINESS\s+REG(?:ISTRATION)?(?:\s+NO)?|NO\.?\s*PENDAFTARAN)[\s:.-]+([A-Z0-9-]{6,25})/i,
      /\b([0-9]{12}|[0-9]{9}[A-Z]|[A-Z][0-9]{7}[A-Z]|[0-9]{2}-[0-9]{7})\b/,
    ],
  },
  {
    key: "taxId",
    section: "business",
    type: "text",
    anchors: ["SST", "GST", "VAT", "TRN", "GSTIN", "EIN", "TIN", "TAX REG"],
    patterns: [
      /(?:GSTIN|TRN|SST(?:\s+NO)?|GST(?:\s+REG)?(?:\s+NO)?|VAT(?:\s+NO)?|EIN|FEIN)[\s:.-]+([A-Z0-9-]{7,20})/i,
      /\b([0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}|[0-9]{15})\b/,
    ],
  },
  {
    key: "riskAddress",
    section: "business",
    type: "text",
    anchors: ["RISK ADDRESS", "LOCATION OF RISK", "SITUATION OF RISK", "SITUATION", "PREMISES", "LOCATION", "PROJECT SITE", "SITE ADDRESS"],
    patterns: [
      /(?:RISK\s+ADDRESS|LOCATION\s+OF\s+RISK|SITUATION\s+OF\s+RISK|PREMISES\s+ADDRESS|SITE\s+ADDRESS|PROJECT\s+SITE)[\s:.-]+([^;\n\r]{10,150})/i,
      /(?:RISK\s+LOCATION|ADDRESS\s+OF\s+RISK)[\s:.-]+([^;\n\r]{10,150})/i,
    ],
  },
  {
    key: "industry",
    section: "business",
    type: "dropdown",
    anchors: ["BUSINESS NATURE", "NATURE OF BUSINESS", "OCCUPATION", "TRADE", "PRINCIPAL ACTIVITIES", "BUSINESS ACTIVITY", "INDUSTRY"],
    patterns: [
      /(?:NATURE\s+OF\s+BUSINESS|BUSINESS\s+NATURE|PRINCIPAL\s+ACTIVITIES|BUSINESS\s+ACTIVITY|TRADE\s+DESCRIPTION|OCCUPATION)[\s:.-]+([^;\n\r]{4,80})/i,
    ],
  },
  {
    key: "annualRevenue",
    section: "business",
    type: "currency",
    anchors: ["ANNUAL TURNOVER", "ANNUAL REVENUE", "ESTIMATED TURNOVER", "GROSS TURNOVER", "GROSS REVENUE", "ANNUAL INCOME"],
    patterns: [
      /(?:ANNUAL\s+TURNOVER|ESTIMATED\s+TURNOVER|GROSS\s+TURNOVER|ANNUAL\s+REVENUE)[\s:.-]+(?:RM|S\$|AED|₹|\$|£|EUR)?\s*([0-9,]+(?:\.[0-9]{2})?)/i,
    ],
  },
  {
    key: "employeeCount",
    section: "workforce",
    type: "number",
    anchors: ["TOTAL EMPLOYEES", "NUMBER OF EMPLOYEES", "HEADCOUNT", "TOTAL WORKFORCE", "STAFF COUNT", "NO OF WORKERS"],
    patterns: [
      /(?:TOTAL\s+EMPLOYEES|NUMBER\s+OF\s+EMPLOYEES|HEADCOUNT|STAFF\s+COUNT|NO\.?\s*OF\s*WORKERS)[\s:.-]+([0-9]{1,5})/i,
      /\b([0-9]{1,5})\s+(?:EMPLOYEES|WORKERS|STAFF|PERSONNEL)\b/i,
    ],
  },

  // ── Asset & Property Limits ──
  {
    key: "buildingValue",
    section: "assets",
    type: "currency",
    anchors: ["BUILDING", "BUILDING SUM INSURED", "ON BUILDING", "BUILDING VALUE"],
    patterns: [
      /(?:BUILDING(?:S)?(?:\s+SUM\s+INSURED)?|ON\s+BUILDING)[\s:.-]+(?:RM|S\$|AED|₹|\$|£)?\s*([0-9,]+(?:\.[0-9]{2})?)/i,
    ],
  },
  {
    key: "machineryValue",
    section: "assets",
    type: "currency",
    anchors: ["PLANT & MACHINERY", "MACHINERY", "PLANT AND MACHINERY", "EQUIPMENT"],
    patterns: [
      /(?:PLANT\s+(?:&|AND)\s+MACHINERY|ON\s+MACHINERY|EQUIPMENT\s+SUM\s+INSURED)[\s:.-]+(?:RM|S\$|AED|₹|\$|£)?\s*([0-9,]+(?:\.[0-9]{2})?)/i,
    ],
  },
  {
    key: "stockValue",
    section: "assets",
    type: "currency",
    anchors: ["STOCK-IN-TRADE", "STOCK IN TRADE", "ON STOCK", "MERCHANDISE", "INVENTORIES"],
    patterns: [
      /(?:STOCK(?:-IN-TRADE|\s+IN\s+TRADE)?|ON\s+STOCK|INVENTORIES)[\s:.-]+(?:RM|S\$|AED|₹|\$|£)?\s*([0-9,]+(?:\.[0-9]{2})?)/i,
    ],
  },
  {
    key: "businessInterruptionValue",
    section: "assets",
    type: "currency",
    anchors: ["BUSINESS INTERRUPTION", "GROSS PROFIT", "CONSEQUENTIAL LOSS", "BI SUM INSURED"],
    patterns: [
      /(?:BUSINESS\s+INTERRUPTION|GROSS\s+PROFIT|CONSEQUENTIAL\s+LOSS)[\s:.-]+(?:RM|S\$|AED|₹|\$|£)?\s*([0-9,]+(?:\.[0-9]{2})?)/i,
    ],
  },
  {
    key: "indemnityPeriodMonths",
    section: "assets",
    type: "number",
    anchors: ["INDEMNITY PERIOD", "PERIOD OF INDEMNITY", "MONTHS INDEMNITY"],
    patterns: [
      /(?:INDEMNITY\s+PERIOD|PERIOD\s+OF\s+INDEMNITY)[\s:.-]+([0-9]{1,2})\s*(?:MONTHS|MTHS)?/i,
    ],
  },
  {
    key: "constructionType",
    section: "assets",
    type: "dropdown",
    anchors: ["CONSTRUCTION", "CONSTRUCTION CLASS", "WALLS / ROOF", "CONSTRUCTION TYPE"],
    patterns: [
      /(?:CONSTRUCTION\s+(?:CLASS|TYPE)|CONSTRUCTION)[\s:.-]+([^;\n\r]{4,50})/i,
    ],
  },
  {
    key: "roofType",
    section: "assets",
    type: "dropdown",
    anchors: ["ROOF", "ROOF CONSTRUCTION", "ROOF TYPE"],
    patterns: [
      /(?:ROOF\s+(?:TYPE|CONSTRUCTION)|ROOF)[\s:.-]+([^;\n\r]{4,40})/i,
    ],
  },
  {
    key: "sprinklerSystem",
    section: "assets",
    type: "dropdown",
    anchors: ["SPRINKLER", "AUTOMATIC SPRINKLER", "SPRINKLER INSTALLATION"],
    patterns: [
      /(?:SPRINKLER\s+(?:INSTALLATION|SYSTEM)?|AUTOMATIC\s+SPRINKLER)[\s:.-]+(YES|NO|FULL|PARTIAL|NONE)/i,
    ],
  },

  // ── Engineering (CAR / EAR) ──
  {
    key: "contractTitle",
    section: "engineering",
    type: "text",
    anchors: ["PROJECT NAME", "CONTRACT TITLE", "PROJECT TITLE", "TITLE OF CONTRACT", "NAME OF PROJECT", "WORKS"],
    patterns: [
      /(?:PROJECT\s+NAME|CONTRACT\s+TITLE|TITLE\s+OF\s+CONTRACT|NAME\s+OF\s+PROJECT)[\s:.-]+([^;\n\r]{5,120})/i,
    ],
  },
  {
    key: "contractWorksValue",
    section: "engineering",
    type: "currency",
    anchors: ["CONTRACT VALUE", "TOTAL CONTRACT SUM", "CONTRACT SUM", "TOTAL ESTIMATED CONTRACT VALUE", "TENDER SUM"],
    patterns: [
      /(?:TOTAL\s+CONTRACT\s+SUM|CONTRACT\s+VALUE|CONTRACT\s+SUM|TENDER\s+SUM)[\s:.-]+(?:RM|S\$|AED|₹|\$|£)?\s*([0-9,]+(?:\.[0-9]{2})?)/i,
    ],
  },
  {
    key: "principalName",
    section: "engineering",
    type: "text",
    anchors: ["PRINCIPAL", "DEVELOPER", "EMPLOYER", "OWNER / DEVELOPER", "CLIENT / PRINCIPAL"],
    patterns: [
      /(?:PRINCIPAL|DEVELOPER|THE\s+EMPLOYER|PROJECT\s+OWNER)[\s:.-]+([A-Z0-9\s.,&'()-]{3,80})/i,
    ],
  },
  {
    key: "mainContractorName",
    section: "engineering",
    type: "text",
    anchors: ["MAIN CONTRACTOR", "LEAD CONTRACTOR", "GENERAL CONTRACTOR", "KONTRAKTOR UTAMA"],
    patterns: [
      /(?:MAIN\s+CONTRACTOR|GENERAL\s+CONTRACTOR|LEAD\s+CONTRACTOR|KONTRAKTOR\s+UTAMA)[\s:.-]+([A-Z0-9\s.,&'()-]{3,80})/i,
    ],
  },
  {
    key: "defectLiabilityMonths",
    section: "engineering",
    type: "number",
    anchors: ["DEFECT LIABILITY PERIOD", "DLP", "MAINTENANCE PERIOD"],
    patterns: [
      /(?:DEFECT\s+LIABILITY\s+PERIOD|DLP|MAINTENANCE\s+PERIOD)[\s:.-]+([0-9]{1,2})\s*(?:MONTHS|MTHS)?/i,
    ],
  },
  {
    key: "thirdPartyLiabilityLimit",
    section: "engineering",
    type: "currency",
    anchors: ["THIRD PARTY LIABILITY", "TPL LIMIT", "SECTION II TPL", "CROSS LIABILITY LIMIT"],
    patterns: [
      /(?:THIRD\s+PARTY\s+LIABILITY|TPL\s+LIMIT|SECTION\s+II(?:\s+LIMIT)?)[\s:.-]+(?:RM|S\$|AED|₹|\$|£)?\s*([0-9,]+(?:\.[0-9]{2})?)/i,
    ],
  },

  // ── Marine Cargo ──
  {
    key: "vesselName",
    section: "marine",
    type: "text",
    anchors: ["VESSEL", "VESSEL NAME", "CONVEYANCE", "VESSEL / VOYAGE", "NAME OF VESSEL", "CARRIER VESSEL"],
    patterns: [
      /(?:VESSEL\s+NAME|NAME\s+OF\s+VESSEL|VESSEL\s*\/\s*VOYAGE|CONVEYANCE)[\s:.-]+([A-Z0-9\s.,'-]{3,60})/i,
    ],
  },
  {
    key: "voyageFromPort",
    section: "marine",
    type: "text",
    anchors: ["PORT OF LOADING", "FROM PORT", "VOYAGE FROM"],
    patterns: [
      /(?:PORT\s+OF\s+LOADING|FROM\s+PORT|VOYAGE\s+FROM)[\s:.-]+([A-Z0-9\s.,'-]{3,60})/i,
    ],
  },
  {
    key: "voyageToDestination",
    section: "marine",
    type: "text",
    anchors: ["PORT OF DISCHARGE", "TO DESTINATION", "VOYAGE TO", "DESTINATION PORT"],
    patterns: [
      /(?:PORT\s+OF\s+DISCHARGE|VOYAGE\s+TO|DESTINATION\s+PORT)[\s:.-]+([A-Z0-9\s.,'-]{3,60})/i,
    ],
  },
  {
    key: "billOfLadingAwbNo",
    section: "marine",
    type: "text",
    anchors: ["BILL OF LADING", "B/L NO", "AWB NO", "AIR WAYBILL", "CONSIGNMENT NOTE", "WAYBILL"],
    patterns: [
      /(?:B\/L\s+NO|BILL\s+OF\s+LADING|AWB\s+NO|AIR\s*WAYBILL)[\s:.-]+([A-Z0-9-]{4,30})/i,
    ],
  },
  {
    key: "limitPerConveyance",
    section: "marine",
    type: "currency",
    anchors: ["LIMIT ANY ONE SHIPMENT", "LIMIT ANY ONE CONVEYANCE", "PER SHIPMENT LIMIT", "MAXIMUM PER BOTTOM", "BOTTOM LIMIT"],
    patterns: [
      /(?:LIMIT\s+ANY\s+ONE\s+(?:SHIPMENT|CONVEYANCE|BOTTOM)|PER\s+SHIPMENT\s+LIMIT)[\s:.-]+(?:RM|S\$|AED|₹|\$|£)?\s*([0-9,]+(?:\.[0-9]{2})?)/i,
    ],
  },
  {
    key: "instituteClause",
    section: "marine",
    type: "dropdown",
    anchors: ["INSTITUTE CARGO CLAUSES", "CARGO CLAUSES", "ICC CLAUSES", "CLAUSE (A)", "CLAUSE (B)", "CLAUSE (C)"],
    patterns: [
      /(?:INSTITUTE\s+CARGO\s+CLAUSES|CARGO\s+CLAUSES)[\s:.-]+([^;\n\r]{3,40})/i,
      /\b(INSTITUTE\s+CARGO\s+CLAUSES\s*\([ABC]\)|ICC\s*\([ABC]\))\b/i,
    ],
  },

  // ── Workforce & Statutory ──
  {
    key: "statutoryAct",
    section: "workforce",
    type: "dropdown",
    anchors: ["STATUTORY ACT", "APPLICABLE ACT", "LEGISLATION", "WICA", "WCA 1952", "FWCS"],
    patterns: [
      /(?:APPLICABLE\s+ACT|STATUTORY\s+ACT|LEGISLATION)[\s:.-]+([^;\n\r]{4,60})/i,
      /\b(WICA\s*2019|WCA\s*1952|SOCSO|PERKESO|FWCS|SKHPPA)\b/i,
    ],
  },
  {
    key: "totalAnnualWageroll",
    section: "workforce",
    type: "currency",
    anchors: ["ESTIMATED ANNUAL WAGES", "ANNUAL WAGEROLL", "TOTAL PAYROLL", "ESTIMATED EARNINGS"],
    patterns: [
      /(?:ANNUAL\s+WAGEROLL|ESTIMATED\s+(?:ANNUAL\s+)?WAGES|TOTAL\s+PAYROLL)[\s:.-]+(?:RM|S\$|AED|₹|\$|£)?\s*([0-9,]+(?:\.[0-9]{2})?)/i,
    ],
  },

  // ── Liability & Specialty Limits ──
  {
    key: "publicLiabilityLimit",
    section: "liability",
    type: "currency",
    anchors: ["LIMIT OF INDEMNITY", "PUBLIC LIABILITY LIMIT", "LIMIT ANY ONE OCCURRENCE", "ANY ONE ACCIDENT", "AGGREGATE LIMIT"],
    patterns: [
      /(?:LIMIT\s+OF\s+INDEMNITY|PUBLIC\s+LIABILITY\s+LIMIT|ANY\s+ONE\s+OCCURRENCE|LIMIT\s+ANY\s+ONE\s+ACCIDENT)[\s:.-]+(?:RM|S\$|AED|₹|\$|£)?\s*([0-9,]+(?:\.[0-9]{2})?)/i,
    ],
  },
  {
    key: "productsLiabilityLimit",
    section: "liability",
    type: "currency",
    anchors: ["PRODUCTS LIABILITY LIMIT", "PRODUCTS HAZARD LIMIT", "COMPLETED OPERATIONS LIMIT"],
    patterns: [
      /(?:PRODUCTS\s+LIABILITY\s+LIMIT|PRODUCTS\s+HAZARD|COMPLETED\s+OPERATIONS)[\s:.-]+(?:RM|S\$|AED|₹|\$|£)?\s*([0-9,]+(?:\.[0-9]{2})?)/i,
    ],
  },
  {
    key: "retroactiveDate",
    section: "liability",
    type: "date",
    anchors: ["RETROACTIVE DATE", "PRIOR ACTS DATE", "RETRO DATE"],
    patterns: [
      /(?:RETROACTIVE\s+DATE|PRIOR\s+ACTS\s+DATE|RETRO\s+DATE)[\s:.-]+([0-9]{1,2}[-/.][0-9]{1,2}[-/.][0-9]{2,4}|[0-9]{4}[-/.][0-9]{1,2}[-/.][0-9]{1,2}|INCEPTION)/i,
    ],
  },
  {
    key: "territorialScope",
    section: "liability",
    type: "text",
    anchors: ["TERRITORIAL LIMITS", "TERRITORIAL SCOPE", "JURISDICTION", "GEOGRAPHICAL LIMITS"],
    patterns: [
      /(?:TERRITORIAL\s+LIMITS|TERRITORIAL\s+SCOPE|GEOGRAPHICAL\s+LIMITS|LEGAL\s+JURISDICTION)[\s:.-]+([^;\n\r]{4,80})/i,
    ],
  },

  // ── Bonds ──
  {
    key: "beneficiaryName",
    section: "bonds",
    type: "text",
    anchors: ["BENEFICIARY", "IN FAVOUR OF", "OBLIGEE", "GUARANTEE BENEFICIARY"],
    patterns: [
      /(?:BENEFICIARY|IN\s+FAVOU?R\s+OF|OBLIGEE)[\s:.-]+([A-Z0-9\s.,&'()-]{3,80})/i,
    ],
  },
  {
    key: "guaranteeAmount",
    section: "bonds",
    type: "currency",
    anchors: ["BOND AMOUNT", "BOND VALUE", "GUARANTEE AMOUNT", "SURETY SUM", "SUM GUARANTEED"],
    patterns: [
      /(?:BOND\s+AMOUNT|GUARANTEE\s+AMOUNT|SURETY\s+SUM|SUM\s+GUARANTEED)[\s:.-]+(?:RM|S\$|AED|₹|\$|£)?\s*([0-9,]+(?:\.[0-9]{2})?)/i,
    ],
  },
  {
    key: "bondType",
    section: "bonds",
    type: "dropdown",
    anchors: ["BOND TYPE", "TYPE OF BOND", "NATURE OF GUARANTEE"],
    patterns: [
      /(?:BOND\s+TYPE|TYPE\s+OF\s+BOND)[\s:.-]+([^;\n\r]{4,50})/i,
      /\b(PERFORMANCE\s+BOND|TENDER\s+BOND|BID\s+BOND|ADVANCE\s+PAYMENT\s+BOND|RETENTION\s+BOND)\b/i,
    ],
  },

  // ── Money Insurance ──
  {
    key: "transitLimitAot",
    section: "money",
    type: "currency",
    anchors: ["MONEY IN TRANSIT", "CASH IN TRANSIT", "ANY ONE TRANSIT", "LIMIT ANY ONE CARRY"],
    patterns: [
      /(?:MONEY\s+IN\s+TRANSIT|CASH\s+IN\s+TRANSIT|ANY\s+ONE\s+TRANSIT)[\s:.-]+(?:RM|S\$|AED|₹|\$|£)?\s*([0-9,]+(?:\.[0-9]{2})?)/i,
    ],
  },
  {
    key: "safeLimitOutsideHours",
    section: "money",
    type: "currency",
    anchors: ["MONEY IN SAFE", "CASH IN SAFE", "IN LOCKED SAFE", "SAFE LIMIT OUTSIDE HOURS"],
    patterns: [
      /(?:MONEY\s+IN\s+SAFE|CASH\s+IN\s+SAFE|IN\s+LOCKED\s+SAFE|SAFE\s+LIMIT)[\s:.-]+(?:RM|S\$|AED|₹|\$|£)?\s*([0-9,]+(?:\.[0-9]{2})?)/i,
    ],
  },

  // ── General Policy Header & Financials ──
  {
    key: "policyNumber",
    section: "setup",
    type: "text",
    anchors: ["POLICY NO", "POLICY NUMBER", "CONTRACT NO", "SCHEDULE NO", "COVER NOTE NO", "SLIP NO"],
    patterns: [
      /(?:POLICY\s+NO(?:[.:])?|POLICY\s+NUMBER|CONTRACT\s+NO|SCHEDULE\s+NO|SLIP\s+NO)[\s:.-]+([A-Z0-9/-]{6,35})/i,
    ],
  },
  {
    key: "effectiveDate",
    section: "setup",
    type: "date",
    anchors: ["PERIOD OF INSURANCE", "EFFECTIVE DATE", "FROM", "COMMENCEMENT DATE", "INCEPTION DATE"],
    patterns: [
      /(?:EFFECTIVE\s+DATE|COMMENCEMENT\s+DATE|INCEPTION\s+DATE|PERIOD\s+OF\s+INSURANCE\s*[:.-]\s*FROM)[\s:.-]+([0-9]{1,2}[-/.][0-9]{1,2}[-/.][0-9]{2,4}|[0-9]{4}[-/.][0-9]{1,2}[-/.][0-9]{1,2})/i,
      /FROM\s+([0-9]{1,2}[-/.][0-9]{1,2}[-/.][0-9]{2,4})\s+TO/i,
    ],
  },
  {
    key: "expiryDate",
    section: "setup",
    type: "date",
    anchors: ["EXPIRY DATE", "EXPIRATION DATE", "TO", "END DATE"],
    patterns: [
      /(?:EXPIRY\s+DATE|EXPIRATION\s+DATE|END\s+DATE)[\s:.-]+([0-9]{1,2}[-/.][0-9]{1,2}[-/.][0-9]{2,4}|[0-9]{4}[-/.][0-9]{1,2}[-/.][0-9]{1,2})/i,
      /TO\s+([0-9]{1,2}[-/.][0-9]{1,2}[-/.][0-9]{2,4})\s+(?:\(BOTH\s+DATES|\(12:00|MIDNIGHT)/i,
    ],
  },
  {
    key: "premiumAmount",
    section: "setup",
    type: "currency",
    anchors: ["GROSS PREMIUM", "ANNUAL PREMIUM", "BASIC PREMIUM", "PREMIUM DUE"],
    patterns: [
      /(?:GROSS\s+PREMIUM|ANNUAL\s+PREMIUM|BASIC\s+PREMIUM|PREMIUM\s+DUE)[\s:.-]+(?:RM|S\$|AED|₹|\$|£)?\s*([0-9,]+(?:\.[0-9]{2})?)/i,
    ],
  },
  {
    key: "taxAmount",
    section: "setup",
    type: "currency",
    anchors: ["SERVICE TAX", "SST", "GST", "VAT", "TAX AMOUNT"],
    patterns: [
      /(?:SERVICE\s+TAX|SST|GST|VAT|TAX\s+AMOUNT)[\s:.-]+(?:RM|S\$|AED|₹|\$|£)?\s*([0-9,]+(?:\.[0-9]{2})?)/i,
    ],
  },
  {
    key: "stampDuty",
    section: "setup",
    type: "currency",
    anchors: ["STAMP DUTY", "DUTY STAMP"],
    patterns: [
      /(?:STAMP\s+DUTY|DUTY\s+STAMP)[\s:.-]+(?:RM|S\$|AED|₹|\$|£)?\s*([0-9,]+(?:\.[0-9]{2})?)/i,
    ],
  },
  {
    key: "totalDue",
    section: "setup",
    type: "currency",
    anchors: ["TOTAL DUE", "TOTAL PAYABLE", "AMOUNT PAYABLE", "TOTAL AMOUNT"],
    patterns: [
      /(?:TOTAL\s+DUE|TOTAL\s+PAYABLE|AMOUNT\s+PAYABLE|TOTAL\s+PREMIUM\s+DUE)[\s:.-]+(?:RM|S\$|AED|₹|\$|£)?\s*([0-9,]+(?:\.[0-9]{2})?)/i,
    ],
  },
];

/**
 * 4. Dropdown Normalization Dictionaries matching UI 1:1
 */
export const DROPDOWN_NORMALIZERS: Record<string, Record<string, string[]>> = {
  // PelSure Industry types
  industryType: {
    "Construction": ["CONSTRUCTION", "CIVIL WORKS", "BUILDER", "CONTRACTOR", "EARTHWORKS", "INFRASTRUCTURE", "DEMOLITION", "PILING", "RENOVATION"],
    "Manufacturing": ["MANUFACTURING", "FACTORY", "ASSEMBLY", "FABRICATION", "PROCESSING", "PLANT", "PRODUCTION"],
    "Trading": ["TRADING", "IMPORT & EXPORT", "IMPORT", "EXPORT", "WHOLESALER", "COMMODITIES", "GENERAL TRADING"],
    "Retail": ["RETAIL", "SHOP", "STORE", "SUPERMARKET", "MINI MARKET", "OUTLET", "BOUTIQUE", "MERCHANDISE"],
    "Wholesale & Distribution": ["WHOLESALE", "DISTRIBUTOR", "DISTRIBUTION", "SUPPLIER", "STOCKIST"],
    "Logistics & Warehousing": ["WAREHOUSE", "WAREHOUSING", "STORAGE", "DEPOT", "COLD STORAGE", "CONTAINER YARD"],
    "Logistics & Transport": ["TRANSPORT", "TRANSPORTATION", "HAULAGE", "FREIGHT", "FORWARDING", "CARRIER", "SHIPPING", "DELIVERY", "FLEET"],
    "F&B / Restaurant": ["F&B", "RESTAURANT", "CAFE", "FOOD & BEVERAGE", "CATERING", "BAKERY", "EATERY", "BAR", "COFFEE SHOP"],
    "IT / Technology": ["IT", "SOFTWARE", "TECHNOLOGY", "TECH", "DIGITAL", "CONSULTING (IT)", "SAAS", "ELECTRONICS", "TELECOM"],
    "Professional Services": ["CONSULTANCY", "ACCOUNTING", "LEGAL", "AUDIT", "ADVISORY", "ENGINEERING CONSULTANT", "ARCHITECT", "MANAGEMENT"],
    "Healthcare": ["HOSPITAL", "CLINIC", "HEALTHCARE", "MEDICAL", "DENTAL", "PHARMACY", "NURSING", "DIAGNOSTIC", "LABORATORY"],
    "Property & Real Estate": ["REAL ESTATE", "PROPERTY", "DEVELOPER", "PROPERTY MANAGEMENT", "LEASING", "LANDLORD"],
    "Education": ["SCHOOL", "COLLEGE", "UNIVERSITY", "EDUCATION", "ACADEMY", "KINDERGARTEN", "TUITION"],
    "Agriculture": ["AGRICULTURE", "PLANTATION", "FARM", "FARMING", "FISHERY", "LIVESTOCK", "TIMBER"],
    "General Commercial": ["COMMERCIAL", "OFFICE", "CORPORATE", "HOLDINGS", "GENERAL BUSINESS", "SERVICES"],
  },

  constructionType: {
    "Concrete": ["CONCRETE", "REINFORCED CONCRETE", "RC", "CLASS 1A", "CLASS 1", "FIREPROOF"],
    "Steel Frame": ["STEEL", "STEEL FRAME", "METAL FRAME", "STRUCTURAL STEEL"],
    "Masonry": ["BRICK", "BRICKWALL", "MASONRY", "CONCRETE BLOCK", "STONE"],
    "Frame": ["TIMBER", "WOOD", "WOODEN", "FRAME", "COMBUSTIBLE"],
    "Mixed": ["MIXED", "COMPOSITE", "COMBINED MATERIALS"],
  },

  roofType: {
    "Metal": ["METAL", "CORRUGATED METAL", "METAL DECK", "TIN", "STEEL"],
    "Tile": ["TILE", "CLAY TILE", "CONCRETE TILE", "TILED"],
    "Flat/EPDM": ["FLAT", "CONCRETE SLAB", "EPDM", "MEMBRANE", "TAR & GRAVEL"],
    "Asphalt Shingle": ["ASPHALT", "SHINGLE", "COMPOSITION SHINGLE"],
    "Mixed": ["MIXED ROOF", "COMBINED"],
  },

  sprinklerSystem: {
    "Full": ["FULL", "FULLY SPRINKLERED", "100%", "STANDARD SPRINKLER INSTALLATION"],
    "Partial": ["PARTIAL", "PARTIALLY SPRINKLERED", "SOME AREAS"],
    "None": ["NONE", "NO SPRINKLER", "UNPROTECTED", "NIL"],
  },

  securityGuards: {
    "24/7": ["24/7", "24 HOURS", "DAY & NIGHT", "ROUND THE CLOCK", "CONTINUOUS GUARD"],
    "Night Only": ["NIGHT ONLY", "NIGHT WATCHMAN", "AFTER HOURS"],
    "None": ["NONE", "NO GUARD", "UNATTENDED"],
  },

  instituteClause: {
    "Institute Cargo Clauses (A)": ["CLAUSE (A)", "CLAUSES (A)", "ICC (A)", "ALL RISKS", "INSTITUTE CARGO CLAUSES (A)"],
    "Institute Cargo Clauses (B)": ["CLAUSE (B)", "CLAUSES (B)", "ICC (B)", "WA", "INSTITUTE CARGO CLAUSES (B)"],
    "Institute Cargo Clauses (C)": ["CLAUSE (C)", "CLAUSES (C)", "ICC (C)", "FPA", "INSTITUTE CARGO CLAUSES (C)"],
    "Institute Air Cargo Clauses": ["AIR CARGO", "INSTITUTE AIR", "AIR FREIGHT CLAUSES"],
  },

  bondType: {
    "Performance Bond": ["PERFORMANCE", "CONTRACT PERFORMANCE", "EXECUTION BOND"],
    "Tender / Bid Bond": ["TENDER", "BID", "TENDER GUARANTEE", "EARNEST MONEY"],
    "Advance Payment Guarantee": ["ADVANCE PAYMENT", "MOBILIZATION", "ADVANCE MOBILISATION"],
    "Retention Sum Bond": ["RETENTION", "RETENTION SUM", "RETENTION MONEY"],
    "Maintenance Bond": ["MAINTENANCE", "DEFECT LIABILITY BOND"],
  },

  statutoryAct: {
    "Workmen's Compensation Act 1952": ["WCA 1952", "WORKMEN'S COMPENSATION ACT 1952", "WCA", "AKTA 1952"],
    "Work Injury Compensation (WICA 2019)": ["WICA 2019", "WICA", "MOM WICA", "WORK INJURY COMPENSATION ACT"],
    "Employees' Compensation Act 1923": ["EMPLOYEES COMPENSATION 1923", "ECA 1923", "INDIAN EC ACT"],
    "FWCS / SKHPPA Statutory": ["FWCS", "SKHPPA", "FOREIGN WORKER SCHEME"],
    "Employers' Liability Act": ["EMPLOYERS LIABILITY ACT", "EL COMPULSORY", "COMMON LAW"],
  },

  professionDiscipline: {
    "Architects & Engineers": ["ARCHITECT", "ENGINEER", "CIVIL ENGINEER", "STRUCTURAL", "CONSULTING ENGINEER"],
    "IT & Software Providers": ["IT", "SOFTWARE", "SAAS", "TECHNOLOGY PROVIDER", "DEVELOPER", "TECH VENDOR"],
    "Management Consultants": ["CONSULTANT", "MANAGEMENT CONSULTING", "STRATEGY ADVISOR"],
    "Accountants & Auditors": ["ACCOUNTANT", "AUDITOR", "BOOKKEEPER", "CHARTERED ACCOUNTANT", "CPA"],
    "Legal Counsel / Lawyers": ["LAWYER", "ADVOCATE", "SOLICITOR", "LEGAL COUNSEL", "ATTORNEY"],
    "Real Estate Agents / Valuers": ["REAL ESTATE", "PROPERTY AGENT", "VALUER", "ESTATE AGENT"],
  },

  corporateStructure: {
    "Private Limited": ["SDN BHD", "PTE LTD", "PRIVATE LIMITED", "LLC", "LTD", "LIMITED LIABILITY COMPANY"],
    "Public Listed": ["BHD", "PLC", "PUBLIC LISTED", "CORP", "INC", "LISTED"],
    "Non-Profit / Society": ["NGO", "NON-PROFIT", "SOCIETY", "FOUNDATION", "CHARITY", "ASSOCIATION"],
  },

  specialtyDiscipline: {
    "General Practitioner": ["GP", "GENERAL PRACTITIONER", "FAMILY MEDICINE", "PRIMARY CARE"],
    "Obstetrician & Gynaecologist": ["OBGYN", "O&G", "GYNAECOLOGY", "OBSTETRICS"],
    "Orthopaedic Surgeon": ["ORTHOPAEDIC", "ORTHO", "BONE SPECIALIST"],
    "Anaesthesiologist": ["ANAESTHETIST", "ANAESTHESIOLOGY", "SEDATION"],
    "Paediatrician": ["PAEDIATRICIAN", "PEDIATRIC", "CHILD SPECIALIST"],
    "Aesthetic Practitioner": ["AESTHETIC", "COSMETIC", "DERMATOLOGY"],
    "General Surgeon": ["SURGEON", "GENERAL SURGERY"],
    "Radiologist": ["RADIOLOGY", "IMAGING", "X-RAY SPECIALIST"],
    "Dentist": ["DENTIST", "DENTAL SURGEON", "ORTHODONTIST"],
  },
};

/**
 * 5. Deterministic Commercial Document Classifier
 */
export function classifyCommercialLOB(text: string): {
  policyType: string;
  family: CommercialFamily;
  confidence: "HIGH" | "MEDIUM" | "LOW";
  matchedRule: string;
} {
  const upper = String(text || "").toUpperCase();

  // Iterate over each commercial class and inspect synonyms
  for (const [pType, meta] of Object.entries(COMMERCIAL_CLASSES)) {
    for (const syn of meta.synonyms) {
      if (upper.includes(syn)) {
        return {
          policyType: pType,
          family: meta.family,
          confidence: "HIGH",
          matchedRule: `Exact synonym: "${syn}"`,
        };
      }
    }
  }

  // Secondary structural checks based on domain-specific vocabulary
  if (upper.includes("CONTRACT SUM") || upper.includes("DEFECT LIABILITY PERIOD") || upper.includes("WORKS SITE")) {
    return { policyType: "Contractor's All Risk (CAR)", family: "engineering", confidence: "MEDIUM", matchedRule: "Engineering keywords" };
  }
  if (upper.includes("PORT OF LOADING") || upper.includes("BILL OF LADING") || upper.includes("CONVEYANCE") || upper.includes("PORT OF DISCHARGE")) {
    return { policyType: "Marine Cargo", family: "marine", confidence: "MEDIUM", matchedRule: "Marine transit keywords" };
  }
  if (upper.includes("WAGES") && (upper.includes("WORKFORCE") || upper.includes("WORKMEN") || upper.includes("CLERICAL"))) {
    return { policyType: "Workmen's Compensation", family: "workforce", confidence: "MEDIUM", matchedRule: "Workforce keywords" };
  }
  if (upper.includes("RETROACTIVE DATE") || upper.includes("CLAIMS MADE") || upper.includes("PROFESSIONAL SERVICES")) {
    return { policyType: "Professional Indemnity (PI)", family: "liability_pi", confidence: "MEDIUM", matchedRule: "PI liability keywords" };
  }
  if (upper.includes("DIRECTORS") && upper.includes("OFFICERS") && upper.includes("MANAGEMENT LIABILITY")) {
    return { policyType: "Directors & Officers (D&O)", family: "liability_do", confidence: "MEDIUM", matchedRule: "D&O keywords" };
  }
  if (upper.includes("GUARANTEE SUM") || upper.includes("BOND AMOUNT") || upper.includes("SURETY")) {
    return { policyType: "Performance Bond", family: "bonds", confidence: "MEDIUM", matchedRule: "Surety bond keywords" };
  }
  if (upper.includes("CASH IN TRANSIT") || upper.includes("MONEY IN SAFE") || upper.includes("CASH IN SAFE")) {
    return { policyType: "Money Insurance", family: "money", confidence: "MEDIUM", matchedRule: "Money keywords" };
  }
  if (upper.includes("TRADE CREDIT") || upper.includes("ACCOUNTS RECEIVABLE") || upper.includes("INSURABLE TURNOVER")) {
    return { policyType: "Trade Credit Insurance", family: "credit", confidence: "MEDIUM", matchedRule: "Trade Credit keywords" };
  }

  // Fallback to Commercial Combined Package
  return {
    policyType: "Commercial Combined Package",
    family: "property_package",
    confidence: "LOW",
    matchedRule: "Default Commercial fallback",
  };
}

/**
 * 6. Helper: Clean Numbers & Currency
 */
export function cleanCurrency(val: any): number {
  if (typeof val === "number") return val;
  if (!val) return 0;
  const cleaned = String(val).replace(/[^0-9.]/g, "");
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
}

/**
 * 7. Helper: Normalize Dropdown Text
 */
export function normalizeDropdownValue(field: string, rawText: string): string {
  if (!rawText) return "";
  const normalizer = DROPDOWN_NORMALIZERS[field];
  if (!normalizer) return rawText.trim();

  const upper = rawText.toUpperCase().trim();
  for (const [canonicalVal, aliasList] of Object.entries(normalizer)) {
    for (const alias of aliasList) {
      if (upper.includes(alias)) {
        return canonicalVal;
      }
    }
  }
  return rawText.trim();
}

/**
 * 8. Master Commercial Extractor
 */
export function extractCommercialDocumentFields(text: string, region: string = "MY"): Record<string, any> {
  const extracted: Record<string, any> = {};
  const upper = String(text || "");

  // 1. Identify Policy LOB & Family
  const classification = classifyCommercialLOB(text);
  extracted.policyType = classification.policyType;
  extracted.commercialFamily = classification.family;

  // 2. Extract using field patterns
  for (const def of COMMERCIAL_FIELD_DICTIONARY) {
    let matchedValue: string | null = null;

    for (const regex of def.patterns) {
      const match = upper.match(regex);
      if (match && match[1]) {
        matchedValue = match[1].trim();
        break;
      }
    }

    if (matchedValue) {
      if (def.type === "currency" || def.type === "number") {
        extracted[def.key] = cleanCurrency(matchedValue);
      } else if (def.type === "dropdown") {
        extracted[def.key] = normalizeDropdownValue(def.key, matchedValue);
      } else {
        extracted[def.key] = matchedValue;
      }
    }
  }

  return extracted;
}
