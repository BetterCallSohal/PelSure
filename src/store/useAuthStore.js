import { create } from 'zustand';
import { invoke } from '@tauri-apps/api/core';

const useAuthStore = create((set, get) => ({
  isAuthenticated: false,
  isOwnerSetup: false,
  isGuest: false,
  isLoading: true,
  user: null,
  isLocked: false,
  isUnlocked: false,
  isSessionUnlocked: () => Boolean(get().isAuthenticated && !get().isLocked),
  privacyMode: false,
  autoLockMinutes: typeof localStorage !== 'undefined' ? Number(localStorage.getItem('pelsure_autolock_minutes') || 15) : 15,

  setAutoLockMinutes: (min) => {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('pelsure_autolock_minutes', String(min));
    }
    set({ autoLockMinutes: Number(min) });
  },

  togglePrivacyMode: () => {
    set((s) => ({ privacyMode: !s.privacyMode }));
  },

  setPrivacyMode: (enabled) => {
    set({ privacyMode: Boolean(enabled) });
  },

  lockSession: async () => {
    // Instant debounce guard: prevent multiple clicks
    if (get().isLocked) return;

    // 1. INSTANT UI FEEDBACK: Lock screen switches in 0ms on first click!
    set({ isLocked: true, isUnlocked: false });

    // Scrub confidential API keys from memory immediately
    import('./useAppStore').then(({ default: useAppStore }) => {
      useAppStore.setState({ openRouterKey: "", googleAiKey: "" });
    }).catch(() => {});

    // 2. Lock session securely in Rust backend without costly full-disk re-encryption
    try {
      await invoke('lock_session');
    } catch (e) {
      console.warn('lock_session warning:', e);
    }
  },

  unlockSession: async (password) => {
    // If no owner is setup (Guest mode), unlock directly without requiring a master password!
    if (!get().isOwnerSetup) {
      set({ isAuthenticated: true, isLocked: false, isUnlocked: true, isGuest: true });
      return { success: true };
    }

    try {
      await invoke('login', { email: "admin@pelsure.local", password });

      // INSTANT UNLOCK: Transition UI immediately without waiting for database initialization
      set({ 
        isAuthenticated: true, 
        isLocked: false, 
        isUnlocked: true, 
        user: { authenticated: true, email: "admin@pelsure.local" }, 
        isGuest: false 
      });

      // Background setup and hydration
      (async () => {
        try {
          const { setupDatabase } = await import('../db/client');
          await setupDatabase();

          const { default: useAppStore } = await import('./useAppStore');
          useAppStore.getState().loadSecretsFromVault?.();

          import('../db/useAppStore.db').then(({ initDbStore }) => initDbStore?.(true)).catch((e) => console.warn('[Hydration]', e));
          import('../lib/import/lanes').then(({ initializeMigrationLanes }) => initializeMigrationLanes?.()).catch(() => {});
        } catch (e) {
          console.warn('[Unlock background hydration]', e);
        }
      })();

      return { success: true };
    } catch (error) {
      return { success: false, error: error.toString() };
    }
  },

  loginGuest: async () => {
    try {
      await invoke('login_guest');
      const { setupDatabase } = await import('../db/client');
      await setupDatabase();
      const session = await invoke('check_session');
      set({ 
        isAuthenticated: true, 
        isLocked: false, 
        isUnlocked: true, 
        isOwnerSetup: false, 
        isGuest: true, 
        user: session 
      });

      // Non-blocking background store hydration
      import('../db/useAppStore.db').then(({ initDbStore }) => initDbStore?.(true)).catch((e) => console.warn('[Hydration]', e));
      import('../lib/import/lanes').then(({ initializeMigrationLanes }) => initializeMigrationLanes?.()).catch(() => {});

      return { success: true };
    } catch (error) {
      console.error('Guest login error:', error);
      return { success: false, error: error.toString() };
    }
  },

  verifyAuditIntegrity: async () => {
    try {
      const result = await invoke('verify_audit_integrity');
      return { success: true, result };
    } catch (error) {
      return { success: false, error: error.toString() };
    }
  },

  initAuth: async () => {
    try {
      const hasOwner = await invoke('check_owner_exists');
      let session = await invoke('check_session');
      
      // If there is no owner configured in the database, any old owner session in memory is an orphaned ghost session.
      // Invalidate it immediately so the user is directed to the fresh "Create Master Password" setup wizard.
      if (!hasOwner && session?.authenticated && session?.email !== "guest@pelsure.local") {
        try {
          await invoke('logout');
        } catch (_) {}
        session = { authenticated: false, email: null };
      }

      const isAuth = !!session?.authenticated;
      set({ 
        isOwnerSetup: !!hasOwner, 
        isAuthenticated: isAuth,
        isUnlocked: isAuth && !get().isLocked,
        user: isAuth ? session : null,
        isGuest: !hasOwner && isAuth,
        isLoading: false 
      });
    } catch (error) {
      console.error('Auth init error:', error);
      set({ isLoading: false, isOwnerSetup: false, isAuthenticated: false, user: null, isGuest: false });
    }
  },

  validateSession: async () => {
    try {
      const session = await invoke('check_session');
      if (!session?.authenticated) {
        set({ isAuthenticated: false, user: null });
        return false;
      }
      return true;
    } catch {
      set({ isAuthenticated: false, user: null });
      return false;
    }
  },

  login: async (password) => {
    try {
      await invoke('login', { email: "admin@pelsure.local", password });

      // INSTANT UNLOCK: Transition UI immediately without waiting for database initialization
      set({ 
        isAuthenticated: true, 
        isLocked: false, 
        isUnlocked: true, 
        user: { authenticated: true, email: "admin@pelsure.local" }, 
        isGuest: false 
      });

      // Background setup and hydration
      (async () => {
        try {
          const { setupDatabase } = await import('../db/client');
          await setupDatabase();

          const { default: useAppStore } = await import('./useAppStore');
          useAppStore.getState().loadSecretsFromVault?.();

          import('../db/useAppStore.db').then(({ initDbStore }) => initDbStore?.(true)).catch((e) => console.warn('[Hydration]', e));
          import('../lib/import/lanes').then(({ initializeMigrationLanes }) => initializeMigrationLanes?.()).catch(() => {});

          const { dbInsertAuditLog } = await import('../db/queries');
          void dbInsertAuditLog({
            actionType: "USER_LOGGED_IN",
            entityType: "AUTH",
            userId: "admin@pelsure.local",
            metadata: { timestamp: new Date().toISOString() },
          });
        } catch (e) {
          console.warn('[Login background hydration]', e);
        }
      })();

      return { success: true };
    } catch (error) {
      return { success: false, error: error.toString() };
    }
  },

  createOwner: async (password) => {
    try {
      const recoveryKey = await invoke('create_owner', { 
        name: "Admin", 
        email: "admin@pelsure.local", 
        password 
      });
      const session = await invoke('check_session');
      return { success: true, recoveryKey, session };
    } catch (error) {
      return { success: false, error: error.toString() };
    }
  },
  
  acknowledgeRecoveryKey: (session) => {
    set({ isOwnerSetup: true, isAuthenticated: true, isLocked: false, isUnlocked: true, user: session });
    import('./useAppStore').then(({ default: useAppStore }) => {
      useAppStore.getState().loadSecretsFromVault();
    }).catch(() => {});
    import('../db/useAppStore.db').then(({ initDbStore }) => initDbStore?.(true)).catch((e) => console.warn('[Hydration]', e));
    import('../lib/import/lanes').then(({ initializeMigrationLanes }) => initializeMigrationLanes?.()).catch(() => {});
  },

  logout: async () => {
    // Scrub confidential API keys from memory immediately
    import('./useAppStore').then(({ default: useAppStore }) => {
      useAppStore.setState({ openRouterKey: "", googleAiKey: "" });
    }).catch(() => {});

    try {
      const { dbInsertAuditLog } = await import('../db/queries');
      await dbInsertAuditLog({
        actionType: "USER_LOGGED_OUT",
        entityType: "AUTH",
        userId: "admin",
        metadata: { timestamp: new Date().toISOString() },
      });
    } catch (_) {}

    try {
      const { closeDatabase } = await import('../db/client');
      await closeDatabase();
      await invoke('encrypt_database_at_rest');
      await invoke('logout');
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      set({ isAuthenticated: false, user: null, isLocked: false, isUnlocked: false });
    }
  },
  
  changePassword: async (currentPassword, newPassword, recoveryKey) => {
    if (currentPassword && newPassword && currentPassword.trim() === newPassword.trim()) {
      return { success: false, error: "New password cannot be the same as your current password." };
    }
    const cleanRecovery = (recoveryKey || '').trim().toLowerCase().replace(/[- :]/g, '');
    const cleanNewPwd = (newPassword || '').trim().toLowerCase().replace(/[- :]/g, '');
    if (cleanRecovery && cleanRecovery === cleanNewPwd) {
      return { success: false, error: "New master password cannot be your recovery key. Please choose a different password for security." };
    }
    try {
      const newRecoveryKey = await invoke('change_password', { 
        currentPassword, 
        newPassword, 
        recoveryKey: (recoveryKey || '').trim() 
      });
      return { success: true, newRecoveryKey };
    } catch (error) {
      return { success: false, error: error.toString() };
    }
  },
  
  forgotPassword: async (recoveryKey, newPassword) => {
    const cleanRecovery = (recoveryKey || '').trim().toLowerCase().replace(/[- :]/g, '');
    const cleanNewPwd = (newPassword || '').trim().toLowerCase().replace(/[- :]/g, '');
    if (cleanRecovery && cleanRecovery === cleanNewPwd) {
      return { success: false, error: "New master password cannot be your recovery key. Please choose a different password for security." };
    }
    try {
      const newRecoveryKey = await invoke('forgot_password', { 
        email: "admin@pelsure.local", 
        recoveryKey: (recoveryKey || '').trim(), 
        newPassword 
      });
      const { setupDatabase } = await import('../db/client');
      await setupDatabase();
      return { success: true, newRecoveryKey };
    } catch (error) {
      return { success: false, error: error.toString() };
    }
  }
}));

export default useAuthStore;
