/**
 * PelSure Smart Bank Statement Parser
 * 
 * Supports:
 * - Maybank BizChannel / CIMB / Public Bank (Malaysia)
 * - DBS IDEAL / OCBC / UOB (Singapore)
 * - HDFC Enet / ICICI Corporate (India)
 * - Barclays / HSBC / Lloyds (UK)
 * - Chase Commercial / Bank of America (US)
 * - Generic Multi-column CSV, TSV, and TXT statements
 */

export interface StatementTransaction {
  id: string;
  date: string;
  description: string;
  reference: string;
  credit: number; // Deposit / Money received
  debit: number;  // Withdrawal
  balance?: number;
  rawText: string;
}

export interface StatementParseResult {
  bankNameDetected: string;
  currencyDetected: string;
  totalCredits: number;
  totalDebits: number;
  creditCount: number;
  transactions: StatementTransaction[];
  headers: string[];
}

/**
 * Normalizes text lines and splits CSV respecting quotes
 */
function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let inQuotes = false;
  let cur = "";

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      result.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

/**
 * Cleans monetary numbers removing currency symbols, commas, and parentheses
 */
function parseCleanAmount(raw: unknown): number {
  if (raw == null) return 0;
  const str = String(raw).replace(/[^0-9.-]/g, "");
  const num = parseFloat(str);
  return isNaN(num) ? 0 : Math.abs(num);
}

/**
 * Parses safe date to ISO YYYY-MM-DD
 */
function parseStatementDate(raw: string): string {
  if (!raw) return new Date().toISOString().split("T")[0];
  const cleaned = raw.trim();

  // Try standard ISO (YYYY-MM-DD)
  if (/^\d{4}-\d{2}-\d{2}/.test(cleaned)) {
    return cleaned.slice(0, 10);
  }

  // Try DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = cleaned.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (dmyMatch) {
    const [, d, m, y] = dmyMatch;
    return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }

  // Try MM/DD/YYYY
  const parsed = new Date(cleaned);
  if (!isNaN(parsed.getTime())) {
    return parsed.toISOString().split("T")[0];
  }

  return new Date().toISOString().split("T")[0];
}

/**
 * Extracts policy or installment reference keys from free-form bank description
 */
export function extractReferenceFromText(text: string): string {
  if (!text) return "";

  // 1. Installment ref: POL-MY-2026-0001-INS-02 or POL-2026-0001-INS01
  const insMatch = text.match(/POL-[A-Z0-9]+-\d{4}-\d+-INS-?\d+/i);
  if (insMatch) return insMatch[0].toUpperCase();

  // 2. Policy ref: POL-MY-2026-0001
  const polMatch = text.match(/POL-[A-Z0-9]+-\d{4}-\d+/i);
  if (polMatch) return polMatch[0].toUpperCase();

  // 3. Invoice ref: INV-MY-2026-0001 or INV-2026-0001
  const invMatch = text.match(/INV-[A-Z0-9]+-\d{4}-\d+/i);
  if (invMatch) return invMatch[0].toUpperCase();

  // 4. Receipt ref: RCT-MY-2026-0001
  const rctMatch = text.match(/RCT-[A-Z0-9]+-\d{4}-\d+/i);
  if (rctMatch) return rctMatch[0].toUpperCase();

  // 5. Wire / DuitNow reference: REF-XXXX or WIRE-XXXX
  const wireMatch = text.match(/(WIRE|REF|TXN)-[A-Z0-9]+/i);
  if (wireMatch) return wireMatch[0].toUpperCase();

  return "";
}

/**
 * Main parser entry point
 */
export function parseBankStatement(fileContent: string): StatementParseResult {
  const lines = fileContent.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) {
    return {
      bankNameDetected: "Unknown Bank",
      currencyDetected: "MYR",
      totalCredits: 0,
      totalDebits: 0,
      creditCount: 0,
      transactions: [],
      headers: [],
    };
  }

  // Detect bank from header metadata
  const fullText = fileContent.slice(0, 2000).toLowerCase();
  let bankNameDetected = "Commercial Bank";
  let currencyDetected = "MYR";

  if (fullText.includes("maybank") || fullText.includes("malayan banking")) {
    bankNameDetected = "Maybank Islamic / Commercial";
    currencyDetected = "MYR";
  } else if (fullText.includes("cimb")) {
    bankNameDetected = "CIMB Bank";
    currencyDetected = "MYR";
  } else if (fullText.includes("dbs") || fullText.includes("posb")) {
    bankNameDetected = "DBS Bank Singapore";
    currencyDetected = "SGD";
  } else if (fullText.includes("hdfc")) {
    bankNameDetected = "HDFC Bank";
    currencyDetected = "INR";
  } else if (fullText.includes("barclays")) {
    bankNameDetected = "Barclays Corporate";
    currencyDetected = "GBP";
  } else if (fullText.includes("chase") || fullText.includes("jpmorgan")) {
    bankNameDetected = "JPMorgan Chase Commercial";
    currencyDetected = "USD";
  }

  // Find header row (the line containing 'date' and ('description' or 'narration' or 'amount' or 'credit'))
  let headerRowIdx = -1;
  let headers: string[] = [];

  for (let i = 0; i < Math.min(lines.length, 25); i++) {
    const cols = parseCsvLine(lines[i]).map((c) => c.toLowerCase());
    const hasDate = cols.some((c) => c.includes("date") || c.includes("posting"));
    const hasAmountOrDesc = cols.some((c) =>
      c.includes("desc") || c.includes("particular") || c.includes("narrat") ||
      c.includes("credit") || c.includes("deposit") || c.includes("amount")
    );

    if (hasDate && hasAmountOrDesc) {
      headerRowIdx = i;
      headers = parseCsvLine(lines[i]);
      break;
    }
  }

  // If no header found, assume row 0
  if (headerRowIdx === -1) {
    headerRowIdx = 0;
    headers = parseCsvLine(lines[0]);
  }

  // Map header column indexes with safe word-boundary guards
  const lowerHeaders = headers.map((h) => h.toLowerCase());

  const dateIdx = lowerHeaders.findIndex((h) => {
    return h.includes("date") || h.includes("posting") || h.includes("trans date") || h.includes("txn date") || h.includes("value date");
  });

  const descIdx = lowerHeaders.findIndex((h) => {
    return h.includes("desc") || h.includes("narrat") || h.includes("particular") || h.includes("detail") || h.includes("remark") || h.includes("transaction detail");
  });

  const refIdx = lowerHeaders.findIndex((h) => {
    if (h.includes("desc") || h.includes("narrat") || h.includes("particular") || h.includes("detail") || h.includes("remark")) return false;
    return h.includes("ref") || h.includes("cheque") || h.includes("chq") || h.includes("seq") || h.includes("voucher") || h.includes("doc no");
  });

  const creditIdx = lowerHeaders.findIndex((h) => {
    if (h.includes("desc") || h.includes("narrat") || h.includes("particular") || h.includes("detail") || h.includes("remark")) return false;
    if (h.includes("credit") || h.includes("deposit") || h.includes("inflow") || h.includes("money in") || h.includes("received")) return true;
    return /\bcr\b/i.test(h) || /\(cr\)/i.test(h);
  });

  const debitIdx = lowerHeaders.findIndex((h) => {
    if (h.includes("desc") || h.includes("narrat") || h.includes("particular") || h.includes("detail") || h.includes("remark")) return false;
    if (h.includes("debit") || h.includes("withdrawal") || h.includes("outflow") || h.includes("money out") || h.includes("paid")) return true;
    return /\bdr\b/i.test(h) || /\(dr\)/i.test(h);
  });

  const amountIdx = lowerHeaders.findIndex((h) => {
    if (h.includes("desc") || h.includes("narrat") || h.includes("particular") || h.includes("detail") || h.includes("remark")) return false;
    return h.includes("amount") || h.includes("txn amt") || h.includes("net");
  });

  const balanceIdx = lowerHeaders.findIndex((h) => {
    return h.includes("balance") || h.includes("bal");
  });

  const transactions: StatementTransaction[] = [];
  let totalCredits = 0;
  let totalDebits = 0;
  let creditCount = 0;

  for (let i = headerRowIdx + 1; i < lines.length; i++) {
    const rawLine = lines[i];
    const cols = parseCsvLine(rawLine);
    if (cols.length < 2) continue;

    // Extract Date
    const rawDate = dateIdx >= 0 ? cols[dateIdx] : cols[0];
    const date = parseStatementDate(rawDate);

    // Extract Description
    let description = descIdx >= 0 ? cols[descIdx] : cols.slice(1, 3).join(" ");
    description = description.replace(/^"+|"+$/g, "").trim();

    // Extract Reference
    let reference = refIdx >= 0 && cols[refIdx] ? cols[refIdx] : "";
    if (!reference) {
      reference = extractReferenceFromText(description);
    }

    // Extract Amounts
    let credit = 0;
    let debit = 0;

    if (creditIdx >= 0) {
      credit = parseCleanAmount(cols[creditIdx]);
    }
    if (debitIdx >= 0) {
      debit = parseCleanAmount(cols[debitIdx]);
    }

    // If single amount column
    if (creditIdx === -1 && amountIdx >= 0) {
      const rawAmtStr = String(cols[amountIdx]).trim();
      const val = parseFloat(rawAmtStr.replace(/[^0-9.-]/g, ""));
      if (!isNaN(val)) {
        if (val > 0) credit = val;
        else debit = Math.abs(val);
      }
    }

    // Skip zero amount or summary lines
    if (credit === 0 && debit === 0) continue;

    const balance = balanceIdx >= 0 ? parseCleanAmount(cols[balanceIdx]) : undefined;

    if (credit > 0) {
      totalCredits += credit;
      creditCount += 1;
    }
    if (debit > 0) {
      totalDebits += debit;
    }

    transactions.push({
      id: `stmt_tx_${i}_${Date.now()}`,
      date,
      description,
      reference,
      credit: Math.round(credit * 100) / 100,
      debit: Math.round(debit * 100) / 100,
      balance,
      rawText: rawLine,
    });
  }

  return {
    bankNameDetected,
    currencyDetected,
    totalCredits: Math.round(totalCredits * 100) / 100,
    totalDebits: Math.round(totalDebits * 100) / 100,
    creditCount,
    transactions,
    headers,
  };
}
