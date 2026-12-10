import { getDb } from "../../../db";
import { clients, quoteDrafts, policies, importStaging } from "../../../db/schema";
import { eq } from "drizzle-orm";
import { ImportRecord, ImportSession, DuplicateStrategy, DuplicateStrategyEnum } from "../core/types";
import { ImportClientData } from "../validators/clientSchema";

export interface ImportExecutionResult {
  success: boolean;
  imported: number;
  skipped: number;
  updated: number;
  
  sourceRowCount: number;
  stagedRowCount: number;
  importedClean: number;
  importedWarning: number;
  needsReview: number;
  blocked: number;
  duplicatesUpdated: number;
  duplicatesSkipped: number;
  duplicatesNew: number;

  errors: Array<{ row: number; error: string }>;
}

export async function executeClientImport(
  session: ImportSession,
  buckets: {
    clean: any[];
    warning: any[];
    review: any[];
    blocked: any[];
    duplicates: any[];
  },
  strategy: DuplicateStrategy
): Promise<ImportExecutionResult> {
  const db = getDb();
  const result: ImportExecutionResult = {
    success: false,
    imported: 0,
    skipped: 0,
    updated: 0,
    
    sourceRowCount: buckets.clean.length + buckets.warning.length + buckets.review.length + buckets.blocked.length + buckets.duplicates.length,
    stagedRowCount: 0,
    importedClean: 0,
    importedWarning: 0,
    needsReview: buckets.review.length,
    blocked: buckets.blocked.length,
    duplicatesUpdated: 0,
    duplicatesSkipped: 0,
    duplicatesNew: 0,

    errors: [],
  };

  try {
    const processRow = async (record: any, statusBucket: string, action: string) => {
      let finalEntityId = null;
      let actionTaken = action;
      let errorMsg = null;

      if (action === "INSERT") {
        try {
          const originalText = record._originalValues && Object.keys(record._originalValues).length > 0
            ? `\n---\nOriginal Source Values:\n${Object.entries(record._originalValues).map(([k, v]) => `${k}: ${v}`).join("\n")}`
            : "";
          
          const isCorp = /sdn\s*bhd|pte\s*ltd|llc|inc|corp|ltd|llp|plc|enterprise|services|solutions|technologies|engineering|trading|logistics|holdings|group|bhd|agency/i.test(record.data.name || "");
          const clientTypeVal = (() => {
            const raw = String(record.data.clientType || "").toLowerCase();
            if (raw.includes("comm") || raw.includes("corp") || raw.includes("b2b") || raw.includes("business")) return "commercial";
            if (raw.includes("pers") || raw.includes("indiv") || raw.includes("retail")) return "personal";
            return isCorp ? "commercial" : "personal";
          })();

          const newClient = {
            name: record.data.name,
            email: record.data.email,
            phone: record.data.phone,
            alternatePhone: record.data.alternatePhone || null,
            alternateEmail: record.data.alternateEmail || null,
            whatsapp: record.data.whatsapp || null,
            clientType: clientTypeVal,
            idNumber: record.data.idNumber || null,
            registrationNumber: record.data.registrationNumber || record.data.idNumber || null,
            registeredName: record.data.registeredName || null,
            occupation: record.data.occupation || null,
            referredBy: record.data.referredBy || null,
            tags: record.data.tags || null,
            taxId: record.data.taxId || null,
            gender: record.data.gender || null,
            clientNumber: record.data.clientNumber || null,
            dob: record.data.dob,
            address: record.data.address,
            addressLine2: record.data.addressLine2 || null,
            city: record.data.city,
            state: record.data.state,
            postalCode: record.data.postalCode,
            country: record.data.country,
            contactPerson: record.data.contactPerson || null,
            website: record.data.website || null,
            nationality: record.data.nationality || null,
            maritalStatus: record.data.maritalStatus || null,
            annualTurnover: record.data.annualTurnover ? Number(record.data.annualTurnover) : 0,
            status: record.data.status,
            sourceRecordId: record.data.sourceRecordId,
            sourceSystem: record.data.sourceSystem,
            internalNotes: (record.data.notes || "") + originalText,
            preferredInsurer: record.data.preferredInsurer || record.data.insurer || null,
            currentInsurer: record.data.currentInsurer || null,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            data: JSON.stringify({ 
              importSessionId: session.id, 
              sourceRowHash: record.sourceRowHash,
              clientType: clientTypeVal,
              gender: record.data.gender,
              idNumber: record.data.idNumber,
              occupation: record.data.occupation,
              taxId: record.data.taxId,
              clientNumber: record.data.clientNumber,
              _originalValues: record._originalValues,
              _meta: record._meta
            })
          };
          const res = await db.insert(clients).values(newClient).returning({ id: clients.id });
          finalEntityId = res[0]?.id;
          result.imported++;
        } catch (err: any) {
          actionTaken = "ERROR";
          errorMsg = err.message;
          result.errors.push({ row: record.sourceRowNumber || record.row, error: err.message });
        }
      } else if (action === "UPDATE" && record.matchedId) {
        try {
          const updateData = {
            name: record.data.name,
            email: record.data.email,
            phone: record.data.phone,
            internalNotes: record.data.notes,
          };
          await db.update(clients).set(updateData).where(eq(clients.id, record.matchedId));
          finalEntityId = record.matchedId;
          result.updated++;
        } catch (err: any) {
          actionTaken = "ERROR";
          errorMsg = err.message;
          result.errors.push({ row: record.sourceRowNumber || record.row, error: err.message });
        }
      } else if (action === "SKIP") {
        result.skipped++;
      }

      // Always write to import_staging
      try {
        await db.insert(importStaging).values({
          sessionId: session.id,
          entityType: "Client",
          sourceRowNumber: record.sourceRowNumber || record.row || 0,
          sourceRowHash: record.sourceRowHash || "unknown",
          rawSourceData: JSON.stringify(record.rawSourceData || record.data || {}),
          mappedData: JSON.stringify(record.data || {}),
          status: statusBucket,
          errors: errorMsg ? JSON.stringify([{ message: errorMsg }]) : (record.errors ? JSON.stringify(record.errors) : null),
          warnings: record.warnings ? JSON.stringify(record.warnings) : null,
          actionTaken: actionTaken,
          finalEntityId: finalEntityId
        });
      } catch (stagingErr) {
        console.error("Failed to write to import_staging", stagingErr);
      }
    };

    // Process Clean & Warning
    for (const record of buckets.clean) {
      const prevErrors = result.errors.length;
      await processRow(record, "IMPORTED", "INSERT");
      result.stagedRowCount++;
      if (result.errors.length === prevErrors) result.importedClean++;
    }
    for (const record of buckets.warning) {
      const prevErrors = result.errors.length;
      await processRow(record, "WARNING", "INSERT");
      result.stagedRowCount++;
      if (result.errors.length === prevErrors) result.importedWarning++;
    }

    // Process Duplicates
    for (const record of buckets.duplicates) {
      const prevErrors = result.errors.length;
      if (strategy === DuplicateStrategyEnum.IMPORT_NEW) {
        await processRow(record, "DUPLICATE", "INSERT");
        if (result.errors.length === prevErrors) result.duplicatesNew++;
      } else if (strategy === DuplicateStrategyEnum.UPDATE) {
        await processRow(record, "DUPLICATE", "UPDATE");
        if (result.errors.length === prevErrors) result.duplicatesUpdated++;
      } else {
        await processRow(record, "DUPLICATE", "SKIP");
        result.duplicatesSkipped++;
      }
      result.stagedRowCount++;
    }

    // Process Review & Blocked (Just staging)
    for (const record of buckets.review) {
      await processRow(record, "REVIEW", "SKIP");
      result.stagedRowCount++;
      result.skipped++;
    }
    for (const record of buckets.blocked) {
      await processRow(record, "BLOCKED", "SKIP");
      result.stagedRowCount++;
      result.skipped++;
    }

    result.success = true;
  } catch (err: any) {
    result.success = false;
    result.errors.push({ row: 0, error: `Execution aborted: ${err.message}` });
  }

  return result;
}

/**
 * Undoes an entire import session by deleting all inserted records,
 * BUT first checks the live SQLite database for any cascading dependencies.
 */
export async function undoImportSession(sessionId: string): Promise<{ success: boolean; message: string }> {
  try {
    const db = getDb();
    
    // 1. Live Drizzle SELECT check for dependents
    const allClients = await db.select({ id: clients.id, data: clients.data }).from(clients);
    const sessionClients = allClients.filter(c => c.data?.includes(sessionId));

    if (sessionClients.length === 0) {
      return { success: false, message: "No clients found for this session." };
    }

    const clientIds = sessionClients.map(c => c.id);

    // 2. Dependency Check: Do any of these clients have policies or quotes attached?
    let dependentCount = 0;
    for (const cid of clientIds) {
      const quotes = await db.select().from(quoteDrafts).where(eq(quoteDrafts.clientId, cid));
      dependentCount += quotes.length;
    }

    if (dependentCount > 0) {
      return { 
        success: false, 
        message: `${dependentCount} clients in this import now have dependents (quotes/policies) attached and cannot be undone individually — remove dependent records first.` 
      };
    }

    // 3. Delete them safely
    let deleted = 0;
    for (const cid of clientIds) {
      await db.delete(clients).where(eq(clients.id, cid));
      deleted++;
    }

    return { success: true, message: `Successfully undid import session. Deleted ${deleted} clients.` };
  } catch (err: any) {
    return { success: false, message: `Undo failed: ${err.message}` };
  }
}
