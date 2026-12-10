import React, { useState, useEffect } from "react";
import ReactDOM from "react-dom/client";
import "./App.css";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { setupDatabase } from "./db/index.ts";
import { initDbStore } from "./db/useAppStore.db";
import { initializeMigrationLanes } from "./lib/import/lanes";
import App from "./App";
import { SettingsProvider } from "./SettingsContext";
import ErrorBoundary from "./components/ui/ErrorBoundary";
import { WarningCircle, ArrowClockwise } from "@phosphor-icons/react";
import PelSureFillLoader from "./components/ui/PelSureFillLoader";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30000,
    },
  },
});

// Production Desktop Shell Lockdown (Dev tools and refresh preserved in development mode)
if (import.meta.env.PROD && typeof window !== "undefined") {
  window.addEventListener("contextmenu", (e) => {
    const target = e.target;
    if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) {
      return;
    }
    e.preventDefault();
  });

  window.addEventListener("keydown", (e) => {
    if (
      e.key === "F5" ||
      ((e.ctrlKey || e.metaKey) && (e.key === "r" || e.key === "R"))
    ) {
      e.preventDefault();
    }
  });
}

// Immediate boot lockdown: guarantee any native child HWND (e.g. WhatsApp) is hidden off-screen during startup
if (typeof window !== "undefined") {
  import("@tauri-apps/api/core")
    .then(({ invoke }) => invoke("hide_embedded_whatsapp").catch(() => {}))
    .catch(() => {});
}

let bootPromise = null;

async function runBootSequence() {
  if (bootPromise) return bootPromise;

  bootPromise = (async () => {
    try {
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        await invoke("hide_embedded_whatsapp");
      } catch {}

      console.log("[Boot] Initializing migration lanes...");
      initializeMigrationLanes();

      const { default: useAuthStore } = await import("./store/useAuthStore");
      await useAuthStore.getState().initAuth();
      const { isOwnerSetup, isAuthenticated } = useAuthStore.getState();

      // If owner exists and session is not authenticated, the database is locked at rest (pelsure.db.enc).
      // Defer database connection until the master password is provided on the Login screen.
      if (isOwnerSetup && !isAuthenticated) {
        return { locked: true };
      }

      console.log("[Boot] Initializing SQLite database...");
      await setupDatabase();

      console.log("[Boot] Initializing store...");
      await initDbStore();

      try {
        const { syncAiAddonConfigFromDb } = await import("./plugins/aiPluginBridge.js");
        await syncAiAddonConfigFromDb();
      } catch (e) {
        console.warn("[Boot] AI addon sync skipped:", e);
      }

      try {
        const { dbGetSettings } = await import("./db/queries.ts");
        const { startBackupScheduler } = await import("./lib/backupScheduler.js");
        const savedSettings = await dbGetSettings();
        if (savedSettings) {
          startBackupScheduler(savedSettings);
        }
      } catch (e) {
        console.warn("[Boot] Backup scheduler skipped:", e);
      }

      return { locked: false };
    } catch (err) {
      bootPromise = null; // Allow retry on failure
      throw err;
    }
  })();

  return bootPromise;
}

function AppBootstrapper() {
  const [bootState, setBootState] = useState({
    loading: true,
    error: null,
    step: "Mounting Sovereign Core Engine...",
  });

  useEffect(() => {
    let mounted = true;

    runBootSequence()
      .then(() => {
        if (mounted) {
          setBootState({ loading: false, error: null, step: "Ready" });
        }
      })
      .catch((err) => {
        console.error("[Boot] Initialization error:", err);
        if (mounted) {
          setBootState({ loading: false, error: err, step: "Error" });
        }
      });

    return () => {
      mounted = false;
    };
  }, []);

  if (bootState.loading) {
    return <PelSureFillLoader />;
  }

  if (bootState.error) {
    return (
      <div className="relative flex h-screen w-screen items-center justify-center overflow-hidden bg-background p-6 text-foreground">
        <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-destructive/5 rounded-full blur-[140px]" />
        <div className="relative z-10 w-full max-w-md rounded-[24px] border border-border bg-card p-8 text-center shadow-2xl space-y-5">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-[18px] border border-destructive/30 bg-destructive/10 text-destructive shadow-sm">
            <WarningCircle size={30} weight="bold" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-base font-semibold text-foreground tracking-tight">Database Initialization Alert</h2>
            <p className="text-xs text-muted-foreground leading-relaxed">
              {bootState.error?.message || "Could not establish connection to the physical SQLite vault."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              bootPromise = null;
              window.location.reload();
            }}
            className="inline-flex items-center justify-center gap-2 w-full h-10 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 transition-all cursor-pointer border-none shadow-md shadow-primary/20"
          >
            <ArrowClockwise size={15} weight="bold" />
            Retry Launch
          </button>
        </div>
      </div>
    );
  }

  return (
    <SettingsProvider>
      <App />
    </SettingsProvider>
  );
}

// HMR-safe Root Initialization: prevent duplicate createRoot on reload or module re-execution
const rootElement = document.getElementById("root");
if (rootElement) {
  let root = window.__pelsure_react_root__;
  if (!root) {
    if (rootElement.hasChildNodes()) {
      rootElement.innerHTML = "";
    }
    root = ReactDOM.createRoot(rootElement);
    window.__pelsure_react_root__ = root;
  }
  root.render(
    <React.StrictMode>
      <ErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <AppBootstrapper />
        </QueryClientProvider>
      </ErrorBoundary>
    </React.StrictMode>
  );
}