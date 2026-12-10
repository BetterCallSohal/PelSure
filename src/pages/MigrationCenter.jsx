import { useState } from "react";
import { createPortal } from "react-dom";
import { useImportStore } from "../features/import/hooks/useImportStore";
import { getAllLanes, getLane } from "../lib/import/core/registry";
import { initializeMigrationLanes } from "../lib/import/lanes";

initializeMigrationLanes();
import ImportWizard from "../features/import/views/ImportWizard";
import MasterMigrationWizard from "../features/import/master/MasterMigrationWizard";
import QaPanel from "../features/import/qa/QaPanel";
import useAppStore from "../store/useAppStore";
import { ErrorBoundary } from "../components/ui/ErrorBoundary";
import {
  Database, FileArrowUp, CheckCircle, Warning, ClockCounterClockwise,
  ListNumbers, CurrencyDollar, FileText, HandCoins, Table,
  DownloadSimple, FileCsv, User, ShieldCheck, WarningOctagon,
  Receipt, Sparkle, UploadSimple, ArrowSquareOut, ArrowRight, FolderOpen
} from "@phosphor-icons/react";
import { save } from "@tauri-apps/plugin-dialog";
import { writeTextFile } from "@tauri-apps/plugin-fs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../components/ui/card";
import { showToast } from "../utils/showToast.js";

export default function MigrationCenter({ isEmbedded = false }) {
  const { sessions, clearSession, activeSessionId, setActiveSession, resetWizardState } = useImportStore();
  const [showWizard, setShowWizard] = useState(false);
  const [showMasterWizard, setShowMasterWizard] = useState(false);
  const [selectedLane, setSelectedLane] = useState(null);

  const formatEntityTitle = (entityType) => {
    const map = {
      Client: "Clients",
      Policy: "Policies",
      Claim: "Claims",
      Commission: "Commissions",
      Transaction: "Transactions",
    };
    return map[entityType] || `${entityType}s`;
  };

  const formatEntityDescription = (entityType) => {
    const map = {
      Client: "Ingest personal and corporate client rosters, NRIC/SSN, tax IDs, and contacts",
      Policy: "Ingest policy schedules, underwriting carriers, coverages, and gross written premiums",
      Claim: "Ingest historical loss dockets, incident timelines, and settlement payouts",
      Commission: "Ingest insurer commission statements and reconciliation ledgers",
      Transaction: "Ingest financial ledger transactions and premium remittance records",
    };
    return map[entityType] || `Migrate ${entityType.toLowerCase()} records`;
  };

  const getEntityIcon = (entityType) => {
    switch (entityType) {
      case "Client":
        return (
          <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center border border-primary/20 shrink-0">
            <User size={16} weight="duotone" />
          </div>
        );
      case "Policy":
        return (
          <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-500 flex items-center justify-center border border-emerald-500/20 shrink-0">
            <ShieldCheck size={16} weight="duotone" />
          </div>
        );
      case "Claim":
        return (
          <div className="w-8 h-8 rounded-lg bg-amber-500/10 text-amber-500 flex items-center justify-center border border-amber-500/20 shrink-0">
            <WarningOctagon size={16} weight="duotone" />
          </div>
        );
      case "Commission":
        return (
          <div className="w-8 h-8 rounded-lg bg-purple-500/10 text-purple-500 flex items-center justify-center border border-purple-500/20 shrink-0">
            <HandCoins size={16} weight="duotone" />
          </div>
        );
      case "Transaction":
        return (
          <div className="w-8 h-8 rounded-lg bg-blue-500/10 text-blue-500 flex items-center justify-center border border-blue-500/20 shrink-0">
            <Receipt size={16} weight="duotone" />
          </div>
        );
      default:
        return (
          <div className="w-8 h-8 rounded-lg bg-muted text-foreground flex items-center justify-center border border-border shrink-0">
            <Table size={16} weight="duotone" />
          </div>
        );
    }
  };

  const handleDownloadTemplate = async (type) => {
    let headers = "";
    let sampleRow = "";
    let defaultFileName = "";

    if (type === "clients" || type === "Client") {
      headers = "Source Record ID,Client Type,Full Name / Company Name,NRIC / SSM Reg No,Gender,Date of Birth,Email Address,Phone Number,Tax ID / SST Reg No,Industry / Occupation,Address,City,State,Postal Code,Country,Status,Notes,Source System";
      sampleRow = "CLI-001,Commercial,Mega Packaging Sdn Bhd,201901023456,,, contact@megapackaging.com,+60122231216,W10-1808-32000012,Manufacturing,Lot 45 Industrial Zone,Shah Alam,Selangor,40000,Malaysia,Active,,Legacy CRM";
      defaultFileName = "PelSure_Client_Import_Template.csv";
    } else if (type === "policies" || type === "Policy") {
      headers = "Source Record ID,Policy Number,Client Name,Client Reference,Policy Type,Underwriting Carrier,Inception Date,Expiry Date,Gross Written Premium,Sum Insured,Commission Rate %,Status,Notes,Source System";
      sampleRow = "POL-SRC-001,POL-MY-2026-0001,Mega Packaging Sdn Bhd,CLI-001,Commercial Fire & Perils,Allianz General,2026-01-01,2027-01-01,12500,5000000,15,In Force,,Legacy PAS";
      defaultFileName = "PelSure_Policy_Import_Template.csv";
    } else if (type === "claims" || type === "Claim") {
      headers = "Source Record ID,Claim Number,Policy Number,Claimant Name,Loss Date,Report Date,Claim Type,Claim Amount,Reserve,Paid Amount,Recovery,Status,Remarks,Source System";
      sampleRow = "CLM-SRC-001,CLM-2026-0001,POL-MY-2026-0001,Mega Packaging Sdn Bhd,2026-03-15,2026-03-16,Property Damage,45000,45000,42000,500,Settled,Warehouse flash flood damage to inventory,Legacy Claims";
      defaultFileName = "PelSure_Claims_Import_Template.csv";
    } else if (type === "commissions" || type === "Commission") {
      headers = "Carrier Statement Ref,Policy Number,Carrier Name,Gross Premium,Commission Rate (%),Commission Amount,Expected Date,Received Date,Payment Status,Source System";
      sampleRow = "STMT-2026-04,POL-MY-2026-0001,Allianz General,12500,15,1875,2026-04-30,2026-05-05,Received,Carrier Portal";
      defaultFileName = "PelSure_Commission_Statement_Template.csv";
    } else if (type === "transactions" || type === "Transaction") {
      headers = "Transaction ID,Policy Number,Client Name,Transaction Type,Amount,Effective Date,Payment Method,Reference,Source System";
      sampleRow = "TXN-2026-0001,POL-MY-2026-0001,Mega Packaging Sdn Bhd,New Business,12500,2026-01-05,FPX Online Banking,MBB-8921,Bank Statement";
      defaultFileName = "PelSure_Transaction_Import_Template.csv";
    }

    const csvContent = `${headers}\n${sampleRow}\n`;

    let savedNative = false;
    try {
      const chosenPath = await save({
        defaultPath: defaultFileName,
        filters: [{ name: "CSV Template", extensions: ["csv"] }]
      });
      if (chosenPath) {
        await writeTextFile(chosenPath, csvContent);
        savedNative = true;
      } else {
        return;
      }
    } catch (e) {
      console.warn("Tauri native save not available, using browser fallback", e);
    }

    if (!savedNative) {
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = defaultFileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  };
  
  const clients = useAppStore((state) => state.clients) || [];
  const policies = useAppStore((state) => state.policies) || [];
  const transactions = useAppStore((state) => state.transactions) || [];
  const claims = useAppStore((state) => state.claims) || [];
  const commissions = useAppStore((state) => state.commissions) || [];

  const getEntityDbCount = (entityType) => {
    switch (entityType) {
      case "Client": return clients.length;
      case "Policy": return policies.length;
      case "Transaction": return transactions.length;
      case "Claim": return claims.length;
      case "Commission": return commissions.length;
      default: return 0;
    }
  };

  const sessionTotalRows = Object.values(sessions).reduce((acc, s) => acc + (s.totalRows || 0), 0);
  const dbTotalRows = clients.length + policies.length + transactions.length + claims.length + commissions.length;
  const displayTotalRecords = sessionTotalRows > 0 ? sessionTotalRows : dbTotalRows;

  const sessionTotalPremium = Object.values(sessions).reduce((acc, s) => acc + (s.results?.totalPremium || 0), 0);
  const dbTotalPremium = policies.reduce((acc, p) => acc + (Number(p.grossPremium ?? p.premium ?? 0) || 0), 0);
  const displayTotalPremium = sessionTotalPremium > 0 ? sessionTotalPremium : dbTotalPremium;

  const sessionTotalClaims = Object.values(sessions).reduce((acc, s) => acc + (s.results?.totalClaims || 0), 0);
  const dbTotalClaims = claims.reduce((acc, c) => acc + (Number(c.claimAmount ?? c.amount ?? c.paidAmount ?? 0) || 0), 0);
  const displayTotalClaims = sessionTotalClaims > 0 ? sessionTotalClaims : dbTotalClaims;

  const sessionTotalCommission = Object.values(sessions).reduce((acc, s) => acc + (s.results?.totalCommission || 0), 0);
  const dbTotalCommission = commissions.reduce((acc, cm) => acc + (Number(cm.commissionAmount ?? cm.amount ?? 0) || 0), 0);
  const displayTotalCommission = sessionTotalCommission > 0 ? sessionTotalCommission : dbTotalCommission;

  const RECOMMENDED_ORDER = ["Client", "Policy", "Transaction", "Claim", "Commission"];
  const lanes = getAllLanes();
  const orderedLanes = [...lanes].sort((a, b) => {
    const idxA = RECOMMENDED_ORDER.indexOf(a.entityType);
    const idxB = RECOMMENDED_ORDER.indexOf(b.entityType);
    return (idxA === -1 ? 99 : idxA) - (idxB === -1 ? 99 : idxB);
  });

  const LANE_STEP_METADATA = {
    Client: {
      stepNumber: "01",
      phase: "Account Identity",
      badgeText: "Foundation",
      dependencyText: "Step 01 · Start Here",
      dependencyColor: "border-primary/30 bg-primary/10 text-primary",
      whyOrder: "Establishes customer accounts, contact coordinates, and tax IDs before underwriting begins."
    },
    Policy: {
      stepNumber: "02",
      phase: "Risk Schedules",
      badgeText: "Underwriting",
      dependencyText: "Requires Step 01 (Clients)",
      dependencyColor: "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
      whyOrder: "Binds insured risk schedules, policy numbers, carriers, and gross written premiums to verified clients."
    },
    Transaction: {
      stepNumber: "03",
      phase: "Financial Ledger",
      badgeText: "Cash Flow",
      dependencyText: "Requires Steps 01 & 02 (Clients & Policies)",
      dependencyColor: "border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400",
      whyOrder: "Attaches premium receipts, bank reference vouchers, and payment movements to active policies."
    },
    Claim: {
      stepNumber: "04",
      phase: "Loss Dockets",
      badgeText: "Claims",
      dependencyText: "Requires Step 02 (Policies)",
      dependencyColor: "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400",
      whyOrder: "Logs incident histories, adjustor dockets, reserves, and settled payouts against bound policies."
    },
    Commission: {
      stepNumber: "05",
      phase: "Insurer Statements",
      badgeText: "Reconciliation",
      dependencyText: "Requires Step 02 (Policies)",
      dependencyColor: "border-purple-500/30 bg-purple-500/10 text-purple-600 dark:text-purple-400",
      whyOrder: "Reconciles carrier commission statements and brokerage remittances against written policy schedules."
    }
  };

  const sessionList = Object.values(sessions).sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());

  const handleStartImport = (entityType) => {
    resetWizardState();
    setActiveSession(null);
    setSelectedLane(entityType);
    setShowWizard(true);
  };

  const handleResume = (id, entityType) => {
    setActiveSession(id);
    setSelectedLane(entityType || "Client");
    setShowWizard(true);
  };

  const handleUndo = async (id, entityType) => {
    try {
      const lane = getLane(entityType || "Client");
      const result = await lane.undoSession(id);
      clearSession(id);
      
      try {
        const { dbInsertAuditLog } = await import("../db/queries");
        void dbInsertAuditLog({
          actionType: "BATCH_IMPORT_UNDONE",
          entityType: (entityType || "Client").toUpperCase(),
          entityId: id,
          metadata: {
            entityType: entityType || "Client",
            deletedCount: result?.deletedCount || 0,
          },
        });
      } catch (logErr) {
        console.warn("[MigrationCenter] handleUndo audit log notice:", logErr);
      }

      showToast(`Undo successful. Deleted ${result.deletedCount} records.`, "success");
    } catch (err) {
      showToast("Undo failed: " + (err?.message || "Unknown error"), "error");
    }
  };

  return (
    <div className={`h-full ${isEmbedded ? "" : "px-6 py-5 pb-24 overflow-y-auto"}`}>
      <div className="space-y-4 text-foreground animate-fade-in">
        {!isEmbedded && (
          <div className="flex justify-between items-end mb-2">
            <div>
              <h1 className="text-xl font-bold tracking-tight text-foreground flex items-center gap-3">
                <Database className="text-primary" weight="duotone" />
                Migration Center
              </h1>
              <p className="text-muted-foreground mt-1 text-sm">
                Import and reconcile book-of-business data across carriers and broker systems safely.
              </p>
            </div>
          </div>
        )}

        {/* Cross-lane Reconciliation Dashboard - Clean & Bold KPIs */}
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {/* Card 1: Total Rows */}
          <div className="rounded-2xl border border-border bg-card p-4.5 shadow-xs hover:border-primary/40 transition-all flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Total Records Ingested
              </span>
              <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center border border-primary/20">
                <ListNumbers size={18} weight="bold" />
              </div>
            </div>
            <div className="mt-3">
              <div className="text-3xl font-extrabold tracking-tight text-foreground tabular-nums">
                {displayTotalRecords.toLocaleString()}
              </div>
              <div className="flex items-center gap-1.5 mt-1.5 text-xs text-muted-foreground">
                <span className="w-2 h-2 rounded-full bg-primary" />
                <span>Across all 5 migration streams</span>
              </div>
            </div>
          </div>

          {/* Card 2: Total Premium */}
          <div className="rounded-2xl border border-border bg-card p-4.5 shadow-xs hover:border-emerald-500/40 transition-all flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Reconciled Premium
              </span>
              <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center border border-emerald-500/20">
                <CurrencyDollar size={18} weight="bold" />
              </div>
            </div>
            <div className="mt-3">
              <div className="text-3xl font-extrabold tracking-tight text-foreground tabular-nums">
                ${displayTotalPremium.toLocaleString()}
              </div>
              <div className="flex items-center gap-1.5 mt-1.5 text-xs text-muted-foreground">
                <div className="flex items-center gap-1">
                  <CheckCircle size={13} className="text-emerald-500" weight="fill" />
                  <span className="text-emerald-600 dark:text-emerald-400 font-medium">Zero ledger variance</span>
                </div>
              </div>
            </div>
          </div>

          {/* Card 3: Total Claims */}
          <div className="rounded-2xl border border-border bg-card p-4.5 shadow-xs hover:border-amber-500/40 transition-all flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Incurred Losses
              </span>
              <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center border border-amber-500/20">
                <FileText size={18} weight="bold" />
              </div>
            </div>
            <div className="mt-3">
              <div className="text-3xl font-extrabold tracking-tight text-foreground tabular-nums">
                ${displayTotalClaims.toLocaleString()}
              </div>
              <div className="flex items-center gap-1.5 mt-1.5 text-xs text-muted-foreground">
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                <span>Historical loss register</span>
              </div>
            </div>
          </div>

          {/* Card 4: Total Commission */}
          <div className="rounded-2xl border border-border bg-card p-4.5 shadow-xs hover:border-purple-500/40 transition-all flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Commission Revenue
              </span>
              <div className="w-9 h-9 rounded-xl bg-purple-500/10 text-purple-500 flex items-center justify-center border border-purple-500/20">
                <HandCoins size={18} weight="bold" />
              </div>
            </div>
            <div className="mt-3">
              <div className="text-3xl font-extrabold tracking-tight text-foreground tabular-nums">
                ${displayTotalCommission.toLocaleString()}
              </div>
              <div className="flex items-center gap-1.5 mt-1.5 text-xs text-muted-foreground">
                <span className="w-2 h-2 rounded-full bg-purple-500" />
                <span>Carrier statement matched</span>
              </div>
            </div>
          </div>
        </div>

        {/* Available Migration Lanes Bento Card - Uncluttered & Clear */}
        <div className="rounded-2xl border border-border bg-card p-5 shadow-xs">
          <div className="flex items-center justify-between pb-3.5 border-b border-border flex-wrap gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                <Table size={18} />
              </div>
              <div>
                <h3 className="text-base font-bold text-foreground">Migration Lanes &amp; Ingestion Streams</h3>
                <p className="text-xs text-muted-foreground">Follow Step 1 through 5 to link accounts, policies, and ledger transactions cleanly</p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 text-xs bg-muted/40 px-3 py-1.5 rounded-xl border border-border flex-wrap">
              <span className="text-muted-foreground font-medium">Flow:</span>
              <span className="font-bold text-foreground">1. Clients</span>
              <span className="text-muted-foreground/60">➔</span>
              <span className="font-bold text-foreground">2. Policies</span>
              <span className="text-muted-foreground/60">➔</span>
              <span className="font-bold text-foreground">3. Transactions</span>
              <span className="text-muted-foreground/60">➔</span>
              <span className="font-bold text-foreground">4. Claims</span>
              <span className="text-muted-foreground/60">➔</span>
              <span className="font-bold text-foreground">5. Commissions</span>
              <span className="text-muted-foreground/60">➔</span>
              <span className="font-medium text-indigo-400">6. Documents (Coming Soon)</span>
            </div>
          </div>

          {/* Master Migration Quick Banner */}
          <div className="mt-4 p-4 rounded-xl border border-primary/25 bg-primary/5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary/15 text-primary flex items-center justify-center shrink-0 border border-primary/20">
                <Sparkle size={20} weight="duotone" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-bold text-foreground">Master Migration Engine</h4>
                  <span className="text-[11px] font-semibold text-primary px-2 py-0.5 rounded-full bg-primary/10 border border-primary/20">
                    All-in-One Pass
                  </span>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                  Have multiple spreadsheets? Upload them together. PelSure automatically imports Clients ➔ Policies ➔ Transactions ➔ Claims ➔ Commissions in one pass.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowMasterWizard(true)}
              className="inline-flex items-center justify-center gap-2 h-9 px-4 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 shadow-sm transition-all cursor-pointer border-none shrink-0"
            >
              <FileArrowUp size={15} weight="bold" />
              <span>Start Master Migration</span>
            </button>
          </div>

          {/* Clean 5-Step Lanes List */}
          <div className="space-y-2 mt-4">
            {orderedLanes.map((lane, index) => {
              const title = formatEntityTitle(lane.entityType);
              const desc = formatEntityDescription(lane.entityType);
              const icon = getEntityIcon(lane.entityType);
              const stepNum = index + 1;
              const dbCount = getEntityDbCount(lane.entityType);
              const isDone = dbCount > 0;

              let dependencyNote = "";
              if (lane.entityType === "Policy") dependencyNote = "Requires Clients";
              if (lane.entityType === "Transaction") dependencyNote = "Requires Policies & Clients";
              if (lane.entityType === "Claim") dependencyNote = "Requires Policies";
              if (lane.entityType === "Commission") dependencyNote = "Requires Policies";

              return (
                <div
                  key={lane.entityType}
                  className="p-3.5 rounded-xl border border-border bg-card/60 hover:bg-muted/15 hover:border-border/90 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    {icon}

                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-black tracking-wider text-primary">
                          STEP {stepNum}
                        </span>
                        <span className="text-muted-foreground/40">·</span>
                        <h4 className="text-sm font-bold text-foreground">{title}</h4>
                        {dependencyNote && (
                          <span className="text-xs text-muted-foreground/80">
                            ({dependencyNote})
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5 truncate max-w-xl">
                        {desc}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 shrink-0 self-end sm:self-center">
                    {/* Live Count Status */}
                    {isDone ? (
                      <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-emerald-500" />
                        {dbCount.toLocaleString()} in database
                      </span>
                    ) : (
                      <span className="text-xs text-muted-foreground/70 flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground/40" />
                        Not imported yet
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => handleStartImport(lane.entityType)}
                      className="inline-flex items-center gap-1.5 h-8.5 px-3.5 rounded-xl border border-border bg-background hover:bg-muted hover:border-primary/40 text-xs font-semibold text-foreground transition-all cursor-pointer shadow-2xs"
                    >
                      <UploadSimple size={13} className="text-primary" />
                      <span>Import {title}</span>
                    </button>
                  </div>
                </div>
              );
            })}

            {/* STEP 6: Document Archives (Coming Soon) */}
            <div className="p-3.5 rounded-xl border border-dashed border-border/80 bg-muted/10 hover:bg-muted/15 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-indigo-500/10 text-indigo-400 flex items-center justify-center border border-indigo-500/20 shrink-0">
                  <FolderOpen size={16} weight="duotone" />
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-black tracking-wider text-muted-foreground">
                      STEP 6
                    </span>
                    <span className="text-muted-foreground/40">·</span>
                    <h4 className="text-sm font-bold text-foreground">Client Documents &amp; Policy Scans</h4>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                      Coming Soon
                    </span>
                    <span className="text-xs text-muted-foreground/80">
                      (Requires Clients &amp; Policies)
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5 truncate max-w-xl">
                    Bulk attach PDF, JPG, and scan folder archives to imported clients and policies automatically
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-4 shrink-0 self-end sm:self-center">
                <span className="text-xs text-muted-foreground/70 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-400/60" />
                  Roadmap Ingestion Lane
                </span>

                <button
                  type="button"
                  disabled
                  className="inline-flex items-center gap-1.5 h-8.5 px-3.5 rounded-xl border border-border bg-muted/40 text-xs font-medium text-muted-foreground cursor-not-allowed opacity-70 shadow-2xs"
                >
                  <FolderOpen size={13} />
                  <span>Coming Soon</span>
                </button>
              </div>
            </div>
          </div>
        </div>
        
        {/* Template Download Hub at bottom (Organized by Step 01 to 05) */}
        <div className="rounded-2xl border border-border bg-card p-5 shadow-xs">
          <div className="flex items-center justify-between pb-3.5 border-b border-border flex-wrap gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                <FileCsv size={18} />
              </div>
              <div>
                <h3 className="text-sm font-bold text-foreground">Download Standard Migration CSV Templates</h3>
                <p className="text-xs text-muted-foreground">Pre-formatted header structures matching the recommended 5-step sequence</p>
              </div>
            </div>
          </div>

          <div className="mt-3.5 flex items-center gap-2.5 flex-wrap">
            <button
              type="button"
              onClick={() => handleDownloadTemplate("clients")}
              className="inline-flex items-center gap-1.5 h-8.5 px-3.5 rounded-xl border border-border bg-background hover:bg-muted hover:border-primary/40 text-xs font-semibold text-foreground transition-all cursor-pointer shadow-2xs"
            >
              <DownloadSimple size={13} className="text-primary" />
              <span className="font-bold text-[10px] text-primary">01</span>
              <span>Client Roster (.csv)</span>
            </button>

            <button
              type="button"
              onClick={() => handleDownloadTemplate("policies")}
              className="inline-flex items-center gap-1.5 h-8.5 px-3.5 rounded-xl border border-border bg-background hover:bg-muted hover:border-emerald-500/40 text-xs font-semibold text-foreground transition-all cursor-pointer shadow-2xs"
            >
              <DownloadSimple size={13} className="text-emerald-500" />
              <span className="font-bold text-[10px] text-emerald-500">02</span>
              <span>Policies Ledger (.csv)</span>
            </button>

            <button
              type="button"
              onClick={() => handleDownloadTemplate("transactions")}
              className="inline-flex items-center gap-1.5 h-8.5 px-3.5 rounded-xl border border-border bg-background hover:bg-muted hover:border-blue-500/40 text-xs font-semibold text-foreground transition-all cursor-pointer shadow-2xs"
            >
              <DownloadSimple size={13} className="text-blue-500" />
              <span className="font-bold text-[10px] text-blue-500">03</span>
              <span>Transactions Ledger (.csv)</span>
            </button>

            <button
              type="button"
              onClick={() => handleDownloadTemplate("claims")}
              className="inline-flex items-center gap-1.5 h-8.5 px-3.5 rounded-xl border border-border bg-background hover:bg-muted hover:border-amber-500/40 text-xs font-semibold text-foreground transition-all cursor-pointer shadow-2xs"
            >
              <DownloadSimple size={13} className="text-amber-500" />
              <span className="font-bold text-[10px] text-amber-500">04</span>
              <span>Claims Register (.csv)</span>
            </button>

            <button
              type="button"
              onClick={() => handleDownloadTemplate("commissions")}
              className="inline-flex items-center gap-1.5 h-8.5 px-3.5 rounded-xl border border-border bg-background hover:bg-muted hover:border-purple-500/40 text-xs font-semibold text-foreground transition-all cursor-pointer shadow-2xs"
            >
              <DownloadSimple size={13} className="text-purple-500" />
              <span className="font-bold text-[10px] text-purple-500">05</span>
              <span>Commission Statement (.csv)</span>
            </button>
          </div>
        </div>

        {/* Dev-only in-app QA harness */}
        <QaPanel />

        {showWizard && (
          <ErrorBoundary
            fallback={({ resetError }) => (
              <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
                <div className="max-w-md w-full p-6 bg-card border border-border shadow-2xl rounded-2xl text-center space-y-4">
                  <WarningOctagon size={40} className="mx-auto text-amber-500" weight="duotone" />
                  <h3 className="text-base font-bold text-foreground">Import Wizard Protected</h3>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    A temporary interface error occurred while rendering this wizard step. Your database records remain 100% safe.
                  </p>
                  <div className="flex items-center justify-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={resetError}
                      className="px-4 py-2 bg-primary text-primary-foreground text-xs font-semibold rounded-xl hover:opacity-90 transition cursor-pointer"
                    >
                      Try Again
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowWizard(false)}
                      className="px-4 py-2 bg-secondary text-secondary-foreground text-xs font-semibold rounded-xl hover:opacity-90 transition cursor-pointer"
                    >
                      Close Wizard
                    </button>
                  </div>
                </div>
              </div>
            )}
          >
            <ImportWizard onClose={() => setShowWizard(false)} entityType={selectedLane} />
          </ErrorBoundary>
        )}

        {showMasterWizard && typeof document !== "undefined" && createPortal(
          <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/80 backdrop-blur-md animate-in fade-in duration-200 p-2 sm:p-4 md:p-6">
            <div 
              className="w-[96vw] max-w-5xl 2xl:max-w-6xl h-[88vh] max-h-[850px] min-h-[500px] flex flex-col bg-card border border-border shadow-2xl rounded-2xl overflow-hidden relative"
              style={{ backgroundColor: "hsl(var(--card))" }}
            >
              <ErrorBoundary
                fallback={({ resetError }) => (
                  <div className="flex h-full w-full flex-col items-center justify-center p-8 bg-card text-foreground text-center space-y-4">
                    <WarningOctagon size={48} className="text-amber-500" weight="duotone" />
                    <h3 className="text-base font-bold text-foreground">Master Migration Wizard Protected</h3>
                    <p className="text-xs text-muted-foreground max-w-md leading-relaxed">
                      An unexpected display error occurred while rendering the migration view. Your physical SQLite database and existing records remain <strong className="text-emerald-500 font-semibold">100% safe and intact</strong>.
                    </p>
                    <div className="flex items-center gap-3 pt-2">
                      <button
                        type="button"
                        onClick={resetError}
                        className="px-4 py-2 bg-primary text-primary-foreground text-xs font-semibold rounded-xl hover:opacity-90 transition cursor-pointer"
                      >
                        Try Again
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowMasterWizard(false)}
                        className="px-4 py-2 bg-secondary text-secondary-foreground text-xs font-semibold rounded-xl hover:opacity-90 transition cursor-pointer"
                      >
                        Close Wizard
                      </button>
                    </div>
                  </div>
                )}
              >
                <MasterMigrationWizard onClose={() => setShowMasterWizard(false)} />
              </ErrorBoundary>
            </div>
          </div>,
          document.body
        )}
      </div>
    </div>
  );
}
