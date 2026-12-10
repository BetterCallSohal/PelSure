/**
 * Core Types for PelSure Migration & Import Subsystem
 */

export interface ImportRecord<T = any> {
  data: T;                    // The validated schema output
  sourceRowHash: string;      // Computed hash of the raw source string (before normalization)
  importSessionId: string;    // Session tracking for undo capabilities
  sourceRowNumber: number;    // Line/row number from the original file for traceability
  rawSourceData?: Record<string, any>; // Optional: The raw parsed JSON row before mapping
}

export interface MappingProfile {
  id: string;
  name: string;
  targetEntity: "Client" | "Policy" | "Quote" | "Commission";
  fieldMappings: Array<{
    sourceColumn: string;
    targetField: string;
    transformRule?: "split_name" | "normalize_phone" | "parse_currency" | "date_dmy" | "map_status";
    defaultValue?: string;
  }>;
  duplicateStrategy: "skip" | "update" | "merge" | "import_new";
  regionContext: string;
}

export interface ImportSession {
  id: string;
  startedAt: string;
  status: "draft" | "mapping" | "validating" | "preview" | "completed" | "failed";
  entity: string;
  sourceFile: string;
  mappingProfileId?: string;
  totalRows: number;
  validRows: number;
  errorRows: number;
  duplicateRows: number;
  assignClientNumbers?: boolean;
  results: {
    importedCount: number;
    updatedCount: number;
    skippedCount: number;
    
    // Enterprise Reconciliation
    sourceRowCount: number;
    stagedRowCount: number;
    importedClean: number;
    importedWarning: number;
    needsReview: number;
    blocked: number;
    duplicatesUpdated: number;
    duplicatesSkipped: number;
    duplicatesNew: number;

    errors: Array<{ row: number; error: string; data: any }>;
  };
}

// ── Shared Enum Types ──

export const DuplicateStrategyEnum = {
  SKIP: "skip",
  UPDATE: "update",
  MERGE: "merge",
  IMPORT_NEW: "import_new",
} as const;

export type DuplicateStrategy = typeof DuplicateStrategyEnum[keyof typeof DuplicateStrategyEnum];
