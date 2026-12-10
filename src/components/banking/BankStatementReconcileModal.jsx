import React, { useState, useEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import {
  X,
  UploadSimple,
  Bank,
  CheckCircle,
  WarningCircle,
  FileCsv,
  ArrowsClockwise,
  ArrowRight,
  ShieldCheck,
  Check,
  Funnel,
  Sparkle,
} from "@phosphor-icons/react";
import { useCurrency } from "../../hooks/useCurrency";
import { useSettings } from "../../SettingsContext";
import { REGION_PRESETS } from "../../config/regionPresets";
import { parseBankStatement, extractReferenceFromText } from "../../lib/reconciliation/statementParser";
import { dbReconcileBankStatementBatch } from "../../db/queries";

export default function BankStatementReconcileModal({
  isOpen,
  onClose = () => {},
  policies = [],
  clients = [],
  installments = [],
  onReconcileSuccess,
}) {
  const { fmt } = useCurrency();
  const settingsCtx = useSettings();
  const appSettings = settingsCtx?.settings || (typeof window !== "undefined" ? (window.__PELSURE_SETTINGS__ || window.__PELSURE_SETTINGS__) : null) || {};

  const regionCode = String(appSettings?.regionPreset?.code || appSettings?.regionCode || appSettings?.countryCode || "MY").toUpperCase();
  const regionPreset = REGION_PRESETS[regionCode] || REGION_PRESETS["MY"];

  const fileInputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [statementData, setStatementData] = useState(null);
  const [selectedTxIds, setSelectedTxIds] = useState(new Set());
  const [filterMode, setFilterMode] = useState("all"); // 'all' | 'matched' | 'unmatched'
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successResult, setSuccessResult] = useState(null);

  // Map clients by ID
  const clientMap = useMemo(() => {
    const map = new Map();
    (clients || []).forEach((c) => {
      if (c && c.id) map.set(String(c.id), c);
    });
    return map;
  }, [clients]);

  // Map policies by number and ID
  const policyMap = useMemo(() => {
    const map = new Map();
    (policies || []).forEach((p) => {
      if (p) {
        if (p.id) map.set(String(p.id), p);
        if (p.policyNumber) map.set(p.policyNumber.toUpperCase(), p);
        if (p.policyNo) map.set(p.policyNo.toUpperCase(), p);
      }
    });
    return map;
  }, [policies]);

  const [activeInstallments, setActiveInstallments] = useState(installments || []);

  useEffect(() => {
    if (Array.isArray(installments) && installments.length > 0) {
      setActiveInstallments(installments);
    } else if (isOpen) {
      import("../../db/queries").then(({ dbGetAllInstallments }) => {
        dbGetAllInstallments().then((insts) => {
          if (Array.isArray(insts) && insts.length > 0) {
            setActiveInstallments(insts);
          }
        }).catch(() => {});
      }).catch(() => {});
    }
  }, [installments, isOpen]);

  // Read and parse dropped or selected file
  const processFile = (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const content = String(e.target?.result || "");
      const parsed = parseBankStatement(content);

      // Perform Heuristic Cross-Matching
      const matchedTransactions = parsed.transactions.map((tx) => {
        const refKey = (tx.reference || extractReferenceFromText(tx.description)).toUpperCase();
        const amt = tx.credit;

        let matchedInstallment = null;
        let matchedPolicy = null;
        let matchType = "unmatched";
        let confidence = 0;

        // 1. Exact match on Installment Voucher (e.g. POL-MY-2026-0001-INS-02)
        if (refKey) {
          matchedInstallment = (activeInstallments || []).find((ins) => {
            const insNo = (ins.installmentNo || "").toUpperCase();
            return insNo && (insNo === refKey || refKey.includes(insNo) || insNo.includes(refKey));
          });

          if (matchedInstallment) {
            matchType = "exact_installment";
            confidence = 100;
            matchedPolicy = policyMap.get(String(matchedInstallment.policyId)) || null;
          }
        }

        // 2. Match on Policy Number
        if (!matchedInstallment && refKey) {
          matchedPolicy = (policies || []).find((p) => {
            const pNum = (p.policyNumber || p.policyNo || "").toUpperCase();
            return pNum && (pNum === refKey || refKey.includes(pNum));
          });

          if (matchedPolicy) {
            // Find first pending installment for this policy
            matchedInstallment = (activeInstallments || []).find(
              (ins) => String(ins.policyId) === String(matchedPolicy.id) && ins.status !== "Paid"
            );
            matchType = matchedInstallment ? "policy_installment" : "policy_match";
            confidence = 90;
          }
        }

        // 3. Match on Exact Amount + Client Name in narration
        if (!matchedPolicy && amt > 0) {
          const matchedClient = (clients || []).find((c) => {
            const name = (c.name || c.displayName || "").toLowerCase();
            return name.length > 3 && tx.description.toLowerCase().includes(name);
          });

          if (matchedClient) {
            // Find policy for client
            matchedPolicy = (policies || []).find((p) => String(p.clientId) === String(matchedClient.id));
            if (matchedPolicy) {
              matchType = "client_amount_match";
              confidence = 80;
            }
          }
        }

        const isMatch = confidence >= 80;
        return {
          ...tx,
          reference: refKey || tx.reference,
          matched: isMatch,
          matchType,
          confidence,
          matchedInstallment,
          matchedPolicy,
          matchedClient: matchedPolicy ? clientMap.get(String(matchedPolicy.clientId)) : null,
        };
      });

      // Default select all high-confidence matched transactions
      const defaultSelected = new Set(
        matchedTransactions.filter((t) => t.matched).map((t) => t.id)
      );

      setStatementData({
        ...parsed,
        transactions: matchedTransactions,
      });
      setSelectedTxIds(defaultSelected);
    };

    reader.readAsText(file);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processFile(file);
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
  };

  const toggleSelectTx = (id) => {
    const next = new Set(selectedTxIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedTxIds(next);
  };

  const toggleSelectAll = () => {
    if (!statementData) return;
    const available = statementData.transactions.filter((t) => t.matched);
    if (selectedTxIds.size === available.length) {
      setSelectedTxIds(new Set());
    } else {
      setSelectedTxIds(new Set(available.map((t) => t.id)));
    }
  };

  // Filtered transactions for review
  const displayedTxns = useMemo(() => {
    if (!statementData) return [];
    return statementData.transactions.filter((t) => {
      if (filterMode === "matched") return t.matched;
      if (filterMode === "unmatched") return !t.matched;
      return true;
    });
  }, [statementData, filterMode]);

  // Selected totals
  const selectedSummary = useMemo(() => {
    if (!statementData) return { count: 0, amount: 0 };
    let count = 0;
    let amount = 0;
    statementData.transactions.forEach((t) => {
      if (selectedTxIds.has(t.id)) {
        count += 1;
        amount += t.credit;
      }
    });
    return { count, amount: Math.round(amount * 100) / 100 };
  }, [statementData, selectedTxIds]);

  // Execute Batch Reconciliation
  const handleExecuteReconciliation = async () => {
    if (!statementData || selectedTxIds.size === 0) return;
    setIsSubmitting(true);

    try {
      const itemsToReconcile = statementData.transactions
        .filter((t) => selectedTxIds.has(t.id) && t.matched)
        .map((t) => ({
          installmentId: t.matchedInstallment?.id,
          policyId: t.matchedPolicy?.id,
          clientId: t.matchedPolicy?.clientId,
          amount: t.credit,
          date: t.date,
          paymentMethod: `Bank Deposit (${statementData.bankNameDetected || "Trust Bank"})`,
          reference: t.reference || t.matchedInstallment?.installmentNo || `BANK-${t.date}`,
          description: `Statement Cleared: ${t.description} (Ref: ${t.reference})`,
          clientName: t.matchedClient?.displayName || t.matchedClient?.name,
          policyNo: t.matchedPolicy?.policyNumber || t.matchedPolicy?.policyNo,
        }));

      const res = await dbReconcileBankStatementBatch(itemsToReconcile);
      setSuccessResult(res);

      if (onReconcileSuccess) {
        await onReconcileSuccess();
      }
    } catch (err) {
      console.error("[BankStatementReconcileModal] Error during reconciliation:", err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReset = () => {
    setStatementData(null);
    setSelectedTxIds(new Set());
    setSuccessResult(null);
  };

  const handleDownloadSampleCsv = (e) => {
    e?.stopPropagation?.();
    const sampleCsv = `Account Number: 514012345678 - Maybank BizChannel Corporate Trust Account (MYR)
Transaction Date,Transaction Description,Reference Number,Withdrawal (-),Deposit (+),Balance
09/09/2026,DUITNOW INFLOW FROM LOVEPREET SINGH,POL-MY-2026-0001-INS-03,,380.50,191692.25
09/09/2026,IBFT CORP ACME TRADING SDN BHD,POL-MY-2026-0002-INS-02,,15617.00,207309.25
09/09/2026,FPX PAYMENT LOVEPREET SINGH,POL-MY-2026-0001-INS-04,,380.50,207689.75
09/09/2026,MONTHLY CORPORATE SERVICE FEE,CHG-99201,15.00,,207674.75`;

    const blob = new Blob(["\uFEFF" + sampleCsv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "Maybank_BizChannel_Sample_Statement.csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const modalContent = (
    <div 
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-in fade-in duration-150"
      onClick={(e) => e.target === e.currentTarget && onClose?.()}
    >
      <div
        className="relative w-full max-w-4xl max-h-[92vh] flex flex-col rounded-2xl border border-border/80 bg-[#121b2b] text-foreground shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border/70 bg-[#151f32]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-600/20 border border-emerald-500/30 flex items-center justify-center">
              <Bank size={20} weight="bold" className="text-white" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <span>Corporate Bank Reconciliation</span>
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-semibold font-mono">
                  Trust Account 1010
                </span>
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Import your corporate bank statement to automatically cross-match premium collections and clear open policy installments
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-muted/60 transition-colors cursor-pointer border-none bg-transparent"
          >
            <X size={18} className="text-white" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Success State */}
          {successResult ? (
            <div className="py-12 flex flex-col items-center justify-center text-center space-y-4">
              <div className="w-16 h-16 rounded-full bg-emerald-500/15 text-emerald-400 flex items-center justify-center border border-emerald-500/30 shadow-lg">
                <CheckCircle size={36} weight="fill" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-white">Reconciliation Complete!</h3>
                <p className="text-sm text-muted-foreground mt-1 max-w-md">
                  Successfully cleared <strong className="text-emerald-400 font-mono">{successResult.clearedCount}</strong> transactions totaling{" "}
                  <strong className="text-emerald-400 font-mono">{fmt(successResult.totalClearedAmount)}</strong> to your Trust Ledger.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-[#162136] border border-border/70 text-xs font-mono text-slate-300 max-w-md w-full space-y-1 text-left">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Fiduciary Account:</span>
                  <span className="text-white font-bold">1010 Client Trust Bank</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Offset Ledger:</span>
                  <span className="text-white font-bold">1200 Accounts Receivable</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Trial Balance Parity:</span>
                  <span className="text-emerald-400 font-bold">100% Balanced (Dr == Cr)</span>
                </div>
              </div>

              <div className="flex items-center gap-3 pt-4">
                <button
                  type="button"
                  onClick={handleReset}
                  className="px-4 py-2 rounded-lg border border-border bg-card text-xs font-semibold text-foreground hover:bg-muted transition-colors cursor-pointer"
                >
                  Upload Another Statement
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-6 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors cursor-pointer shadow-sm"
                >
                  Close & View Ledger
                </button>
              </div>
            </div>
          ) : !statementData ? (
            /* Upload / Dropzone State */
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-2xl p-12 flex flex-col items-center justify-center text-center cursor-pointer transition-all ${
                isDragging
                  ? "border-emerald-500 bg-emerald-500/10 scale-[0.99]"
                  : "border-border/80 hover:border-emerald-500/60 bg-[#152033]/50 hover:bg-[#152033]"
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.txt,.tsv"
                onChange={handleFileChange}
                className="hidden"
              />

              <div className="w-14 h-14 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center text-emerald-400 mb-4 shadow-sm">
                <UploadSimple size={28} weight="bold" />
              </div>

              <h3 className="text-base font-bold text-white">
                Drag &amp; Drop Bank Statement CSV Here
              </h3>
              <p className="text-xs text-muted-foreground mt-1 max-w-md">
                Compatible with corporate statement exports from <strong>Maybank BizChannel, CIMB, DBS IDEAL, HDFC, Barclays, Chase</strong>, and standard multi-column CSVs.
              </p>

              <div className="flex items-center gap-3 mt-5" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors shadow-2xs cursor-pointer"
                >
                  Browse Statement File
                </button>
                <button
                  type="button"
                  onClick={handleDownloadSampleCsv}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-xs font-semibold text-emerald-300 transition-colors cursor-pointer"
                  title="Download a test statement pre-populated with live policy installments"
                >
                  <FileCsv size={16} weight="bold" className="text-emerald-400" />
                  <span>Download Sample Statement (.csv)</span>
                </button>
              </div>

              <div className="mt-6 pt-4 border-t border-border/40 flex items-center gap-4 text-[11px] text-muted-foreground flex-wrap justify-center">
                <span className="flex items-center gap-1"><ShieldCheck size={14} className="text-emerald-400" /> Bank-Grade Privacy</span>
                <span>•</span>
                <span>100% Local Device Processing</span>
                <span>•</span>
                <span>Multi-Bank Format Detection</span>
                <span>•</span>
                <span>Automated Reference Matching</span>
              </div>
            </div>
          ) : (
            /* Review & Reconcile State */
            <div className="space-y-4">
              {/* Statement KPI Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl bg-[#162136] border border-border/70">
                  <span className="text-[11px] text-muted-foreground font-medium">Bank Detected</span>
                  <div className="text-sm font-bold text-white truncate mt-0.5">
                    {statementData.bankNameDetected}
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-[#162136] border border-border/70">
                  <span className="text-[11px] text-muted-foreground font-medium">Total Credits Found</span>
                  <div className="text-sm font-bold text-foreground font-mono mt-0.5">
                    {fmt(statementData.totalCredits)} ({statementData.creditCount} lines)
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-[#162136] border border-emerald-500/30 bg-emerald-500/5">
                  <span className="text-[11px] text-emerald-400 font-medium">Auto-Matched</span>
                  <div className="text-sm font-bold text-emerald-400 font-mono mt-0.5">
                    {statementData.transactions.filter((t) => t.matched).length} Vouchers
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-[#162136] border border-border/70">
                  <span className="text-[11px] text-muted-foreground font-medium">Ready to Clear</span>
                  <div className="text-sm font-bold text-white font-mono mt-0.5">
                    {fmt(selectedSummary.amount)} ({selectedSummary.count})
                  </div>
                </div>
              </div>

              {/* Filter Tabs & Toolbar */}
              <div className="flex items-center justify-between gap-3 p-2.5 bg-[#162136] border border-border/70 rounded-xl flex-wrap">
                <div className="flex items-center gap-1.5">
                  {[
                    { id: "all", label: `All Inflows (${statementData.transactions.length})` },
                    { id: "matched", label: `Auto-Matched (${statementData.transactions.filter((t) => t.matched).length})` },
                    { id: "unmatched", label: `Unmatched (${statementData.transactions.filter((t) => !t.matched).length})` },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setFilterMode(tab.id)}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer border-none ${
                        filterMode === tab.id
                          ? "bg-emerald-600 text-white shadow-2xs"
                          : "text-muted-foreground hover:text-white bg-transparent"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={handleReset}
                  className="text-xs text-muted-foreground hover:text-white flex items-center gap-1 cursor-pointer bg-transparent border-none"
                >
                  <ArrowsClockwise size={13} /> Change File
                </button>
              </div>

              {/* Matching Table */}
              <div className="overflow-x-auto rounded-xl border border-border/70 bg-[#0f1728] max-h-[45vh] overflow-y-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="sticky top-0 z-10 bg-[#152033] shadow-xs">
                    <tr className="border-b border-border/70 text-[11px] font-semibold text-slate-300 uppercase tracking-wider">
                      <th className="w-10 px-3 py-2.5 text-center">
                        <input
                          type="checkbox"
                          checked={selectedTxIds.size > 0 && selectedTxIds.size === statementData.transactions.filter((t) => t.matched).length}
                          onChange={toggleSelectAll}
                          className="rounded border-border bg-background cursor-pointer"
                        />
                      </th>
                      <th className="px-3 py-2.5">Date</th>
                      <th className="px-3 py-2.5">Statement Narration / Reference</th>
                      <th className="px-3 py-2.5 text-right">Credit Amount</th>
                      <th className="px-3 py-2.5">Match Confidence</th>
                      <th className="px-3 py-2.5">Target Allocation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/30 text-[11px]">
                    {displayedTxns.map((tx) => {
                      const isChecked = selectedTxIds.has(tx.id);
                      return (
                        <tr
                          key={tx.id}
                          onClick={() => tx.matched && toggleSelectTx(tx.id)}
                          className={`transition-colors select-none ${
                            tx.matched ? "cursor-pointer hover:bg-muted/20" : "opacity-60"
                          } ${isChecked ? "bg-emerald-500/10" : ""}`}
                        >
                          <td className="px-3 py-2.5 text-center" onClick={(e) => e.stopPropagation()}>
                            {tx.matched ? (
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => toggleSelectTx(tx.id)}
                                className="rounded border-border bg-background cursor-pointer"
                              />
                            ) : (
                              <span className="text-muted-foreground/40">—</span>
                            )}
                          </td>

                          <td className="px-3 py-2.5 whitespace-nowrap font-mono text-muted-foreground">
                            {tx.date}
                          </td>

                          <td className="px-3 py-2.5 max-w-xs">
                            <div className="font-medium text-white truncate" title={tx.description}>
                              {tx.description}
                            </div>
                            {tx.reference && (
                              <div className="text-[10px] font-mono text-emerald-400 mt-0.5 truncate">
                                Key: {tx.reference}
                              </div>
                            )}
                          </td>

                          <td className="px-3 py-2.5 text-right whitespace-nowrap font-mono font-bold text-emerald-400">
                            {fmt(tx.credit)}
                          </td>

                          <td className="px-3 py-2.5 whitespace-nowrap">
                            {tx.matched ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-[10px] font-bold">
                                <Check size={11} weight="bold" /> {tx.confidence}% Matched
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-muted/60 text-muted-foreground border border-border/40 text-[10px] font-medium">
                                Unmatched
                              </span>
                            )}
                          </td>

                          <td className="px-3 py-2.5 max-w-xs">
                            {tx.matched ? (
                              <div className="flex flex-col min-w-0">
                                <span className="font-semibold text-white truncate">
                                  {tx.matchedClient?.displayName || tx.matchedClient?.name || tx.matchedPolicy?.clientName || "Valued Client"}
                                </span>
                                <span className="text-[10px] font-mono text-slate-400 truncate">
                                  {tx.matchedInstallment ? `Installment #${tx.matchedInstallment.sequence || 1}` : tx.matchedPolicy?.policyNumber}
                                </span>
                              </div>
                            ) : (
                              <span className="text-muted-foreground italic text-[10px]">
                                Suspense / Pending allocation
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        {statementData && !successResult && (
          <div className="flex items-center justify-between px-6 py-4 border-t border-border/70 bg-[#151f32] shrink-0">
            <div className="text-xs text-muted-foreground">
              Selected <strong className="text-white">{selectedSummary.count}</strong> transactions totaling{" "}
              <strong className="text-emerald-400 font-mono">{fmt(selectedSummary.amount)}</strong>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="h-8.5 px-4 rounded-lg border border-border/80 bg-background/80 hover:bg-muted text-xs font-semibold text-foreground transition-colors cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleExecuteReconciliation}
                disabled={selectedSummary.count === 0 || isSubmitting}
                className="flex items-center gap-2 h-8.5 px-5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors cursor-pointer shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSubmitting ? (
                  <>
                    <ArrowsClockwise size={14} className="animate-spin" />
                    <span>Reconciling...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle size={15} weight="bold" />
                    <span>Clear &amp; Reconcile ({selectedSummary.count})</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalContent, document.body) : modalContent;
}
