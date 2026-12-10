import { useState, useMemo, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  X,
  UploadSimple,
  CheckCircle,
  WarningCircle,
  ArrowRight,
  ArrowLeft,
  FileText,
  Check,
  Warning,
  Copy,
  DownloadSimple,
  Sparkle,
  SlidersHorizontal,
  ShieldCheck,
  Buildings,
  CaretDown,
} from "@phosphor-icons/react";
import {
  parseStatementFile,
  detectColumnMapping,
  reconcileCommissionStatement,
  generateDisputeNotice,
} from "../../lib/commissionReconciliation.js";
import { exportCsv } from "../../utils/exportCsv";
import { showToast } from "../../utils/showToast";
import useAppStore from "../../store/useAppStore";
import { useCurrency } from "../../hooks/useCurrency";

function CustomSelect({ label, required, value, onChange, placeholder, options = [], helperText }) {
  const [open, setOpen] = useState(false);
  const dropdownRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    if (open) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  const safeOptions = Array.isArray(options) ? options.filter(Boolean) : [];
  const selectedOption = safeOptions.find((opt) => opt && String(opt.value) === String(value));
  const displayText = selectedOption ? selectedOption.label : placeholder || "-- Select --";

  return (
    <div className="flex flex-col gap-1.5 relative" ref={dropdownRef}>
      {label && (
        <label className="text-xs font-semibold text-foreground flex items-center gap-1">
          {label} {required && <span className="text-red-400">*</span>}
        </label>
      )}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`w-full flex items-center justify-between rounded-md border bg-input/80 px-3.5 py-2 text-xs text-left transition-all cursor-pointer outline-none ${
          open
            ? "border-primary ring-1 ring-primary/40 shadow-sm"
            : "border-border/80 hover:border-primary/50 text-foreground"
        }`}
      >
        <span className={`truncate font-medium ${value ? "text-foreground font-mono" : "text-muted-foreground/70"}`}>
          {displayText}
        </span>
        <CaretDown
          size={14}
          className={`text-muted-foreground transition-transform duration-200 shrink-0 ml-2 ${
            open ? "rotate-180 text-primary" : ""
          }`}
        />
      </button>

      {open && (
        <div className="absolute top-[calc(100%+4px)] left-0 right-0 z-50 max-h-56 overflow-y-auto rounded-lg border border-border/90 bg-card/95 backdrop-blur-md shadow-2xl py-1 divide-y divide-border/20 animate-in fade-in zoom-in-95 duration-150">
          {placeholder && (
            <div
              onClick={() => {
                onChange("");
                setOpen(false);
              }}
              className="px-3.5 py-2 text-xs text-muted-foreground hover:bg-muted/40 hover:text-foreground cursor-pointer transition-colors"
            >
              {placeholder}
            </div>
          )}
          {safeOptions.map((opt, idx) => {
            const isSelected = String(opt.value) === String(value);
            return (
              <div
                key={`${opt.value}-${idx}`}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`px-3.5 py-2 text-xs flex items-center justify-between cursor-pointer transition-colors ${
                  isSelected
                    ? "bg-primary/15 text-primary font-semibold"
                    : "text-foreground hover:bg-primary/10 hover:text-primary"
                }`}
              >
                <span className="truncate font-mono">{opt.label}</span>
                {isSelected && <Check size={13} weight="bold" className="text-primary shrink-0 ml-2" />}
              </div>
            );
          })}
        </div>
      )}
      {helperText && <p className="text-[11px] text-muted-foreground mt-0.5">{helperText}</p>}
    </div>
  );
}
function showReconciliationToast(count) {
  showToast(`Successfully reconciled ${count} policy commission(s)! Ledger updated to Received.`, "success");
}

export default function CommissionReconciliationModal({ isOpen, onClose = () => {}, onReconciled }) {
  const { fmt, symbol } = useCurrency();
  const policiesRaw = useAppStore((s) => s.policies);
  const commissionsRaw = useAppStore((s) => s.commissions);
  const clientsRaw = useAppStore((s) => s.clients);
  const updateCommission = useAppStore((s) => s.updateCommission);
  const addCommission = useAppStore((s) => s.addCommission);

  const policies = useMemo(() => (policiesRaw ?? []).filter((p) => p && p.id), [policiesRaw]);
  const commissions = useMemo(() => (commissionsRaw ?? []).filter((c) => c && c.id), [commissionsRaw]);
  const clients = useMemo(() => (clientsRaw ?? []).filter((c) => c && c.id), [clientsRaw]);

  const [step, setStep] = useState(1); // 1 = Upload, 2 = Mapping, 3 = Review & Execute
  const [file, setFile] = useState(null);
  const [parsing, setParsing] = useState(false);
  const [error, setError] = useState("");
  const [headers, setHeaders] = useState([]);
  const [statementRows, setStatementRows] = useState([]);
  const [mapping, setMapping] = useState({});
  const [selectedCarrier, setSelectedCarrier] = useState("");
  const [tolerance, setTolerance] = useState("1.00");
  const [reconciliationResult, setReconciliationResult] = useState(null);

  const [activeTab, setActiveTab] = useState("all");
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [copiedDispute, setCopiedDispute] = useState(false);
  const [executing, setExecuting] = useState(false);

  const fileInputRef = useRef(null);

  // Reset modal state
  const handleClose = () => {
    setStep(1);
    setFile(null);
    setHeaders([]);
    setStatementRows([]);
    setError("");
    setReconciliationResult(null);
    setSelectedIds(new Set());
    onClose?.();
  };

  // Carriers available from policies
  const carriersList = useMemo(() => {
    const set = new Set();
    policies.forEach((p) => {
      const c = p.carrier || p.insurer || p.insurerName;
      if (c) set.add(c);
    });
    return Array.from(set).sort();
  }, [policies]);

  // Handle file drop or selection
  const handleFileChange = async (selectedFile) => {
    if (!selectedFile) return;
    setError("");
    setParsing(true);
    try {
      setFile(selectedFile);
      const { headers: parsedHeaders, rows: parsedRows } = await parseStatementFile(selectedFile);
      if (parsedRows.length === 0) {
        throw new Error("No data rows found in the uploaded file");
      }
      setHeaders(parsedHeaders);
      setStatementRows(parsedRows);
      const autoMapping = detectColumnMapping(parsedHeaders);
      setMapping(autoMapping);
      setStep(2);
    } catch (err) {
      console.error("[ReconciliationModal] File parse error:", err);
      const msg = err?.message || "Failed to parse file. Please verify CSV/Excel format.";
      setError(msg);
      showToast(msg, "error");
    } finally {
      setParsing(false);
    }
  };

  // Run reconciliation calculation
  const handleRunReconciliation = () => {
    if (!mapping.policyNumber || !mapping.commissionAmount) {
      setError("Please select at least the Policy Number and Commission Paid columns");
      return;
    }
    setError("");
    try {
      const result = reconcileCommissionStatement(
        statementRows,
        mapping,
        policies,
        commissions,
        clients,
        { tolerance: parseFloat(tolerance) || 1.0, carrier: selectedCarrier }
      );
      setReconciliationResult(result);
      // Auto-select all matched and variance items by default for batch reconciliation
      const autoSelected = new Set();
      result.matchedItems.forEach((item) => autoSelected.add(item.id));
      result.varianceItems.forEach((item) => autoSelected.add(item.id));
      setSelectedIds(autoSelected);
      setStep(3);
    } catch (err) {
      console.error("[ReconciliationModal] Matcher error:", err);
      const msg = err?.message || "Failed to calculate reconciliation matches.";
      setError(msg);
      showToast(msg, "error");
    }
  };

  // Toggle selection
  const toggleSelect = (id) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedIds(next);
  };

  const selectAllInCurrentTab = () => {
    const next = new Set(selectedIds);
    filteredItems.forEach((item) => next.add(item.id));
    setSelectedIds(next);
  };

  const deselectAllInCurrentTab = () => {
    const next = new Set(selectedIds);
    filteredItems.forEach((item) => next.delete(item.id));
    setSelectedIds(next);
  };

  // Filtered items based on active tab
  const filteredItems = useMemo(() => {
    if (!reconciliationResult) return [];
    if (activeTab === "matched") return reconciliationResult.matchedItems;
    if (activeTab === "variance") return reconciliationResult.varianceItems;
    if (activeTab === "uncollected") return reconciliationResult.uncollectedItems;
    if (activeTab === "unmatched") return reconciliationResult.unmatchedItems;
    return reconciliationResult.items;
  }, [reconciliationResult, activeTab]);

  // Execute batch reconciliation to SQLite
  const handleExecuteBatch = async () => {
    if (!reconciliationResult || selectedIds.size === 0) return;
    setExecuting(true);
    try {
      const itemsToUpdate = reconciliationResult.items.filter(
        (item) => selectedIds.has(item.id) && item.foundPolicy
      );

      for (const item of itemsToUpdate) {
        const policy = item.foundPolicy;
        const existingComm = item.foundCommission;
        const paidAmount = Number(item.statementPaid || item.expectedCommission || 0);
        const resolvedDate = item.statementDate ? new Date(item.statementDate).toISOString() : new Date().toISOString();

        if (existingComm && existingComm.id) {
          await updateCommission({
            id: existingComm.id,
            status: "Received",
            amount: paidAmount,
            receivedDate: resolvedDate,
          });
        } else {
          // Create new commission row for policy
          await addCommission({
            policyId: policy.id,
            clientId: policy.clientId,
            carrier: policy.carrier || policy.insurer,
            insurer: policy.carrier || policy.insurer,
            policyType: policy.policyType,
            amount: paidAmount,
            percentage: item.statementRate || policy.commissionRate || 0,
            status: "Received",
            receivedDate: resolvedDate,
          });
        }
      }

      showReconciliationToast(itemsToUpdate.length);
      onReconciled?.();
      handleClose();
    } catch (err) {
      console.error("[ReconciliationModal] Batch execute failed:", err);
      setError(err?.message || "Failed to commit reconciliation updates to database.");
    } finally {
      setExecuting(false);
    }
  };

  // Copy dispute notice
  const handleCopyDispute = () => {
    if (!reconciliationResult) return;
    const discrepancies = [...reconciliationResult.varianceItems, ...reconciliationResult.uncollectedItems];
    const text = generateDisputeNotice(
      discrepancies,
      selectedCarrier || "Insurance Carrier",
      statementRows[0]?.[mapping.statementDate] || "",
      symbol || "$"
    );
    try {
      navigator.clipboard?.writeText(text).catch(() => {});
    } catch {}
    setCopiedDispute(true);
    setTimeout(() => setCopiedDispute(false), 2400);
  };

  // Export reconciliation report to CSV
  const handleExportReport = () => {
    if (!reconciliationResult) return;
    exportCsv(
      `commission-reconciliation-${selectedCarrier || "carrier"}-${new Date().toISOString().split("T")[0]}.csv`,
      reconciliationResult.items,
      [
        { label: "Status", get: (i) => i.statusLabel },
        { label: "Policy No", get: (i) => i.rawPolicyNo },
        { label: "Client / Insured", get: (i) => i.statementClient },
        { label: "Gross Premium", get: (i) => i.statementGross },
        { label: "Expected Comm", get: (i) => i.expectedCommission },
        { label: "Statement Paid", get: (i) => i.statementPaid },
        { label: "Variance Delta", get: (i) => i.varianceDelta || 0 },
        { label: "Statement Date", get: (i) => i.statementDate || "" },
        { label: "Payment Ref", get: (i) => i.paymentRef || "" },
      ]
    );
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
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-in fade-in duration-200">
      <div className="flex h-[90vh] w-full max-w-5xl flex-col rounded-xl border border-border/80 bg-card shadow-2xl overflow-hidden">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-border/80 px-6 py-4 bg-muted/20">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/15 text-primary border border-primary/20 shadow-xs">
              <FileText size={22} weight="duotone" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-foreground tracking-tight">
                  Carrier Commission Statement Reconciliation
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary border border-primary/20">
                  <ShieldCheck size={12} weight="fill" /> Audit Mode
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                Automated payout matching, short-payment variance audit & ledger reconciliation
              </p>
            </div>
          </div>

          {/* Stepper Breadcrumbs */}
          <div className="flex items-center gap-2 bg-background/50 border border-border/60 rounded-lg p-1">
            {[
              { num: 1, label: "Upload" },
              { num: 2, label: "Column Mapping" },
              { num: 3, label: "Ledger Audit" },
            ].map((s) => {
              const active = step === s.num;
              const done = step > s.num;
              return (
                <div
                  key={s.num}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-all ${
                    active
                      ? "bg-primary text-primary-foreground font-semibold shadow-xs"
                      : done
                      ? "text-emerald-400 font-medium"
                      : "text-muted-foreground/60"
                  }`}
                >
                  <span className="flex h-4 w-4 items-center justify-center rounded-full text-[10px] bg-black/20">
                    {done ? <Check size={10} weight="bold" /> : s.num}
                  </span>
                  <span>{s.label}</span>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer border border-transparent hover:border-border"
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {error && (
            <div className="mb-5 flex items-center gap-2.5 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-400">
              <WarningCircle size={16} weight="fill" />
              <span>{error}</span>
            </div>
          )}

          {/* STEP 1: Upload */}
          {step === 1 && (
            <div className="flex flex-col items-center justify-center h-full max-w-xl mx-auto text-center py-6">
              <div
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (e.dataTransfer.files?.[0]) handleFileChange(e.dataTransfer.files[0]);
                }}
                className="flex flex-col items-center justify-center w-full p-10 border-2 border-dashed border-border/80 hover:border-primary/70 rounded-xl bg-muted/5 hover:bg-primary/5 transition-all cursor-pointer group shadow-xs"
              >
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 text-primary border border-primary/20 group-hover:scale-110 transition-transform mb-4 shadow-sm">
                  <UploadSimple size={32} weight="duotone" />
                </div>
                <h3 className="text-sm font-bold text-foreground mb-1">
                  Upload Monthly Carrier Statement
                </h3>
                <p className="text-xs text-muted-foreground mb-5 max-w-sm leading-relaxed">
                  Drag & drop CSV or Excel statement file from Tata AIG, HDFC ERGO, Zurich, AIG, Allianz, Star Health, ICICI Lombard, etc.
                </p>
                <button
                  type="button"
                  className="inline-flex items-center gap-2 rounded-sm bg-primary px-5 py-2.5 text-xs font-semibold text-primary-foreground hover:opacity-90 shadow-sm transition-all"
                >
                  <UploadSimple size={15} weight="bold" /> Browse Statement File
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.xlsx,.xls,.tsv"
                  className="hidden"
                  onChange={(e) => e.target.files?.[0] && handleFileChange(e.target.files[0])}
                />
              </div>

              <div className="mt-8 flex items-center justify-center gap-6 text-xs text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <Check size={14} className="text-emerald-400" /> Auto Column Matcher
                </span>
                <span className="flex items-center gap-1.5">
                  <Check size={14} className="text-emerald-400" /> Short-Payment Variance Audit
                </span>
                <span className="flex items-center gap-1.5">
                  <Check size={14} className="text-emerald-400" /> CSV & XLSX Support
                </span>
              </div>
            </div>
          )}

          {/* STEP 2: Column Mapping & Tolerance */}
          {step === 2 && (
            <div className="space-y-6 max-w-2xl mx-auto py-2">
              <div className="flex items-center justify-between border-b border-border/60 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-foreground">Verify Statement Column Mapping</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    File: <strong className="text-foreground font-mono">{file?.name}</strong> ({statementRows.length} rows detected)
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 px-3 py-1 text-xs text-emerald-400 font-semibold">
                  <Sparkle size={13} weight="fill" /> Smart Heuristics Applied
                </span>
              </div>

              <div className="grid grid-cols-2 gap-4 rounded-xl border border-border/80 bg-muted/10 p-5 shadow-xs">
                <CustomSelect
                  label="Policy Number Column"
                  required
                  value={mapping.policyNumber || ""}
                  onChange={(val) => setMapping({ ...mapping, policyNumber: val })}
                  placeholder="-- Select Policy Column --"
                  options={headers.map((h) => ({ value: h, label: h }))}
                />

                <CustomSelect
                  label="Commission Paid / Payout Column"
                  required
                  value={mapping.commissionAmount || ""}
                  onChange={(val) => setMapping({ ...mapping, commissionAmount: val })}
                  placeholder="-- Select Commission Paid Column --"
                  options={headers.map((h) => ({ value: h, label: h }))}
                />

                <CustomSelect
                  label="Insured / Client Name Column (Optional)"
                  value={mapping.clientName || ""}
                  onChange={(val) => setMapping({ ...mapping, clientName: val })}
                  placeholder="-- Select Client Name Column --"
                  options={headers.map((h) => ({ value: h, label: h }))}
                />

                <CustomSelect
                  label="Gross Written Premium (Optional)"
                  value={mapping.grossPremium || ""}
                  onChange={(val) => setMapping({ ...mapping, grossPremium: val })}
                  placeholder="-- Select Gross Premium Column --"
                  options={headers.map((h) => ({ value: h, label: h }))}
                />

                <CustomSelect
                  label="Filter by Insurer / Carrier (Optional)"
                  value={selectedCarrier}
                  onChange={(val) => setSelectedCarrier(val)}
                  placeholder="-- All Carriers in Statement --"
                  options={carriersList.map((c) => ({ value: c, label: c }))}
                />

                <div>
                  <label className="text-xs font-medium text-muted-foreground block mb-1.5">
                    Rounding Tolerance (±{symbol || "₹"})
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={tolerance}
                    onChange={(e) => setTolerance(e.target.value)}
                    className="w-full rounded-sm border border-border bg-input px-3 py-2 text-xs text-foreground font-mono outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-colors"
                    placeholder="1.00"
                  />
                  <p className="text-[11px] text-muted-foreground mt-1">
                    Ignores tiny fractional rounding differences (e.g. ±₹1.00) between broker ledger and insurer billing.
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between pt-4">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex items-center gap-1.5 rounded-sm border border-border bg-background px-4 py-2 text-xs font-medium text-foreground hover:bg-muted cursor-pointer transition-colors"
                >
                  <ArrowLeft size={14} /> Back to Upload
                </button>
                <button
                  type="button"
                  onClick={handleRunReconciliation}
                  className="inline-flex items-center gap-2 rounded-sm bg-primary px-5 py-2.5 text-xs font-semibold text-primary-foreground hover:opacity-90 shadow-sm cursor-pointer border-none transition-all"
                >
                  Run Reconciliation Matcher <ArrowRight size={14} weight="bold" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: Review & Batch Reconciliation */}
          {step === 3 && reconciliationResult && (
            <div className="flex flex-col h-full space-y-4">
              
              {/* Summary KPIs Banner */}
              <div className="grid grid-cols-4 gap-3.5">
                <div className="rounded-xl border border-border/80 bg-card p-4 shadow-xs">
                  <div className="text-[11px] text-muted-foreground font-semibold uppercase tracking-wider">Statement Total Payout</div>
                  <div className="text-xl font-bold text-foreground mt-1 font-mono">
                    {fmt(reconciliationResult.kpis.totalStatementPaid)}
                  </div>
                  <div className="text-[11px] text-muted-foreground mt-0.5">
                    {reconciliationResult.kpis.totalRowsProcessed} statement records
                  </div>
                </div>

                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 shadow-xs">
                  <div className="text-[11px] text-emerald-400 font-semibold uppercase tracking-wider flex items-center gap-1">
                    <CheckCircle size={13} weight="fill" /> Exact Matches
                  </div>
                  <div className="text-xl font-bold text-emerald-400 mt-1 font-mono">
                    {reconciliationResult.kpis.matchedCount}
                  </div>
                  <div className="text-[11px] text-emerald-400/80 mt-0.5">
                    {fmt(reconciliationResult.kpis.totalMatchedExpected)} ready to reconcile
                  </div>
                </div>

                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 shadow-xs">
                  <div className="text-[11px] text-amber-400 font-semibold uppercase tracking-wider flex items-center gap-1">
                    <Warning size={13} weight="fill" /> Variances & Short-Paid
                  </div>
                  <div className="text-xl font-bold text-amber-400 mt-1 font-mono">
                    {reconciliationResult.kpis.varianceCount}
                  </div>
                  <div className="text-[11px] text-amber-400/80 mt-0.5 font-mono">
                    {fmt(reconciliationResult.kpis.totalVarianceShortfall)} shortfall
                  </div>
                </div>

                <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 shadow-xs">
                  <div className="text-[11px] text-red-400 font-semibold uppercase tracking-wider flex items-center gap-1">
                    <WarningCircle size={13} weight="fill" /> Missing from Statement
                  </div>
                  <div className="text-xl font-bold text-red-400 mt-1 font-mono">
                    {reconciliationResult.kpis.uncollectedCount}
                  </div>
                  <div className="text-[11px] text-red-400/80 mt-0.5 font-mono">
                    {fmt(reconciliationResult.kpis.totalUncollectedBrokerage)} uncollected
                  </div>
                </div>
              </div>

              {/* Action Toolbar & Filters */}
              <div className="flex items-center justify-between border-b border-border/80 pb-2.5 pt-1">
                <div className="flex items-center gap-1.5 bg-muted/20 p-1 rounded-lg border border-border/60">
                  {[
                    { id: "all", label: `All (${reconciliationResult.items.length})` },
                    { id: "matched", label: `Exact Matches (${reconciliationResult.kpis.matchedCount})`, color: "text-emerald-400" },
                    { id: "variance", label: `Variances (${reconciliationResult.kpis.varianceCount})`, color: "text-amber-400" },
                    { id: "uncollected", label: `Missing (${reconciliationResult.kpis.uncollectedCount})`, color: "text-red-400" },
                    { id: "unmatched", label: `Unmatched (${reconciliationResult.kpis.unmatchedCount})`, color: "text-sky-400" },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer border-none ${
                        activeTab === tab.id
                          ? "bg-primary text-primary-foreground shadow-xs"
                          : `bg-transparent hover:bg-muted/40 ${tab.color || "text-muted-foreground"}`
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  {(reconciliationResult.kpis.varianceCount > 0 || reconciliationResult.kpis.uncollectedCount > 0) && (
                    <button
                      type="button"
                      onClick={handleCopyDispute}
                      className="inline-flex items-center gap-1.5 rounded-sm border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/20 cursor-pointer transition-colors shadow-xs"
                    >
                      {copiedDispute ? <Check size={13} weight="bold" /> : <Copy size={13} />}
                      {copiedDispute ? "Copied Dispute Notice!" : "Copy Short-Payment Notice"}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleExportReport}
                    className="inline-flex items-center gap-1.5 rounded-sm border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted cursor-pointer transition-colors shadow-xs"
                  >
                    <DownloadSimple size={13} /> Export Report
                  </button>
                </div>
              </div>

              {/* Table Ledger */}
              <div className="flex-1 overflow-y-auto border border-border/80 rounded-xl bg-card shadow-xs max-h-[340px]">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-muted/40 sticky top-0 border-b border-border/80 text-muted-foreground font-semibold uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="p-3 w-8">
                        <input
                          type="checkbox"
                          checked={filteredItems.length > 0 && filteredItems.every((i) => selectedIds.has(i.id))}
                          onChange={(e) => (e.target.checked ? selectAllInCurrentTab() : deselectAllInCurrentTab())}
                          className="rounded-sm border-border cursor-pointer accent-primary"
                        />
                      </th>
                      <th className="p-3">Status</th>
                      <th className="p-3">Policy Number</th>
                      <th className="p-3">Client / Insured</th>
                      <th className="p-3 text-right">Gross Prem</th>
                      <th className="p-3 text-right">Expected Comm</th>
                      <th className="p-3 text-right">Statement Paid</th>
                      <th className="p-3 text-right">Variance Delta</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {filteredItems.map((item) => {
                      const isSelected = selectedIds.has(item.id);
                      return (
                        <tr
                          key={item.id}
                          onClick={() => toggleSelect(item.id)}
                          className={`hover:bg-muted/30 transition-colors cursor-pointer ${
                            isSelected ? "bg-primary/5" : ""
                          }`}
                        >
                          <td className="p-3" onClick={(e) => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleSelect(item.id)}
                              className="rounded-sm border-border cursor-pointer accent-primary"
                            />
                          </td>
                          <td className="p-3">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold tracking-wide uppercase border ${
                                item.status === "matched"
                                  ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                                  : item.status === "variance"
                                  ? "bg-amber-500/15 text-amber-400 border-amber-500/30"
                                  : item.status === "uncollected"
                                  ? "bg-red-500/15 text-red-400 border-red-500/30"
                                  : "bg-sky-500/15 text-sky-400 border-sky-500/30"
                              }`}
                            >
                              {item.status === "matched" && <CheckCircle size={11} weight="fill" />}
                              {item.status === "variance" && <Warning size={11} weight="fill" />}
                              {item.status === "uncollected" && <WarningCircle size={11} weight="fill" />}
                              {item.statusLabel}
                            </span>
                          </td>
                          <td className="p-3 font-mono text-foreground font-semibold">
                            {item.rawPolicyNo}
                          </td>
                          <td className="p-3 text-muted-foreground truncate max-w-[140px]">
                            {item.statementClient}
                          </td>
                          <td className="p-3 text-right text-muted-foreground font-mono">
                            {item.statementGross ? fmt(item.statementGross) : "—"}
                          </td>
                          <td className="p-3 text-right text-foreground font-mono font-medium">
                            {fmt(item.expectedCommission)}
                          </td>
                          <td className="p-3 text-right text-foreground font-mono font-medium">
                            {fmt(item.statementPaid)}
                          </td>
                          <td
                            className={`p-3 text-right font-mono font-bold ${
                              item.varianceDelta < 0
                                ? "text-red-400"
                                : item.varianceDelta > 0
                                ? "text-emerald-400"
                                : "text-muted-foreground"
                            }`}
                          >
                            {item.varianceDelta ? `${item.varianceDelta > 0 ? "+" : ""}${fmt(item.varianceDelta)}` : "—"}
                          </td>
                        </tr>
                      );
                    })}
                    {filteredItems.length === 0 && (
                      <tr>
                        <td colSpan={8} className="p-10 text-center text-xs text-muted-foreground">
                          No items in this classification.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Bottom Footer Actions (Pinned) */}
              <div className="flex items-center justify-between border-t border-border/80 pt-4 shrink-0 bg-card sticky bottom-0 z-10">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="inline-flex items-center gap-1.5 rounded-sm border border-border bg-background px-4 py-2 text-xs font-medium text-foreground hover:bg-muted cursor-pointer transition-colors shadow-xs"
                >
                  <ArrowLeft size={14} /> Back to Mapping
                </button>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-muted-foreground">
                    <strong className="text-foreground font-mono">{selectedIds.size}</strong> item(s) selected for ledger reconciliation
                  </span>
                  <button
                    type="button"
                    disabled={selectedIds.size === 0 || executing}
                    onClick={handleExecuteBatch}
                    className="inline-flex items-center gap-2 rounded-sm bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-5 py-2.5 text-xs font-semibold text-white shadow-sm cursor-pointer border-none transition-all"
                  >
                    <CheckCircle size={16} weight="fill" />
                    {executing ? "Reconciling Ledger..." : `Batch Reconcile Selected (${selectedIds.size})`}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalContent, document.body) : modalContent;
}
