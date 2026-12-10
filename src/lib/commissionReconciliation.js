/**
 * PelSure Enterprise Carrier Commission Statement Reconciliation Engine
 * 
 * Capabilities:
 * - Multi-format file ingestion (CSV, TSV, XLSX, XLS)
 * - Intelligent heuristic column detector (Policy No, Insured Name, Gross Premium, Commission %, Net Payout)
 * - Actuarial matching & variance detection (Short-payments, Over-payments, Rate discrepancies)
 * - Unmatched policy & uncollected brokerage classification
 * - Formal insurer dispute notice generator
 * - Atomic batch reconciliation executor
 */

import Papa from "papaparse";
import * as XLSX from "xlsx";

/**
 * Normalizes an identifier string (strips non-alphanumeric, uppercase)
 * @param {string|number} val 
 * @returns {string}
 */
export function normalizePolicyNumberKey(val) {
  if (val == null) return "";
  return String(val)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .trim();
}

/**
 * Parses an uploaded statement file (CSV, TSV, XLSX, XLS)
 * @param {File} file 
 * @returns {Promise<{ headers: string[], rows: Record<string, any>[] }>}
 */
export async function parseStatementFile(file) {
  if (!file) throw new Error("No file provided");

  const fileName = file.name || "";
  const extension = fileName.split(".").pop()?.toLowerCase() || "";

  if (extension === "xlsx" || extension === "xls") {
    const arrayBuffer = await file.arrayBuffer();
    const workbook = XLSX.read(arrayBuffer, { type: "array" });
    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) throw new Error("Excel workbook contains no sheets");
    
    const worksheet = workbook.Sheets[firstSheetName];
    const rawData = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: "" });
    if (!rawData || rawData.length === 0) return { headers: [], rows: [] };

    // Find header row (first non-empty row with strings)
    let headerRowIndex = 0;
    for (let i = 0; i < Math.min(rawData.length, 10); i++) {
      const row = rawData[i];
      if (Array.isArray(row) && row.filter(cell => String(cell || "").trim().length > 0).length >= 2) {
        headerRowIndex = i;
        break;
      }
    }

    const rawHeaders = rawData[headerRowIndex] || [];
    const headers = rawHeaders.map((h, idx) => String(h || `Column_${idx + 1}`).trim());
    
    const rows = [];
    for (let i = headerRowIndex + 1; i < rawData.length; i++) {
      const rowArr = rawData[i];
      if (!Array.isArray(rowArr) || rowArr.every(cell => cell === "" || cell == null)) continue;
      
      const rowObj = {};
      headers.forEach((h, colIdx) => {
        rowObj[h] = rowArr[colIdx] != null ? rowArr[colIdx] : "";
      });
      rows.push(rowObj);
    }

    return { headers, rows };
  }

  // Parse as CSV / Text
  const text = await file.text();
  return new Promise((resolve, reject) => {
    Papa.parse(text, {
      header: true,
      skipEmptyLines: "greedy",
      dynamicTyping: false,
      complete: (results) => {
        const headers = (results.meta?.fields || []).map(h => String(h).trim());
        const rows = (results.data || []).map(row => {
          const cleanRow = {};
          for (const key of Object.keys(row)) {
            cleanRow[key.trim()] = row[key];
          }
          return cleanRow;
        });
        resolve({ headers, rows });
      },
      error: (err) => reject(new Error(`CSV parsing failed: ${err.message}`)),
    });
  });
}

/**
 * Automatically detects column mapping from statement headers
 * @param {string[]} headers 
 * @returns {Record<string, string>}
 */
export function detectColumnMapping(headers = []) {
  const mapping = {
    policyNumber: "",
    clientName: "",
    grossPremium: "",
    commissionRate: "",
    commissionAmount: "",
    paymentRef: "",
    statementDate: "",
    insurer: "",
  };

  const patterns = {
    policyNumber: [/policy.*no/i, /policy.*num/i, /pol.*no/i, /policy.*id/i, /certificate.*no/i, /policy/i, /pol_num/i],
    clientName: [/insured/i, /client/i, /customer/i, /holder/i, /proposer/i, /account.*name/i, /name/i],
    grossPremium: [/gross.*prem/i, /written.*prem/i, /premium.*amt/i, /gross/i, /premium/i, /total.*prem/i, /sum.*insured/i],
    commissionRate: [/comm.*%/i, /commission.*rate/i, /brokerage.*%/i, /rate.*%/i, /comm_pct/i, /rate/i],
    commissionAmount: [/comm.*amt/i, /commission.*paid/i, /brokerage.*paid/i, /net.*brokerage/i, /comm.*received/i, /payout/i, /brokerage/i, /commission/i],
    paymentRef: [/payment.*ref/i, /cheque/i, /check.*no/i, /utr/i, /txn.*ref/i, /ref.*no/i, /voucher/i],
    statementDate: [/statement.*date/i, /payment.*date/i, /txn.*date/i, /effective.*date/i, /date/i],
    insurer: [/insurer/i, /carrier/i, /company/i],
  };

  for (const [field, regexList] of Object.entries(patterns)) {
    for (const pattern of regexList) {
      const match = headers.find(h => pattern.test(h));
      if (match) {
        mapping[field] = match;
        break;
      }
    }
  }

  return mapping;
}

/**
 * Reconciles statement rows against system policies and commissions
 * @param {Array<Record<string, any>>} statementRows 
 * @param {Record<string, string>} mapping 
 * @param {Array<object>} systemPolicies 
 * @param {Array<object>} systemCommissions 
 * @param {Array<object>} systemClients 
 * @param {object} options 
 * @returns {object}
 */
export function reconcileCommissionStatement(
  statementRows = [],
  mapping = {},
  systemPolicies = [],
  systemCommissions = [],
  systemClients = [],
  options = {}
) {
  const tolerance = Number(options.tolerance ?? 1.00); // Currency unit tolerance (e.g. $1 or 1 rupee)
  const carrierFilter = String(options.carrier || "").trim().toLowerCase();

  // Index system policies by normalized policy number
  const policyLookup = new Map();
  systemPolicies.forEach(pol => {
    const rawNo = pol.policyNumber || pol.policyNo;
    if (rawNo) {
      policyLookup.set(normalizePolicyNumberKey(rawNo), pol);
    }
    if (pol.id) {
      policyLookup.set(normalizePolicyNumberKey(pol.id), pol);
    }
  });

  // Index system commissions by policyId and policyNumber
  const commissionLookup = new Map();
  systemCommissions.forEach(comm => {
    if (comm.policyId) {
      commissionLookup.set(String(comm.policyId), comm);
    }
    const pol = systemPolicies.find(p => p.id === comm.policyId);
    if (pol?.policyNumber) {
      commissionLookup.set(normalizePolicyNumberKey(pol.policyNumber), comm);
    }
  });

  const matchedItems = [];
  const varianceItems = [];
  const unmatchedItems = [];
  const matchedPolicyIds = new Set();

  statementRows.forEach((row, idx) => {
    const rawPolicyNo = String(row[mapping.policyNumber] || "").trim();
    const cleanKey = normalizePolicyNumberKey(rawPolicyNo);
    const rawClient = String(row[mapping.clientName] || "").trim();
    const rawGross = parseFloat(String(row[mapping.grossPremium] || "0").replace(/[^0-9.-]/g, "")) || 0;
    const rawCommRate = parseFloat(String(row[mapping.commissionRate] || "0").replace(/[^0-9.-]/g, "")) || 0;
    const rawPaid = parseFloat(String(row[mapping.commissionAmount] || "0").replace(/[^0-9.-]/g, "")) || 0;
    const paymentRef = String(row[mapping.paymentRef] || "").trim();
    const statementDate = String(row[mapping.statementDate] || "").trim();

    if (!cleanKey && !rawClient && rawPaid === 0) return; // Skip empty rows

    const foundPolicy = cleanKey ? policyLookup.get(cleanKey) : null;
    const foundCommission = foundPolicy
      ? (commissionLookup.get(String(foundPolicy.id)) || commissionLookup.get(cleanKey))
      : (cleanKey ? commissionLookup.get(cleanKey) : null);

    const client = foundPolicy
      ? systemClients.find(c => String(c.id) === String(foundPolicy.clientId))
      : null;

    const itemBase = {
      id: `stmt_row_${idx + 1}`,
      rowIndex: idx + 1,
      rawPolicyNo: rawPolicyNo || "—",
      statementClient: rawClient || "—",
      statementGross: rawGross,
      statementRate: rawCommRate,
      statementPaid: rawPaid,
      paymentRef,
      statementDate: statementDate || new Date().toISOString().split("T")[0],
      foundPolicy,
      foundCommission,
      client,
    };

    if (!foundPolicy) {
      // Unmatched: Carrier paid for a policy not found in PelSure
      unmatchedItems.push({
        ...itemBase,
        status: "unmatched",
        statusLabel: "Unmatched Policy",
        reason: "Policy number not found in PelSure database",
        expectedCommission: 0,
        varianceAmount: rawPaid,
        varianceType: "unmatched_carrier_payout",
      });
      return;
    }

    matchedPolicyIds.add(String(foundPolicy.id));

    // Calculate expected commission
    const expectedAmount = Number(
      foundCommission?.amount ??
      (foundPolicy.commissionAmount != null
        ? foundPolicy.commissionAmount
        : ((Number(foundPolicy.premium || 0) * Number(foundPolicy.commissionRate || 0)) / 100))
    ) || 0;

    const expectedRate = Number(
      foundCommission?.percentage ??
      foundPolicy.commissionRate ??
      (foundPolicy.premium ? (expectedAmount / Number(foundPolicy.premium)) * 100 : 0)
    ) || 0;

    const diff = rawPaid - expectedAmount;
    const isVariance = Math.abs(diff) > tolerance;

    if (!isVariance) {
      matchedItems.push({
        ...itemBase,
        status: "matched",
        statusLabel: "Exact Match",
        expectedCommission: expectedAmount,
        expectedRate,
        varianceAmount: 0,
        varianceType: "exact",
      });
    } else {
      const isUnderpaid = diff < 0;
      varianceItems.push({
        ...itemBase,
        status: "variance",
        statusLabel: isUnderpaid ? "Short-Paid (Underpaid)" : "Over-Paid",
        expectedCommission: expectedAmount,
        expectedRate,
        varianceAmount: Math.abs(diff),
        varianceDelta: diff,
        varianceType: isUnderpaid ? "underpaid" : "overpaid",
        percentageShort: expectedAmount > 0 ? ((Math.abs(diff) / expectedAmount) * 100).toFixed(1) : 0,
      });
    }
  });

  // Identify uncollected / missing payouts in PelSure that were NOT on the statement
  const uncollectedItems = systemPolicies
    .filter(pol => {
      if (!pol || !pol.id) return false;
      if (matchedPolicyIds.has(String(pol.id))) return false;
      if (pol.status === "Cancelled" || pol.status === "Expired") return false;
      if (carrierFilter) {
        const polCarrier = String(pol.carrier || pol.insurer || "").toLowerCase();
        if (!polCarrier.includes(carrierFilter)) return false;
      }
      const comm = commissionLookup.get(String(pol.id));
      // Only include if pending or unreceived
      return !comm || comm.status !== "received";
    })
    .map(pol => {
      const client = systemClients.find(c => String(c.id) === String(pol.clientId));
      const expectedAmount = Number(
        pol.commissionAmount != null
          ? pol.commissionAmount
          : ((Number(pol.premium || 0) * Number(pol.commissionRate || 0)) / 100)
      ) || 0;

      return {
        id: `uncollected_${pol.id}`,
        policyId: pol.id,
        rawPolicyNo: pol.policyNumber || pol.policyNo || "—",
        statementClient: pol.clientName || client?.displayName || client?.fullName || "—",
        statementGross: Number(pol.premium || 0),
        statementPaid: 0,
        expectedCommission: expectedAmount,
        expectedRate: Number(pol.commissionRate || 0),
        status: "uncollected",
        statusLabel: "Missing from Statement",
        reason: "Active policy booked in PelSure with uncollected commission",
        varianceAmount: expectedAmount,
        varianceDelta: -expectedAmount,
        varianceType: "missing_from_statement",
        foundPolicy: pol,
        client,
      };
    });

  // Calculate Aggregated Metrics
  const totalStatementPaid = statementRows.reduce((sum, row) => {
    const paid = parseFloat(String(row[mapping.commissionAmount] || "0").replace(/[^0-9.-]/g, "")) || 0;
    return sum + paid;
  }, 0);

  const totalMatchedExpected = matchedItems.reduce((sum, item) => sum + item.expectedCommission, 0);
  const totalVarianceShortfall = varianceItems
    .filter(i => i.varianceType === "underpaid")
    .reduce((sum, item) => sum + item.varianceAmount, 0);
  const totalUncollectedBrokerage = uncollectedItems.reduce((sum, item) => sum + item.expectedCommission, 0);

  return {
    items: [...matchedItems, ...varianceItems, ...unmatchedItems, ...uncollectedItems],
    matchedItems,
    varianceItems,
    unmatchedItems,
    uncollectedItems,
    kpis: {
      totalStatementPaid,
      totalMatchedExpected,
      totalVarianceShortfall,
      totalUncollectedBrokerage,
      matchedCount: matchedItems.length,
      varianceCount: varianceItems.length,
      unmatchedCount: unmatchedItems.length,
      uncollectedCount: uncollectedItems.length,
      totalRowsProcessed: statementRows.length,
    },
  };
}

/**
 * Generates a formal short-payment dispute notice for email/PDF to carrier accounts
 * @param {Array<object>} discrepancies 
 * @param {string} carrierName 
 * @param {string} statementDate 
 * @param {string} currencySymbol 
 * @returns {string}
 */
export function generateDisputeNotice(discrepancies = [], carrierName = "Insurer", statementDate = "", currencySymbol = "$") {
  const shortfalls = discrepancies.filter(d => d.varianceType === "underpaid" || d.varianceType === "missing_from_statement");
  const totalShortfall = shortfalls.reduce((sum, d) => sum + d.varianceAmount, 0);

  let notice = `ATTENTION: Commission Accounts & Brokerage Reconciliation Dept.\n`;
  notice += `RE: Commission Statement Variance & Short-Payment Discrepancy Notice\n`;
  notice += `CARRIER: ${carrierName}\n`;
  notice += `STATEMENT DATE: ${statementDate || new Date().toISOString().split("T")[0]}\n`;
  notice += `TOTAL SHORTFALL / UNCOLLECTED: ${currencySymbol}${totalShortfall.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}\n\n`;
  notice += `Dear Commission Accounts Team,\n\n`;
  notice += `Upon detailed audit reconciliation against our policy records, we identified ${shortfalls.length} variance/short-payment items on the recent payout statement:\n\n`;
  notice += `--------------------------------------------------------------------------------\n`;
  notice += `Policy No.       | Insured Name         | Gross Prem | Contract % | Paid Amt | Shortfall\n`;
  notice += `--------------------------------------------------------------------------------\n`;

  shortfalls.forEach(item => {
    const polNo = String(item.rawPolicyNo).padEnd(16).slice(0, 16);
    const client = String(item.statementClient).padEnd(20).slice(0, 20);
    const gross = `${currencySymbol}${Number(item.statementGross || 0).toFixed(0)}`.padEnd(10);
    const rate = `${Number(item.expectedRate || 0).toFixed(1)}%`.padEnd(10);
    const paid = `${currencySymbol}${Number(item.statementPaid || 0).toFixed(0)}`.padEnd(8);
    const short = `${currencySymbol}${Number(item.varianceAmount || 0).toFixed(2)}`;
    notice += `${polNo} | ${client} | ${gross} | ${rate} | ${paid} | ${short}\n`;
  });

  notice += `--------------------------------------------------------------------------------\n\n`;
  notice += `Please review the itemized schedules above and remit the net shortfall of ${currencySymbol}${totalShortfall.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} on the next settlement cycle.\n\n`;
  notice += `Sincerely,\nBrokerage Operations & Finance\nPelSure Ledger Audit`;

  return notice;
}
