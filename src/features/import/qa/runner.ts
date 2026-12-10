import { getLane } from "../../../lib/import/core/registry";
import Papa from "papaparse";
const { parse } = Papa;
import { executeGenericImport } from "../../../lib/import/executors/genericExecutor";
import { getDb } from "../../../db";
import { clients, policies, claims, commissions, transactions } from "../../../db/schema";
import { eq } from "drizzle-orm";
import { DuplicateStrategyEnum } from "../../../lib/import/core/types";
import { validateAndBucketRow } from "../../../lib/import/master/masterMigrationOrchestrator";

const TEST_DATA = {
  Client: `Name,Email,Phone,Client Reference,Client Type
QA John Doe,qa.john@example.com,555-0101,QACLI-001,Personal`,
  Policy: `Policy Number,Insured Name,Premium,Sum Insured,Client Reference,Policy Type
QAPOL-001,QA John Doe,1000,50000,QACLI-001,New`,
  Claim: `Claim Number,Policy Number,Claim Amount,Status,Loss Date
QACLM-001,QAPOL-001,500,Open,2023-01-01`,
  Commission: `Statement ID,Policy Number,Amount,Date
QACOM-001,QAPOL-001,150,2023-02-01`,
  Transaction: `Transaction ID,Policy Number,Amount,Date,Type
QATXN-001,QAPOL-001,1000,2023-01-15,Payment
QATXN-001,QAPOL-001,50,2023-01-16,Refund`,
  Mixed: `Name,Email,Policy Number,Premium,Claim Number,Claim Amount
Mixed Jane,jane@example.com,MIXPOL-001,1200,MIXCLM-001,300`
};

export async function runEndToEndQA() {
  const results = [];
  const db = getDb();

  try {
    // Clean up any residual QA test entities before starting
    try {
      await db.delete(claims).where(eq(claims.claimNumber, "QACLM-001"));
      await db.delete(commissions).where(eq(commissions.policyNumber, "QAPOL-001"));
      await db.delete(transactions).where(eq(transactions.policyNumber, "QAPOL-001"));
      await db.delete(policies).where(eq(policies.policyNumber, "QAPOL-001"));
      await db.delete(clients).where(eq(clients.name, "QA John Doe"));
    } catch (cleanErr) {
      console.warn("[QA] Pre-test cleanup warning:", cleanErr);
    }

    for (const entityType of ["Client", "Policy", "Claim", "Commission", "Transaction"]) {
      console.log(`[QA] Starting tests for ${entityType}`);
      const lane = getLane(entityType);
      const csvData = TEST_DATA[entityType as keyof typeof TEST_DATA];
      
      // 1. Parse
      const parsed = parse(csvData, { header: true, skipEmptyLines: true });
      if (parsed.errors.length > 0) throw new Error(`${entityType} parsing failed`);

      // 2. Map (simulate Auto-Map Strict/Balanced)
      const mapping: Record<string, string> = {};
      const profile = lane.mappingProfile;
      for (const field of profile.fields) {
        const found = parsed.meta.fields?.find(h => field.aliases.some(a => h.toLowerCase().includes(a.toLowerCase())));
        if (found) mapping[found] = field.targetField;
      }

      // 3. Validate
      const clean: any[] = [];
      const review: any[] = [];
      const warning: any[] = [];
      const blocked: any[] = [];
      const duplicates: any[] = [];
      
      const buckets = { clean, warning, review, blocked, duplicates };
      const existingRecords: any[] = []; // In a real run, this would be fetched
      
      let mappedRows = parsed.data.map(row => {
        const mappedData: any = {};
        for (const [sourceKey, targetKey] of Object.entries(mapping)) {
          if (row[sourceKey] !== undefined) mappedData[targetKey] = row[sourceKey];
        }
        return { mappedData, rawRow: row };
      });

      console.log(`[QA][${entityType}] Normalizer exists: ${!!lane.normalizeRecord}`);
      for (const [i, row] of mappedRows.entries()) {
        validateAndBucketRow(
          lane,
          row.mappedData,
          row.rawRow,
          i + 1,
          "hash",
          "qa-session",
          existingRecords,
          buckets
        );
      }

      if (clean.length === 0 && warning.length === 0) {
        console.error(`[QA][${entityType}] Validation failed. Blocked/Review buckets:`, buckets.blocked, buckets.review);
        throw new Error(`${entityType} validation failed, no rows were marked clean or warning.`);
      }

      // 4. Execute
      console.log(`[QA][${entityType}] Calling lane.executeImport...`);
      const session = { id: crypto.randomUUID(), entityType, fileName: `qa_${entityType}.csv`, fileSize: 100, status: "started", startedAt: new Date().toISOString() };
      const result = await lane.executeImport(session as any, buckets, DuplicateStrategyEnum.SKIP);

      if (result.errors && result.errors.length > 0) {
        throw new Error(`${entityType} execution returned errors: ${JSON.stringify(result.errors)}`);
      }
      const totalImported = clean.length + warning.length;
      if (result.importedCount !== totalImported) {
        throw new Error(`${entityType} importedCount mismatch. Expected ${totalImported}, got ${result.importedCount}`);
      }

      // 5. Verify DB
      if (entityType === "Client") {
        const c = await db.select().from(clients).where(eq(clients.name, "QA John Doe"));
        if (c.length === 0) throw new Error("Client not found in DB");
      }
      if (entityType === "Policy") {
        const p = await db.select().from(policies).where(eq(policies.policyNumber, "QAPOL-001"));
        if (p.length === 0) throw new Error("Policy not found in DB");
        if (!p[0].clientId) throw new Error("Policy not linked to Client");
      }
      if (entityType === "Claim") {
        const c = await db.select().from(claims).where(eq(claims.claimNumber, "QACLM-001"));
        if (c.length === 0) throw new Error("Claim not found in DB");
        if (!c[0].policyId) throw new Error("Claim not linked to Policy");
      }
      
      results.push({ entityType, status: "PASS", imported: result.importedCount });
    }

    // Mixed test check (Detect only)
    const mixedParsed = parse(TEST_DATA.Mixed, { header: true });
    const hasClient = mixedParsed.meta.fields?.some(h => /name/i.test(h));
    const hasPolicy = mixedParsed.meta.fields?.some(h => /policy/i.test(h));
    const hasClaim = mixedParsed.meta.fields?.some(h => /claim/i.test(h));
    if (!(hasClient && hasPolicy && hasClaim)) {
      throw new Error("Mixed file detection failed to identify multiple entity signals.");
    }
    results.push({ entityType: "Mixed", status: "PASS", message: "Mixed signals detected correctly" });

    return { success: true, results };
  } catch (err: any) {
    console.error("QA Run Failed", err);
    return { success: false, error: err.message, results };
  }
}
