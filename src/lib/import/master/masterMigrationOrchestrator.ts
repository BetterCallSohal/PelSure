import { ImportSession, DuplicateStrategy, ImportRecord } from "../core/types";
import { getLane, ImportExecutionResult, ImportProgressCallback } from "../core/registry";
import { buildExecutionPlan } from "./migrationPlanBuilder";
import { createResolutionContext, resolvePolicyRelationships, resolveClaimRelationships, resolveCommissionRelationships, resolveTransactionRelationships, normalizeKey } from "./relationshipResolver";
import { getDb } from "../../../db";
import { clients, policies } from "../../../db/schema";
import { v4 as uuidv4 } from "uuid";
import { parseSafeNumber, parseSafeText } from "../core/normalization";

export interface MasterStagedData {
  clean: ImportRecord[];
  warning: ImportRecord[];
  review: ImportRecord[];
  blocked: ImportRecord[];
  duplicates: ImportRecord[];
}

export function validateAndBucketRow(
  lane: any,
  mappedRow: Record<string, any>,
  rawRow: Record<string, any>,
  rowNumber: number,
  sourceRowHash: string,
  importSessionId: string,
  existingRecords: any[],
  buckets: MasterStagedData
) {
  // 1. Identity validation guard dynamically driven by lane profile
  if (lane.mappingProfile?.fields) {
    const identityFields = lane.mappingProfile.fields
      .filter((f: any) => f.required && f.targetField !== "policyNumber" && f.targetField !== "claimNumber")
      .map((f: any) => f.targetField);
    for (const idField of identityFields) {
      const fieldDef = lane.mappingProfile.fields.find((f: any) => f.targetField === idField);
      const rawVal = mappedRow[idField];
      const valStr = String(rawVal === undefined || rawVal === null ? "" : rawVal).trim();
      const isNumericField = fieldDef?.sampleDetectors?.isNumeric;
      const isInvalidNumber = isNumericField && (valStr === "" || parseSafeNumber(valStr) === null);
      const isInvalidText = !isNumericField && (valStr === "" || parseSafeText(valStr) === null);

      if (!valStr || valStr.includes("#REF!") || isInvalidNumber || isInvalidText) {
        buckets.review.push({
          sourceRowNumber: rowNumber,
          sourceRowHash,
          importSessionId,
          data: mappedRow,
          rawSourceData: rawRow,
          errors: [{
            message: isInvalidNumber
              ? `Invalid or non-numeric value in required field (${idField}: "${valStr || 'empty'}")`
              : (isInvalidText
                  ? `Missing, placeholder, or invalid identity in required field (${idField}: "${valStr || 'empty'}")`
                  : `Missing or corrupted identity (${idField})`)
          }]
        });
        return;
      }
    }
  }

  // 2. Normalize and Validate
  const normalizedRow = lane.normalizeRecord(mappedRow);
  let parseResult = lane.schema.safeParse(normalizedRow);
  const rowWarnings: string[] = [];

  // Graceful degradation (for non-required fields only)
  if (!parseResult.success) {
    const validationErrors = parseResult.error?.errors || parseResult.error?.issues || [];
    for (const err of validationErrors) {
      const field = err.path[0] as string;
      const isRequired = lane.mappingProfile?.fields?.find((f: any) => f.targetField === field)?.required;
      if (isRequired) continue;
      const badVal = normalizedRow[field];
      rowWarnings.push(`Invalid ${field} preserved in notes: ${badVal}`);
      normalizedRow.notes = normalizedRow.notes ? `${normalizedRow.notes} | Invalid ${field}: ${badVal}` : `Invalid ${field}: ${badVal}`;
      delete normalizedRow[field];
    }
    parseResult = lane.schema.safeParse(normalizedRow);
  }

  if (!parseResult.success) {
    buckets.blocked.push({ 
      sourceRowNumber: rowNumber,
      sourceRowHash,
      importSessionId,
      data: normalizedRow,
      rawSourceData: rawRow,
      errors: parseResult.error?.errors || [{ message: "Validation failed" }] 
    });
  } else {
    const match = lane.matchDuplicate(parseResult.data, existingRecords);
    const outputRecord = {
      data: parseResult.data,
      sourceRowHash,
      importSessionId,
      sourceRowNumber: rowNumber,
      warnings: rowWarnings,
      rawSourceData: rawRow,
    };

    if (match.isDuplicate) {
      buckets.duplicates.push({ ...outputRecord, reason: match.matchReason, matchedId: match.matchedId });
    } else if (match.needsReview) {
      buckets.review.push({ ...outputRecord, errors: [{ message: `Possible duplicate: ${match.matchReason}` }] });
    } else if (rowWarnings.length > 0) {
      buckets.warning.push(outputRecord);
      existingRecords.push({ id: `batch-warning-${rowNumber}`, ...parseResult.data, data: JSON.stringify({ idNumber: parseResult.data.idNumber }) });
    } else {
      buckets.clean.push(outputRecord);
      existingRecords.push({ id: `batch-clean-${rowNumber}`, ...parseResult.data, data: JSON.stringify({ idNumber: parseResult.data.idNumber }) });
    }
  }
}

export async function previewMasterMigration(
  includedEntities: string[],
  stagedDataByEntity: Record<string, MasterStagedData>
): Promise<Record<string, MasterStagedData>> {
  const executionPlan = buildExecutionPlan(includedEntities);
  const db = getDb();
  const resolutionContext = createResolutionContext();
  
  // Preload existing entities to handle duplicates/skipped items
  const existingClients = await db.select().from(clients);
  for (const c of existingClients) {
    if (c.sourceRecordId) resolutionContext.createdClientIdsBySourceId[normalizeKey(c.sourceRecordId)] = c.id;
    if (c.name) resolutionContext.createdClientIdsByName[normalizeKey(c.name)] = c.id;
    if (c.data) {
      try {
        const parsedData = JSON.parse(c.data);
        if (parsedData.idNumber) resolutionContext.createdClientIdsByIdNumber[normalizeKey(parsedData.idNumber)] = c.id;
      } catch (e) { }
    }
  }

  const existingPolicies = await db.select().from(policies);
  for (const p of existingPolicies) {
    if (p.sourceRecordId) resolutionContext.createdPolicyIdsBySourceId[normalizeKey(p.sourceRecordId)] = p.id;
    if (p.policyNumber) resolutionContext.createdPolicyIdsByNumber[normalizeKey(p.policyNumber)] = p.id;
    if (p.clientId) resolutionContext.policyClientIdMap[p.id] = p.clientId;
  }

  const finalStagedData: Record<string, MasterStagedData> = {};
  
  for (const entityType of executionPlan) {
    const staged = stagedDataByEntity[entityType];
    if (!staged) continue;
    
    const newStaged: MasterStagedData = {
      clean: [],
      warning: [],
      review: [...staged.review],
      blocked: [...staged.blocked],
      duplicates: [...staged.duplicates]
    };

    // Index duplicate records so downstream entities can resolve relationships to them
    for (const dup of staged.duplicates) {
      const assignedId = dup.matchedId || dup.data._id || uuidv4();
      dup.data._id = assignedId;
      if (entityType === "Client") {
        resolutionContext.createdClientIdsByHash[normalizeKey(dup.sourceRowHash)] = assignedId;
        if (dup.data.sourceRecordId) resolutionContext.createdClientIdsBySourceId[normalizeKey(dup.data.sourceRecordId)] = assignedId;
        if (dup.data.name) resolutionContext.createdClientIdsByName[normalizeKey(dup.data.name)] = assignedId;
      } else if (entityType === "Policy") {
        resolutionContext.createdPolicyIdsByHash[normalizeKey(dup.sourceRowHash)] = assignedId;
        if (dup.data.sourceRecordId) resolutionContext.createdPolicyIdsBySourceId[normalizeKey(dup.data.sourceRecordId)] = assignedId;
        if (dup.data.policyNumber) resolutionContext.createdPolicyIdsByNumber[normalizeKey(dup.data.policyNumber)] = assignedId;
        if (dup.data._resolvedClientId) resolutionContext.policyClientIdMap[assignedId] = dup.data._resolvedClientId;
      }
    }
    
    const processBucket = (bucket: ImportRecord[], targetBucket: ImportRecord[]) => {
      for (const record of bucket) {
        let isBlocked = false;

        // 1. Resolve relationships
        if (entityType === "Policy") {
          resolvePolicyRelationships(record.data, record.sourceRowHash, resolutionContext);
          if (!record.data._resolvedClientId) {
            newStaged.blocked.push({ ...record, errors: [...(record.errors || []), { message: "[RELATIONSHIP_ERROR] Parent Client missing or failed validation." }] });
            isBlocked = true;
          }
        } else if (entityType === "Claim") {
          resolveClaimRelationships(record.data, record.sourceRowHash, resolutionContext);
          if (!record.data._resolvedPolicyId) {
            newStaged.blocked.push({ ...record, errors: [...(record.errors || []), { message: "[RELATIONSHIP_ERROR] Parent Policy missing or failed validation." }] });
            isBlocked = true;
          }
        } else if (entityType === "Commission") {
          resolveCommissionRelationships(record.data, record.sourceRowHash, resolutionContext);
          if (!record.data._resolvedPolicyId) {
            newStaged.blocked.push({ ...record, errors: [...(record.errors || []), { message: "[RELATIONSHIP_ERROR] Parent Policy missing or failed validation." }] });
            isBlocked = true;
          }
        } else if (entityType === "Transaction") {
          resolveTransactionRelationships(record.data, record.sourceRowHash, resolutionContext);
          if (!record.data._resolvedPolicyId && !record.data._resolvedClientId) {
            newStaged.blocked.push({ ...record, errors: [...(record.errors || []), { message: "[RELATIONSHIP_ERROR] Parent Policy or Client missing or failed validation." }] });
            isBlocked = true;
          }
        }
        
        if (isBlocked) continue;

        // 2. Generate UUID and capture in context for child dependencies
        const mockId = record.data._id || uuidv4();
        record.data._id = mockId;
        
        if (entityType === "Client") {
          resolutionContext.createdClientIdsByHash[normalizeKey(record.sourceRowHash)] = mockId;
          if (record.data.sourceRecordId) resolutionContext.createdClientIdsBySourceId[normalizeKey(record.data.sourceRecordId)] = mockId;
          if (record.data.idNumber) resolutionContext.createdClientIdsByIdNumber[normalizeKey(record.data.idNumber)] = mockId;
          if (record.data.name) resolutionContext.createdClientIdsByName[normalizeKey(record.data.name)] = mockId;
        } else if (entityType === "Policy") {
          resolutionContext.createdPolicyIdsByHash[normalizeKey(record.sourceRowHash)] = mockId;
          if (record.data.sourceRecordId) resolutionContext.createdPolicyIdsBySourceId[normalizeKey(record.data.sourceRecordId)] = mockId;
          if (record.data.policyNumber) resolutionContext.createdPolicyIdsByNumber[normalizeKey(record.data.policyNumber)] = mockId;
          if (record.data.carrierPolicyNo) resolutionContext.createdPolicyIdsByNumber[normalizeKey(record.data.carrierPolicyNo)] = mockId;
          if (record.data._resolvedClientId) resolutionContext.policyClientIdMap[mockId] = record.data._resolvedClientId;
        }
        
        targetBucket.push(record);
      }
    };
    
    processBucket(staged.clean, newStaged.clean);
    processBucket(staged.warning, newStaged.warning);
    
    finalStagedData[entityType] = newStaged;
  }
  
  return finalStagedData;
}

export async function executeMasterMigration(
  masterSessionId: string,
  includedEntities: string[],
  stagedDataByEntity: Record<string, MasterStagedData>,
  strategy: DuplicateStrategy,
  options: { assignClientNumbers?: boolean; assignPolicyNumbers?: boolean; assignClaimNumbers?: boolean } = {},
  onProgress?: ImportProgressCallback
): Promise<Record<string, ImportExecutionResult>> {
  const executionPlan = buildExecutionPlan(includedEntities);
  const results: Record<string, ImportExecutionResult> = {};
  
  console.log(`[MASTER_MIGRATION] Execution Plan: ${executionPlan.join(" -> ")}`);

  const totalAllRows = executionPlan.reduce((sum, entityType) => {
    const staged = stagedDataByEntity[entityType];
    if (!staged) return sum;
    return sum + (staged.clean.length + staged.warning.length + staged.review.length + staged.blocked.length + staged.duplicates.length);
  }, 0);
  let globalProcessedCount = 0;

  for (const entityType of executionPlan) {
    const lane = getLane(entityType);
    const staged = stagedDataByEntity[entityType];
    
    if (!staged) {
      console.warn(`[MASTER_MIGRATION] Missing staged data for ${entityType}, skipping.`);
      continue;
    }

    const allRecords = [...staged.clean, ...staged.warning, ...staged.review, ...staged.blocked, ...staged.duplicates];

    // Create a mock session for the lane execution
    const laneSession: ImportSession = {
      id: `${masterSessionId}_${entityType}`,
      startedAt: new Date().toISOString(),
      status: "validating",
      entity: entityType,
      sourceFile: "MasterMigrationBatch",
      totalRows: allRecords.length,
      validRows: staged.clean.length + staged.warning.length,
      errorRows: staged.review.length + staged.blocked.length,
      duplicateRows: staged.duplicates.length,
      assignClientNumbers: options.assignClientNumbers ?? false,
      assignPolicyNumbers: options.assignPolicyNumbers ?? false,
      assignClaimNumbers: options.assignClaimNumbers ?? false,
      results: {
        importedCount: 0, updatedCount: 0, skippedCount: 0, sourceRowCount: 0, stagedRowCount: 0,
        importedClean: 0, importedWarning: 0, needsReview: 0, blocked: 0, duplicatesUpdated: 0,
        duplicatesSkipped: 0, duplicatesNew: 0, errors: []
      }
    };

    console.log(`[MASTER_MIGRATION] Executing ${entityType}...`);
    
    // We already resolved relationships and generated IDs in the preview step.
    // We just need to execute the import. The insertRecord function in each lane
    // will pick up the data._id and relationships.
    const result = await lane.executeImport(laneSession, staged, strategy, (progress) => {
      if (onProgress) {
        const overallCurrent = globalProcessedCount + progress.current;
        const overallPercentage = totalAllRows > 0 ? Math.min(100, Math.round((overallCurrent / totalAllRows) * 100)) : progress.percentage;
        onProgress({
          current: overallCurrent,
          total: totalAllRows,
          percentage: overallPercentage,
          stage: `[${entityType}] ${progress.stage}`,
          detail: progress.detail
        });
      }
    });

    globalProcessedCount += allRecords.length;
    results[entityType] = result;
  }

  return results;
}
