import { ZodSchema } from "zod";
import { ImportSession, ImportRecord, DuplicateStrategy } from "./types";
import { LaneMappingProfile } from "../profiles/types";

export type ImportExecutionResult = {
  importedCount: number;
  updatedCount: number;
  skippedCount: number;
  errors: Array<{ row: number; error: string; data: any }>;
  // Enterprise counts
  sourceRowCount: number;
  stagedRowCount: number;
  importedClean: number;
  importedWarning: number;
  needsReview: number;
  blocked: number;
  duplicatesUpdated: number;
  duplicatesSkipped: number;
  duplicatesNew: number;
  // Financial Reconciliations
  totalPremium?: number;
  totalCommission?: number;
  totalClaims?: number;
  sourceTotalPremium?: number;
  sourceTotalCommission?: number;
  sourceTotalClaims?: number;
};

export interface DuplicateMatchResult {
  isDuplicate: boolean;
  matchedId?: string;
  matchReason?: string;
}

export type ImportProgressCallback = (progress: {
  current: number;
  total: number;
  percentage: number;
  stage: string;
  detail?: string;
}) => void;

export interface MigrationLane<T = any> {
  entityType: string;
  mappingProfile: LaneMappingProfile;
  schema: ZodSchema<any>;
  normalizeRecord: (rawRow: Record<string, any>) => Record<string, any>;
  matchDuplicate: (parsed: T, existingRecords: any[]) => DuplicateMatchResult;
  insertRecord: (data: T, session: ImportSession, record: ImportRecord<T>) => Promise<{ id: string }>;
  insertBatch?: (items: Array<{ data: T; record: ImportRecord<T> }>, session: ImportSession) => Promise<Array<{ id: string }>>;
  updateRecord: (id: string, data: T, session: ImportSession, record: ImportRecord<T>) => Promise<void>;
  executeImport: (
    session: ImportSession,
    buckets: {
      clean: ImportRecord<T>[];
      warning: ImportRecord<T>[];
      review: ImportRecord<T>[];
      blocked: ImportRecord<T>[];
      duplicates: ImportRecord<T>[];
    },
    strategy: DuplicateStrategy,
    onProgress?: ImportProgressCallback
  ) => Promise<ImportExecutionResult>;
  undoSession: (sessionId: string) => Promise<{ deletedCount: number }>;
  fetchExistingRecords: () => Promise<any[]>;
}

const registry: Record<string, MigrationLane> = {};
let _initializer: (() => void) | null = null;

export function setLaneInitializer(fn: () => void) {
  _initializer = fn;
}

export function registerLane(lane: MigrationLane) {
  registry[lane.entityType] = lane;
}

export function getLane(entityType: string): MigrationLane {
  if (!registry[entityType] && _initializer) {
    try { _initializer(); } catch {}
  }
  const lane = registry[entityType];
  if (!lane) throw new Error(`Migration lane not registered for entity: ${entityType}`);
  return lane;
}

export function getAllLanes(): MigrationLane[] {
  if (Object.keys(registry).length === 0 && _initializer) {
    try { _initializer(); } catch {}
  }
  return Object.values(registry);
}
