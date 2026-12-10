import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import {
  addClientDbAction,
  deleteClientDbAction,
  loadClientsDbAction,
  updateClientDbAction,
  dbActions,
  registerAppStore,
} from "../db/useAppStore.db";

// Safe storage wrapper to prevent QuotaExceededError crashes from ever taking down the app
const safeStorage = {
  getItem: (key) => {
    try {
      const val = localStorage.getItem(key);
      if (val !== null) return val;
      if (key === "pelsure-store") {
        return localStorage.getItem("pelsure-store");
      }
      return null;
    } catch {
      return null;
    }
  },
  setItem: (key, value) => {
    try {
      localStorage.setItem(key, value);
    } catch (err) {
      console.warn("[useAppStore] Storage quota exceeded; attempting cleanup...", err);
      try {
        // Clear potentially bloated legacy/temp keys
        const keysToRemove = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k !== key && (k.startsWith("pelsure_") || k.startsWith("pelsure_") || k.includes("draft") || k.includes("temp"))) {
            keysToRemove.push(k);
          }
        }
        keysToRemove.forEach((k) => localStorage.removeItem(k));
        localStorage.setItem(key, value);
      } catch (retryErr) {
        console.warn("[useAppStore] Storage write skipped after quota error to protect app stability.", retryErr);
      }
    }
  },
  removeItem: (key) => {
    try {
      localStorage.removeItem(key);
    } catch {}
  },
};

// Helper to strip heavy binary/base64 strings or file content before persisting to localStorage
function sanitizeForLocalStorage(obj) {
  if (!obj) return obj;
  if (typeof obj !== "object") return obj;

  if (Array.isArray(obj)) {
    return obj.map(sanitizeForLocalStorage);
  }

  const cleaned = {};
  for (const [key, val] of Object.entries(obj)) {
    // If documents array, strip raw file base64 data to keep localStorage lightweight
    if (key === "documents" && Array.isArray(val)) {
      cleaned[key] = val.map((doc) => {
        if (typeof doc === "object" && doc !== null) {
          const { data, ...rest } = doc;
          return rest;
        }
        return doc;
      });
      continue;
    }
    // If profilePhoto or photo or avatar or data is a data URI/blob (> 2KB), strip it from localStorage
    if (
      (key === "profilePhoto" || key === "photo" || key === "avatar" || key === "data") &&
      typeof val === "string" &&
      (val.startsWith("data:") || val.length > 2048)
    ) {
      cleaned[key] = "";
      continue;
    }
    // Any large string (> 10KB) is likely an encoded binary or PDF
    if (typeof val === "string" && val.length > 10240) {
      continue;
    }
    if (typeof val === "object" && val !== null) {
      cleaned[key] = sanitizeForLocalStorage(val);
    } else {
      cleaned[key] = val;
    }
  }
  return cleaned;
}

// ── Table Column Defaults: Adaptive for Laptop (1366 / scaled) & Desktop (1920) ──
export function getInitialTableColumns(isWide = typeof window !== "undefined" && window.innerWidth >= 1600) {
  if (isWide) {
    return {
      clients: ["clientNumber", "phone", "email", "clientType", "insurer", "premium", "status"],
      policies: ["rowNum", "client", "policyType", "insurer", "policyNo", "premium", "expiry", "status", "actions"],
      claims: ["rowNum", "claimNo", "client", "policyType", "insurer", "amount", "status", "actions"],
      quotes: ["rowNum", "quoteRef", "client", "policyType", "insurer", "premium", "status", "actions"],
      commissions: ["rowNum", "client", "policy", "insurer", "commission", "receivedDue", "status", "actions"],
      leads: ["leadNumber", "contact", "line", "status"],
      followups: ["rownum", "client", "type", "policy", "agenda", "priority", "dueDate", "status", "actions"],
    };
  }
  // Curated compact defaults for standard laptops (1366x768, or 1920 with 125%/150% scaling)
  // Guarantees ZERO horizontal scrollbar on install:
  return {
    clients: ["clientNumber", "phone", "clientType", "status"],
    policies: ["rowNum", "client", "policyType", "policyNo", "premium", "status", "actions"],
    claims: ["rowNum", "claimNo", "client", "policyType", "amount", "status", "actions"],
    quotes: ["rowNum", "quoteRef", "client", "policyType", "premium", "status", "actions"],
    commissions: ["rowNum", "client", "policy", "commission", "status", "actions"],
    leads: ["leadNumber", "contact", "line", "status"],
    followups: ["rownum", "client", "type", "agenda", "priority", "dueDate", "status", "actions"],
  };
}

const useAppStore = create(
  persist(
    (set, get) => ({

      // ── AI Ghost Driver & Panel State ─────────────────────────────────────
      showAI: false,
      setShowAI: (show) =>
        set((state) => {
          const nextShow = typeof show === "function" ? Boolean(show(Boolean(state.showAI))) : Boolean(show);
          if (!nextShow) {
            import("@tauri-apps/api/core")
              .then(({ invoke }) => invoke("hide_embedded_whatsapp").catch(() => {}))
              .catch(() => {});
          }
          return { showAI: nextShow };
        }),
      aiWorkspaceTab: "ai", // "ai" | "whatsapp"
      setAiWorkspaceTab: (tab) =>
        set(() => {
          if (tab !== "whatsapp") {
            import("@tauri-apps/api/core")
              .then(({ invoke }) => invoke("hide_embedded_whatsapp").catch(() => {}))
              .catch(() => {});
          }
          return { aiWorkspaceTab: tab };
        }),
      showSearch: false,
      setShowSearch: (show) =>
        set((state) => ({
          showSearch: typeof show === "function" ? Boolean(show(Boolean(state.showSearch))) : Boolean(show),
        })),
      highlightedElement: null,
      setHighlightedElement: (id) => set({ highlightedElement: id }),

      // ── Table Column Preferences (Adaptive for Laptop 1366 & Desktop 1920) ──
      tableColumns: getInitialTableColumns(),
      setTableColumns: (table, columns) =>
        set((state) => ({
          tableColumns: {
            ...state.tableColumns,
            [table]: columns,
          },
        })),

      // ── Onboarding & Guided Flight Checklist ────────────────────────────────
      hasCompletedOnboarding: false,
      completeOnboarding: () => set({ hasCompletedOnboarding: true, activePage: "Dashboard" }),
      showFlightChecklist: false,
      setShowFlightChecklist: (show) => set({ showFlightChecklist: Boolean(show) }),
      showProductTour: false,
      setShowProductTour: (show) => set({ showProductTour: Boolean(show) }),
      showWelcomeModal: false,
      setShowWelcomeModal: (show) => set({ showWelcomeModal: Boolean(show) }),

      // ── AI Security Firewall & Config ──────────────────────────────────────────────────
      aiSecurityStrikes: 0,
      isAiBlocked: false,
      openRouterKey: "",
      googleAiKey: "",
      enabledCloudModels: ["minimax/minimax-m3:free", "thinkingmachines/inkling:free"],
      setOpenRouterKey: async (key) => {
        set({ openRouterKey: key || "" });
        try {
          const { invoke } = await import("@tauri-apps/api/core");
          await invoke("vault_store_secret", { key: "openrouter_api_key", value: key || "" });
        } catch (e) {
          // Web fallback
        }
      },
      setGoogleAiKey: async (key) => {
        set({ googleAiKey: key || "" });
        try {
          const { invoke } = await import("@tauri-apps/api/core");
          await invoke("vault_store_secret", { key: "google_ai_key", value: key || "" });
        } catch (e) {
          // Web fallback
        }
      },
      loadSecretsFromVault: async () => {
        try {
          const { invoke } = await import("@tauri-apps/api/core");
          const orKey = await invoke("vault_get_secret", { key: "openrouter_api_key" });
          const gKey = await invoke("vault_get_secret", { key: "google_ai_key" });

          // Auto-migration & scrub from legacy localStorage:
          let finalOr = orKey;
          let finalG = gKey;
          try {
            const raw = localStorage.getItem("pelsure-storage") || localStorage.getItem("pelsure-storage");
            if (raw) {
              const parsed = JSON.parse(raw);
              if (parsed?.state?.openRouterKey && !orKey) {
                finalOr = parsed.state.openRouterKey;
                await invoke("vault_store_secret", { key: "openrouter_api_key", value: finalOr });
              }
              if (parsed?.state?.googleAiKey && !gKey) {
                finalG = parsed.state.googleAiKey;
                await invoke("vault_store_secret", { key: "google_ai_key", value: finalG });
              }
              if (parsed?.state?.openRouterKey || parsed?.state?.googleAiKey) {
                delete parsed.state.openRouterKey;
                delete parsed.state.googleAiKey;
                localStorage.setItem("pelsure-storage", JSON.stringify(parsed));
                localStorage.removeItem("pelsure-storage");
              }
            }
          } catch {}

          // Hydrate AI Security Firewall Strikes across all 3 vaults (Rust OS DPAPI Vault + SQLite + localStorage)
          try {
            let maxStrikes = 0;
            const revokedSet = new Set();

            // 1. LocalStorage vault
            try {
              const rawLs = localStorage.getItem("pelsure_ai_sec_vault_v1");
              if (rawLs) {
                const parsedLs = JSON.parse(rawLs);
                if (typeof parsedLs?.strikes === "number") maxStrikes = Math.max(maxStrikes, parsedLs.strikes);
                if (Array.isArray(parsedLs?.revokedKeys)) parsedLs.revokedKeys.forEach((k) => revokedSet.add(String(k).toUpperCase()));
              }
            } catch {}

            // 2. Rust OS Hardware Credential Vault (survives uninstall & reinstall)
            try {
              const rawVault = await invoke("vault_get_secret", { key: "ai_security_vault_v1" });
              if (rawVault) {
                const parsedV = JSON.parse(rawVault);
                if (typeof parsedV?.strikes === "number") maxStrikes = Math.max(maxStrikes, parsedV.strikes);
                if (Array.isArray(parsedV?.revokedKeys)) parsedV.revokedKeys.forEach((k) => revokedSet.add(String(k).toUpperCase()));
              }
            } catch {}

            // 3. Physical SQLite settings table (survives uninstall & reinstall)
            try {
              const { dbGetSetting } = await import("../db/queries.ts");
              const rawDb = await dbGetSetting("ai_security_vault_v1");
              if (rawDb) {
                const parsedDb = typeof rawDb === "string" ? JSON.parse(rawDb) : rawDb;
                if (typeof parsedDb?.strikes === "number") maxStrikes = Math.max(maxStrikes, parsedDb.strikes);
                if (Array.isArray(parsedDb?.revokedKeys)) parsedDb.revokedKeys.forEach((k) => revokedSet.add(String(k).toUpperCase()));
              }
            } catch {}

            const currentMemStrikes = Number(useAppStore.getState().aiSecurityStrikes || 0);
            // If legacy session had 3 strikes from old 3-strike limit, don't lock until 5 strikes
            const resolvedStrikes = Math.max(maxStrikes, currentMemStrikes >= 5 ? currentMemStrikes : maxStrikes);
            const isBlockedNow = resolvedStrikes >= 5;

            set({
              aiSecurityStrikes: resolvedStrikes,
              isAiBlocked: isBlockedNow,
              revokedAiLicenseKeys: Array.from(revokedSet),
            });
          } catch (secErr) {
            console.warn("[useAppStore] Security vault hydration warning:", secErr);
          }

          set({
            openRouterKey: finalOr || "",
            googleAiKey: finalG || "",
          });
        } catch (e) {
          console.warn("[useAppStore] loadSecretsFromVault fallback:", e);
        }
      },
      setEnabledCloudModels: (models) => set({ enabledCloudModels: models }),
      revokedAiLicenseKeys: [],
      incrementAiStrike: () => {
        const state = useAppStore.getState();
        const newStrikes = (Number(state.aiSecurityStrikes) || 0) + 1;
        const nowBlocked = newStrikes >= 5;
        const revokedSet = new Set(Array.isArray(state.revokedAiLicenseKeys) ? state.revokedAiLicenseKeys : []);

        if (nowBlocked) {
          // Permanently revoke the currently active license key
          revokedSet.add("XTHINK-10000");
          try {
            const rawCfg = localStorage.getItem("pelsure_ai_addon_config_v1");
            if (rawCfg) {
              const parsedCfg = JSON.parse(rawCfg);
              if (parsedCfg?.licenseKey) {
                revokedSet.add(String(parsedCfg.licenseKey).trim().toUpperCase());
              }
            }
          } catch {}
        }

        const revokedArr = Array.from(revokedSet);
        const vaultPayload = JSON.stringify({
          strikes: newStrikes,
          isBlocked: nowBlocked,
          revokedKeys: revokedArr,
          updatedAt: new Date().toISOString(),
        });

        set({
          aiSecurityStrikes: newStrikes,
          isAiBlocked: nowBlocked,
          revokedAiLicenseKeys: revokedArr,
        });

        // Persist to all 3 vaults so restart or uninstall/reinstall cannot bypass
        try {
          localStorage.setItem("pelsure_ai_sec_vault_v1", vaultPayload);
        } catch {}
        import("@tauri-apps/api/core")
          .then(({ invoke }) => invoke("vault_store_secret", { key: "ai_security_vault_v1", value: vaultPayload }))
          .catch(() => {});
        import("../db/queries.ts")
          .then(({ dbSetSetting }) => dbSetSetting("ai_security_vault_v1", vaultPayload))
          .catch(() => {});
      },
      unlockAiWithNewLicenseKey: async (rawNewKey) => {
        const cleanKey = String(rawNewKey || "").trim().toUpperCase();
        if (!cleanKey || cleanKey.length < 8) {
          throw new Error("Please enter a valid newly purchased PelSure AI Plugin License Key.");
        }

        const state = useAppStore.getState();
        const revokedSet = new Set(
          (Array.isArray(state.revokedAiLicenseKeys) ? state.revokedAiLicenseKeys : []).map((k) =>
            String(k).trim().toUpperCase()
          )
        );
        revokedSet.add("XTHINK-10000");

        if (revokedSet.has(cleanKey)) {
          throw new Error(
            "This license key was permanently revoked due to 5 security violations. You must enter a brand-new Plugin License Key."
          );
        }

        const { verifyAndActivateProLicenseKey, getAiAddonConfig, computeIntegritySeal } = await import(
          "../plugins/aiPluginBridge.js"
        );
        const currentCfg = getAiAddonConfig();
        const targetEdition = currentCfg?.packageEdition && currentCfg.packageEdition !== "4gb_lite" ? currentCfg.packageEdition : "8gb_hybrid";

        // Cryptographically or API-validate the new license key
        const verification = await verifyAndActivateProLicenseKey(cleanKey, targetEdition);
        if (!verification?.valid) {
          throw new Error("Invalid Plugin License Key. Please check your key and try again.");
        }

        // Save new license key into AI Addon Config with updated Integrity Seal
        const nextCfg = {
          ...currentCfg,
          installed: true,
          packageEdition: targetEdition,
          licenseKey: verification.licenseKey || cleanKey,
          boundEnclaveId: verification.instanceId,
          installedAt: new Date().toISOString(),
        };
        nextCfg.integritySeal = computeIntegritySeal(nextCfg);
        try {
          localStorage.setItem("pelsure_ai_addon_config_v1", JSON.stringify(nextCfg));
        } catch {}

        // Reset strikes to 0 across all 3 vaults while permanently keeping old revoked keys blacklisted
        const revokedArr = Array.from(revokedSet);
        const unlockedPayload = JSON.stringify({
          strikes: 0,
          isBlocked: false,
          revokedKeys: revokedArr,
          unlockedWithKeyAt: new Date().toISOString(),
        });

        try {
          localStorage.setItem("pelsure_ai_sec_vault_v1", unlockedPayload);
        } catch {}
        try {
          const { invoke } = await import("@tauri-apps/api/core");
          await invoke("vault_store_secret", { key: "ai_security_vault_v1", value: unlockedPayload });
        } catch {}
        try {
          const { dbSetSetting } = await import("../db/queries.ts");
          await dbSetSetting("ai_security_vault_v1", unlockedPayload);
        } catch {}

        set({
          aiSecurityStrikes: 0,
          isAiBlocked: false,
          revokedAiLicenseKeys: revokedArr,
        });

        return { success: true, licenseKey: verification.licenseKey || cleanKey };
      },

      // ── Inbox Queue ──────────────────────────────────────────────────────────
      inboxQueue: [],
      isProcessingInbox: false,
      enqueueInboxDocument: (filePath) => set((s) => {
        if (s.inboxQueue.includes(filePath)) return s;
        return { inboxQueue: [...s.inboxQueue, filePath] };
      }),
      dequeueInboxDocument: () => {
        let doc = null;
        set((s) => {
          if (s.inboxQueue.length === 0) return s;
          doc = s.inboxQueue[0];
          return { inboxQueue: s.inboxQueue.slice(1) };
        });
        return doc;
      },
      removeFromInboxQueue: (target) => set((s) => {
        if (!target) return s;
        const normTarget = String(target).toLowerCase();
        return {
          inboxQueue: s.inboxQueue.filter((p) => {
            const normP = String(p).toLowerCase();
            return normP !== normTarget && !normTarget.includes(normP) && !normP.includes(normTarget) && `queue-${normP}` !== normTarget;
          })
        };
      }),
      clearInboxQueue: () => set({ inboxQueue: [] }),
      setIsProcessingInbox: (processing) => set({ isProcessingInbox: processing }),

      // ── Clients (in-memory store) ────────────────────────────────────────
      clients: [],
      clientKPIs: null,
      pagedClients: { items: [], totalCount: 0, page: 1, pageSize: 50, totalPages: 1 },
      loadClientsPaged: async (opts) => {
        return dbActions.loadClientsPaged ? dbActions.loadClientsPaged(opts) : null;
      },

      pagedPolicies: { items: [], totalCount: 0, page: 1, pageSize: 50, totalPages: 1 },
      loadPoliciesPaged: async (opts) => {
        return dbActions.loadPoliciesPaged ? dbActions.loadPoliciesPaged(opts) : null;
      },

      pagedRenewals: { items: [], totalCount: 0, page: 1, pageSize: 50, totalPages: 1 },
      loadRenewalsPaged: async (opts) => {
        return dbActions.loadRenewalsPaged ? dbActions.loadRenewalsPaged(opts) : null;
      },

      pagedCommissions: { items: [], totalCount: 0, page: 1, pageSize: 50, totalPages: 1 },
      loadCommissionsPaged: async (opts) => {
        return dbActions.loadCommissionsPaged ? dbActions.loadCommissionsPaged(opts) : null;
      },

      hasMoreClients: true,
      loadMoreClients: async () => {
        const state = get();
        if (!state.hasMoreClients) return;
        const limit = 50;
        const offset = state.clients.length;
        const more = await dbActions.dbGetClients(undefined, { limit, offset });
        set({ clients: [...state.clients, ...more], hasMoreClients: more.length === limit });
      },

      loadClients: async (force = false) => {
        return loadClientsDbAction(undefined, force);
      },

      refreshClientKPIs: async () => {
        try {
          const kpis = await dbActions.dbGetClientKPIs();
          set({ clientKPIs: kpis });
        } catch (err) {
          console.error("Failed to refresh Client KPIs", err);
        }
      },

      addClient: async (client) => {
        const result = await addClientDbAction(client);
        get().refreshClientKPIs();
        return result;
      },

      updateClient: async (idOrPayload, maybeData) => {
        const res = await updateClientDbAction(idOrPayload, maybeData);
        void get().refreshClientKPIs?.();
        return res;
      },

      deleteClient: async (id) => {
        const res = await deleteClientDbAction(id);
        await Promise.allSettled([get().refreshClientKPIs?.(), get().refreshPolicyKPIs?.()]);
        return res;
      },

      archiveClient: async (id, reason) => {
        const res = await dbActions.archiveClient(id, reason);
        await get().refreshClientKPIs?.();
        return res;
      },
      archiveClients: async (ids, reason) => {
        const res = await dbActions.archiveClients(ids, reason);
        await get().refreshClientKPIs?.();
        return res;
      },

      reactivateClient: async (id) => {
        const res = await dbActions.reactivateClient(id);
        await get().refreshClientKPIs?.();
        return res;
      },

      forcePurgeClient: async (id) => {
        const res = await dbActions.forcePurgeClient(id);
        await Promise.allSettled([get().refreshClientKPIs?.(), get().refreshPolicyKPIs?.()]);
        return res;
      },
      forcePurgeClients: async (ids) => {
        const res = await dbActions.forcePurgeClients(ids);
        await Promise.allSettled([get().refreshClientKPIs?.(), get().refreshPolicyKPIs?.()]);
        return res;
      },

      inspectClientDependencies: async (id) => dbActions.inspectClientDependencies(id),
      inspectClientsBulk: async (ids) => dbActions.inspectClientsBulk(ids),

      getClientActivity: async (id) => dbActions.getClientActivity(id),
      getAuditLogs: async (opts) => dbActions.getAuditLogs(opts),

      generateAndSaveClientNumber: async (id) => dbActions.generateAndSaveClientNumber(id),

      getClientById: async (id) => {
        if (!id) return null;
        const state = get();
        const strId = String(id).trim().toLowerCase();
        const inMem = (state.clients || []).find(
          (c) =>
            String(c.id || "").toLowerCase() === strId ||
            String(c.clientNumber || "").toLowerCase() === strId ||
            String(c.sourceRecordId || "").toLowerCase() === strId
        );
        if (inMem) return inMem;

        try {
          const fetchDb = dbActions.getClientById || dbActions.dbGetClientById;
          if (typeof fetchDb === "function") {
            const dbClient = await fetchDb(id);
            if (dbClient) {
              set((s) => ({
                clients: s.clients.some((c) => c.id === dbClient.id)
                  ? s.clients.map((c) => (c.id === dbClient.id ? dbClient : c))
                  : [dbClient, ...s.clients],
              }));
              return dbClient;
            }
          }
        } catch (err) {
          console.warn("[useAppStore] getClientById fallback query failed", err);
        }
        return null;
      },

      // ── Policies (in-memory store) ───────────────────────────────────────
      policies: [],
      policyKPIs: null,
      hasMorePolicies: true,
      loadMorePolicies: async () => {
        const state = get();
        if (!state.hasMorePolicies) return;
        const limit = 50;
        const offset = state.policies.length;
        const more = await dbActions.dbGetPolicies(undefined, { limit, offset });
        set({ policies: [...state.policies, ...more], hasMorePolicies: more.length === limit });
      },

      loadPolicies: async (force = false) => {
        return dbActions.loadPolicies(undefined, force);
      },

      refreshPolicyKPIs: async () => {
        return dbActions.refreshPolicyKPIs();
      },

      refreshAllKPIs: async () => {
        return dbActions.refreshAllKPIs();
      },

      addPolicy: async (policy) => {
        const res = await dbActions.addPolicy(policy);
        get().refreshAllKPIs();
        return res;
      },

      updatePolicy: async (idOrPayload, maybeData) => {
        let res;
        if (idOrPayload && typeof idOrPayload === "object") {
          const payload = idOrPayload;
          const { id, ...data } = payload;
          if (!id) throw new Error("updatePolicy requires a policy id");
          res = await dbActions.updatePolicy(id, data);
        } else {
          if (!idOrPayload) throw new Error("updatePolicy requires a policy id");
          res = await dbActions.updatePolicy(idOrPayload, maybeData || {});
        }
        get().refreshAllKPIs();
        return res;
      },

      deletePolicy: async (id) => {
        const res = await dbActions.deletePolicy(id);
        get().refreshAllKPIs();
        return res;
      },

      cancelPolicy: async (id, options) => {
        const res = await dbActions.cancelPolicy(id, options);
        get().refreshAllKPIs();
        return res;
      },

      inspectPolicyDependencies: async (id) => dbActions.inspectPolicyDependencies(id),

      getPoliciesByClient: (clientId) => {
        const state = get();
        return state.policies.filter((p) => p.clientId === clientId);
      },

      getExpiringPolicies: (days = 30) => {
        const state = get();
        const today = new Date().toISOString().split("T")[0];
        const futureDate = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().split("T")[0];
        return state.policies.filter((p) => 
          p.expiryDate && p.expiryDate >= today && p.expiryDate <= futureDate
        );
      },

      // ── Endorsements (Mid-Term Alterations) ──────────────────────────
      endorsements: [],
      addEndorsement: async (endorsementData) => {
        const saved = await dbActions.dbInsertEndorsement(endorsementData);
        await dbActions.loadPolicies();
        await dbActions.loadTransactions();
        get().refreshAllKPIs();
        set((s) => ({
          endorsements: [saved, ...(s.endorsements || [])],
        }));
        return saved;
      },
      getEndorsementsByPolicyId: async (policyId) => {
        return dbActions.dbGetEndorsementsByPolicyId(policyId);
      },

      // ── Installments (Premium Financing) ─────────────────────────────
      installments: [],
      generatePolicyInstallments: async (params) => {
        const list = await dbActions.dbGenerateInstallments(params);
        return list;
      },
      getPolicyInstallments: async (policyId) => {
        return dbActions.dbGetInstallmentsByPolicyId(policyId);
      },
      updateInstallmentStatus: async (installmentId, status, transactionId, paymentDetails) => {
        const res = await dbActions.dbUpdateInstallmentStatus(installmentId, status, transactionId, paymentDetails);
        return res;
      },
      getUpcomingInstallments: async (daysAhead = 30) => {
        return dbActions.dbGetUpcomingInstallments(daysAhead);
      },
      getAllInstallments: async () => {
        return dbActions.dbGetAllInstallments ? dbActions.dbGetAllInstallments() : [];
      },

      // ── General Ledger & Trust Accounting ────────────────────────────
      getGlAccounts: async () => {
        return dbActions.dbGetGlAccounts();
      },
      getJournalEntries: async (limit = 100) => {
        return dbActions.dbGetJournalEntries(limit);
      },
      getTrialBalance: async () => {
        return dbActions.dbGetTrialBalance();
      },
      exportGeneralLedgerCsv: async () => {
        return dbActions.dbExportGeneralLedgerCsv();
      },

      // ── Transactions (for policy audit trail) ────────────────────────────
      transactions: [],
      hasMoreTransactions: true,
      loadTransactions: async (force = false) => {
        return dbActions.loadTransactions(undefined, force);
      },
      loadMoreTransactions: async () => {
        const state = get();
        if (!state.hasMoreTransactions) return;
        const limit = 50;
        const offset = state.transactions.length;
        const more = await dbActions.dbGetTransactions(undefined, { limit, offset });
        set({ transactions: [...state.transactions, ...more], hasMoreTransactions: more.length === limit });
      },

      addTransaction: async (tx) => {
        const { dbInsertTransaction } = await import("../db/queries");
        const saved = await dbInsertTransaction(tx);
        set((s) => ({
          transactions: [saved || tx, ...(s.transactions || [])],
        }));
        return saved || tx;
      },

      quickUpdatePolicyDates: async (id, payload) => {
        const s = get();
        const existing = (s.policies || []).find((p) => p.id === id);
        if (!existing) return;

        const merged = {
          ...existing,
          ...(payload || {}),
          policyType: payload.policyType ?? existing.policyType,
          effectiveDate: payload.effectiveDate ?? existing.effectiveDate,
          expiryDate: payload.expiryDate ?? existing.expiryDate,
          carrierPolicyNo: payload.carrierPolicyNo ?? existing.carrierPolicyNo ?? existing.policyNumber,
          insurer: payload.insurer ?? payload.carrier ?? existing.insurer,
          carrier: payload.insurer ?? payload.carrier ?? existing.carrier,
          updatedAt: new Date().toISOString(),
        };

        set((state) => ({
          policies: (state.policies || []).map((p) => (p.id === id ? merged : p)),
        }));

        try {
          const { dbUpdatePolicy, dbInsertAuditLog } = await import("../db/queries");
          await dbUpdatePolicy(id, { ...merged, _skipTransaction: true, _administrative: true });
          void dbInsertAuditLog({
            actionType: "POLICY_UPDATED",
            entityType: "POLICY",
            entityId: id,
            metadata: {
              clientId: merged.clientId,
              policyNumber: merged.policyNumber || merged.carrierPolicyNo,
              carrier: merged.carrier || merged.insurer,
              effectiveDate: merged.effectiveDate,
              expiryDate: merged.expiryDate,
              note: "Quick-edit policy dates/terms updated",
            },
          });
        } catch (err) {
          console.error("[useAppStore] Failed to persist quickUpdatePolicyDates to SQLite:", err);
        }
        get().refreshAllKPIs?.();
        return merged;
      },

      updateTransaction: async (payload) => {
        if (!payload || !payload.id) return;
        set((s) => ({
          transactions: (s.transactions || []).map((t) =>
            t.id === payload.id ? { ...t, ...payload } : t
          ),
        }));
        try {
          const { dbUpdateTransaction } = await import("../db/queries");
          await dbUpdateTransaction(payload.id, payload);
        } catch (err) {
          console.error("[useAppStore] Failed to update transaction in SQLite:", err);
        }
      },

      deleteTransaction: async (id) => {
        set((s) => ({
          transactions: (s.transactions || []).filter((t) => t.id !== id),
        }));
        try {
          const { dbDeleteTransaction } = await import("../db/queries");
          await dbDeleteTransaction(id);
        } catch (err) {
          console.error("[useAppStore] Failed to delete transaction in SQLite:", err);
        }
      },

      // ── Client Drafts ───────────────────────────────────────────────────
      clientDraft: null,
      setClientDraft: (draft) => set({ clientDraft: draft }),
      clearClientDraft: () => set({ clientDraft: null }),

      // ── Quotes (in-memory store) ─────────────────────────────────────────
      quotes: [],
      hasMoreQuotes: true,
      loadMoreQuotes: async () => {
        const state = get();
        if (!state.hasMoreQuotes) return;
        const limit = 50;
        const offset = state.quotes.length;
        try {
          const fetchQuotes = dbActions.dbGetQuoteDrafts || dbActions.dbGetQuotes;
          if (typeof fetchQuotes === "function") {
            const more = await fetchQuotes(undefined, { limit, offset });
            set({
              quotes: [...state.quotes, ...(more || [])],
              hasMoreQuotes: Array.isArray(more) && more.length === limit,
            });
          }
        } catch (err) {
          console.error("[useAppStore] loadMoreQuotes failed:", err);
        }
      },

      loadQuotes: async () => {
        const state = get();
        return state.quotes;
      },

      addQuote: (quote) => set((s) => ({
        quotes: [...s.quotes, { ...quote, id: quote.id || Date.now().toString() }],
      })),

      clearQuotes: () => set({ quotes: [] }),

      getQuotesByPolicy: (policyId) => {
        const state = get();
        return state.quotes.filter((q) => q.policyId === policyId);
      },

      // ── Claims ───────────────────────────────────────────────────────────
      claims: [],
      claimKPIs: null,
      pagedClaims: { items: [], totalCount: 0, page: 1, pageSize: 50, totalPages: 1 },
      loadClaimsPaged: async (opts) => {
        return dbActions.loadClaimsPaged ? dbActions.loadClaimsPaged(opts) : null;
      },
      hasMoreClaims: true,
      loadClaims: async (force = false) => {
        return dbActions.loadClaims(undefined, force);
      },
      refreshClaimKPIs: async () => {
        return dbActions.refreshClaimKPIs();
      },
      loadMoreClaims: async () => {
        const state = get();
        if (!state.hasMoreClaims) return;
        const limit = 50;
        const offset = state.claims.length;
        const more = await dbActions.dbGetClaims(undefined, { limit, offset });
        set({ claims: [...state.claims, ...more], hasMoreClaims: more.length === limit });
      },

      addClaim: async (data) => {
        const res = await dbActions.addClaim(data);
        get().refreshAllKPIs();
        return res;
      },

      updateClaim: async (idOrPayload, maybePayload) => {
        const id = typeof idOrPayload === "object" && idOrPayload !== null ? idOrPayload.id : idOrPayload;
        const payload = typeof idOrPayload === "object" && idOrPayload !== null ? idOrPayload : (maybePayload || {});
        const res = await dbActions.updateClaim(id, payload);
        get().refreshAllKPIs();
        return res;
      },

      deleteClaim: async (id) => {
        const res = await dbActions.deleteClaim(id);
        get().refreshAllKPIs();
        return res;
      },

      // ── Commissions ──────────────────────────────────────────────────────
      commissions: [],
      commissionKPIs: null,
      hasMoreCommissions: true,
      loadCommissions: async (force = false) => {
        return dbActions.loadCommissions(undefined, force);
      },
      refreshCommissionKPIs: async () => {
        return dbActions.refreshCommissionKPIs();
      },
      loadMoreCommissions: async () => {
        const state = get();
        if (!state.hasMoreCommissions) return;
        const limit = 50;
        const offset = state.commissions.length;
        const more = await dbActions.dbGetCommissions(undefined, { limit, offset });
        set({ commissions: [...state.commissions, ...more], hasMoreCommissions: more.length === limit });
      },

      // Commission rules (hydrated from settings on app init)
      commissionRules: null,

      setCommissionRules: (rules) => {
        set({ commissionRules: rules });
      },

      addCommission: async (data) => {
        const res = await dbActions.addCommission(data);
        get().refreshAllKPIs();
        return res;
      },

      updateCommission: async (payload, maybeData) => {
        const id = typeof payload === "string" ? payload : payload?.id;
        const data = typeof payload === "string" ? { ...maybeData, id } : payload;
        const res = await dbActions.updateCommission(id, data);
        get().refreshAllKPIs();
        get().refreshCommissionKPIs?.();
        return res;
      },

      deleteCommission: async (id) => {
        const res = await dbActions.deleteCommission(id);
        get().refreshAllKPIs();
        return res;
      },

      // ── Follow-ups ───────────────────────────────────────────────────────
      followups: [],
      followupKPIs: null,
      pagedFollowups: { items: [], totalCount: 0, page: 1, pageSize: 50, totalPages: 1 },
      loadFollowupsPaged: async (opts) => {
        return dbActions.loadFollowupsPaged ? dbActions.loadFollowupsPaged(opts) : null;
      },
      hasMoreFollowups: true,
      loadFollowups: async () => {
        return dbActions.loadFollowups();
      },
      refreshFollowupKPIs: async () => {
        return dbActions.refreshFollowupKPIs();
      },
      loadMoreFollowups: async () => {
        const state = get();
        if (!state.hasMoreFollowups) return;
        const limit = 50;
        const offset = state.followups.length;
        const more = await dbActions.dbGetFollowups(undefined, { limit, offset });
        set({ followups: [...state.followups, ...more], hasMoreFollowups: more.length === limit });
      },

      addFollowup: async (data) => {
        const res = await dbActions.addFollowup(data);
        get().refreshAllKPIs();
        return res;
      },

      updateFollowup: async (payload) => {
        const res = await dbActions.updateFollowup(payload);
        get().refreshAllKPIs();
        return res;
      },

      deleteFollowup: async (id) => {
        const res = await dbActions.deleteFollowup(id);
        get().refreshAllKPIs();
        return res;
      },

      

      // ── Dashboard Stats ──────────────────────────────────────────────────
      getDashboardStats: () => {
        const { clients, policies, claims, commissions, followups } = get();
        const today  = new Date().toISOString().split("T")[0];
        const next30 = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split("T")[0];
        const next60 = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString().split("T")[0];
        return {
          totalClients:       clients.length,
          activePolicies:     policies.filter((p) => p.status === "Active").length,
          renewalsThisMonth:  policies.filter((p) => p.expiryDate >= today && p.expiryDate <= next30).length,
          renewalsNextMonth:  policies.filter((p) => p.expiryDate > next30 && p.expiryDate <= next60).length,
          overdueRenewals:    policies.filter((p) => p.expiryDate < today && p.status === "Active").length,
          pendingClaims:      claims.filter((c) => c.status === "Pending").length,
          pendingCommission:  commissions
            .filter((c) => c.status === "Pending")
            .reduce((sum, c) => sum + (parseFloat(c.amount) || 0), 0),
          receivedCommission: commissions
            .filter((c) => c.status === "Received")
            .reduce((sum, c) => sum + (parseFloat(c.amount) || 0), 0),
          followupsToday:    followups.filter((f) => f.dueDate === today && f.status === "Pending").length,
          followupsOverdue: followups.filter((f) => f.dueDate <   today && f.status === "Pending").length,
        };
      },

      // ── Editing State ────────────────────────────────────────────────────
      editingClient: null,
      setEditingClient: (client) => set({ editingClient: client }),

      editingPolicy: null,
      setEditingPolicy: (policy) => set({ editingPolicy: policy }),

      // ── Activity Focus (Client → Activity tab) ───────────────────────────
      activityFocus: null,
      setActivityFocus: (focus) => set({ activityFocus: focus }),
      clearActivityFocus: () => set({ activityFocus: null }),

      // ── Navigation ───────────────────────────────────────────────────────
      activePage: "Dashboard",
      setActivePage: (page) => set({ activePage: page }),

      activeClientId: null,
      setActiveClientId: (id) => set({ activeClientId: id }),

      sidebarCollapsed: false,
      setSidebarCollapsed: (val) => set({ sidebarCollapsed: val }),

      // ── 5-Step Action & Navigation History (Escape: Back / F1: Forward) ────
      navHistoryBack: [],
      navHistoryForward: [],
      pushNavHistory: (snapshot) => {
        if (!snapshot || !snapshot.page) return;
        set((state) => {
          const current = state.navHistoryBack || [];
          const last = current[current.length - 1];
          if (
            last &&
            last.page === snapshot.page &&
            last.clientId === snapshot.clientId &&
            last.clientTab === snapshot.clientTab
          ) {
            return state;
          }
          // Strictly capped to 5 steps max for instant zero-lag response
          const nextBack = [...current, snapshot].slice(-5);
          return {
            navHistoryBack: nextBack,
            navHistoryForward: [],
          };
        });
      },
      popNavHistoryBack: () => {
        const state = get();
        const current = state.navHistoryBack || [];
        if (current.length === 0) return null;
        const target = current[current.length - 1];
        set({ navHistoryBack: current.slice(0, -1) });
        return target;
      },
      pushNavHistoryForward: (snapshot) => {
        if (!snapshot || !snapshot.page) return;
        set((state) => {
          const current = state.navHistoryForward || [];
          const nextForward = [...current, snapshot].slice(-5);
          return { navHistoryForward: nextForward };
        });
      },
      popNavHistoryForward: () => {
        const state = get();
        const current = state.navHistoryForward || [];
        if (current.length === 0) return null;
        const target = current[current.length - 1];
        set({ navHistoryForward: current.slice(0, -1) });
        return target;
      },
      clearNavHistory: () => set({ navHistoryBack: [], navHistoryForward: [] }),

      // ── Policy Draft (active wizard context) ─────────────────────────────
      policyDraft: null,
      setPolicyDraft:   (draft) => set((state) => ({
        policyDraft: typeof draft === "function" ? draft(state.policyDraft) : draft,
      })),
      clearPolicyDraft: ()      => set({ policyDraft: null }),

      // Tracks the ephemeral internal UI step for AI context (e.g. current stepper index)
      wizardContext: null,
      setWizardContext: (ctx) => set({ wizardContext: ctx }),

      // ── Quote Drafts (saved progress per client) ──────────────────────────
      // Survives navigation, tab switches, and full app restarts.
      quoteDrafts: [],
      quoteKPIs: null,
      pagedQuotes: { items: [], totalCount: 0, page: 1, pageSize: 50, totalPages: 1 },
      loadQuoteDraftsPaged: async (opts) => {
        return dbActions.loadQuoteDraftsPaged ? dbActions.loadQuoteDraftsPaged(opts) : null;
      },
      hasMoreQuoteDrafts: true,
      loadQuoteDrafts: async () => {
        return dbActions.loadQuoteDrafts();
      },
      refreshQuoteKPIs: async () => {
        return dbActions.refreshQuoteKPIs();
      },
      loadMoreQuoteDrafts: async () => {
        const state = get();
        if (!state.hasMoreQuoteDrafts) return;
        const limit = 50;
        const offset = state.quoteDrafts.length;
        const more = await dbActions.dbGetQuoteDrafts(undefined, { limit, offset });
        set({ quoteDrafts: [...state.quoteDrafts, ...more], hasMoreQuoteDrafts: more.length === limit });
      },
      setQuoteDrafts: (drafts) => set({ quoteDrafts: drafts }),
      upsertQuoteDraft: (draft) => set((state) => {
        const others = state.quoteDrafts.filter((d) => d.id !== draft.id);
        return { quoteDrafts: [...others, draft] };
      }),
      addQuoteDraft: (draft) => set((s) => ({
        quoteDrafts: [
          draft,
          ...(Array.isArray(s.quoteDrafts) ? s.quoteDrafts.filter((item) => item?.id !== draft?.id) : []),
        ],
      })),
      saveQuoteDraft: async (draft) => {
        const res = await dbActions.saveQuoteDraft(draft);
        get().refreshAllKPIs();
        return res;
      },
      deleteQuoteDraft: async (id) => {
        const res = await dbActions.deleteQuoteDraft(id);
        get().refreshAllKPIs();
        return res;
      },

      // ── UI Page State (for AI Awareness) ────────────────────────────────
      pageState: {},
      setPageState: (page, stateObj) => set((s) => ({
        pageState: {
          ...s.pageState,
          [page]: { ...(s.pageState[page] || {}), ...stateObj }
        }
      })),

      // ── Document Intelligence Review ──────────────────────────────────────
      activeDocumentReviewId: null,
      reviewDraftsByDocumentId: {},
      reviewDraftOverridesByDocumentId: {},

      setActiveDocumentReview: (docId) => set({ activeDocumentReviewId: docId }),

      setDocumentReviewDraft: (docId, draft) => set((s) => ({
        reviewDraftsByDocumentId: {
          ...s.reviewDraftsByDocumentId,
          [docId]: draft
        }
      })),

      updateDocumentReviewField: (docId, fieldKey, value) => set((s) => ({
        reviewDraftOverridesByDocumentId: {
          ...s.reviewDraftOverridesByDocumentId,
          [docId]: {
            ...(s.reviewDraftOverridesByDocumentId[docId] || {}),
            [fieldKey]: value
          }
        }
      })),

      clearDocumentReviewDraft: (docId) => set((s) => {
        const newDrafts = { ...s.reviewDraftsByDocumentId };
        const newOverrides = { ...s.reviewDraftOverridesByDocumentId };
        delete newDrafts[docId];
        delete newOverrides[docId];
        return {
          reviewDraftsByDocumentId: newDrafts,
          reviewDraftOverridesByDocumentId: newOverrides,
          activeDocumentReviewId: s.activeDocumentReviewId === docId ? null : s.activeDocumentReviewId
        };
      }),

      // ── Leads (Inbound Pipeline & Quote Intake) ─────────────────────────
      leads: [],
      pagedLeads: { items: [], totalCount: 0, page: 1, pageSize: 50, totalPages: 1 },
      loadLeadsPaged: async (opts) => {
        return dbActions.loadLeadsPaged ? dbActions.loadLeadsPaged(opts) : null;
      },
      loadLeads: async () => {
        return dbActions.loadLeads();
      },
      addLead: async (lead) => {
        const res = await dbActions.addLead(lead);
        get().refreshAllKPIs?.();
        return res;
      },
      updateLead: async (id, updates) => {
        const res = await dbActions.updateLead(id, updates);
        get().refreshAllKPIs?.();
        return res;
      },
      deleteLead: async (id) => {
        const res = await dbActions.deleteLead(id);
        get().refreshAllKPIs?.();
        return res;
      },

      // ── Notifications ─────────────────────────────────────────────────────
      notification: null,
      showNotification: (msg, type = "success") => {
        set({ notification: { msg, type } });
        setTimeout(() => set({ notification: null }), 3000);
      },

    }),

    {
      name:    "pelsure-store",
      version: 9,

      migrate: (persistedState, version) => {
        if (!version || version < 9) {
          const isWide = typeof window !== "undefined" && window.innerWidth >= 1700;
          try {
            // Clear legacy raw keys so fresh defaults take effect cleanly
            localStorage.removeItem("pelsure_policies_visible_cols");
            localStorage.removeItem("pelsure_quotes_visible_cols");
            localStorage.removeItem("pelsure_claims_visible_cols");
            localStorage.removeItem("pelsure_commissions_visible_cols");
            localStorage.removeItem("pelsure_leads_visible_cols");
          } catch {}
          return {
            ...(persistedState || {}),
            tableColumns: getInitialTableColumns(isWide),
          };
        }
        return persistedState || {};
      },

      merge: (persistedState, currentState) => {
        const initialPage = "Dashboard";

        const isWide = typeof window !== "undefined" && window.innerWidth >= 1600;
        const initialDefaults = getInitialTableColumns(isWide);

        const mergedColumns = {
          ...initialDefaults,
          ...(persistedState?.tableColumns || {}),
        };

        // Purge bloated legacy clients columns if on small screen / laptop
        if (!isWide && Array.isArray(mergedColumns.clients)) {
          const hasBloat = mergedColumns.clients.includes("email") && mergedColumns.clients.includes("insurer");
          if (hasBloat) {
            mergedColumns.clients = ["clientNumber", "phone", "clientType", "status"];
          }
        }

        // Purge bloated legacy leads columns so there is no horizontal scrollbar on install
        if (Array.isArray(mergedColumns.leads)) {
          const hasBloat = (mergedColumns.leads.includes("priority") && mergedColumns.leads.includes("source")) ||
                           (mergedColumns.leads.includes("createdAt") && mergedColumns.leads.includes("sumInsured"));
          if (hasBloat) {
            mergedColumns.leads = ["leadNumber", "contact", "line", "status"];
          }
        }

        if (Array.isArray(mergedColumns.leads)) {
          let updatedLeadsCols = [...mergedColumns.leads];
          if (updatedLeadsCols.includes("lineOfBusiness") || updatedLeadsCols.includes("riskSummary")) {
            updatedLeadsCols = updatedLeadsCols.map((c) =>
              c === "lineOfBusiness" ? "line" : c === "riskSummary" ? "risk" : c
            );
          }
          mergedColumns.leads = updatedLeadsCols;
        }

        return {
          ...currentState,
          ...(persistedState || {}),
          tableColumns: mergedColumns,
          activePage: initialPage,
          activeClientId: null,
          clients: currentState.clients,
        };
      },

      storage: createJSONStorage(() => safeStorage),

      // Persist only lightweight UI/session slices.
      // SQLite-backed business entities are rehydrated by initDbStore().
      // activePage & activeClientId are explicitly NOT persisted so every restart lands cleanly on Dashboard.
      // NOTE: openRouterKey and googleAiKey are strictly stored in Windows DPAPI / hardware vault, never in localStorage!
      partialize: (state) => ({
        hasCompletedOnboarding: state.hasCompletedOnboarding,
        tableColumns:     state.tableColumns,
        policyDraft:      sanitizeForLocalStorage(state.policyDraft),
        clientDraft:      sanitizeForLocalStorage(state.clientDraft),
        quoteDrafts:      sanitizeForLocalStorage(state.quoteDrafts),
        sidebarCollapsed: state.sidebarCollapsed,
        enabledCloudModels: state.enabledCloudModels,
        aiSecurityStrikes: state.aiSecurityStrikes,
        isAiBlocked:      state.isAiBlocked,
        revokedAiLicenseKeys: state.revokedAiLicenseKeys,
        activeDocumentReviewId: state.activeDocumentReviewId,
        reviewDraftsByDocumentId: sanitizeForLocalStorage(state.reviewDraftsByDocumentId),
        reviewDraftOverridesByDocumentId: sanitizeForLocalStorage(state.reviewDraftOverridesByDocumentId),
      }),
    }
  )
);

if (typeof registerAppStore === "function") {
  registerAppStore(useAppStore);
}

if (typeof window !== "undefined") {
  window.__pelsure_store__ = useAppStore;
}

export default useAppStore;