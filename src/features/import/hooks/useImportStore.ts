import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { ImportSession, MappingProfile, DuplicateStrategy, DuplicateStrategyEnum } from "../../../lib/import/core/types";
import { ParseResult } from "../../../lib/import/parsers";

interface ImportState {
  // Active session being worked on in the wizard
  activeSessionId: string | null;
  sessions: Record<string, ImportSession>;
  profiles: Record<string, MappingProfile>;

  // Wizard Transient State
  currentStep: number;
  file: File | null;
  rawParsedData: ParseResult | null;
  fieldMappings: Record<string, any>;
  
  // Enterprise Migration Validation Buckets
  cleanData: any[];        // Ready to Import
  warningData: any[];      // Import with Warnings (preserved bad fields in notes)
  reviewData: any[];       // Missing required identity, #REF!, etc.
  blockedData: any[];      // Completely unusable/corrupted
  duplicates: any[];       // Duplicates found (resolution needed)
  
  duplicateStrategy: string;
  assignClientNumbers: boolean;
  assignPolicyNumbers: boolean;
  assignClaimNumbers: boolean;
  isProcessing: boolean;
  progress: { current: number; total: number; percentage: number; stage: string; detail?: string } | null;
  executeResult: any | null;

  // Session Management
  createSession: (entity: string, file: File | { name: string, size: number }) => string;
  updateSession: (id: string, updates: Partial<ImportSession>) => void;
  clearSession: (id: string) => void;
  setActiveSession: (id: string | null) => void;

  // Profile Management
  saveProfile: (profile: MappingProfile) => void;
  deleteProfile: (id: string) => void;

  // Wizard State Management
  setCurrentStep: (step: number) => void;
  canGoToStep: (step: number) => boolean;
  setWizardState: (updates: Partial<ImportState>) => void;
  resetWizardState: () => void;
}

const initialWizardState = {
  currentStep: 0,
  file: null,
  rawParsedData: null,
  fieldMappings: {},
  cleanData: [],
  warningData: [],
  reviewData: [],
  blockedData: [],
  duplicates: [],
  duplicateStrategy: DuplicateStrategyEnum.SKIP,
  assignClientNumbers: true,
  assignPolicyNumbers: true,
  assignClaimNumbers: true,
  isProcessing: false,
  progress: null,
  executeResult: null,
};

const safeImportStorage = {
  getItem: (key: string) => {
    try {
      const val = localStorage.getItem(key);
      if (!val) return null;
      try {
        const parsed = JSON.parse(val);
        // If legacy stored data contained heavy transient arrays, prune them immediately
        if (parsed?.state?.rawParsedData || parsed?.state?.cleanData || parsed?.state?.warningData) {
          delete parsed.state.rawParsedData;
          delete parsed.state.cleanData;
          delete parsed.state.warningData;
          delete parsed.state.reviewData;
          delete parsed.state.blockedData;
          delete parsed.state.duplicates;
          const cleaned = JSON.stringify(parsed);
          localStorage.setItem(key, cleaned);
          return cleaned;
        }
      } catch {}
      return val;
    } catch {
      return null;
    }
  },
  setItem: (key: string, value: string) => {
    try {
      localStorage.setItem(key, value);
    } catch {
      // In case localStorage is constrained, gracefully prune historical sessions
      try {
        const parsed = JSON.parse(value);
        if (parsed?.state?.sessions) {
          const keys = Object.keys(parsed.state.sessions);
          if (keys.length > 5) {
            const sorted = keys.sort((a, b) => {
              const dateA = new Date(parsed.state.sessions[a]?.startedAt || 0).getTime();
              const dateB = new Date(parsed.state.sessions[b]?.startedAt || 0).getTime();
              return dateB - dateA;
            });
            const pruned: Record<string, any> = {};
            sorted.slice(0, 5).forEach((k) => {
              pruned[k] = parsed.state.sessions[k];
            });
            parsed.state.sessions = pruned;
            localStorage.setItem(key, JSON.stringify(parsed));
          }
        }
      } catch {}
    }
  },
  removeItem: (key: string) => {
    try {
      localStorage.removeItem(key);
    } catch {}
  },
};

export const useImportStore = create<ImportState>()(
  persist(
    (set, get) => ({
      activeSessionId: null,
      sessions: {},
      profiles: {},
      ...initialWizardState,

      createSession: (entity, file) => {
        const id = `import_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
        
        const newSession: ImportSession = {
          id,
          startedAt: new Date().toISOString(),
          status: "draft",
          entity,
          sourceFile: file.name,
          totalRows: 0,
          validRows: 0,
          errorRows: 0,
          duplicateRows: 0,
          results: {
            importedCount: 0,
            updatedCount: 0,
            skippedCount: 0,
            sourceRowCount: 0,
            stagedRowCount: 0,
            importedClean: 0,
            importedWarning: 0,
            needsReview: 0,
            blocked: 0,
            duplicatesUpdated: 0,
            duplicatesSkipped: 0,
            duplicatesNew: 0,
            errors: []
          }
        };

        set((state) => ({
          sessions: { ...state.sessions, [id]: newSession },
          activeSessionId: id
        }));

        return id;
      },

      updateSession: (id, updates) => set((state) => {
        if (!state.sessions[id]) return state;
        return {
          sessions: {
            ...state.sessions,
            [id]: { ...state.sessions[id], ...updates }
          }
        };
      }),

      clearSession: (id) => set((state) => {
        const { [id]: _, ...rest } = state.sessions;
        return { sessions: rest, activeSessionId: state.activeSessionId === id ? null : state.activeSessionId };
      }),

      setActiveSession: (id) => set({ activeSessionId: id }),

      saveProfile: (profile) => set((state) => ({
        profiles: { ...state.profiles, [profile.id]: profile }
      })),

      deleteProfile: (id) => set((state) => {
        const { [id]: _, ...rest } = state.profiles;
        return { profiles: rest };
      }),

      setCurrentStep: (step) => set({ currentStep: step }),

      canGoToStep: (step) => {
        const state = get();
        if (step <= state.currentStep) return true; // Can always go back
        
        // Progression prerequisites
        if (step === 1 && state.rawParsedData) return true;
        if (step === 2 && Object.keys(state.fieldMappings).length > 0) return true;
        if (step === 3 && (state.cleanData.length > 0 || state.warningData.length > 0 || state.reviewData.length > 0)) return true;
        if (step === 4 && (state.cleanData.length > 0 || state.warningData.length > 0 || state.reviewData.length > 0)) return true;
        
        return false;
      },

      setWizardState: (updates) => set((state) => ({ ...state, ...updates })),

      resetWizardState: () => set((state) => ({ ...state, ...initialWizardState }))
    }),
    {
      name: "pelsure-import-storage",
      storage: createJSONStorage(() => safeImportStorage),
      partialize: (state) => ({
        sessions: state.sessions,
        profiles: state.profiles,
        activeSessionId: state.activeSessionId,
        duplicateStrategy: state.duplicateStrategy,
        assignClientNumbers: state.assignClientNumbers,
        assignPolicyNumbers: state.assignPolicyNumbers,
        assignClaimNumbers: state.assignClaimNumbers,
      })
    }
  )
);
