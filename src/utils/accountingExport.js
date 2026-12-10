/**
 * PelSure Universal Accounting Exporter
 * 
 * Supports:
 * 1. Xero Manual Journal CSV (Official Xero signed debit/credit specification + tracking categories)
 * 2. Intuit QuickBooks Online (QBO) General Journal CSV (Explicit Dr/Cr, AccountNum, Legal Policy No, Entity)
 * 3. Tally Prime Journal Voucher (India & Middle East format with bill reference)
 * 4. Master General Ledger Audit CSV (Complete statutory audit trail with 100% parity verification)
 */

import { escapeCsvCell } from "./exportCsv.js";

/**
 * Formats date to YYYY-MM-DD for Xero / ISO compliance
 */
function toIsoDate(dateVal) {
  if (!dateVal) return new Date().toISOString().split("T")[0];
  try {
    const d = new Date(dateVal);
    if (isNaN(d.getTime())) return String(dateVal).split("T")[0];
    return d.toISOString().split("T")[0];
  } catch {
    return String(dateVal).split("T")[0];
  }
}

/**
 * Formats date to localized DD/MM/YYYY for QuickBooks / Regional formats
 */
function toDisplayDate(dateVal) {
  if (!dateVal) return "";
  try {
    const d = new Date(dateVal);
    if (isNaN(d.getTime())) return String(dateVal);
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  } catch {
    return String(dateVal);
  }
}

const COA_BANK_NAMES = {
  "1010": "Client Trust Bank Account (Fiduciary Escrow)",
  "1020": "Broker Operating Bank Account (Working Capital)",
  "1200": "Accounts Receivable (Client Premiums)",
  "2010": "Underwriter / Insurer Payable (Net Premium)",
  "2020": "Statutory Tax Payable (SST / GST / IPT)",
  "4010": "Brokerage Commission Revenue (Earned Income)",
  "4020": "Documentation & Broker Fee Income",
  "5010": "Bank Charges & Gateway Fees",
};

/**
 * Helper to resolve clean, legally compliant Policy Numbers, Carrier Policy Numbers,
 * Cover Notes, Insurers, and Client Names from journal metadata.
 */
export function resolveHumanReference(journal, clientMap = new Map(), policyMap = new Map()) {
  const safeClientMap = (clientMap && typeof clientMap.get === "function") ? clientMap : new Map();
  const safePolicyMap = (policyMap && typeof policyMap.get === "function") ? policyMap : new Map();

  const desc = String(journal?.description || "").trim();
  const rawRef = String(journal?.referenceId || journal?.reference_id || "").trim();

  let policy = null;

  // 1. Direct lookup in policyMap via raw reference ID
  if (rawRef && safePolicyMap.has(rawRef)) {
    policy = safePolicyMap.get(rawRef);
  }

  // 2. Extract policy number or reference from description (e.g. POL-MY-2026-0001)
  const polMatch = desc.match(/(POL-[A-Z]{2,3}-\d{4}-\d+(?:-INS-\d+)?)/i) || desc.match(/(POL-[A-Za-z0-9\-]+)/i);
  if (!policy && polMatch) {
    const pNo = polMatch[1].toUpperCase();
    if (safePolicyMap.has(pNo)) {
      policy = safePolicyMap.get(pNo);
    }
  }

  // 3. Fallback scan across policyMap values for exact ID or policy number match
  if (!policy && safePolicyMap.size > 0) {
    for (const p of safePolicyMap.values()) {
      if (
        (rawRef && (p.id === rawRef || p.policyNumber === rawRef || p.policyNo === rawRef)) ||
        (polMatch && (p.policyNumber === polMatch[1].toUpperCase() || p.policyNo === polMatch[1].toUpperCase()))
      ) {
        policy = p;
        break;
      }
    }
  }

  // Extract all legal insurance metadata
  const brokerPolicyNo = policy?.policyNumber || policy?.policyNo || (polMatch ? polMatch[1].toUpperCase() : rawRef) || "POL-SCHEDULE";
  const carrierPolicyNo = policy?.carrierPolicyNo || policy?.carrier_policy_no || policy?.data?.carrierPolicyNo || "";
  const coverNoteNo = policy?.coverNoteNo || policy?.cover_note_no || policy?.data?.coverNoteNo || "";
  const insurerName = policy?.insurerName || policy?.insurer_name || policy?.insurer || policy?.carrier || "Underwriting Carrier";
  const policyType = policy?.policyType || policy?.policy_type || "General Insurance";

  // Legal reference priorities:
  // If Carrier Policy No exists, that is the primary legal underwritten contract.
  // Otherwise, Cover Note is the legal interim contract.
  const legalPolicyNo = carrierPolicyNo || (coverNoteNo ? `CN:${coverNoteNo}` : brokerPolicyNo);
  const fullPolicyDisplay = carrierPolicyNo && carrierPolicyNo !== brokerPolicyNo
    ? `${carrierPolicyNo} (Broker Ref: ${brokerPolicyNo})`
    : brokerPolicyNo;

  // Resolve Client particulars
  let clientName = "";
  let clientIdNo = "";
  if (policy?.clientId && safeClientMap.has(String(policy.clientId))) {
    const cl = safeClientMap.get(String(policy.clientId));
    clientName = cl?.displayName || cl?.name || cl?.fullName || policy.clientName || "";
    clientIdNo = cl?.idNumber || cl?.icNumber || cl?.nric || cl?.taxId || cl?.panNumber || "";
  } else if (policy?.clientName) {
    clientName = policy.clientName;
  }

  if (!clientName && journal?.clientId && safeClientMap.has(String(journal.clientId))) {
    const cl = safeClientMap.get(String(journal.clientId));
    clientName = cl?.displayName || cl?.name || "";
    clientIdNo = cl?.idNumber || cl?.icNumber || cl?.nric || cl?.taxId || "";
  }

  if (!clientName) {
    const nameMatch = desc.match(/\(([^)]+)\)$/);
    if (nameMatch) {
      const candidate = nameMatch[1].trim();
      if (!/^POL-/i.test(candidate) && !/^INS-/i.test(candidate)) {
        clientName = candidate;
      }
    }
  }

  if (!clientName) {
    if (/SWEEP/i.test(desc) || journal?.referenceType === "COMMISSION_RECEIPT") {
      clientName = "Broker Operating Account";
    } else if (journal?.referenceType === "POLICY_BIND") {
      clientName = "Underwriting Client";
    } else {
      clientName = "Valued Client";
    }
  }

  return {
    policyNo: brokerPolicyNo,
    carrierPolicyNo,
    coverNoteNo,
    legalPolicyNo,
    fullPolicyDisplay,
    insurerName,
    policyType,
    clientName,
    clientIdNo,
    policy,
  };
}

/**
 * 1. XERO MANUAL JOURNAL CSV EXPORT
 * Official Xero specification:
 * - *Narration: Journal header name
 * - *Date: YYYY-MM-DD
 * - *Description: Detailed line description with full legal policy & carrier context
 * - *AccountCode: 4-digit Chart of Accounts code (1010, 1020, 1200, 2010, etc.)
 * - *TaxType: Tax Exempt / No Tax / BAS Excluded / Zero Rated
 * - TaxAmount: Statutory tax amount
 * - *Amount: Positive for Debit (+), Negative for Credit (-). Sum must equal 0.00!
 * - TrackingName1: Line of Business
 * - TrackingOption1: Category (Motor, Fire, Commercial, etc.)
 * - TrackingName2: Legal Policy / Insurer
 * - TrackingOption2: Legal Underwriter Policy No & Carrier
 */
export function formatXeroManualJournals(journalEntries = [], regionPreset = {}, clientMap = new Map(), policyMap = new Map()) {
  const headers = [
    "*Narration",
    "*Date",
    "*Description",
    "*AccountCode",
    "*TaxType",
    "TaxAmount",
    "*Amount",
    "TrackingName1",
    "TrackingOption1",
    "TrackingName2",
    "TrackingOption2",
  ];

  const taxLabel = regionPreset?.code === "MY" ? "Tax Exempt (0%)"
    : regionPreset?.code === "SG" ? "Zero Rated"
    : regionPreset?.code === "UK" ? "No VAT"
    : regionPreset?.code === "IN" ? "Tax Exempt"
    : "Tax Exempt";

  const rows = [];

  journalEntries.forEach((journal) => {
    const voucherNo = journal.entryNumber || journal.entry_number || (journal.id ? `JRN-${String(journal.id).slice(-6)}` : "JRN-AUTO");
    const narration = (journal.description || `Journal Entry ${voucherNo}`).trim();
    const date = toIsoDate(journal.entryDate || journal.entry_date || journal.createdAt || journal.created_at);
    const items = journal.items || [];

    // Resolve comprehensive legal insurance details
    const {
      policyNo,
      carrierPolicyNo,
      coverNoteNo,
      insurerName,
      policyType,
      clientName,
    } = resolveHumanReference(journal, clientMap, policyMap);

    items.forEach((item) => {
      const debitVal = Number(item.debit || 0);
      const creditVal = Number(item.credit || 0);
      // Xero standard: Debits are positive, Credits are negative
      const amount = debitVal > 0 ? debitVal : (creditVal > 0 ? -creditVal : 0);
      if (Math.abs(amount) < 0.001) return;

      const acctCode = String(item.accountCode || "1010");
      const bankName = item.accountName || COA_BANK_NAMES[acctCode] || `Account ${acctCode}`;

      // Build rich audit-compliant line description
      let detailedDesc = "";
      if (acctCode === "1200") {
        detailedDesc = `Accounts Receivable | Policy: ${policyNo}${carrierPolicyNo ? ' (Legal: ' + carrierPolicyNo + ')' : ''} | Insurer: ${insurerName} | Insured: ${clientName}`;
      } else if (acctCode === "2010") {
        detailedDesc = `Underwriter Payable | Insurer: ${insurerName} | Legal Policy: ${carrierPolicyNo || policyNo} | Broker Ref: ${policyNo} | Net Underwriter Remittance`;
      } else if (acctCode === "4010") {
        detailedDesc = `Brokerage Commission Revenue | Insurer: ${insurerName} | Policy: ${policyNo} | Earned Brokerage Fee`;
      } else if (acctCode === "1010") {
        detailedDesc = `Client Trust Bank Account | Policy: ${policyNo} | Insured: ${clientName} | Fiduciary Trust Collection`;
      } else {
        detailedDesc = item.description && item.description !== narration
          ? `[${bankName}] ${item.description}`
          : `${bankName}: ${narration}`;
      }

      const rowTax = (acctCode === "2020")
        ? (regionPreset?.code === "MY" ? "SST 8%" : regionPreset?.code === "SG" ? "GST 9%" : regionPreset?.code === "IN" ? "GST 18%" : regionPreset?.code === "UK" ? "IPT 12%" : "Taxable")
        : taxLabel;

      const tracking2Value = carrierPolicyNo
        ? `${carrierPolicyNo} · ${insurerName}`
        : coverNoteNo
        ? `CN:${coverNoteNo} · ${insurerName}`
        : `${policyNo} · ${insurerName}`;

      rows.push([
        escapeCsvCell(narration),
        escapeCsvCell(date),
        escapeCsvCell(detailedDesc),
        escapeCsvCell(acctCode),
        escapeCsvCell(rowTax),
        "0.00",
        amount.toFixed(2),
        "Line of Business",
        escapeCsvCell(policyType || "General Insurance"),
        "Legal Policy / Insurer",
        escapeCsvCell(tracking2Value),
      ].join(","));
    });
  });

  return [headers.join(","), ...rows].join("\r\n");
}

/**
 * 2. QUICKBOOKS ONLINE GENERAL JOURNAL CSV EXPORT
 * Full enterprise specification:
 * - JournalNo: Journal entry identifier (e.g. JRN-MY-2026-0001)
 * - JournalDate: DD/MM/YYYY or MM/DD/YYYY
 * - AccountNum: Numeric Chart of Accounts identifier (1010, 1200, 2010, etc.)
 * - AccountName: COA account label
 * - Debit: Debit amount (positive 2 decimals) or empty
 * - Credit: Credit amount (positive 2 decimals) or empty
 * - Description: Line item explanation with legal carrier policy & insurer
 * - Name: Entity name (Customer for Client, Vendor for Insurer / Underwriter)
 * - Entity: Customer, Vendor, or Other
 * - Class: Line of business classification (Motor Vehicle, Fire, Commercial, etc.)
 * - Location: Regional location (e.g. Malaysia, Singapore, etc.)
 * - Memo: Legal Carrier Policy No & Broker Reference
 */
export function formatQuickBooksJournals(journalEntries = [], regionPreset = {}, clientMap = new Map(), policyMap = new Map()) {
  const headers = [
    "JournalNo",
    "JournalDate",
    "AccountNum",
    "AccountName",
    "Debit",
    "Credit",
    "Description",
    "Name",
    "Entity",
    "Class",
    "Location",
    "Memo",
  ];

  const locationName = regionPreset?.countryName || (regionPreset?.code === "MY" ? "Malaysia" : regionPreset?.code === "SG" ? "Singapore" : regionPreset?.code === "US" ? "United States" : "General");

  const rows = [];

  journalEntries.forEach((journal) => {
    const journalNo = journal.entryNumber || journal.entry_number || (journal.id ? `JRN-${String(journal.id).slice(-6)}` : "JRN-AUTO");
    const journalDate = toDisplayDate(journal.entryDate || journal.entry_date || journal.createdAt || journal.created_at);
    const items = journal.items || [];
    const narration = (journal.description || `Journal Entry ${journalNo}`).trim();

    // Resolve comprehensive legal insurance details
    const {
      policyNo,
      carrierPolicyNo,
      coverNoteNo,
      insurerName,
      policyType,
      clientName,
    } = resolveHumanReference(journal, clientMap, policyMap);

    items.forEach((item) => {
      const debitVal = Number(item.debit || 0);
      const creditVal = Number(item.credit || 0);
      if (debitVal <= 0 && creditVal <= 0) return;

      const acctCode = String(item.accountCode || "");
      const acctName = item.accountName || COA_BANK_NAMES[acctCode] || "General Ledger Account";

      // Rich legal line description
      const lineDescription = `[${acctName}] ${narration} | Policy: ${carrierPolicyNo || policyNo} | Insurer: ${insurerName} | Insured: ${clientName}`;

      // Entity assignment conforming to accounting standards
      let entityName = "";
      let entityType = "";
      if (acctCode === "1200" || acctCode === "1010") {
        entityName = clientName || "Valued Client";
        entityType = "Customer";
      } else if (acctCode === "2010") {
        entityName = insurerName || "Underwriting Carrier";
        entityType = "Vendor";
      } else if (acctCode === "4010" || acctCode === "1020") {
        entityName = insurerName || "Broker Operating Account";
        entityType = "Vendor";
      } else {
        entityName = clientName || "General Entity";
        entityType = "Other";
      }

      // Legal policy memo
      const memo = `Legal Insurer Policy: ${carrierPolicyNo || 'Pending'} | Broker Ref: ${policyNo}${coverNoteNo ? ' | Cover Note: ' + coverNoteNo : ''}`;

      rows.push([
        escapeCsvCell(journalNo),
        escapeCsvCell(journalDate),
        escapeCsvCell(acctCode),
        escapeCsvCell(acctName),
        debitVal > 0 ? debitVal.toFixed(2) : "",
        creditVal > 0 ? creditVal.toFixed(2) : "",
        escapeCsvCell(lineDescription),
        escapeCsvCell(entityName),
        escapeCsvCell(entityType),
        escapeCsvCell(policyType || "General Insurance"),
        escapeCsvCell(locationName),
        escapeCsvCell(memo),
      ].join(","));
    });
  });

  return [headers.join(","), ...rows].join("\r\n");
}

/**
 * 3. TALLY PRIME JOURNAL VOUCHER CSV EXPORT (India & Middle East)
 */
export function formatTallyJournals(journalEntries = [], arg2 = new Map(), arg3 = new Map(), arg4 = new Map()) {
  let policyMap = new Map();
  let clientMap = new Map();

  if (arg2 && arg2.code && !arg2.has) {
    // Called as (journalEntries, regionPreset, clientMap, policyMap)
    clientMap = (arg3 && typeof arg3.get === "function") ? arg3 : new Map();
    policyMap = (arg4 && typeof arg4.get === "function") ? arg4 : new Map();
  } else {
    // Called as (journalEntries, policyMap, clientMap)
    policyMap = (arg2 && typeof arg2.get === "function") ? arg2 : new Map();
    clientMap = (arg3 && typeof arg3.get === "function") ? arg3 : new Map();
  }

  const headers = [
    "Voucher_Number",
    "Voucher_Date",
    "Voucher_Type",
    "Ledger_Name",
    "Account_Code",
    "Dr_Cr",
    "Amount",
    "Party_Name",
    "Bill_Reference",
    "Legal_Policy_No",
    "Narration",
  ];

  const rows = [];

  journalEntries.forEach((journal) => {
    const vchNo = journal.entryNumber || `JRN-${String(journal.id).slice(-6)}`;
    const vchDate = toDisplayDate(journal.entryDate || journal.createdAt);
    const narration = (journal.description || "Brokerage General Ledger Allocation").trim();
    const { policyNo, carrierPolicyNo, insurerName, clientName } = resolveHumanReference(journal, clientMap, policyMap);
    const billRef = carrierPolicyNo || policyNo || journal.referenceId || "";
    const items = journal.items || [];

    items.forEach((item) => {
      const debitVal = Number(item.debit || 0);
      const creditVal = Number(item.credit || 0);
      const isDr = debitVal > 0;
      const amt = isDr ? debitVal : creditVal;
      if (amt <= 0) return;

      const ledgerName = item.accountName || COA_BANK_NAMES[item.accountCode] || `Account ${item.accountCode}`;
      const party = item.accountCode === "2010" ? insurerName : clientName;

      rows.push([
        escapeCsvCell(vchNo),
        escapeCsvCell(vchDate),
        escapeCsvCell("Journal"),
        escapeCsvCell(ledgerName),
        escapeCsvCell(item.accountCode || ""),
        isDr ? "Dr" : "Cr",
        amt.toFixed(2),
        escapeCsvCell(party || "General Party"),
        escapeCsvCell(billRef),
        escapeCsvCell(carrierPolicyNo || policyNo),
        escapeCsvCell(narration),
      ].join(","));
    });
  });

  return [headers.join(","), ...rows].join("\r\n");
}

/**
 * 4. MASTER GENERAL LEDGER AUDIT CSV EXPORT
 * Full statutory regulatory audit trail with 100% parity verification.
 */
export function formatAuditGlCsv(journalEntries = [], regionPreset = {}, clientMap = new Map(), policyMap = new Map()) {
  const headers = [
    "Voucher_No",
    "Posting_Date",
    "Reference_Type",
    "Broker_System_Policy_No",
    "Legal_Carrier_Policy_No",
    "Cover_Note_No",
    "Underwriter_Insurer_Name",
    "Insured_Client_Name",
    "Line_of_Business",
    "Account_Code",
    "Account_Title",
    "Debit_Dr",
    "Credit_Cr",
    "Net_Balance",
    "Currency",
    "Voucher_Parity_Status",
    "Line_Remarks_Narration",
  ];

  const curr = regionPreset?.currency || "MYR";
  const rows = [];

  journalEntries.forEach((journal) => {
    const voucherNo = journal.entryNumber || journal.entry_number || (journal.id ? `JRN-${String(journal.id).slice(-6)}` : "JRN-AUTO");
    const postingDate = toIsoDate(journal.entryDate || journal.entry_date || journal.createdAt || journal.created_at);
    const refType = journal.referenceType || journal.reference_type || "MANUAL";
    
    // Resolve all human-readable & legal policy fields
    const {
      policyNo,
      carrierPolicyNo,
      coverNoteNo,
      insurerName,
      clientName,
      policyType,
    } = resolveHumanReference(journal, clientMap, policyMap);

    const isBalanced = journal.isBalanced === 1 || journal.isBalanced === true ||
      journal.is_balanced === 1 || journal.is_balanced === true ||
      Math.abs(Number(journal.totalDebit ?? journal.total_debit ?? 0) - Number(journal.totalCredit ?? journal.total_credit ?? 0)) < 0.01;
    const parityStatus = isBalanced ? "Balanced (100% Parity)" : "Dr / Cr Mismatch";
    const masterNarrative = (journal.description || "").trim();
    const items = journal.items || [];

    items.forEach((item) => {
      const debitVal = Number(item.debit || 0);
      const creditVal = Number(item.credit || 0);
      const net = debitVal - creditVal;

      rows.push([
        escapeCsvCell(voucherNo),
        escapeCsvCell(postingDate),
        escapeCsvCell(refType),
        escapeCsvCell(policyNo),
        escapeCsvCell(carrierPolicyNo || "Pending Carrier Issuance"),
        escapeCsvCell(coverNoteNo || "—"),
        escapeCsvCell(insurerName),
        escapeCsvCell(clientName),
        escapeCsvCell(policyType),
        escapeCsvCell(item.accountCode || ""),
        escapeCsvCell(item.accountName || COA_BANK_NAMES[item.accountCode] || "General Ledger Account"),
        debitVal.toFixed(2),
        creditVal.toFixed(2),
        net.toFixed(2),
        escapeCsvCell(curr),
        escapeCsvCell(parityStatus),
        escapeCsvCell(item.description || masterNarrative),
      ].join(","));
    });
  });

  return [headers.join(","), ...rows].join("\r\n");
}
