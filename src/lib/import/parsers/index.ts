import Papa from "papaparse";
import * as XLSX from "xlsx";
import { detectEncoding } from "./detectEncoding";
import { detectDelimiter } from "./detectDelimiter";

export const MAX_CSV_ROWS = 50000;
export const MAX_XLSX_ROWS = 50000;

export interface ParseResult {
  headers: string[];
  data: Record<string, any>[];
  errors: Array<{ row: number; type: string; message: string }>;
  totalParsed: number;
}

export async function parseFile(file: File, sheetName?: string): Promise<ParseResult> {
  const extension = file.name.split(".").pop()?.toLowerCase();
  
  if (extension === "xlsx" || extension === "xls") {
    return parseXLSX(file, sheetName);
  }
  
  return parseCSV(file);
}

async function parseCSV(file: File): Promise<ParseResult> {
  const encoding = await detectEncoding(file);
  
  // Read a small chunk to detect delimiter
  const chunkBuffer = await file.slice(0, 1024 * 4).text();
  const delimiter = detectDelimiter(chunkBuffer);

  return new Promise((resolve) => {
    const data: Record<string, any>[] = [];
    const errors: any[] = [];
    let headers: string[] = [];
    let totalParsed = 0;

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (header: string) => header.replace(/[\u00a0\u200B-\u200D\uFEFF]/g, " ").trim(),
      encoding,
      delimiter,
      chunk: (results, parser) => {
        if (!headers.length && results.meta.fields) {
          headers = results.meta.fields.map(h => h.replace(/[\u00a0\u200B-\u200D\uFEFF]/g, " ").trim());
        }

        totalParsed += results.data.length;
        if (totalParsed > MAX_CSV_ROWS) {
          parser.abort();
          errors.push({ row: totalParsed, type: "LimitExceeded", message: `Row count exceeds maximum CSV limit of ${MAX_CSV_ROWS}` });
          return;
        }

        results.data.forEach((row: any, i) => {
          data.push(row);
        });

        results.errors.forEach(err => {
          errors.push({ row: err.row, type: "ParseError", message: err.message });
        });
      },
      complete: () => {
        resolve({ headers, data, errors, totalParsed });
      },
      error: (err) => {
        errors.push({ row: 0, type: "ParseError", message: err.message });
        resolve({ headers, data, errors, totalParsed });
      }
    });
  });
}

async function parseXLSX(file: File, targetSheetName?: string): Promise<ParseResult> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array" });
  
  const sheetName = targetSheetName || workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];

  if (!sheet) {
    throw new Error(`Sheet ${sheetName} not found in workbook.`);
  }

  const rawData = XLSX.utils.sheet_to_json(sheet, { header: 1 }) as any[][];
  
  if (rawData.length > MAX_XLSX_ROWS) {
    throw new Error(`Row count (${rawData.length}) exceeds maximum XLSX limit of ${MAX_XLSX_ROWS}. Please convert to CSV.`);
  }

  // Smart header row detection across the first 10 rows:
  // Handles spreadsheets with empty rows or comment/note rows at the top
  let headerRowIndex = 0;
  let bestScore = -1;

  const headerKeywords = [
    "id", "code", "name", "number", "date", "type", "status", "address",
    "postal", "email", "phone", "contact", "policy", "client", "insured",
    "holder", "premium", "commission", "claim", "amount", "uen", "nric", "ssm"
  ];

  const maxScanRows = Math.min(10, rawData.length);
  for (let r = 0; r < maxScanRows; r++) {
    const row = rawData[r];
    if (!Array.isArray(row) || row.length === 0) continue;

    const validCells = row.filter(cell => cell !== null && cell !== undefined && String(cell).trim() !== "");
    if (validCells.length < 2) continue;

    let score = 0;
    let longTextCount = 0;

    for (const cell of validCells) {
      const str = String(cell).trim();
      const lower = str.toLowerCase();

      // If cell contains long instructions/notes like "as per discussion", penalize heavily
      if (str.length > 50 || lower.includes("discussion") || lower.includes("plz confirm") || lower.includes("retrieve column")) {
        longTextCount++;
      } else {
        score += 2;
        if (headerKeywords.some(kw => lower.includes(kw))) {
          score += 5;
        }
      }
    }

    if (longTextCount > 0) {
      score -= (longTextCount * 15);
    }

    if (score > bestScore) {
      bestScore = score;
      headerRowIndex = r;
    }
  }

  const rawHeaders = (rawData[headerRowIndex] || []).map(h => String(h || "").replace(/[\u00a0\u200B-\u200D\uFEFF]/g, " ").trim());
  const headerCounts = new Map<string, number>();
  const headers = rawHeaders.map((h, colIdx) => {
    const base = h || `column_${colIdx + 1}`;
    const count = headerCounts.get(base) || 0;
    headerCounts.set(base, count + 1);
    return count > 0 ? `${base}_${count}` : base;
  });

  const data: Record<string, any>[] = [];
  const errors: any[] = [];

  for (let i = headerRowIndex + 1; i < rawData.length; i++) {
    const rowArray = rawData[i];
    if (!rowArray || rowArray.length === 0 || rowArray.every(val => val === null || val === undefined || val === "")) {
      continue; // skip blank rows
    }

    const rowObj: Record<string, any> = {};
    headers.forEach((header, colIdx) => {
      rowObj[header] = rowArray[colIdx] ?? "";
    });
    data.push(rowObj);
  }

  return {
    headers,
    data,
    errors,
    totalParsed: data.length
  };
}
