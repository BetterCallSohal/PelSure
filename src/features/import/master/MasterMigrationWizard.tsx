import React, { useState, useEffect } from "react";
import useAppStore from "../../../store/useAppStore";
import { initDbStore } from "../../../db/useAppStore.db";
import { useMasterMigrationStore } from "./useMasterMigrationStore";

import { parseFile } from "../../../lib/import/parsers";
import { getAllLanes, getLane } from "../../../lib/import/core/registry";
import { initializeMigrationLanes } from "../../../lib/import/lanes";
import { buildExecutionPlan, checkDependencies } from "../../../lib/import/master/migrationPlanBuilder";
import { executeMasterMigration, previewMasterMigration, validateAndBucketRow } from "../../../lib/import/master/masterMigrationOrchestrator";
import { generateSmartMapping, MappingMode } from "../../../lib/import/core/smartMapper";
import { computeSourceRowHash } from "../../../lib/import/core/hash";

import ImportStepper from "../components/ImportStepper";
import MappingTable from "../components/MappingTable";

import { FileArrowUp, CheckCircle, Warning, WarningCircle, CaretRight, Table, Database, IdentificationCard, ShieldCheck, WarningOctagon, Sparkle, DownloadSimple, X, UploadSimple } from "@phosphor-icons/react";
import Papa from "papaparse";
import { save } from "@tauri-apps/plugin-dialog";
import { writeTextFile } from "@tauri-apps/plugin-fs";
import { sanitizeCsvRow } from "../../../lib/import/reporting/sanitizer";
import { showToast } from "../../../utils/showToast.js";

const STEPS = ["Upload & Detect", "Configure", "Map Entities", "Preview Plan", "Execute"];

export default function MasterMigrationWizard({ onClose }: { onClose: () => void }) {
  const store = useMasterMigrationStore();
  const { currentStep, files, entities, isProcessing, activeSessionId } = store;

  const [activeMappingTab, setActiveMappingTab] = useState<string | null>(null);

  const handleClose = () => {
    if (store.currentStep === 5) {
      try {
        void initDbStore(true);
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("pelsure:entity_mutation", { detail: null }));
          window.dispatchEvent(new CustomEvent("pelsure:client_mutated", { detail: { entity: "client" } }));
          window.dispatchEvent(new CustomEvent("pelsure:policy_mutated", { detail: { entity: "policy" } }));
          window.dispatchEvent(new CustomEvent("pelsure:claim_mutated", { detail: { entity: "claim" } }));
          window.dispatchEvent(new CustomEvent("pelsure:commission_mutated", { detail: { entity: "commission" } }));
          window.dispatchEvent(new CustomEvent("pelsure:transaction_mutated", { detail: { entity: "transaction" } }));
        }
      } catch (e) {
        console.error("Failed to sync store on close", e);
      }
    }
    store.resetWizardState();
    onClose();
  };

  const includedEntities = Object.entries(entities)
    .filter(([_, state]) => state.included)
    .map(([type]) => type);

  const warnings = checkDependencies(includedEntities);
  const executionPlan = buildExecutionPlan(includedEntities);

  useEffect(() => {
    initializeMigrationLanes();
    // Guard against stale wizard state: If no entities are detected, ensure wizard starts on Step 0 (Upload & Detect)
    if (Object.keys(store.entities).length === 0 && store.currentStep !== 0) {
      store.setWizardState({ currentStep: 0 });
    }
  }, []);

  useEffect(() => {
    if (currentStep === 2 && executionPlan.length > 0 && !activeMappingTab) {
      setActiveMappingTab(executionPlan[0]);
    }
  }, [currentStep, executionPlan, activeMappingTab]);

  const handleNext = async () => {
    if (currentStep === 1) {
      // Transition from Configure -> Map. Auto-generate smart mappings for included entities if not already mapped.
      store.setWizardState({ isProcessing: true });
      for (const entityType of includedEntities) {
        const lane = getLane(entityType);
        const state = store.entities[entityType];
        if (state && lane.mappingProfile) {
          if (!state.fieldMappings || Object.keys(state.fieldMappings).length === 0) {
            const mappingResults = generateSmartMapping(lane.mappingProfile, state.rawParsedData?.headers || [], state.rawParsedData?.data || [], "balanced");
            store.updateEntityState(entityType, { fieldMappings: mappingResults });
          }
        }
      }
      store.setWizardState({ isProcessing: false, currentStep: 2 });
    } else if (currentStep === 2) {
      // Transition from Map -> Preview. Run validation + relationships!
      await runValidationAndPreResolve();
    } else if (currentStep === 3) {
      // Preview -> Execute
      await executeMasterPlan();
    }
  };

  const runValidationAndPreResolve = async () => {
    store.setWizardState({ isProcessing: true, previewError: null, progress: null });
    try {
      const allLanes = getAllLanes();
      const stagedDataByEntity: Record<string, any> = {};
      
      // Calculate total rows across all included entities for progress tracking
      let totalRowsToValidate = 0;
      for (const entityType of executionPlan) {
        const state = store.entities[entityType];
        totalRowsToValidate += (state?.rawParsedData?.data?.length || 0);
      }
      let currentValidatedCount = 0;
      
      for (const entityType of executionPlan) {
        const lane = getLane(entityType);
        const state = store.entities[entityType];
        if (!state) continue;

        const clean = [];
        const warning = [];
        const review = [];
        const blocked = [];
        const dups = [];

        const rawData = state.rawParsedData?.data || [];
        const headers = state.rawParsedData?.headers || [];
        
        // Fetch existing records for duplication matching
        const existingRecords = await lane.fetchExistingRecords();

        for (let i = 0; i < rawData.length; i++) {
          currentValidatedCount++;
          if (currentValidatedCount % 10 === 0 || currentValidatedCount === totalRowsToValidate) {
            store.setWizardState({
              progress: {
                current: currentValidatedCount,
                total: totalRowsToValidate,
                percentage: totalRowsToValidate > 0 ? Math.min(100, Math.round((currentValidatedCount / totalRowsToValidate) * 100)) : 100,
                stage: `Validating & cross-referencing ${entityType} records...`,
                detail: `Row ${i + 1} of ${rawData.length} in ${entityType}`
              }
            });
            await new Promise((r) => setTimeout(r, 0));
          }

          let row = rawData[i];
          const rowNumber = i + (state.rawParsedData?.meta?.skippedRows || 0) + 2;

          if (!row || Object.keys(row).length === 0) continue;

          let rawString = "";
          try {
            rawString = JSON.stringify(row);
          } catch (e) {
            rawString = String(row);
          }
          const sourceRowHash = await computeSourceRowHash(rawString);

          // Apply mapping
          const mappedRow: Record<string, any> = {};
          
          for (const [targetField, mappingValue] of Object.entries(state.fieldMappings)) {
            const sourceCol = typeof mappingValue === 'string' ? mappingValue : (mappingValue as any)?.sourceCol;
            if (!sourceCol || sourceCol === "__UNMAPPED__") continue;
            let val = row[sourceCol];
            if (val !== undefined && val !== null && String(val).trim() !== "") {
              mappedRow[targetField] = val;
            }
          }

          if (Object.keys(mappedRow).length === 0) {
            console.log(`[MasterWizard_V3] Row ${rowNumber} is entirely empty after mapping, skipping.`);
            continue;
          }

          // Guard against phantom entity records in unified multi-entity spreadsheets
          if (entityType === "Policy") {
            const hasExplicitPolicy = Boolean(
              mappedRow.policyNumber ||
              mappedRow.carrierPolicyNo
            );
            if (!hasExplicitPolicy) {
              console.log(`[MasterWizard_V3] Row ${rowNumber} has no policy-specific data, skipping phantom policy.`);
              continue;
            }
          }

          if (entityType === "Claim") {
            const hasExplicitClaim = Boolean(
              mappedRow.claimNumber ||
              (mappedRow.claimAmount !== undefined && Number(mappedRow.claimAmount) > 0) ||
              mappedRow.lossDate ||
              mappedRow.claimType ||
              (mappedRow.reserve !== undefined && Number(mappedRow.reserve) > 0) ||
              (mappedRow.paid !== undefined && Number(mappedRow.paid) > 0)
            );
            if (!hasExplicitClaim) {
              console.log(`[MasterWizard_V3] Row ${rowNumber} has no claim-specific data, skipping phantom claim.`);
              continue;
            }
          }

          if (entityType === "Transaction") {
            const hasExplicitTxn = Boolean(
              mappedRow.sourceRecordId ||
              (mappedRow.amount !== undefined && Number(mappedRow.amount) > 0) ||
              mappedRow.paymentMethod ||
              mappedRow.type
            );
            if (!hasExplicitTxn) {
              console.log(`[MasterWizard_V3] Row ${rowNumber} has no transaction-specific data, skipping phantom transaction.`);
              continue;
            }
          }

          if (entityType === "Commission") {
            const hasExplicitComm = Boolean(
              mappedRow.sourceRecordId ||
              (mappedRow.amount !== undefined && Number(mappedRow.amount) > 0) ||
              (mappedRow.percentage !== undefined && Number(mappedRow.percentage) > 0)
            );
            if (!hasExplicitComm) {
              console.log(`[MasterWizard_V3] Row ${rowNumber} has no commission-specific data, skipping phantom commission.`);
              continue;
            }
          }

          console.log(`[MasterWizard_V3] Mapped row ${rowNumber}:`, mappedRow);
          const buckets = { clean, warning, review, blocked, duplicates: dups };
          validateAndBucketRow(lane, mappedRow, row, rowNumber, sourceRowHash, activeSessionId!, existingRecords, buckets);
        }

        stagedDataByEntity[entityType] = {
          clean,
          warning,
          review,
          blocked,
          duplicates: dups
        };
      }

      store.setWizardState({
        progress: {
          current: totalRowsToValidate,
          total: totalRowsToValidate,
          percentage: 100,
          stage: "Resolving cross-file relationships...",
          detail: "Linking clients to policies, policies to claims & commissions..."
        }
      });
      await new Promise((r) => setTimeout(r, 0));

      const previewedData = await previewMasterMigration(executionPlan, stagedDataByEntity);
      for (const entity of executionPlan) {
        store.updateEntityState(entity, {
          cleanData: previewedData[entity].clean,
          warningData: previewedData[entity].warning,
          reviewData: previewedData[entity].review,
          blockedData: previewedData[entity].blocked,
          duplicates: previewedData[entity].duplicates
        });
      }

      store.setWizardState({ currentStep: 3, isProcessing: false, progress: null });
    } catch (err: any) {
      console.error(err);
      store.setWizardState({ isProcessing: false, currentStep: 3, previewError: err.message || String(err), progress: null });
    }
  };

  const executeMasterPlan = async () => {
    store.setWizardState({ isProcessing: true, currentStep: 4, progress: null });
    try {
      const stagedDataByEntity: Record<string, any> = {};
      for (const entity of executionPlan) {
        stagedDataByEntity[entity] = {
          clean: store.entities[entity].cleanData,
          warning: store.entities[entity].warningData,
          review: store.entities[entity].reviewData,
          blocked: store.entities[entity].blockedData,
          duplicates: store.entities[entity].duplicates
        };
      }
      
      const results = await executeMasterMigration(
        activeSessionId!,
        executionPlan,
        stagedDataByEntity,
        store.duplicateStrategy,
        {
          assignClientNumbers: store.assignClientNumbers,
          assignPolicyNumbers: store.assignPolicyNumbers,
          assignClaimNumbers: store.assignClaimNumbers
        },
        (progress) => {
          store.setWizardState({ progress });
        }
      );
      
      for (const entity of executionPlan) {
        store.updateEntityState(entity, { executeResult: results[entity] });
      }

      // Auto-refetch list views
      try {
        await initDbStore(true);
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("pelsure:entity_mutation", { detail: null }));
          window.dispatchEvent(new CustomEvent("pelsure:client_mutated", { detail: { entity: "client" } }));
          window.dispatchEvent(new CustomEvent("pelsure:policy_mutated", { detail: { entity: "policy" } }));
          window.dispatchEvent(new CustomEvent("pelsure:claim_mutated", { detail: { entity: "claim" } }));
          window.dispatchEvent(new CustomEvent("pelsure:commission_mutated", { detail: { entity: "commission" } }));
          window.dispatchEvent(new CustomEvent("pelsure:transaction_mutated", { detail: { entity: "transaction" } }));
        }
      } catch (err) {
        console.error("Failed to rehydrate store after master migration:", err);
      }
      
      store.setWizardState({ isProcessing: false, currentStep: 5, progress: null });
    } catch (e: any) {
      console.error(e);
      showToast(`Execution failed: ${e.message}`, "error");
      store.setWizardState({ isProcessing: false, progress: null });
    }
  };

  return (
    <div className="flex flex-col h-full w-full bg-card rounded-2xl overflow-hidden relative" style={{ backgroundColor: "hsl(var(--card))" }}>
      {/* Header */}
      <div className="flex-none px-4 sm:px-6 pt-4 sm:pt-5 pb-3 sm:pb-4 border-b border-border bg-card" style={{ backgroundColor: "hsl(var(--card))" }}>
        <div className="flex items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center border border-primary/20 shrink-0">
              <Table size={18} weight="duotone" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold tracking-tight text-foreground flex items-center gap-2">
                Master Migration
              </h2>
              <p className="text-xs text-muted-foreground hidden sm:block">
                Unified multi-entity batch import and automated relationship mapping
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="w-8 h-8 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted flex items-center justify-center transition-colors cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>
        <ImportStepper 
          steps={STEPS} 
          currentStep={currentStep} 
          onStepClick={(index) => store.setWizardState({ currentStep: index })}
          canGoToStepFn={(index) => {
            if (isProcessing) return false;
            if (index === 0) return true;
            if (index === 1 && currentStep > 1) return true;
            if (index === 2 && currentStep > 2) return true;
            if (index === 3 && currentStep > 3) return true;
            return false;
          }}
        />
      </div>

      {/* Main Body */}
      <div className="flex-1 overflow-hidden relative bg-card" style={{ backgroundColor: "hsl(var(--card))" }}>
        <div className="absolute inset-0 overflow-y-auto p-4 sm:p-6 md:p-8 scroll-smooth bg-card" style={{ backgroundColor: "hsl(var(--card))" }}>
          {isProcessing ? (
            <div className="flex h-full flex-col items-center justify-center p-8">
              <div className="w-full max-w-md p-6 rounded-2xl bg-card border border-border shadow-2xl flex flex-col items-center gap-5 text-center animate-in fade-in zoom-in-95 duration-200" style={{ backgroundColor: "hsl(var(--card))" }}>
                <div className="relative flex items-center justify-center">
                  <div className="w-16 h-16 rounded-full border-4 border-primary/20 border-t-primary animate-spin" />
                  <div className="absolute inset-0 flex items-center justify-center text-xs font-bold text-primary">
                    {store.progress ? `${store.progress.percentage}%` : "..."}
                  </div>
                </div>

                <div className="space-y-1.5 w-full">
                  <h3 className="text-base font-semibold text-foreground">
                    {store.progress?.stage || "Processing Master Migration..."}
                  </h3>
                  <p className="text-xs text-muted-foreground truncate max-w-full">
                    {store.progress?.detail || "Please wait while records are validated, linked, and ingested securely."}
                  </p>
                </div>

                {/* Animated Progress Bar */}
                <div className="w-full space-y-2">
                  <div className="w-full h-3 bg-muted/60 rounded-full overflow-hidden p-0.5 border border-border/50">
                    <div
                      className="h-full bg-gradient-to-r from-primary to-primary/80 rounded-full transition-all duration-300 ease-out shadow-sm"
                      style={{ width: `${Math.max(4, store.progress?.percentage || 15)}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground font-medium px-0.5">
                    <span>{store.progress ? `${store.progress.current} of ${store.progress.total} processed` : "Active..."}</span>
                    <span>{store.progress ? `${store.progress.percentage}% completed` : "Active"}</span>
                  </div>
                </div>

                <div className="pt-2 text-[11px] text-muted-foreground/70 border-t border-border/40 w-full flex items-center justify-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
                  <span>SQLite Multi-Lane Transaction Protection Active</span>
                </div>
              </div>
            </div>
          ) : (
            <>
              {currentStep === 0 && <UploadStep store={store} />}
              {currentStep === 1 && <ConfigureStep store={store} warnings={warnings} />}
              {currentStep === 2 && <MapStep store={store} activeTab={activeMappingTab} setActiveTab={setActiveMappingTab} executionPlan={executionPlan} />}
              {currentStep === 3 && <PreviewStep store={store} executionPlan={executionPlan} />}
              {currentStep >= 4 && <ExecuteStep store={store} executionPlan={executionPlan} />}
            </>
          )}
        </div>
      </div>

      {/* Footer */}
      <div className="flex-none px-4 sm:px-6 py-3.5 border-t border-border bg-card flex justify-between items-center" style={{ backgroundColor: "hsl(var(--card))" }}>
        <button 
          type="button"
          onClick={handleClose} 
          className="px-4 py-2 text-xs sm:text-sm font-semibold text-muted-foreground hover:text-foreground hover:bg-muted/50 rounded-xl transition-colors cursor-pointer"
        >
          {currentStep >= 4 ? "Close" : "Cancel"}
        </button>
        <div className="flex items-center gap-2">
          {currentStep > 0 && currentStep < 4 && (
            <button 
              type="button"
              onClick={() => store.setWizardState({ currentStep: currentStep - 1 })} 
              className="px-4 py-2 border border-border rounded-xl text-xs sm:text-sm font-semibold text-foreground hover:bg-muted transition-colors cursor-pointer"
            >
              Back
            </button>
          )}
          {currentStep < 4 && (
            <button
              type="button"
              onClick={handleNext}
              disabled={isProcessing || (currentStep === 1 && includedEntities.length === 0)}
              className="px-5 py-2 bg-primary text-primary-foreground rounded-xl text-xs sm:text-sm font-semibold disabled:opacity-50 flex items-center gap-1.5 transition-all shadow-sm shadow-primary/20 hover:opacity-95 cursor-pointer whitespace-nowrap"
            >
              <span>{isProcessing ? "Processing..." : "Next"}</span>
              <CaretRight size={14} weight="bold" />
            </button>
          )}
          {currentStep >= 4 && (
            <button 
              type="button"
              onClick={handleClose} 
              className="px-5 py-2 bg-primary text-primary-foreground rounded-xl text-xs sm:text-sm font-semibold hover:opacity-95 transition-all shadow-sm shadow-primary/20 cursor-pointer whitespace-nowrap"
            >
              Done
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function UploadStep({ store }: { store: ReturnType<typeof useMasterMigrationStore> }) {
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const uploadedFiles = Array.from(e.target.files);
    
    store.startSession(uploadedFiles);
    store.setWizardState({ isProcessing: true });
    
    try {
      initializeMigrationLanes();
      const allLanes = getAllLanes();
      const detectedEntities: Record<string, any> = {};
      
      for (const file of uploadedFiles) {
        const parsed = await parseFile(file);
        const headers = parsed.headers || [];
        const headerStr = headers.join(" ").toLowerCase();
        const fileName = file.name.toLowerCase();
        console.log(`[UploadStep] Parsed file ${fileName}: ${parsed.data?.length || 0} rows found across ${headers.length} headers.`);
        
        for (const lane of allLanes) {
          let score = 0;
          const type = lane.entityType;

          // 1. Filename match (strong signal)
          if (type === "Client" && (fileName.includes("client") || fileName.includes("customer") || fileName.includes("holder") || fileName.includes("insured") || fileName.includes("account") || fileName.includes("roster") || fileName.includes("maintenance"))) score += 100;
          if (type === "Policy" && !fileName.includes("insured maintenance") && (fileName.includes("polic") || fileName.includes("policy") || fileName.includes("policies") || fileName.includes("schedule") || fileName.includes("contract") || fileName.includes("binder") || fileName.includes("coverage") || fileName.includes("endorsement"))) score += 100;
          if (type === "Claim" && (fileName.includes("claim") || fileName.includes("loss") || fileName.includes("incident") || fileName.includes("docket"))) score += 100;
          if (type === "Commission" && (fileName.includes("commission") || fileName.includes("comm_") || fileName.includes("brokerage") || fileName.includes("remittance") || fileName.includes("statement"))) score += 100;
          if (type === "Transaction" && (fileName.includes("transaction") || fileName.includes("receipt") || fileName.includes("payment") || fileName.includes("ledger") || fileName.includes("banking") || fileName.includes("cash"))) score += 100;

          // 2. High-precision Smart Mapping Analysis
          let autoMappings: Record<string, any> = {};
          if (lane.mappingProfile) {
            autoMappings = generateSmartMapping(lane.mappingProfile, headers, parsed.data || [], "balanced");

            if (type === "Client") {
              if (autoMappings.name?.sourceCol) score += 70;
              if (autoMappings.idNumber?.sourceCol || autoMappings.clientNumber?.sourceCol) score += 30;
              if (headerStr.includes("holder") || headerStr.includes("client") || headerStr.includes("customer") || headerStr.includes("nric") || headerStr.includes("ssm") || headerStr.includes("uen") || headerStr.includes("insured")) score += 20;
            } else if (type === "Policy") {
              if (autoMappings.policyNumber?.sourceCol || autoMappings.carrierPolicyNo?.sourceCol) score += 70;
              if (autoMappings.premium?.sourceCol || autoMappings.totalDue?.sourceCol || autoMappings.netPremium?.sourceCol) score += 30;
              if ((headerStr.includes("policy no") || headerStr.includes("policy number") || headerStr.includes("document_number")) && (headerStr.includes("carrier") || headerStr.includes("premium"))) score += 20;
              // If there is NO policy number column, this cannot be a Policy entity
              if (!autoMappings.policyNumber?.sourceCol && !autoMappings.carrierPolicyNo?.sourceCol) {
                score -= 100;
              }
            } else if (type === "Claim") {
              if (autoMappings.claimNumber?.sourceCol || autoMappings.lossDate?.sourceCol) score += 80;
              if (autoMappings.claimAmount?.sourceCol && headerStr.includes("claim")) score += 30;
              if (headerStr.includes("claim no") || headerStr.includes("claim number") || headerStr.includes("loss date")) score += 20;
              if (!autoMappings.claimNumber?.sourceCol && !autoMappings.lossDate?.sourceCol) {
                score -= 100;
              }
            } else if (type === "Commission") {
              if (autoMappings.amount?.sourceCol && (headerStr.includes("comm") || headerStr.includes("brokerage"))) score += 60;
              if (autoMappings.commissionRate?.sourceCol || autoMappings.percentage?.sourceCol) score += 40;
              if (fileName.includes("commission") || fileName.includes("statement")) score += 30;
              // If there is NO commission amount or statement ref, this is not a commission statement
              if (!autoMappings.amount?.sourceCol && !autoMappings.netCommission?.sourceCol) {
                score -= 100;
              }
            } else if (type === "Transaction") {
              if (autoMappings.paymentMethod?.sourceCol) score += 60;
              if (headerStr.includes("receipt") || headerStr.includes("transaction") || headerStr.includes("fpx") || headerStr.includes("bank ref")) score += 40;
              if (autoMappings.amount?.sourceCol && (headerStr.includes("receipt") || headerStr.includes("payment"))) score += 30;
              if (!autoMappings.paymentMethod?.sourceCol && !autoMappings.amount?.sourceCol) {
                score -= 100;
              }
            }
          }

          if (score >= 80) {
            if (!detectedEntities[type]) {
              detectedEntities[type] = { 
                _score: score,
                rawParsedData: parsed, 
                included: true, 
                fieldMappings: autoMappings, 
                cleanData: [], warningData: [], reviewData: [], blockedData: [], duplicates: [], executeResult: null 
              };
            } else if (score >= 100 && (detectedEntities[type]._score || 0) >= 100) {
              // Both files explicitly match this entity type by filename: merge rows cleanly
              const existingData = detectedEntities[type].rawParsedData?.data || [];
              const incomingData = parsed.data || [];
              detectedEntities[type].rawParsedData = {
                ...detectedEntities[type].rawParsedData,
                data: [...existingData, ...incomingData],
                totalParsed: (detectedEntities[type].rawParsedData?.totalParsed || 0) + (parsed.totalParsed || 0)
              };
            } else if (score > (detectedEntities[type]._score || 0)) {
              detectedEntities[type] = { 
                _score: score,
                rawParsedData: parsed, 
                included: true, 
                fieldMappings: autoMappings, 
                cleanData: [], warningData: [], reviewData: [], blockedData: [], duplicates: [], executeResult: null 
              };
            }
          }
        }
      }
      
      store.setWizardState({ 
        entities: detectedEntities, 
        currentStep: 1 
      });
    } catch (err: any) {
      showToast(`File parse error: ${err.message}`, "error");
    } finally {
      store.setWizardState({ isProcessing: false });
    }
  };

  return (
    <div className="flex flex-col items-center justify-center min-h-[360px] h-full max-w-lg mx-auto text-center space-y-5 my-auto py-6 px-4">
      <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-primary/10 flex items-center justify-center text-primary mb-1 border border-primary/20 shadow-sm shadow-primary/5">
        <FileArrowUp size={44} weight="duotone" />
      </div>
      <div className="space-y-1.5">
        <h3 className="text-xl sm:text-2xl font-bold text-foreground">Upload Master Data</h3>
        <p className="text-muted-foreground text-xs sm:text-sm max-w-md leading-relaxed">
          Upload one mixed CSV/Excel file, or multiple files belonging to the same batch. We will automatically detect Clients, Policies, Claims, and more.
        </p>
      </div>
      <label className="cursor-pointer group relative mt-3 inline-block">
        <input type="file" multiple accept=".csv,.xlsx,.xls" className="hidden" onChange={handleFileUpload} />
        <div className="px-6 py-2.5 sm:py-3 bg-primary text-primary-foreground rounded-xl font-semibold text-xs sm:text-sm flex items-center gap-2 group-hover:opacity-95 transition-all shadow-md shadow-primary/20">
          <UploadSimple size={16} weight="bold" />
          <span>Browse Files</span>
        </div>
      </label>
    </div>
  );
}

function ConfigureStep({ store, warnings }: { store: any, warnings: any }) {
  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h3 className="text-lg font-bold text-foreground">Configure Migration</h3>
        <p className="text-sm text-muted-foreground mt-1">Select which detected entities to include and configure duplicate handling.</p>
      </div>

      {/* Entity Inclusion Toggles */}
      <div className="space-y-3">
        {Object.entries(store.entities).map(([type, state]: [string, any]) => (
          <div
            key={type}
            className={`p-4 border rounded-xl flex items-start justify-between transition-all ${state.included ? "border-primary/50 bg-primary/5" : "border-border bg-card"}`}
          >
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  role="switch"
                  aria-checked={state.included}
                  onClick={() => store.setEntityIncluded(type, !state.included)}
                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${state.included ? "bg-primary" : "bg-muted-foreground/30"}`}
                >
                  <span
                    className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${state.included ? "translate-x-4" : "translate-x-0"}`}
                  />
                </button>
                <div>
                  <h4 className="font-semibold text-foreground text-sm">{type === "Policy" ? "Policies" : `${type}s`}</h4>
                  <span className="text-xs text-muted-foreground">{state.rawParsedData?.data.length?.toLocaleString()} rows detected</span>
                </div>
              </div>
              {warnings[type] && state.included && (
                <div className="mt-3 text-sm text-orange-600 flex items-start gap-2 bg-orange-500/10 p-3 rounded-lg border border-orange-500/20">
                  <Warning size={16} className="mt-0.5 shrink-0" />
                  <div>
                    <span className="font-semibold">Dependency Warning:</span> You excluded {warnings[type].join(", ")}, which are required parents for {type}.
                    Rows without an existing parent in the DB will be blocked.
                  </div>
                </div>
              )}
            </div>
          </div>
        ))}
        {Object.keys(store.entities).length === 0 && (
          <div className="text-center p-8 text-muted-foreground bg-muted/20 rounded-xl border border-border">
            <p className="font-medium text-foreground">No supported entities were detected.</p>
            <p className="text-xs mt-1">Check that your CSV headers match recognized field names (e.g. "Policy Number", "Client Name", "Claim Number").</p>
            <button
              type="button"
              onClick={() => store.setWizardState({ currentStep: 0 })}
              className="mt-4 px-4 py-2 bg-primary text-primary-foreground text-xs font-semibold rounded-xl hover:opacity-90 transition-all cursor-pointer inline-flex items-center gap-1.5"
            >
              <UploadSimple size={14} weight="bold" />
              <span>Back to Upload</span>
            </button>
          </div>
        )}
      </div>

      {/* Duplicate Strategy Selector */}
      <div className="p-4 border border-border bg-card rounded-xl space-y-3">
        <h4 className="text-sm font-bold text-foreground">Duplicate Handling Strategy</h4>
        <p className="text-xs text-muted-foreground">How to handle records that already exist in the database (matched by Source ID, Policy Number, or NRIC).</p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-2">
          {[
            { value: "skip", label: "Skip Duplicates", desc: "Leave existing records unchanged. Import only new records.", color: "blue" },
            { value: "update", label: "Update Duplicates", desc: "Overwrite existing records with new data from the file.", color: "amber" },
            { value: "review", label: "Flag for Review", desc: "Mark duplicates as needing review — do not import or update.", color: "purple" }
          ].map(opt => (
            <button
              key={opt.value}
              type="button"
              onClick={() => store.setWizardState({ duplicateStrategy: opt.value })}
              className={`text-left p-3 rounded-xl border-2 transition-all cursor-pointer ${
                store.duplicateStrategy === opt.value
                  ? `border-${opt.color}-500 bg-${opt.color}-500/10`
                  : "border-border bg-background hover:border-border/80 hover:bg-muted/20"
              }`}
            >
              <div className={`flex items-center gap-2 mb-1`}>
                <div className={`w-3 h-3 rounded-full border-2 flex items-center justify-center ${store.duplicateStrategy === opt.value ? `border-${opt.color}-500` : "border-muted-foreground/40"}`}>
                  {store.duplicateStrategy === opt.value && <div className={`w-1.5 h-1.5 rounded-full bg-${opt.color}-500`} />}
                </div>
                <span className="text-xs font-bold text-foreground">{opt.label}</span>
              </div>
              <p className="text-[11px] text-muted-foreground leading-relaxed">{opt.desc}</p>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function MapStep({ store, activeTab, setActiveTab, executionPlan }: { store: any, activeTab: string | null, setActiveTab: (t: string) => void, executionPlan: string[] }) {
  const state = activeTab ? store.entities[activeTab] : null;
  const lane = activeTab ? getLane(activeTab) : null;

  if (!state || !lane) return null;

  return (
    <div className="flex h-full flex-col max-w-7xl mx-auto w-full px-2">
      <div className="flex gap-2 border-b border-border pb-0 mb-6 overflow-x-auto px-1">
        {executionPlan.map(type => {
          const tabLabel = type === "Policy" ? "Policies" : `${type}s`;
          return (
            <button 
              key={type}
              onClick={() => setActiveTab(type)}
              className={`pb-3 px-5 border-b-[3px] text-sm font-bold transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap ${activeTab === type ? 'border-primary text-primary bg-primary/10 rounded-t-xl shadow-[0_-2px_10px_rgba(0,0,0,0.05)]' : 'border-transparent text-muted-foreground hover:text-foreground hover:bg-muted/50 rounded-t-xl'}`}
            >
              <span>{tabLabel}</span>
            </button>
          );
        })}
      </div>
      <div className="flex-1 overflow-y-auto pr-1">
        {activeTab === "Client" && (
          <div className="mb-4 rounded-2xl border-2 border-primary/30 bg-primary/5 p-4 shadow-sm transition-all hover:border-primary/50">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center border border-primary/20 shrink-0 mt-0.5">
                  <IdentificationCard size={22} weight="duotone" />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-foreground">
                      Auto-Assign PelSure Client Numbers (`CLI-XXXX`)
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary/15 text-primary border border-primary/30 uppercase tracking-wider">
                      <Sparkle size={10} weight="fill" /> Recommended
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed max-w-2xl">
                    Automatically allocate official sequential Client Numbers for each imported contact row. Turn off if you wish to strictly preserve original legacy system IDs.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
                <button
                  type="button"
                  role="switch"
                  aria-checked={store.assignClientNumbers}
                  onClick={() => store.setWizardState({ assignClientNumbers: !store.assignClientNumbers })}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${store.assignClientNumbers ? 'bg-primary' : 'bg-muted-foreground/30'}`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${store.assignClientNumbers ? 'translate-x-5' : 'translate-x-0'}`}
                  />
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === "Policy" && (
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
                    Generate sequential PelSure Policy Numbers (e.g. `POL-MY-2026-0001`) for any imported record where the legacy policy number column is blank.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
                <button
                  type="button"
                  role="switch"
                  aria-checked={store.assignPolicyNumbers}
                  onClick={() => store.setWizardState({ assignPolicyNumbers: !store.assignPolicyNumbers })}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${store.assignPolicyNumbers ? 'bg-emerald-500' : 'bg-muted-foreground/30'}`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${store.assignPolicyNumbers ? 'translate-x-5' : 'translate-x-0'}`}
                  />
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === "Claim" && (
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
                    Generate sequential PelSure Claim Numbers (e.g. `CLM-MY-2026-0001`) for any imported claim docket where the original insurer claim number is missing.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
                <button
                  type="button"
                  role="switch"
                  aria-checked={store.assignClaimNumbers}
                  onClick={() => store.setWizardState({ assignClaimNumbers: !store.assignClaimNumbers })}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${store.assignClaimNumbers ? 'bg-amber-500' : 'bg-muted-foreground/30'}`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${store.assignClaimNumbers ? 'translate-x-5' : 'translate-x-0'}`}
                  />
                </button>
              </div>
            </div>
          </div>
        )}
        <MappingTable
          headers={state.rawParsedData?.headers || []}
          sampleRows={state.rawParsedData?.data?.slice(0, 5) || []}
          fieldMappings={state.fieldMappings}
          laneProfile={lane.mappingProfile!}
          onMappingChange={(targetField, sourceCol) => {
            store.updateEntityState(activeTab, {
              fieldMappings: {
                ...state.fieldMappings,
                [targetField]: { sourceCol, confidence: 'manual', reason: 'Manually mapped' }
              }
            });
          }}
          onAutoMapStrict={() => {
            const res = generateSmartMapping(lane.mappingProfile!, state.rawParsedData?.headers || [], state.rawParsedData?.data || [], "strict");
            store.updateEntityState(activeTab, { fieldMappings: res });
          }}
          onAutoMapBalanced={() => {
            const res = generateSmartMapping(lane.mappingProfile!, state.rawParsedData?.headers || [], state.rawParsedData?.data || [], "balanced");
            store.updateEntityState(activeTab, { fieldMappings: res });
          }}
          onClearLowConfidence={() => {
            const newMaps = { ...state.fieldMappings };
            for (const [k, v] of Object.entries(newMaps)) {
               if (v.confidence === 'low' || v.confidence === 'medium') delete newMaps[k];
            }
            store.updateEntityState(activeTab, { fieldMappings: newMaps });
          }}
          onClearAll={() => {
            store.updateEntityState(activeTab, { fieldMappings: {} });
          }}
        />
      </div>
    </div>
  );
}

function PreviewStep({ store, executionPlan }: { store: any, executionPlan: string[] }) {
  const [expandedBlocked, setExpandedBlocked] = useState<string | null>(null);

  if (store.previewError) {
    return (
      <div className="max-w-4xl mx-auto space-y-6">
        <h3 className="text-xl font-bold text-red-600">Migration Preview Failed</h3>
        <div className="p-4 border border-red-200 bg-red-50 text-red-900 rounded-lg">
          <p className="font-semibold mb-2">An unhandled error occurred during Preview:</p>
          <pre className="whitespace-pre-wrap text-sm">{store.previewError}</pre>
        </div>
      </div>
    );
  }

  const totalProcessed = executionPlan.reduce((acc, type) => {
    const state = store.entities[type];
    return acc + (state ? state.cleanData.length + state.warningData.length + state.reviewData.length + state.blockedData.length + state.duplicates.length : 0);
  }, 0);

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <h3 className="text-xl font-bold">Execution Plan Preview</h3>
      
      {totalProcessed === 0 && (
        <div className="p-4 border border-red-200 bg-red-50 text-red-900 rounded-lg mb-4">
          <p className="font-bold">CRITICAL: 0 rows were processed across all entities.</p>
          <p className="text-sm mt-1">This means all rows were skipped (empty after mapping). Verify column mappings in the previous step.</p>
        </div>
      )}

      <p className="text-sm text-muted-foreground mb-6">Review the dependency chain and data readiness before executing the import.</p>
      
      <div className="space-y-4">
        {executionPlan.map((type, index) => {
          const state = store.entities[type];
          const blockedRows: any[] = state.blockedData || [];
          const isExpanded = expandedBlocked === type;

          return (
            <div key={type} className="flex gap-4">
              <div className="flex flex-col items-center">
                <div className="w-8 h-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-bold text-sm">
                  {index + 1}
                </div>
                {index < executionPlan.length - 1 && <div className="w-px h-full bg-border my-2"></div>}
              </div>
              <div className="flex-1 pb-4">
                <div className="p-4 border border-border rounded-xl bg-card shadow-sm">
                  <h4 className="font-semibold text-lg flex items-center gap-2">
                    <Database size={18} className="text-primary" />
                    {type === "Policy" ? "Policies" : `${type}s`}
                  </h4>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 mt-4">
                    <div className="p-3 bg-green-500/10 rounded-lg border border-green-500/20">
                      <div className="text-xs font-semibold text-green-600 mb-1">Ready</div>
                      <div className="text-xl font-bold text-green-700">{state.cleanData.length + state.warningData.length}</div>
                    </div>
                    <div className="p-3 bg-blue-500/10 rounded-lg border border-blue-500/20">
                      <div className="text-xs font-semibold text-blue-600 mb-1">Duplicates</div>
                      <div className="text-xl font-bold text-blue-700">{state.duplicates.length}</div>
                    </div>
                    <div className="p-3 bg-orange-500/10 rounded-lg border border-orange-500/20">
                      <div className="text-xs font-semibold text-orange-600 mb-1">Needs Review</div>
                      <div className="text-xl font-bold text-orange-700">{state.reviewData.length}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setExpandedBlocked(isExpanded ? null : type)}
                      className={`p-3 rounded-lg border text-left transition-all ${blockedRows.length > 0 ? "bg-red-500/10 border-red-500/20 hover:bg-red-500/15 cursor-pointer" : "bg-muted/20 border-border cursor-default"}`}
                    >
                      <div className="text-xs font-semibold text-red-600 mb-1">Blocked {blockedRows.length > 0 ? "▸" : ""}</div>
                      <div className="text-xl font-bold text-red-700">{blockedRows.length}</div>
                    </button>
                  </div>
                  {/* Blocked rows detail panel */}
                  {isExpanded && blockedRows.length > 0 && (
                    <div className="mt-4 border border-red-200 rounded-lg overflow-hidden">
                      <div className="bg-red-50 dark:bg-red-950/30 px-4 py-2 border-b border-red-200 flex items-center justify-between">
                        <span className="text-xs font-bold text-red-700">Blocked Rows — click a row to see details</span>
                        <span className="text-xs text-red-600">{blockedRows.length} rows</span>
                      </div>
                      <div className="max-h-48 overflow-y-auto divide-y divide-red-100">
                        {blockedRows.slice(0, 25).map((row: any, i: number) => (
                          <div key={i} className="px-4 py-2.5 text-xs bg-card hover:bg-muted/20">
                            <div className="flex items-start gap-2">
                              <span className="text-red-500 font-bold shrink-0">Row {row.sourceRowNumber || i + 1}</span>
                              <span className="text-muted-foreground flex-1 break-words">
                                {(row.errors || []).map((e: any) => e.message || String(e)).join("; ") || "Unknown error"}
                              </span>
                            </div>
                          </div>
                        ))}
                        {blockedRows.length > 25 && (
                          <div className="px-4 py-2 text-xs text-muted-foreground bg-muted/10">
                            + {blockedRows.length - 25} more blocked rows not shown
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ExecuteStep({ store, executionPlan }: { store: any, executionPlan: string[] }) {
  const isExecuting = store.isProcessing;
  const [downloaded, setDownloaded] = useState(false);

  // Compute aggregate totals across all entities
  let totalImported = 0;
  let totalDuplicates = 0;
  let totalIssues = 0;
  let totalRows = 0;

  for (const type of executionPlan) {
    const result = store.entities[type]?.executeResult;
    const state = store.entities[type];
    if (result) {
      totalImported += (result.importedClean + result.importedWarning);
      totalDuplicates += (result.duplicatesUpdated + result.duplicatesSkipped + result.duplicatesNew);
      totalIssues += (result.blocked + result.needsReview + (result.errors?.length || 0));
      totalRows += result.sourceRowCount;
    } else if (state) {
      totalIssues += (state.reviewData?.length || 0) + (state.blockedData?.length || 0);
      totalRows += (state.cleanData?.length || 0) + (state.warningData?.length || 0) + (state.reviewData?.length || 0) + (state.blockedData?.length || 0) + (state.duplicates?.length || 0);
    }
  }

  const downloadMasterErrorReport = async () => {
    let allRows: any[] = [];

    for (const type of executionPlan) {
      const entityState = store.entities[type];
      const result = entityState?.executeResult;

      // 1. Execution errors from lane results
      if (result?.errors && result.errors.length > 0) {
        for (const e of result.errors) {
          allRows.push({
            Entity: type,
            Row: e.row,
            Type: "Execution Error",
            Error: e.error,
            Data: JSON.stringify(e.data || {})
          });
        }
      }

      // 2. Review rows (e.g. broken identity, possible duplicate)
      if (entityState?.reviewData && entityState.reviewData.length > 0) {
        for (const r of entityState.reviewData) {
          allRows.push({
            Entity: type,
            Row: r.sourceRowNumber || r.row,
            Type: "Needs Review",
            Error: Array.isArray(r.errors) ? r.errors.map((e: any) => e.message || String(e)).join(" | ") : (r.reason || "Needs review"),
            Data: JSON.stringify(r.data || {})
          });
        }
      }

      // 3. Blocked rows (e.g. validation error or relationship missing)
      if (entityState?.blockedData && entityState.blockedData.length > 0) {
        for (const b of entityState.blockedData) {
          allRows.push({
            Entity: type,
            Row: b.sourceRowNumber || b.row,
            Type: "Blocked / Corrupted",
            Error: Array.isArray(b.errors) ? b.errors.map((e: any) => e.message || String(e)).join(" | ") : "Validation failed",
            Data: JSON.stringify(b.data || {})
          });
        }
      }
    }

    if (allRows.length === 0) return;

    const sanitized = allRows.map(sanitizeCsvRow);
    const csv = Papa.unparse(sanitized);
    const fileName = `master_migration_errors_${store.activeSessionId || 'export'}.csv`;

    let savedNative = false;
    try {
      const chosenPath = await save({
        defaultPath: fileName,
        filters: [{ name: "CSV Error Report", extensions: ["csv"] }]
      });
      if (chosenPath) {
        await writeTextFile(chosenPath, csv);
        savedNative = true;
      } else {
        return;
      }
    } catch (e) {
      console.warn("Tauri native save not available, using browser fallback", e);
    }

    if (!savedNative) {
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }

    setDownloaded(true);
    setTimeout(() => setDownloaded(false), 3000);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-xl font-bold text-foreground">{isExecuting ? "Executing Master Migration..." : "Master Migration Complete"}</h3>
          <p className="text-xs text-muted-foreground mt-1">
            {isExecuting ? "Writing all accounts, policies, ledgers, and dockets to SQLite in topological order." : "All migration lanes processed with full relationship linking and transaction guarantees."}
          </p>
        </div>
        {!isExecuting && totalIssues > 0 && (
          <button
            type="button"
            onClick={downloadMasterErrorReport}
            disabled={downloaded}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-red-500/10 text-red-500 hover:bg-red-500/20 border border-red-500/30 flex items-center gap-2 transition-all cursor-pointer"
          >
            <DownloadSimple size={16} />
            {downloaded ? "Downloaded Report!" : "Download Error Report CSV"}
          </button>
        )}
      </div>

      {/* Aggregate KPI Banner */}
      {!isExecuting && totalRows > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 p-4 rounded-xl border border-border bg-card shadow-sm">
          <div className="p-3 bg-emerald-500/10 rounded-lg border border-emerald-500/20">
            <div className="text-xs font-semibold text-emerald-600">Total Ingested</div>
            <div className="text-2xl font-bold text-emerald-700 mt-1">{totalImported.toLocaleString()}</div>
          </div>
          <div className="p-3 bg-blue-500/10 rounded-lg border border-blue-500/20">
            <div className="text-xs font-semibold text-blue-600">Duplicates Handled</div>
            <div className="text-2xl font-bold text-blue-700 mt-1">{totalDuplicates.toLocaleString()}</div>
          </div>
          <div className="p-3 bg-orange-500/10 rounded-lg border border-orange-500/20">
            <div className="text-xs font-semibold text-orange-600">Review / Blocked</div>
            <div className="text-2xl font-bold text-orange-700 mt-1">{totalIssues.toLocaleString()}</div>
          </div>
          <div className="p-3 bg-muted/40 rounded-lg border border-border">
            <div className="text-xs font-semibold text-muted-foreground">Total Records</div>
            <div className="text-2xl font-bold text-foreground mt-1">{totalRows.toLocaleString()}</div>
          </div>
        </div>
      )}

      {/* Issues Warning Box */}
      {!isExecuting && totalIssues > 0 && (
        <div className="flex items-center justify-between p-4 rounded-xl border border-red-500/20 bg-red-500/5">
          <div className="flex items-center gap-3">
            <WarningCircle size={24} className="text-red-500 shrink-0" />
            <div>
              <h4 className="text-sm font-semibold text-foreground">{totalIssues} rows flagged for review or blocked across lanes</h4>
              <p className="text-xs text-muted-foreground">These records were excluded or held in staging so they never corrupt your live database.</p>
            </div>
          </div>
        </div>
      )}

      <div className="space-y-4 mt-6">
        {executionPlan.map((type) => {
          const result = store.entities[type]?.executeResult;
          
          if (!result) {
            return (
              <div key={type} className="p-4 border rounded-lg opacity-50 bg-muted/20">
                <h4 className="font-semibold text-lg">{type === "Policy" ? "Policies" : `${type}s`}</h4>
                <p className="text-sm text-muted-foreground mt-1">Waiting for execution...</p>
              </div>
            );
          }

          return (
            <div key={type} className="p-4 border border-green-500/30 rounded-lg bg-green-500/5 shadow-sm">
              <h4 className="font-semibold text-lg flex items-center gap-2 text-foreground">
                <CheckCircle weight="fill" className="text-green-500" size={20} />
                {type === "Policy" ? "Policies" : `${type}s`}
              </h4>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-4">
                <div className="p-3 bg-card rounded-md border border-border">
                  <div className="text-xs font-medium text-muted-foreground">Imported Clean</div>
                  <div className="text-lg font-bold text-foreground mt-1">{result.importedClean + result.importedWarning}</div>
                </div>
                <div className="p-3 bg-card rounded-md border border-border">
                  <div className="text-xs font-medium text-muted-foreground">Duplicates</div>
                  <div className="text-lg font-bold text-foreground mt-1">{result.duplicatesUpdated + result.duplicatesSkipped + result.duplicatesNew}</div>
                </div>
                <div className="p-3 bg-card rounded-md border border-border">
                  <div className="text-xs font-medium text-muted-foreground">Blocked / Error</div>
                  <div className="text-lg font-bold text-red-500 mt-1">{result.blocked + result.needsReview + (result.errors?.length || 0)}</div>
                </div>
                <div className="p-3 bg-card rounded-md border border-border">
                  <div className="text-xs font-medium text-muted-foreground">Total Processed</div>
                  <div className="text-lg font-bold text-foreground mt-1">{result.sourceRowCount}</div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
