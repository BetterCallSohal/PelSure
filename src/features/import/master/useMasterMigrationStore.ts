import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { ParseResult } from "../../../lib/import/parsers";
import { DuplicateStrategyEnum } from "../../../lib/import/core/types";

export interface MasterEntityState {
  included: boolean;
  rawParsedData: ParseResult | null;
  fieldMappings: Record<string, any>;
  
  cleanData: any[];
  warningData: any[];
  reviewData: any[];
  blockedData: any[];
  duplicates: any[];
  
  executeResult: any | null;
}

export interface MasterMigrationProgress {
  current: number;
  total: number;
  percentage: number;
  stage: string;
  detail?: string;
}

export interface MasterMigrationState {
  activeSessionId: string | null;
  
  // File state
  files: File[];
  isProcessing: boolean;
  currentStep: number;
  progress: MasterMigrationProgress | null;
  currentExecutingEntity: string | null;
  
  // Entities
  entities: Record<string, MasterEntityState>; // key: "Client", "Policy", etc.
  
  // Global settings
  duplicateStrategy: string;
  assignClientNumbers: boolean;
  assignPolicyNumbers: boolean;
  assignClaimNumbers: boolean;
  previewError: string | null;
  
  // Methods
  startSession: (files: File[]) => string;
  setEntityIncluded: (entityType: string, included: boolean) => void;
  updateEntityState: (entityType: string, updates: Partial<MasterEntityState>) => void;
  setWizardState: (updates: Partial<MasterMigrationState>) => void;
  resetWizardState: () => void;
}

const initialEntityState: MasterEntityState = {
  included: true,
  rawParsedData: null,
  fieldMappings: {},
  cleanData: [],
  warningData: [],
  reviewData: [],
  blockedData: [],
  duplicates: [],
  executeResult: null,
};

const initialWizardState = {
  activeSessionId: null,
  files: [],
  isProcessing: false,
  currentStep: 0,
  progress: null,
  currentExecutingEntity: null,
  entities: {},
  duplicateStrategy: DuplicateStrategyEnum.SKIP,
  assignClientNumbers: true,
  assignPolicyNumbers: true,
  assignClaimNumbers: true,
  previewError: null,
};

const safeMasterStorage = {
  getItem: (key: string) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem: (key: string, value: string) => {
    try {
      localStorage.setItem(key, value);
    } catch (err) {
      console.warn("[useMasterMigrationStore] Storage quota exceeded; skipping persist.", err);
    }
  },
  removeItem: (key: string) => {
    try {
      localStorage.removeItem(key);
    } catch {}
  },
};

export const useMasterMigrationStore = create<MasterMigrationState>()(
  persist(
    (set, get) => ({
      ...initialWizardState,

      startSession: (files) => {
        const id = `master_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
        set({
          ...initialWizardState,
          activeSessionId: id,
          files,
        });
        return id;
      },

      setEntityIncluded: (entityType, included) => {
        set((state) => ({
          entities: {
            ...state.entities,
            [entityType]: {
              ...(state.entities[entityType] || initialEntityState),
              included,
            },
          },
        }));
      },

      updateEntityState: (entityType, updates) => {
        set((state) => ({
          entities: {
            ...state.entities,
            [entityType]: {
              ...(state.entities[entityType] || initialEntityState),
              ...updates,
            },
          },
        }));
      },

      setWizardState: (updates) => {
        set((state) => ({ ...state, ...updates }));
      },

      resetWizardState: () => {
        set({ ...initialWizardState });
      },
    }),
    {
      name: "pelsure-master-migration",
      storage: createJSONStorage(() => safeMasterStorage),
      partialize: (state) => ({
        activeSessionId: state.activeSessionId,
        duplicateStrategy: state.duplicateStrategy,
        assignClientNumbers: state.assignClientNumbers,
        assignPolicyNumbers: state.assignPolicyNumbers,
        assignClaimNumbers: state.assignClaimNumbers,
      }),
    }
  )
);
