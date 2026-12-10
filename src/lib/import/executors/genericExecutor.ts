import { getDb } from "../../../db";
import { importStaging } from "../../../db/schema";
import { ImportRecord, ImportSession, DuplicateStrategy, DuplicateStrategyEnum } from "../core/types";
import { getLane, MigrationLane, ImportExecutionResult } from "../core/registry";
import { eq } from "drizzle-orm";
import { dbInsertAuditLog } from "../../../db/queries";

export async function executeGenericImport<T = any>(
  session: ImportSession,
  lane: MigrationLane<T>,
  buckets: {
    clean: ImportRecord<T>[];
    warning: ImportRecord<T>[];
    review: ImportRecord<T>[];
    blocked: ImportRecord<T>[];
    duplicates: ImportRecord<T>[];
  },
  strategy: DuplicateStrategy,
  onProgress?: (progress: { current: number; total: number; percentage: number; stage: string; detail?: string }) => void
): Promise<ImportExecutionResult> {
  console.log(`[EXECUTE_GENERIC_IMPORT] Starting import for lane: ${lane.entityType}`);
  console.log(`[EXECUTE_GENERIC_IMPORT] Clean: ${buckets.clean.length}, Warning: ${buckets.warning.length}, Duplicates: ${buckets.duplicates.length}`);
  
  const db = getDb();
  const result: ImportExecutionResult = {
    importedCount: 0,
    updatedCount: 0,
    skippedCount: 0,
    sourceRowCount: buckets.clean.length + buckets.warning.length + buckets.review.length + buckets.blocked.length + buckets.duplicates.length,
    stagedRowCount: 0,
    importedClean: 0,
    importedWarning: 0,
    needsReview: buckets.review.length,
    blocked: buckets.blocked.length,
    duplicatesUpdated: 0,
    duplicatesSkipped: 0,
    duplicatesNew: 0,
    totalPremium: 0,
    totalCommission: 0,
    totalClaims: 0,
    sourceTotalPremium: 0,
    sourceTotalCommission: 0,
    sourceTotalClaims: 0,
    errors: [],
  };

  const allRecords = [...buckets.clean, ...buckets.warning, ...buckets.review, ...buckets.blocked, ...buckets.duplicates];
  for (const record of allRecords) {
    const prem = Number(record.data.premium || record.data.premiumAmount || (record.data as any).grossPremium || 0);
    if (prem) result.sourceTotalPremium! += prem;
    if (record.data.amount && lane.entityType === "Commission") result.sourceTotalCommission! += Number(record.data.amount);
    if (record.data.claimAmount) result.sourceTotalClaims! += Number(record.data.claimAmount);
  }

  const stagingBatch: any[] = [];
  const flushStaging = async () => {
    if (stagingBatch.length === 0) return;
    const batch = stagingBatch.splice(0, stagingBatch.length);
    try {
      await db.insert(importStaging).values(batch);
      result.stagedRowCount += batch.length;
    } catch (stagingErr) {
      console.error("Failed to write batch to staging table", stagingErr);
    }
  };

  const processRow = async (record: ImportRecord<T>, statusBucket: string, action: string, existingId?: string) => {
    let finalEntityId = null;
    let actionTaken = action;
    let errorMsg = null;

    if (action === "INSERT") {
      try {
        if (record.data && !(record.data as any)._id) {
          (record.data as any)._id = crypto.randomUUID();
        }
        const res = await lane.insertRecord(record.data, session, record);
        finalEntityId = res.id;
        result.importedCount++;
        if (statusBucket === "CLEAN") result.importedClean++;
        if (statusBucket === "WARNING") result.importedWarning++;
        if (statusBucket === "DUPLICATE") result.duplicatesNew++;
      } catch (err: any) {
        console.error(`[EXECUTE_GENERIC_IMPORT][${lane.entityType}] Insert Error:`, err.message);
        if (err.message.includes("[RELATIONSHIP_ERROR]")) {
          actionTaken = "PENDING_RETRY";
          errorMsg = err.message;
          result.errors.push({ row: record.sourceRowNumber, error: err.message, data: record.data });
        } else {
          actionTaken = "ERROR";
          errorMsg = err.message;
          result.errors.push({ row: record.sourceRowNumber, error: err.message, data: record.data });
          if (statusBucket === "DUPLICATE") result.duplicatesNew--;
        }
      }
    } else if (action === "UPDATE" && existingId) {
      try {
        await lane.updateRecord(existingId, record.data, session, record);
        finalEntityId = existingId;
        result.updatedCount++;
        if (statusBucket === "DUPLICATE") result.duplicatesUpdated++;
      } catch (err: any) {
        actionTaken = "ERROR";
        errorMsg = err.message;
        result.errors.push({ row: record.sourceRowNumber, error: err.message, data: record.data });
      }
    } else {
      result.skippedCount++;
      if (statusBucket === "DUPLICATE") result.duplicatesSkipped++;
    }

    if (actionTaken === "INSERT" || actionTaken === "UPDATE") {
      const prem = Number(record.data.premium || record.data.premiumAmount || (record.data as any).grossPremium || 0);
      if (prem) result.totalPremium! += prem;
      if (record.data.amount && lane.entityType === "Commission") result.totalCommission! += Number(record.data.amount);
      if (record.data.claimAmount) result.totalClaims! += Number(record.data.claimAmount);
    }

    // Push to staging batch buffer for chunked insert
    stagingBatch.push({
      sessionId: session.id,
      entityType: lane.entityType,
      sourceRowNumber: record.sourceRowNumber,
      sourceRowHash: record.sourceRowHash,
      rawSourceData: JSON.stringify(record.rawSourceData || {}),
      mappedData: JSON.stringify(record.data),
      status: actionTaken === "ERROR" ? "FAILED" : actionTaken === "PENDING_RETRY" ? "PENDING_RETRY" : statusBucket,
      errors: errorMsg,
      warnings: null,
      actionTaken: actionTaken,
      finalEntityId: finalEntityId
    });
  };

  const totalToProcess = buckets.clean.length + buckets.warning.length + buckets.duplicates.length + buckets.review.length + buckets.blocked.length;
  let processedCount = 0;
  let lastProgressEmitTime = 0;

  const runWithProgress = async (record: ImportRecord<T>, statusBucket: string, action: string, existingId?: string) => {
    processedCount++;
    const now = Date.now();
    const isEdgeRow = processedCount === 1 || processedCount === totalToProcess;
    const shouldReport = isEdgeRow || (processedCount % 25 === 0) || (now - lastProgressEmitTime > 80);

    if (onProgress && shouldReport) {
      lastProgressEmitTime = now;
      const percentage = totalToProcess > 0 ? Math.min(100, Math.round((processedCount / totalToProcess) * 100)) : 100;
      const identifier = (record.data as any)?.name || (record.data as any)?.fullName || (record.data as any)?.policyNumber || (record.data as any)?.claimNumber || `Row #${record.sourceRowNumber}`;

      onProgress({
        current: processedCount,
        total: totalToProcess,
        percentage,
        stage: `Importing ${lane.entityType} records...`,
        detail: `Processing ${identifier} (${processedCount} of ${totalToProcess})`
      });
    }

    await processRow(record, statusBucket, action, existingId);

    if (stagingBatch.length >= 100) {
      await flushStaging();
    }

    // Micro-yield every 25 rows to allow React DOM & event loop to paint smoothly
    if (processedCount % 25 === 0) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  };

  const processBatchOfInserts = async (records: ImportRecord<T>[], statusBucket: string) => {
    if (!records || records.length === 0) return;

    if (typeof lane.insertBatch === "function") {
      const CHUNK_SIZE = 100;
      for (let i = 0; i < records.length; i += CHUNK_SIZE) {
        const chunk = records.slice(i, i + CHUNK_SIZE);
        try {
          const insertPayload = chunk.map(r => ({ data: r.data, record: r }));
          const ids = await lane.insertBatch(insertPayload, session);

          for (let j = 0; j < chunk.length; j++) {
            const rec = chunk[j];
            const finalId = ids[j]?.id || (rec.data as any)._id || null;
            result.importedCount++;
            if (statusBucket === "CLEAN") result.importedClean++;
            if (statusBucket === "WARNING") result.importedWarning++;

            const prem = Number(rec.data.premium || rec.data.premiumAmount || (rec.data as any).grossPremium || 0);
            if (prem) result.totalPremium! += prem;
            if (rec.data.amount && lane.entityType === "Commission") result.totalCommission! += Number(rec.data.amount);
            if (rec.data.claimAmount) result.totalClaims! += Number(rec.data.claimAmount);

            stagingBatch.push({
              sessionId: session.id,
              entityType: lane.entityType,
              sourceRowNumber: rec.sourceRowNumber,
              sourceRowHash: rec.sourceRowHash,
              rawSourceData: JSON.stringify(rec.rawSourceData || {}),
              mappedData: JSON.stringify(rec.data),
              status: statusBucket,
              errors: null,
              warnings: null,
              actionTaken: "INSERT",
              finalEntityId: finalId
            });
          }

          processedCount += chunk.length;
          if (stagingBatch.length >= 250) {
            await flushStaging();
          }

          if (onProgress) {
            const percentage = totalToProcess > 0 ? Math.min(100, Math.round((processedCount / totalToProcess) * 100)) : 100;
            const lastRec = chunk[chunk.length - 1];
            const identifier = (lastRec.data as any)?.name || (lastRec.data as any)?.fullName || (lastRec.data as any)?.policyNumber || `Row #${lastRec.sourceRowNumber}`;
            onProgress({
              current: processedCount,
              total: totalToProcess,
              percentage,
              stage: `Importing ${lane.entityType} records...`,
              detail: `Processing ${identifier} (${processedCount} of ${totalToProcess})`
            });
          }

          await new Promise((resolve) => setTimeout(resolve, 0));
        } catch (batchErr: any) {
          console.warn(`[EXECUTE_GENERIC_IMPORT] Batch insert failed for ${chunk.length} items, falling back to row-by-row:`, batchErr.message);
          for (const rec of chunk) {
            await runWithProgress(rec, statusBucket, "INSERT");
          }
        }
      }
    } else {
      for (const record of records) {
        await runWithProgress(record, statusBucket, "INSERT");
      }
    }
  };

  const processBatchOfSkipped = async (records: ImportRecord<T>[], statusBucket: string) => {
    if (!records || records.length === 0) return;
    const CHUNK_SIZE = 250;
    for (let i = 0; i < records.length; i += CHUNK_SIZE) {
      const chunk = records.slice(i, i + CHUNK_SIZE);
      for (const rec of chunk) {
        result.skippedCount++;
        if (statusBucket === "DUPLICATE") result.duplicatesSkipped++;

        stagingBatch.push({
          sessionId: session.id,
          entityType: lane.entityType,
          sourceRowNumber: rec.sourceRowNumber,
          sourceRowHash: rec.sourceRowHash,
          rawSourceData: JSON.stringify(rec.rawSourceData || {}),
          mappedData: JSON.stringify(rec.data),
          status: statusBucket,
          errors: null,
          warnings: null,
          actionTaken: "SKIP",
          finalEntityId: null
        });
      }

      processedCount += chunk.length;
      if (stagingBatch.length >= 250) {
        await flushStaging();
      }

      if (onProgress) {
        const percentage = totalToProcess > 0 ? Math.min(100, Math.round((processedCount / totalToProcess) * 100)) : 100;
        const lastRec = chunk[chunk.length - 1];
        const identifier = (lastRec.data as any)?.name || (lastRec.data as any)?.fullName || (lastRec.data as any)?.policyNumber || `Row #${lastRec.sourceRowNumber}`;
        onProgress({
          current: processedCount,
          total: totalToProcess,
          percentage,
          stage: `Staging ${lane.entityType} skipped records...`,
          detail: `Skipping unmapped/review records (${processedCount} of ${totalToProcess})`
        });
      }

      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  };

  // Process Clean
  await processBatchOfInserts(buckets.clean, "CLEAN");
  
  // Process Warnings
  await processBatchOfInserts(buckets.warning, "WARNING");
  
  // Process Duplicates (Pre-fetch existing records once to prevent N+1 query loop)
  if (strategy === DuplicateStrategyEnum.SKIP) {
    await processBatchOfSkipped(buckets.duplicates, "DUPLICATE");
  } else {
    const existingForDuplicates = (strategy === DuplicateStrategyEnum.UPDATE && buckets.duplicates.length > 0)
      ? await lane.fetchExistingRecords()
      : [];

    for (const record of buckets.duplicates) {
      if (strategy === DuplicateStrategyEnum.IMPORT_NEW) {
        await runWithProgress(record, "DUPLICATE", "INSERT");
      } else if (strategy === DuplicateStrategyEnum.UPDATE) {
        const match = lane.matchDuplicate(record.data, existingForDuplicates);
        if (match.isDuplicate && match.matchedId) {
          await runWithProgress(record, "DUPLICATE", "UPDATE", match.matchedId);
        } else {
          await runWithProgress(record, "DUPLICATE", "SKIP");
        }
      }
    }
  }

  // Process Review & Blocked (Fast batch staging)
  await processBatchOfSkipped(buckets.review, "REVIEW");
  await processBatchOfSkipped(buckets.blocked, "BLOCKED");

  // Flush any remaining staged rows
  await flushStaging();

  // Auto-retry queue: After any import, try to resolve pending relationships across all entities
  await autoRetryPendingRelationships(session.id);

  void dbInsertAuditLog({
    actionType: "BATCH_IMPORT_COMPLETED",
    entityType: lane.entityType?.toUpperCase() || "IMPORT",
    entityId: session.id,
    metadata: {
      entityType: lane.entityType,
      fileName: session.fileName,
      importedCount: result.importedCount,
      updatedCount: result.updatedCount,
      skippedCount: result.skippedCount,
      totalRows: result.sourceRowCount,
      totalPremium: result.totalPremium,
    },
  });

  return result;
}

export async function autoRetryPendingRelationships(currentSessionId: string) {
  const db = getDb();
  try {
    const pendingRows = await db.select().from(importStaging).where(eq(importStaging.status, "PENDING_RETRY"));
    let retriedCount = 0;

    for (const row of pendingRows) {
      try {
        const lane = getLane(row.entityType);
        const data = JSON.parse(row.mappedData || "{}");
        const rawSourceData = JSON.parse(row.rawSourceData || "{}");
        
        // Mock record object for the lane insert
        const record = { data, rawSourceData, sourceRowHash: row.sourceRowHash };
        const res = await lane.insertRecord(data, { id: row.sessionId }, record);
        
        // Success! Update staging record
        await db.update(importStaging).set({
          status: "CLEAN", // Now resolved
          actionTaken: "INSERT",
          finalEntityId: res.id,
          errors: "Resolved via Auto-Retry",
          updatedAt: new Date().toISOString()
        }).where(eq(importStaging.id, row.id));

        retriedCount++;
      } catch (err: any) {
        // Still failed, leave it pending
      }
    }
    if (retriedCount > 0) {
      console.log(`[Auto-Retry] Successfully resolved ${retriedCount} pending relationship rows.`);
    }
  } catch (err) {
    console.error("[Auto-Retry] Failed to process queue:", err);
  }
}
