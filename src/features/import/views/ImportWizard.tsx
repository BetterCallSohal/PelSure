import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useImportStore } from "../hooks/useImportStore";
import { parseFile } from "../../../lib/import/parsers";
import { getLane } from "../../../lib/import/core/registry";
import { generateSmartMapping, MappingMode, SmartMappingResult } from "../../../lib/import/core/smartMapper";
import { computeSourceRowHash } from "../../../lib/import/core/hash";
import useAppStore from "../../../store/useAppStore";
import { sanitizeCsvRow } from "../../../lib/import/reporting/sanitizer";
import Papa from "papaparse";
import { DuplicateStrategyEnum } from "../../../lib/import/core/types";
import { parseSafeNumber, parseSafeText } from "../../../lib/import/core/normalization";
import { initDbStore } from "../../../db/useAppStore.db";
import { FileArrowUp, DownloadSimple, WarningCircle, IdentificationCard, Sparkle, ShieldCheck, WarningOctagon, HandCoins, Receipt } from "@phosphor-icons/react";
import { showToast } from "../../../utils/showToast.js";

import ImportStepper from "../components/ImportStepper";
import ImportFooterActions from "../components/ImportFooterActions";
import MappingTable from "../components/MappingTable";
import ImportSelect from "../components/ImportSelect";

const STEPS = ["Upload", "Detect", "Map", "Validate", "Preview", "Execute"];

export default function ImportWizard({ onClose, entityType = "Client" }: { onClose: () => void, entityType?: string }) {
  const { 
    activeSessionId, sessions, updateSession, createSession, setActiveSession,
    currentStep, setCurrentStep, file, rawParsedData, fieldMappings,
    cleanData, warningData, reviewData, blockedData, duplicates, duplicateStrategy, 
    assignClientNumbers, assignPolicyNumbers, assignClaimNumbers, isProcessing, progress, executeResult,
    setWizardState, resetWizardState 
  } = useImportStore();

  const targetEntity = entityType || "Client";
  const session = activeSessionId ? sessions[activeSessionId] : null;
  const currentEntity = targetEntity.toLowerCase();
  const isClientLane = currentEntity === "client";
  const isPolicyLane = currentEntity === "policy";
  const isClaimLane = currentEntity === "claim";
  const isCommissionLane = currentEntity === "commission";
  const isTransactionLane = currentEntity === "transaction";

  // Prevent cross-lane contamination: if an active session belongs to a different lane, reset the wizard cleanly
  useEffect(() => {
    if (activeSessionId && sessions[activeSessionId]) {
      const sessEntity = (sessions[activeSessionId].entity || sessions[activeSessionId].entityType || "").toLowerCase();
      if (sessEntity && sessEntity !== targetEntity.toLowerCase()) {
        console.warn(`[ImportWizard] Stale session (${sessEntity}) detected for lane (${targetEntity}). Resetting.`);
        resetWizardState();
        setActiveSession(null);
      }
    }
  }, [targetEntity, activeSessionId, sessions, resetWizardState, setActiveSession]);

  // Cleanup on close
  const [mixedWarning, setMixedWarning] = useState("");
  const handleClose = () => {
    if (executeResult || currentStep === 5) {
      try {
        void initDbStore(true);
        if (typeof window !== "undefined") {
          const detail = { entity: currentEntity, entityType: currentEntity };
          window.dispatchEvent(new CustomEvent("pelsure:entity_mutation", { detail }));
          window.dispatchEvent(new CustomEvent("pelsure:client_mutated", { detail }));
          window.dispatchEvent(new CustomEvent("pelsure:policy_mutated", { detail }));
          window.dispatchEvent(new CustomEvent("pelsure:claim_mutated", { detail }));
          window.dispatchEvent(new CustomEvent("pelsure:commission_mutated", { detail }));
          window.dispatchEvent(new CustomEvent("pelsure:transaction_mutated", { detail }));
        }
      } catch (e) {
        console.error("Failed to sync store on close", e);
      }
    }
    resetWizardState();
    onClose();
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || !e.target.files[0]) return;
    const selectedFile = e.target.files[0];
    
    // Clear any previous transient state
    setWizardState({
      fieldMappings: {},
      cleanData: [],
      warningData: [],
      reviewData: [],
      blockedData: [],
      duplicates: [],
      executeResult: null,
      file: selectedFile,
      isProcessing: true,
    });

    // Create new session cleanly attached to targetEntity
    const id = createSession(targetEntity, selectedFile);
    updateSession(id, { status: "mapping" });
    
    try {
      const parsed = await parseFile(selectedFile);
      
      let warning = "";
      if (parsed.headers) {
         const hasClient = parsed.headers.some((h: string) => /full name|client name|company name|nric|client type|individual|ssm/i.test(h));
         const hasPolicy = parsed.headers.some((h: string) => /policy number|policy no|underwriting carrier|sum insured/i.test(h));
         const hasClaim = parsed.headers.some((h: string) => /claim no|claim number|loss ref|loss date|incident/i.test(h));
         const hasCommission = parsed.headers.some((h: string) => /commission rate|carrier statement|statement ref/i.test(h));
         const hasTransaction = parsed.headers.some((h: string) => /transaction id|payment method|transaction type/i.test(h));

         // Warning for obvious lane mismatch
         if (targetEntity.toLowerCase() === "claim" && hasClient && !hasClaim && !hasPolicy) {
            warning = "Spreadsheet Mismatch: This file contains Client Roster headers (Full Name, NRIC/SSM, Client Type), but you are currently inside the Claims Lane. Claims require Policy Numbers and Loss Dates. Please import this file under Step 1 (Clients).";
         } else if (targetEntity.toLowerCase() === "client" && hasPolicy && !hasClient) {
            warning = "Spreadsheet Mismatch: This file appears to be a Policy Schedule rather than a Client Roster. Please import under Step 2 (Policies).";
         } else if (targetEntity.toLowerCase() === "client" && hasClaim && !hasClient) {
            warning = "Spreadsheet Mismatch: This file appears to be a Claims Register rather than a Client Roster. Please import under Step 4 (Claims).";
         } else {
            const count = [hasClient, hasPolicy, hasClaim, hasCommission, hasTransaction].filter(Boolean).length;
            if (count > 1) {
               warning = "This file appears to contain data for multiple entity types. PelSure currently supports importing one lane at a time. Other columns will be safely preserved in notes.";
            }
         }
      }
      setMixedWarning(warning);
      setWizardState({ rawParsedData: parsed, currentStep: 1 });
    } catch (err: any) {
      showToast(`File parse error: ${err.message}`, "error");
    } finally {
      setWizardState({ isProcessing: false });
    }
  };

  const handleDetect = (mode: MappingMode = 'balanced') => {
    try {
      const lane = getLane(targetEntity);
      const headers = rawParsedData?.headers || [];
      const sampleRows = rawParsedData?.data || [];
      
      if (!lane.mappingProfile) {
        throw new Error(`Mapping profile not found for lane ${targetEntity}`);
      }

      // Generate smart mapping using the specific lane profile
      const mappingResults = generateSmartMapping(lane.mappingProfile, headers, sampleRows, mode);
      
      // Filter out any stale fieldMappings from previous sessions or different entity types
      const validTargetFields = new Set(lane.mappingProfile.fields.map(f => f.targetField));
      const newMappings: Record<string, any> = {};

      for (const [targetField, existingVal] of Object.entries(fieldMappings)) {
        if (validTargetFields.has(targetField) && existingVal) {
          newMappings[targetField] = existingVal;
        }
      }

      for (const [targetField, result] of Object.entries(mappingResults)) {
        if (!newMappings[targetField] || typeof newMappings[targetField] === 'string' || mode === 'strict') {
          newMappings[targetField] = result;
        }
      }
    
      setWizardState({ fieldMappings: newMappings, currentStep: 2 });
    } catch (err: any) {
      console.error("Detect step failed:", err);
      showToast("Failed to advance. Internal error: " + err.message, "error");
    }
  };

  const runValidation = async () => {
    const totalRowsCount = rawParsedData?.data?.length || 0;
    setWizardState({ 
      isProcessing: true, 
      progress: {
        current: 0,
        total: totalRowsCount,
        percentage: 0,
        stage: "Validating schema & detecting duplicates...",
        detail: `Initializing check for ${totalRowsCount} records`
      }
    });
    try {
      const lane = getLane(targetEntity);
      const existingRecords = await lane.fetchExistingRecords();
      
      const clean: any[] = [];
      const warning: any[] = [];
      const review: any[] = [];
      const blocked: any[] = [];
      const dups: any[] = [];

      const rows = rawParsedData?.data || [];
        const getSourceColName = (mappingValue: any) => {
          if (!mappingValue) return null;
          return typeof mappingValue === 'string' ? mappingValue : mappingValue.sourceCol;
        };

        const mappedHeaderValues = Object.values(fieldMappings).map(getSourceColName).filter(Boolean);
        const mappedHeaderValuesSet = new Set(mappedHeaderValues);

        let lastProgressTime = 0;
        for (let idx = 0; idx < rows.length; idx++) {
          const row = rows[idx];
          const rowNumber = idx + 1;
          const now = Date.now();
          
          if (idx === 0 || idx === rows.length - 1 || (idx % 75 === 0 && now - lastProgressTime > 60)) {
            lastProgressTime = now;
            setWizardState({
              progress: {
                current: idx + 1,
                total: rows.length,
                percentage: Math.min(100, Math.round(((idx + 1) / rows.length) * 100)),
                stage: "Validating records & detecting duplicates...",
                detail: `Validated ${idx + 1} of ${rows.length} rows`
              }
            });
            await new Promise((r) => setTimeout(r, 0));
          }
          
          const mappedRow: any = {};
          const rowWarnings: string[] = [];
          
          for (const [targetField, mappingValue] of Object.entries(fieldMappings)) {
            const sourceCol = getSourceColName(mappingValue);
            if (sourceCol) {
              let val = row[sourceCol];
              if (typeof val === 'string') val = val.trim();
              mappedRow[targetField] = val;
            }
          }

        // Identity rules dynamically driven by mapping profile
        const identityFields = lane.mappingProfile.fields.filter(f => f.required).map(f => f.targetField);
        
        let hasBrokenIdentity = false;
        for (const idField of identityFields) {
          const fieldDef = lane.mappingProfile.fields.find(f => f.targetField === idField);
          const rawVal = mappedRow[idField];
          const valStr = String(rawVal === undefined || rawVal === null ? "" : rawVal).trim();
          const isNumericField = fieldDef?.sampleDetectors?.isNumeric;
          const isInvalidNumber = isNumericField && (valStr === "" || parseSafeNumber(valStr) === null);
          const isInvalidText = !isNumericField && (valStr === "" || parseSafeText(valStr) === null);

          if (!valStr || valStr.includes("#REF!") || isInvalidNumber || isInvalidText) {
             review.push({ 
               row: rowNumber, 
               errors: [{ 
                 path: [idField], 
                 message: isInvalidNumber 
                   ? `Invalid or non-numeric value in required field (${idField}: "${valStr || 'empty'}")` 
                   : (isInvalidText 
                       ? `Missing, placeholder, or invalid identity in required field (${idField}: "${valStr || 'empty'}")` 
                       : `Missing or corrupted identity (${idField})`)
               }], 
               data: row 
             });
             hasBrokenIdentity = true;
             break;
          }
        }
        if (hasBrokenIdentity) continue;

        // Preserve unmapped extras
        const extras: Record<string, any> = {};
        if (row && typeof row === 'object') {
          for (const [k, v] of Object.entries(row)) {
            if (!mappedHeaderValuesSet.has(k) && v) extras[k] = v;
          }
        }
        if (Object.keys(extras).length > 0) {
          const bulletList = Object.entries(extras)
            .map(([k, v]) => `• ${k}: ${v}`)
            .join("\n");
          const extraBlock = `\n\n════ Legacy Custom Attributes ════\n${bulletList}\n══════════════════════════════════`;
          mappedRow.notes = mappedRow.notes ? `${mappedRow.notes}${extraBlock}` : extraBlock.trim();
        }

        let rawString = "";
        try {
          rawString = JSON.stringify(row);
        } catch (e) {
          rawString = String(row);
        }
        const sourceRowHash = await computeSourceRowHash(rawString);

        // 2. Normalize categorical fields before schema validation
        const normalizedRow = lane.normalizeRecord(mappedRow);

        if (rowNumber === 1) {
          console.log(`[WIZARD_VALIDATION][${targetEntity}] Schema name: ${lane.schema.constructor.name}`);
          console.log(`[WIZARD_VALIDATION][${targetEntity}] First mapped row before parse:`, normalizedRow);
        }

        // 3. Schema validation
        let parseResult = lane.schema.safeParse(normalizedRow);
        
        // Graceful degradation (catch optional errors)
        if (!parseResult.success) {
          const validationErrors = parseResult.error?.errors || parseResult.error?.issues || [];
          let hasFatal = false;

            // Attempt graceful degradation for all failing fields. 
            // If they are required, the re-parse will fail anyway.
            for (const err of validationErrors) {
              const field = err.path[0] as string;
              const badVal = normalizedRow[field];
              rowWarnings.push(`Invalid ${field} preserved in notes: ${badVal}`);
              normalizedRow.notes = normalizedRow.notes ? `${normalizedRow.notes} | Invalid ${field}: ${badVal}` : `Invalid ${field}: ${badVal}`;
              delete normalizedRow[field];
            }

            // Re-parse after degradation
            parseResult = lane.schema.safeParse(normalizedRow);
          }

        if (!parseResult.success) {
          blocked.push({ 
            sourceRowNumber: rowNumber, 
            sourceRowHash,
            importSessionId: activeSessionId!,
            data: normalizedRow,
            rawSourceData: row,
            errors: parseResult.error?.errors || parseResult.error?.issues || [{ message: "Validation failed" }] 
          });
        } else {
          const match = lane.matchDuplicate(parseResult.data, existingRecords);
          
          const outputRecord = { 
            data: parseResult.data, 
            sourceRowHash, 
            importSessionId: activeSessionId,
            sourceRowNumber: rowNumber,
            warnings: rowWarnings,
            rawSourceData: row,
            _meta: normalizedRow._meta,
            _originalValues: normalizedRow._originalValues
          };

          if (match.isDuplicate) {
            dups.push({ ...outputRecord, row: rowNumber, reason: match.matchReason, matchedId: match.matchedId });
          } else if (match.needsReview) {
            review.push({ ...outputRecord, row: rowNumber, errors: [{ message: `Possible duplicate: ${match.matchReason}` }] });
          } else if (rowWarnings.length > 0) {
            warning.push(outputRecord);
            existingRecords.push({ id: `batch-warning-${rowNumber}`, ...parseResult.data, data: JSON.stringify({ idNumber: parseResult.data.idNumber }) });
          } else {
            clean.push(outputRecord);
            existingRecords.push({ id: `batch-clean-${rowNumber}`, ...parseResult.data, data: JSON.stringify({ idNumber: parseResult.data.idNumber }) });
          }
        }
      }

      setWizardState({ 
        cleanData: clean, 
        warningData: warning,
        reviewData: review,
        blockedData: blocked,
        duplicates: dups, 
        currentStep: 3
      });
      
      updateSession(activeSessionId!, {
        totalRows: rawParsedData?.totalParsed || 0,
        validRows: clean.length + warning.length,
        errorRows: blocked.length + review.length,
        duplicateRows: dups.length,
        status: "validating"
      });
    } catch (err: any) {
      console.error("Validation error:", err);
      showToast(`An unexpected error occurred during validation: ${err.message}`, "error");
    } finally {
      setWizardState({ isProcessing: false });
    }
  };

  const handleExecute = async () => {
    if (!activeSessionId) return;
    const totalExecRows = cleanData.length + warningData.length + duplicates.length + reviewData.length + blockedData.length;
    setWizardState({ 
      isProcessing: true,
      progress: {
        current: 0,
        total: totalExecRows,
        percentage: 0,
        stage: `Ingesting ${targetEntity} records into SQLite database...`,
        detail: `Starting ingestion of ${totalExecRows} records`
      }
    });
    
    try {
      const lane = getLane(targetEntity);
      console.log(`[WIZARD_EXECUTE] Calling executeGenericImport for lane: ${targetEntity}`);
      const buckets = {
        clean: cleanData,
        warning: warningData,
        review: reviewData,
        blocked: blockedData,
        duplicates: duplicates
      };

      console.log("[WIZARD_MANUAL_EXECUTE_DEBUG] Execute requested:");
      console.log("- Selected Lane:", targetEntity);
      console.log("- ImportSessionId:", activeSessionId);
      console.log("- Clean Rows:", cleanData.length);
      console.log("- Review Rows:", reviewData.length);
      console.log("- Blocked Rows:", blockedData.length);
      console.log("- First Clean Row Payload:", cleanData.length > 0 ? JSON.stringify(cleanData[0], null, 2) : "NONE");

      let safeSession = session;
      if (!safeSession && activeSessionId) {
        safeSession = {
          id: activeSessionId,
          entity: targetEntity,
          fileName: file?.name || "recovered.csv",
          fileSize: file?.size || 0,
          status: "validating",
          startedAt: new Date().toISOString(),
        } as any;
      }
      
      if (safeSession) {
        safeSession = { ...safeSession, assignClientNumbers, assignPolicyNumbers, assignClaimNumbers };
      }

      const result = await lane.executeImport(safeSession!, buckets, duplicateStrategy as any, (p) => {
        setWizardState({ progress: p });
      });
      
      console.log("[WIZARD_MANUAL_EXECUTE_DEBUG] Executor Return Summary:", result);
      console.log("[WIZARD_MANUAL_EXECUTE_DEBUG] Target Table(s) Affected based on lane.");

      updateSession(activeSessionId, {
        status: (result.errors && result.errors.length > 0) ? "completed_with_errors" : "completed",
        results: {
          importedCount: result.importedCount,
          updatedCount: result.updatedCount,
          skippedCount: result.skippedCount,
          
          sourceRowCount: result.sourceRowCount,
          stagedRowCount: result.stagedRowCount,
          importedClean: result.importedClean,
          importedWarning: result.importedWarning,
          needsReview: result.needsReview,
          blocked: result.blocked,
          duplicatesUpdated: result.duplicatesUpdated,
          duplicatesSkipped: result.duplicatesSkipped,
          duplicatesNew: result.duplicatesNew,
          totalPremium: result.totalPremium,
          totalCommission: result.totalCommission,
          totalClaims: result.totalClaims,
          sourceTotalPremium: result.sourceTotalPremium,
          sourceTotalCommission: result.sourceTotalCommission,
          errors: result.errors.map(e => ({ row: e.row, error: e.error, data: e.data || {} }))
        }
      });

      // Refetch DB into Zustand store so UI updates immediately
      try {
        await initDbStore(true);
        if (typeof window !== "undefined") {
          const detail = { entity: currentEntity, entityType: currentEntity, count: (result.importedCount || 0) + (result.updatedCount || 0) };
          window.dispatchEvent(new CustomEvent("pelsure:entity_mutation", { detail }));
          window.dispatchEvent(new CustomEvent("pelsure:client_mutated", { detail }));
          window.dispatchEvent(new CustomEvent("pelsure:policy_mutated", { detail }));
          window.dispatchEvent(new CustomEvent("pelsure:claim_mutated", { detail }));
          window.dispatchEvent(new CustomEvent("pelsure:commission_mutated", { detail }));
          window.dispatchEvent(new CustomEvent("pelsure:transaction_mutated", { detail }));
        }
      } catch (e) {
        console.error("Failed to rehydrate store after import", e);
      }

      setWizardState({ executeResult: result, currentStep: 5 });
    } catch (err: any) {
      console.error("Execution error:", err);
      // @ts-ignore
      window._wizardExecuteError = err.message || String(err) || "Unknown error occurred";
      showToast(`An unexpected error occurred during execution: ${err.message}`, "error");
    } finally {
      setWizardState({ isProcessing: false });
    }
  };

  const [downloaded, setDownloaded] = useState(false);

  const downloadErrorReport = () => {
    let rows: any[] = [];
    
    if (session?.results?.errors && session.results.errors.length > 0) {
      const execRows = session.results.errors.map(e => ({ Row: e.row, Type: "Execution Error", Error: e.error, Data: JSON.stringify(e.data || {}) }));
      rows = [...rows, ...execRows];
    }
    
    if (reviewData.length > 0) {
      const reviewRows = reviewData.map(r => ({ 
        Row: r.row, 
        Type: "Needs Review", 
        Error: Array.isArray(r.errors) ? r.errors.map((e: any) => e.message).join(" | ") : "Missing identity",
        Data: JSON.stringify(r.data || {}) 
      }));
      rows = [...rows, ...reviewRows];
    }
    
    if (blockedData.length > 0) {
      const blockedRows = blockedData.map(b => ({ 
        Row: b.row, 
        Type: "Blocked / Corrupted", 
        Error: Array.isArray(b.errors) ? b.errors.map((e: any) => e.message).join(" | ") : "Validation failed",
        Data: JSON.stringify(b.data || {}) 
      }));
      rows = [...rows, ...blockedRows];
    }
    
    if (rows.length === 0) return;
    
    const sanitized = rows.map(sanitizeCsvRow);
    const csv = Papa.unparse(sanitized);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `import_errors_${session?.id || 'export'}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    
    setDownloaded(true);
    setTimeout(() => setDownloaded(false), 3000);
  };

  const laneProfile = getLane(targetEntity).mappingProfile;
  const hasUnmappedRequired = laneProfile ? laneProfile.fields.filter(f => f.required).some(f => {
    const val = fieldMappings[f.targetField];
    return !val || (typeof val === 'object' && !val.sourceCol);
  }) : false;
  const mappedCount = Object.values(fieldMappings).filter(v => v && (typeof v === 'string' || v.sourceCol)).length;
  const isCompletelyUnmapped = mappedCount === 0;

  const modalContent = (
    <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/80 backdrop-blur-md p-2 sm:p-4 md:p-6 animate-in fade-in duration-200">
      <div 
        className="flex w-[96vw] max-w-5xl 2xl:max-w-6xl h-[88vh] max-h-[850px] min-h-[500px] flex-col overflow-hidden rounded-2xl bg-card border border-border shadow-2xl relative" 
        style={{ backgroundColor: "hsl(var(--card))" }}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-4 sm:px-6 py-3.5 bg-card flex-none" style={{ backgroundColor: "hsl(var(--card))" }}>
          <h2 className="text-base sm:text-lg font-bold text-foreground truncate">{laneProfile?.uiConfig?.importTitle || `Import ${targetEntity}s`}</h2>
          <div className="flex items-center gap-3">
            <ImportStepper steps={STEPS} currentStep={currentStep} />
            <button 
              type="button"
              onClick={handleClose} 
              className="w-8 h-8 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted flex items-center justify-center transition-colors cursor-pointer shrink-0"
              aria-label="Close"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="flex-1 min-h-0 overflow-hidden p-3 sm:p-4 md:p-5 bg-card flex flex-col" style={{ backgroundColor: "hsl(var(--card))" }}>
          {isProcessing ? (
            <div className="flex h-full flex-col items-center justify-center p-8">
              <div className="w-full max-w-md p-6 rounded-2xl bg-card border border-border shadow-2xl flex flex-col items-center gap-5 text-center animate-in fade-in zoom-in-95 duration-200">
                <div className="relative flex items-center justify-center">
                  <div className="w-16 h-16 rounded-full border-4 border-primary/20 border-t-primary animate-spin" />
                  <div className="absolute inset-0 flex items-center justify-center text-xs font-bold text-primary">
                    {progress ? `${progress.percentage}%` : "..."}
                  </div>
                </div>

                <div className="space-y-1.5 w-full">
                  <h3 className="text-base font-semibold text-foreground">
                    {progress?.stage || "Processing Migration..."}
                  </h3>
                  <p className="text-xs text-muted-foreground truncate max-w-full">
                    {progress?.detail || "Please wait while records are validated and ingested securely."}
                  </p>
                </div>

                {/* Animated Progress Bar Slider */}
                <div className="w-full space-y-2">
                  <div className="w-full h-3 bg-muted/60 rounded-full overflow-hidden p-0.5 border border-border/50">
                    <div
                      className="h-full bg-gradient-to-r from-primary to-primary/80 rounded-full transition-all duration-300 ease-out shadow-sm"
                      style={{ width: `${Math.max(4, progress?.percentage || (isProcessing ? 15 : 0))}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground font-medium px-0.5">
                    <span>{progress ? `${progress.current} of ${progress.total} processed` : "Preparing batch..."}</span>
                    <span>{progress ? `${progress.percentage}% completed` : "Active"}</span>
                  </div>
                </div>

                <div className="pt-2 text-[11px] text-muted-foreground/70 border-t border-border/40 w-full flex items-center justify-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
                  <span>SQLite Transaction Protection Active</span>
                </div>
              </div>
            </div>
          ) : (
            <>
              {currentStep === 0 && (
                <div className="flex-1 min-h-0 flex items-center justify-center">
                  <div 
                    className="flex flex-col items-center justify-center w-full max-w-2xl bg-card border border-dashed border-border rounded-2xl px-8 py-20 cursor-pointer hover:border-primary/50 transition-colors shadow-sm"
                    onClick={() => document.getElementById('file-upload').click()}
                  >
                    <div className={`w-14 h-14 rounded-2xl flex items-center justify-center mb-5 transition-colors ${file ? "bg-primary/15" : "bg-muted"}`}>
                      {file ? <FileArrowUp size={28} className="text-primary" /> : <DownloadSimple size={28} className="text-foreground" />}
                    </div>
                    <h3 className="mb-2 text-xl font-medium text-foreground">Upload File</h3>
                    <input id="file-upload" type="file" accept=".csv,.xlsx,.xls" onChange={handleFileUpload} className="hidden" />
                    <p className="text-sm text-muted-foreground text-center max-w-sm">
                      Drag and drop your file here, or click to browse.
                      <br />
                      <span className="text-xs opacity-70 mt-1 block">Supports CSV and XLSX. Max 50,000 rows.</span>
                    </p>
                  </div>
                </div>
              )}

              {currentStep === 1 && (
                <div className="flex-1 min-h-0 overflow-auto flex flex-col">
                  <h3 className="mb-4 text-xl font-medium text-foreground">Structure Detected</h3>
                  <p className="text-muted-foreground mb-6">Found <strong className="text-foreground">{rawParsedData?.totalParsed}</strong> rows and <strong className="text-foreground">{rawParsedData?.headers.length}</strong> columns.</p>
                  
                  {mixedWarning && (
                    <div className="mb-6 p-4 bg-yellow-500/10 border border-yellow-500/20 rounded-lg flex items-start gap-3 text-yellow-500">
                      <WarningCircle size={24} weight="fill" className="mt-0.5 shrink-0" />
                      <div>
                        <h4 className="font-semibold text-sm">Mixed Entities Detected</h4>
                        <p className="text-sm opacity-90 mt-1">{mixedWarning}</p>
                      </div>
                    </div>
                  )}

                  <ImportFooterActions onBack={() => setCurrentStep(0)} onNext={() => handleDetect('balanced')} nextLabel="Continue" />
                </div>
              )}

              {currentStep === 2 && (
                <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                  <div className="flex items-center justify-between mb-1.5 flex-none">
                    <h3 className="text-lg font-bold text-foreground">Map Fields</h3>
                  </div>
                  
                  {isCompletelyUnmapped && (
                    <div className="mb-4 p-3 bg-yellow-500/10 border border-yellow-500/20 rounded-lg flex items-center gap-2 text-yellow-500">
                      <WarningCircle size={20} weight="fill" />
                      <span className="text-sm font-medium">Auto-mapping could not match this file. Please review mappings manually.</span>
                    </div>
                  )}

                  {!isCompletelyUnmapped && hasUnmappedRequired && (
                    <div className="mb-4 p-3 bg-yellow-500/10 border border-yellow-500/20 rounded-lg flex items-center gap-2 text-yellow-500">
                      <WarningCircle size={20} weight="fill" />
                      <span className="text-sm font-medium">You have unmapped required fields. Any rows missing these fields will be flagged for review during validation.</span>
                    </div>
                  )}

                  {isClientLane && (
                    <div className="mb-3 rounded-xl border border-primary/30 bg-primary/5 py-2.5 px-3.5 shadow-2xs transition-all hover:border-primary/45">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center border border-primary/20 shrink-0">
                            <IdentificationCard size={18} weight="duotone" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-bold text-foreground">
                                Auto-Assign PelSure Client Numbers (`CLI-XXXX`)
                              </span>
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded text-[10px] font-bold bg-primary/15 text-primary border border-primary/30 uppercase tracking-wider">
                                <Sparkle size={10} weight="fill" /> Recommended
                              </span>
                            </div>
                            <p className="text-[11px] text-muted-foreground leading-tight mt-0.5">
                              Allocate official sequential Client Numbers. Disable to keep legacy IDs.
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={assignClientNumbers}
                            onClick={() => setWizardState({ assignClientNumbers: !assignClientNumbers })}
                            className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${assignClientNumbers ? 'bg-primary' : 'bg-muted-foreground/30'}`}
                          >
                            <span
                              className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs ring-0 transition duration-200 ease-in-out ${assignClientNumbers ? 'translate-x-4' : 'translate-x-0'}`}
                            />
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {isPolicyLane && (
                    <div className="mb-4 rounded-2xl border-2 border-emerald-500/30 bg-emerald-500/5 p-4 shadow-sm transition-all hover:border-emerald-500/50">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-start gap-3.5">
                          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center border border-emerald-500/20 shrink-0 mt-0.5">
                            <ShieldCheck size={22} weight="duotone" />
                          </div>
                          <div className="space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-bold text-foreground">
                                Auto-Assign PelSure Policy Numbers (`POL-XXXX`)
                              </span>
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-500 border border-emerald-500/30 uppercase tracking-wider">
                                Fallback
                              </span>
                            </div>
                            <p className="text-xs text-muted-foreground leading-relaxed max-w-2xl">
                              Generate sequential PelSure Policy Numbers (e.g. `POL-MY-2026-0001`) for any imported row where the original carrier policy number is missing.
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={assignPolicyNumbers}
                            onClick={() => setWizardState({ assignPolicyNumbers: !assignPolicyNumbers })}
                            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${assignPolicyNumbers ? 'bg-emerald-500' : 'bg-muted-foreground/30'}`}
                          >
                            <span
                              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${assignPolicyNumbers ? 'translate-x-5' : 'translate-x-0'}`}
                            />
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {isClaimLane && (
                    <div className="mb-4 rounded-2xl border-2 border-amber-500/30 bg-amber-500/5 p-4 shadow-sm transition-all hover:border-amber-500/50">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-start gap-3.5">
                          <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center border border-amber-500/20 shrink-0 mt-0.5">
                            <WarningOctagon size={22} weight="duotone" />
                          </div>
                          <div className="space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-bold text-foreground">
                                Auto-Assign PelSure Claim Numbers (`CLM-XXXX`)
                              </span>
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-500 border border-amber-500/30 uppercase tracking-wider">
                                Fallback
                              </span>
                            </div>
                            <p className="text-xs text-muted-foreground leading-relaxed max-w-2xl">
                              Generate sequential PelSure Claim Numbers (e.g. `CLM-MY-2026-0001`) for any imported loss record where the insurer claim number is unassigned.
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={assignClaimNumbers}
                            onClick={() => setWizardState({ assignClaimNumbers: !assignClaimNumbers })}
                            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${assignClaimNumbers ? 'bg-amber-500' : 'bg-muted-foreground/30'}`}
                          >
                            <span
                              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${assignClaimNumbers ? 'translate-x-5' : 'translate-x-0'}`}
                            />
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {isCommissionLane && (
                    <div className="mb-4 rounded-2xl border-2 border-purple-500/30 bg-purple-500/5 p-4 shadow-sm transition-all hover:border-purple-500/50">
                      <div className="flex items-start gap-3.5">
                        <div className="w-10 h-10 rounded-xl bg-purple-500/10 text-purple-500 flex items-center justify-center border border-purple-500/20 shrink-0 mt-0.5">
                          <HandCoins size={22} weight="duotone" />
                        </div>
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-bold text-foreground">
                              Carrier Statement Commission Reconciliation
                            </span>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/15 text-purple-500 border border-purple-500/30 uppercase tracking-wider">
                              Automated Ledger
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground leading-relaxed max-w-2xl">
                            Imported insurer commission statements will automatically reconcile against matching policy numbers to compute brokerage variances and update settlement ledgers.
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {isTransactionLane && (
                    <div className="mb-4 rounded-2xl border-2 border-blue-500/30 bg-blue-500/5 p-4 shadow-sm transition-all hover:border-blue-500/50">
                      <div className="flex items-start gap-3.5">
                        <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-500 flex items-center justify-center border border-blue-500/20 shrink-0 mt-0.5">
                          <Receipt size={22} weight="duotone" />
                        </div>
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-bold text-foreground">
                              Financial Ledger Double-Entry Posting
                            </span>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/15 text-blue-500 border border-blue-500/30 uppercase tracking-wider">
                              Audit Verified
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground leading-relaxed max-w-2xl">
                            Transactions post directly to the accounting register, generating printable official receipts and updating accounts receivable balances for insured clients.
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  <MappingTable 
                    headers={rawParsedData?.headers || []}
                    sampleRows={rawParsedData?.data || []}
                    fieldMappings={fieldMappings}
                    laneProfile={laneProfile}
                    onMappingChange={(target, source) => setWizardState({ fieldMappings: { ...fieldMappings, [target]: source } })}
                    onAutoMapStrict={() => handleDetect('strict')}
                    onAutoMapBalanced={() => handleDetect('balanced')}
                    onClearLowConfidence={() => {
                      const updated = { ...fieldMappings };
                      for (const [k, v] of Object.entries(updated)) {
                        if (v && typeof v === 'object' && v.confidence === 'low') {
                          delete updated[k];
                        }
                      }
                      setWizardState({ fieldMappings: updated });
                    }}
                    onClearAll={() => setWizardState({ fieldMappings: {} })}
                  />

                  <ImportFooterActions 
                    onBack={() => setCurrentStep(1)} 
                    onNext={runValidation} 
                    nextLabel="Validate" 
                    nextDisabled={isCompletelyUnmapped}
                    noBorder={true}
                  />
                </div>
              )}

              {currentStep === 3 && (
                <div className="flex-1 min-h-0 overflow-auto flex flex-col">
                  <h3 className="mb-4 text-xl font-medium text-foreground">Validation Results</h3>
                  
                  {cleanData.length + warningData.length + duplicates.length === 0 ? (
                    <div className="mb-6 p-4 bg-red-500/10 border border-red-500/20 rounded-lg flex items-start gap-3 text-red-500">
                      <WarningCircle size={24} weight="fill" className="mt-0.5 shrink-0" />
                      <div>
                        <h4 className="font-semibold text-base mb-1">Zero Valid Rows</h4>
                        <p className="text-sm opacity-90 mb-3">This typically means required fields are mapped incorrectly, or the data format (like dates or emails) does not match the expected schema.</p>
                        <button onClick={() => setCurrentStep(2)} className="text-sm font-medium bg-red-500 text-white px-3 py-1.5 rounded-md hover:bg-red-600 transition-colors">Back to Map</button>
                      </div>
                    </div>
                  ) : null}

                  <div className="grid grid-cols-4 gap-4 mb-6">
                    <div className="rounded-lg border border-border p-4 bg-card">
                      <div className="text-2xl font-bold" style={{ color: "#22c55e" }}>{cleanData.length}</div>
                      <div className="text-sm font-medium" style={{ color: "#22c55e" }}>Ready</div>
                    </div>
                    <div className="rounded-lg border border-border p-4 bg-card">
                      <div className="text-2xl font-bold" style={{ color: "#eab308" }}>{warningData.length}</div>
                      <div className="text-sm font-medium" style={{ color: "#eab308" }}>Warnings</div>
                    </div>
                    <div className="rounded-lg border border-border p-4 bg-card">
                      <div className="text-2xl font-bold" style={{ color: "#ef4444" }}>{reviewData.length + blockedData.length}</div>
                      <div className="text-sm font-medium" style={{ color: "#ef4444" }}>Needs Review</div>
                    </div>
                    <div className="rounded-lg border border-border p-4 bg-card">
                      <div className="text-2xl font-bold" style={{ color: "#60a5fa" }}>{duplicates.length}</div>
                      <div className="text-sm font-medium" style={{ color: "#60a5fa" }}>Duplicates</div>
                    </div>
                  </div>
                  
                  {/* Normalization Audit Stats (Client Only) */}
                  {isClientLane && (
                  <div className="mb-6 rounded-lg border border-border p-4 bg-muted/10">
                    <h4 className="text-sm font-semibold text-foreground mb-3">Client Type Resolution Audit:</h4>
                    <div className="grid grid-cols-3 gap-4">
                      <div className="flex flex-col">
                        <span className="text-xs text-muted-foreground">Explicit Match (Dictionary)</span>
                        <span className="text-lg font-medium text-foreground">
                          {cleanData.filter(d => d._meta?.clientTypeSource === "explicit").length + 
                           warningData.filter(d => d._meta?.clientTypeSource === "explicit").length +
                           duplicates.filter(d => d._meta?.clientTypeSource === "explicit").length}
                        </span>
                      </div>
                      <div className="flex flex-col">
                        <span className="text-xs text-muted-foreground">Heuristic Inference (Name)</span>
                        <span className="text-lg font-medium text-foreground">
                          {cleanData.filter(d => d._meta?.clientTypeSource === "heuristic").length + 
                           warningData.filter(d => d._meta?.clientTypeSource === "heuristic").length +
                           duplicates.filter(d => d._meta?.clientTypeSource === "heuristic").length}
                        </span>
                      </div>
                      <div className="flex flex-col">
                        <span className="text-xs text-red-400">Unresolved (Needs Review)</span>
                        <span className="text-lg font-medium text-red-500">
                          {reviewData.filter(d => d._meta?.clientTypeSource === "unresolved" || d._meta?.clientTypeSource === "missing").length}
                        </span>
                      </div>
                    </div>
                  </div>
                  )}

                  {(reviewData.length > 0 || blockedData.length > 0) && (
                    <div className="mb-6 rounded-lg border border-red-500/20 bg-red-500/5 p-4 max-h-48 overflow-y-auto">
                      <h4 className="text-sm font-semibold text-red-500 mb-2">Review / Blocked Rows:</h4>
                      <ul className="space-y-2 text-sm text-foreground">
                        {[...reviewData, ...blockedData].slice(0, 10).map((err, i) => (
                          <li key={i} className="flex flex-col gap-0.5 border-b border-red-500/10 pb-2 last:border-0 last:pb-0">
                            <span className="font-medium text-red-400">Row {err.sourceRowNumber || err.row}:</span>
                            {Array.isArray(err.errors) ? err.errors.map((e: any, idx: number) => (
                              <span key={idx} className="text-muted-foreground ml-2">- <strong className="text-foreground">{e.path?.join(".") || "field"}</strong>: {e.message}</span>
                            )) : (
                              <span className="text-muted-foreground ml-2">- {String(err.error || err.message || JSON.stringify(err))}</span>
                            )}
                          </li>
                        ))}
                      </ul>
                      {reviewData.length + blockedData.length > 10 && (
                        <p className="text-xs text-muted-foreground mt-2 italic">+ {reviewData.length + blockedData.length - 10} more errors...</p>
                      )}
                    </div>
                  )}

                  {duplicates.length > 0 && (
                    <div className="mb-4 rounded-xl border border-blue-500/30 bg-blue-500/5 p-4 shadow-2xs">
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-foreground">
                            Detected Duplicate Records ({duplicates.length})
                          </span>
                          <span className="text-[11px] px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-400 font-semibold border border-blue-500/30">
                            Audit Details
                          </span>
                        </div>
                      </div>
                      <p className="text-xs text-muted-foreground mb-3 leading-relaxed">
                        These incoming rows match another record with identical legal IDs (UEN/NRIC) or identical name and contact info. Inspect each duplicate below:
                      </p>
                      
                      <div className="max-h-56 overflow-y-auto space-y-2 pr-1 rounded-lg border border-border/80 bg-card p-2.5">
                        {duplicates.map((dup: any, i: number) => {
                          const identifier = dup.data?.name || dup.data?.fullName || dup.data?.insuredName || dup.data?.policyNumber || `Row #${dup.sourceRowNumber || dup.row}`;
                          const idNum = dup.data?.idNumber || dup.data?.uen || dup.data?.nric || "";
                          const phone = dup.data?.phone || "";
                          const sourceId = dup.data?.sourceRecordId || dup.data?.clientNumber || "";
                          return (
                            <div key={i} className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 p-2 rounded-lg bg-muted/30 border border-border/50 text-xs hover:bg-muted/50 transition-colors">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-semibold text-primary px-1.5 py-0.5 rounded bg-primary/10 border border-primary/20 text-[11px]">
                                  Row {dup.sourceRowNumber || dup.row}
                                </span>
                                <span className="font-bold text-foreground">
                                  {identifier}
                                </span>
                                {sourceId && (
                                  <span className="text-muted-foreground font-mono text-[11px]">
                                    Code: {sourceId}
                                  </span>
                                )}
                                {idNum && (
                                  <span className="text-muted-foreground font-mono text-[11px]">
                                    ID: {idNum}
                                  </span>
                                )}
                                {phone && (
                                  <span className="text-muted-foreground font-mono text-[11px]">
                                    Tel: {phone}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-500/15 text-amber-400 border border-amber-500/30">
                                  {dup.reason || "Duplicate match"}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <div className="mt-4 pt-3 border-t border-border/60">
                        <label className="text-xs font-semibold mb-1.5 block text-foreground">
                          Resolution Strategy for Duplicate Records:
                        </label>
                        <div className="max-w-sm">
                          <ImportSelect 
                            value={duplicateStrategy}
                            onChange={(val) => setWizardState({ duplicateStrategy: val })}
                            options={[
                              { label: "Skip duplicate rows (Recommended)", value: DuplicateStrategyEnum.SKIP },
                              { label: "Update existing where safe", value: DuplicateStrategyEnum.UPDATE },
                              { label: `Create new ${laneProfile?.uiConfig?.singular?.toLowerCase() || targetEntity.toLowerCase()} anyway`, value: DuplicateStrategyEnum.IMPORT_NEW }
                            ]}
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  <ImportFooterActions 
                    onBack={() => setCurrentStep(2)} 
                    onNext={() => { updateSession(activeSessionId!, { status: "preview" }); setCurrentStep(4); }}
                    nextLabel="Preview"
                    nextDisabled={cleanData.length + warningData.length + duplicates.length + reviewData.length + blockedData.length === 0}
                  />
                </div>
              )}

              {currentStep === 4 && (
                <div className="flex-1 min-h-0 overflow-auto flex flex-col">
                  <h3 className="mb-4 text-xl font-medium text-foreground">Dry Run Preview</h3>
                  <div className="rounded-lg border border-border p-6 bg-card flex flex-col gap-3">
                    <div className="flex justify-between items-center pb-3 border-b border-border">
                      <strong className="text-foreground font-medium">Total to Insert/Update:</strong> 
                      <span className="text-lg font-bold" style={{ color: "#22c55e" }}>{cleanData.length + warningData.length + (duplicateStrategy === DuplicateStrategyEnum.IMPORT_NEW || duplicateStrategy === DuplicateStrategyEnum.UPDATE ? duplicates.length : 0)}</span>
                    </div>
                    <div className="flex justify-between items-center pb-3 border-b border-border">
                      <strong className="text-foreground font-medium">To Skip / Review:</strong> 
                      <span className="text-lg font-bold text-muted-foreground">{reviewData.length + blockedData.length + (duplicateStrategy === DuplicateStrategyEnum.SKIP ? duplicates.length : 0)}</span>
                    </div>
                    <div className="rounded-xl border border-blue-500/20 p-4" style={{ background: "rgba(59,130,246,0.05)" }}>
                      <p className="text-sm font-medium" style={{ color: "#3b82f6" }}>
                        Nothing has been written to the database yet. Click Execute to finalize the import.
                      </p>
                      {isClientLane && assignClientNumbers && (
                        <p className="text-sm font-medium mt-1" style={{ color: "#22c55e" }}>
                          New Client Numbers will be assigned to imported clients.
                        </p>
                      )}
                    </div>
                    
                    {window._wizardExecuteError && (
                      <div className="rounded-xl border border-red-500/20 p-4 mt-4" style={{ background: "rgba(239,68,68,0.1)" }}>
                        <p className="text-sm font-bold text-red-500">Execution Failed:</p>
                        <p className="text-sm text-red-500 mt-1">{window._wizardExecuteError}</p>
                      </div>
                    )}
                  </div>
                  
                  <ImportFooterActions 
                    onBack={() => setCurrentStep(3)} 
                    onNext={handleExecute}
                    nextLabel="Execute"
                    nextVariant="success"
                    nextLoading={isProcessing}
                  />
                </div>
              )}

              {currentStep === 5 && (
                <div className="flex h-full flex-col items-center justify-center">
                  <h3 className="mb-4 text-2xl font-bold" style={{ color: "#22c55e" }}>Import Complete</h3>
                  <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-sm">
                    <div className="flex justify-between py-2 border-b border-border">
                      <span className="text-foreground">Total Source Rows:</span>
                      <span className="font-bold text-foreground">{executeResult?.sourceRowCount}</span>
                    </div>
                    <div className="flex justify-between py-2 border-b border-border">
                      <span className="text-foreground">Imported (Clean):</span>
                      <span className="font-bold" style={{ color: "#22c55e" }}>{executeResult?.importedClean}</span>
                    </div>
                    <div className="flex justify-between py-2 border-b border-border">
                      <span className="text-foreground">Imported (With Warnings):</span>
                      <span className="font-bold" style={{ color: "#eab308" }}>{executeResult?.importedWarning}</span>
                    </div>
                    <div className="flex justify-between py-2 border-b border-border">
                      <span className="text-foreground">Duplicates Updated:</span>
                      <span className="font-bold" style={{ color: "#60a5fa" }}>{executeResult?.duplicatesUpdated}</span>
                    </div>
                    <div className="flex justify-between py-2 border-b border-border">
                      <span className="text-foreground">Duplicates Inserted:</span>
                      <span className="font-bold" style={{ color: "#22c55e" }}>{executeResult?.duplicatesNew}</span>
                    </div>
                    <div className="flex justify-between py-2 border-b border-border">
                      <span className="text-muted-foreground">Duplicates Skipped:</span>
                      <span className="font-bold text-muted-foreground">{executeResult?.duplicatesSkipped}</span>
                    </div>
                    <div className="flex justify-between py-2 border-b border-border">
                      <span className="text-foreground">Held for Review:</span>
                      <span className="font-bold" style={{ color: "#ef4444" }}>{executeResult?.needsReview}</span>
                    </div>
                    <div className="flex justify-between py-2 border-b border-border">
                      <span className="text-foreground">Blocked / Corrupted:</span>
                      <span className="font-bold" style={{ color: "#ef4444" }}>{executeResult?.blocked}</span>
                    </div>
                    <div className="flex justify-between py-2">
                      <span className="text-foreground">Execution Errors:</span>
                      <span className="font-bold" style={{ color: "#ef4444" }}>{executeResult?.errors?.length || 0}</span>
                    </div>
                  </div>
                  
                  {((session?.results?.errors && session.results.errors.length > 0) || reviewData.length > 0 || blockedData.length > 0) && (
                    <button onClick={downloadErrorReport} disabled={downloaded} className="mt-6 rounded-md px-4 py-2 text-sm font-medium transition-colors border border-red-500/20" style={{ background: "rgba(239,68,68,0.1)", color: "#ef4444", opacity: downloaded ? 0.7 : 1 }}>
                      {downloaded ? "✓ Downloaded to your computer!" : "Download Error Report (CSV)"}
                    </button>
                  )}

                  <div className="mt-8">
                    <button onClick={handleClose} className="rounded-md px-6 py-2 text-sm font-medium transition-colors" style={{ background: "hsl(var(--primary))", color: "var(--primary-foreground, #fff)" }}>Done</button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalContent, document.body) : modalContent;
}
