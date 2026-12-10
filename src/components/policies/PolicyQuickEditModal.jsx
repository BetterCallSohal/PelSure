import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  X,
  PencilSimple,
  CalendarBlank,
  ShieldCheck,
  Check,
  Buildings,
  ArrowSquareOut,
  Info,
} from "@phosphor-icons/react";
import DateField from "../ui/DateField";
import { useCurrency } from "../../hooks/useCurrency";
import { toStorageIsoDate } from "@/utils/formatDate.js";
import React from "react";

const PolicyQuickEditModal = React.memo(function PolicyQuickEditModal({
  isOpen,
  onClose = () => {},
  policy,
  client,
  transaction,
  onSave,
  onOpenFullWizard,
}) {
  const { symbol = "RM" } = useCurrency();

  // Form State initialized from current policy & transaction
  const [effectiveDate, setEffectiveDate] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [carrierPolicyNo, setCarrierPolicyNo] = useState("");
  const [coverNoteNo, setCoverNoteNo] = useState("");
  const [insurer, setInsurer] = useState("");
  const [premium, setPremium] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!isOpen || !policy) return;

    setEffectiveDate(policy.effectiveDate || transaction?.effectiveDate || "");
    setExpiryDate(policy.expiryDate || transaction?.expiryDate || "");
    setCarrierPolicyNo(
      policy.carrierPolicyNo ||
        policy.policyNumber ||
        transaction?.carrierPolicyNo ||
        transaction?.policyNo ||
        ""
    );
    setCoverNoteNo(
      policy.coverNoteNo ||
        policy.coverNote ||
        policy.quoteData?.policy?.coverNoteNo ||
        ""
    );
    setInsurer(policy.insurer || policy.carrier || transaction?.insurer || "");
    setPremium(
      String(
        policy.grossPremium ??
          policy.premium ??
          transaction?.premium ??
          ""
      )
    );
    setNotes(policy.notes || policy.description || "");
    setError(null);
    setSaving(false);
  }, [isOpen, policy, transaction]);

  if (!isOpen || !policy) return null;

  const clientDisplayName =
    client?.displayName ||
    client?.name ||
    policy.clientName ||
    transaction?.clientName ||
    "Valued Client";

  const policyDisplayRef =
    policy.policyRef ||
    policy.refNum ||
    policy.policyNo ||
    policy.policyNumber ||
    transaction?.policyNo ||
    "POL";

  const handleSubmit = async (e) => {
    e?.preventDefault();
    if (!effectiveDate || !expiryDate) {
      setError("Please specify both Effective Date and Expiry Date.");
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const cleanEffective = toStorageIsoDate(effectiveDate) || (effectiveDate ? String(effectiveDate).slice(0, 10) : "");
      const cleanExpiry = toStorageIsoDate(expiryDate) || (expiryDate ? String(expiryDate).slice(0, 10) : "");

      const payload = {
        effectiveDate: cleanEffective,
        expiryDate: cleanExpiry,
        carrierPolicyNo: carrierPolicyNo.trim(),
        coverNoteNo: coverNoteNo.trim(),
        insurer: insurer.trim(),
        carrier: insurer.trim(),
        premium: premium !== "" ? Number(premium) : policy.premium,
        grossPremium: premium !== "" ? Number(premium) : policy.grossPremium,
        notes: notes.trim(),
        _skipTransaction: true,
        _administrative: true,
        _isAdministrativeCorrection: true,
      };

      await onSave?.(payload, transaction);
      onClose?.();
    } catch (err) {
      console.error("[PolicyQuickEditModal] Save failed", err);
      setError(err?.message || "Failed to save policy corrections.");
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  const modalContent = (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={(e) => e.target === e.currentTarget && onClose?.()}
    >
      <div
        className="w-full max-w-3xl rounded-2xl border border-border bg-card shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        style={{ backgroundColor: "hsl(var(--card))" }}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-card">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <PencilSimple size={20} weight="bold" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-semibold text-foreground">
                  Quick Policy Correction
                </h3>
                <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-muted text-muted-foreground border border-border">
                  {policyDisplayRef}
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                Clerical & date updates. Overwrites record directly in SQLite without adding transaction rows.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer transition-colors border-none bg-transparent"
          >
            <X size={18} />
          </button>
        </div>

        {/* Client & Policy Meta Callout */}
        <div className="px-6 py-2.5 bg-muted/40 border-b border-border flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground">Client:</span>
            <span className="font-semibold text-foreground">
              {clientDisplayName}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground">Class:</span>
            <span className="font-medium text-foreground">
              {policy.policyType || transaction?.policyType || "General Insurance"}
            </span>
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs flex items-center gap-2">
              <Info size={16} className="shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Section 1: Coverage Period (The 3-Second Fix) */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground uppercase tracking-wider">
              <CalendarBlank size={14} className="text-primary" />
              <span>Coverage Period</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                  Effective Date <span className="text-rose-500">*</span>
                </label>
                <DateField
                  value={effectiveDate}
                  onChange={(val) => setEffectiveDate(val)}
                  placeholder="Select effective date"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                  Expiry Date <span className="text-rose-500">*</span>
                </label>
                <DateField
                  value={expiryDate}
                  onChange={(val) => setExpiryDate(val)}
                  placeholder="Select expiry date"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Carrier & Policy Identifiers */}
          <div className="space-y-2 pt-2 border-t border-border/60">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground uppercase tracking-wider">
              <Buildings size={14} className="text-primary" />
              <span>Carrier & Numbers</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                  Underwriter / Carrier
                </label>
                <input
                  type="text"
                  value={insurer}
                  onChange={(e) => setInsurer(e.target.value)}
                  placeholder="e.g. Takaful Malaysia, Etiqa"
                  className="w-full h-9 rounded-xl border border-border bg-input px-3 text-xs text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                  Carrier Policy No.
                </label>
                <input
                  type="text"
                  value={carrierPolicyNo}
                  onChange={(e) => setCarrierPolicyNo(e.target.value)}
                  placeholder="e.g. POL/2026/08/09/T"
                  className="w-full h-9 rounded-xl border border-border bg-input px-3 text-xs font-mono text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                  Cover Note No.
                </label>
                <input
                  type="text"
                  value={coverNoteNo}
                  onChange={(e) => setCoverNoteNo(e.target.value)}
                  placeholder="e.g. CN/2026/08"
                  className="w-full h-9 rounded-xl border border-border bg-input px-3 text-xs font-mono text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
                />
              </div>
            </div>
          </div>

          {/* Section 3: Protected Financials & Schedule Callout */}
          <div className="p-3.5 rounded-xl border border-emerald-500/20 bg-emerald-500/5 space-y-2">
            <div className="flex items-center gap-2 text-emerald-400 text-xs font-semibold">
              <ShieldCheck size={16} />
              <span>Financial Ledger & Payment Terms Protected</span>
            </div>
            <p className="text-[11px] text-muted-foreground leading-relaxed">
              Your existing payment schedule and installment receipts (e.g. {symbol}{" "}
              {policy.installmentAmount || "356.25"} installment) are locked and preserved. Saving this clerical correction will <strong>NOT</strong> reset terms to Full Payment or insert new transaction rows.
            </p>
            <div className="flex items-center gap-4 pt-1 text-xs">
              <div className="flex items-center gap-1.5 text-muted-foreground">
                <span>Gross Premium:</span>
                <span className="font-semibold text-foreground">
                  {symbol} {Number(premium || 0).toLocaleString()}
                </span>
              </div>
              {policy.paymentMethod && (
                <div className="flex items-center gap-1.5 text-muted-foreground">
                  <span>Method:</span>
                  <span className="font-medium text-foreground capitalize">
                    {policy.paymentMethod}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Section 4: Internal Administrative Notes */}
          <div className="space-y-1.5 pt-1">
            <label className="block text-xs font-medium text-muted-foreground">
              Internal Correction Remark (Optional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Fixed typo in expiry date from 2026 to 2027 per carrier schedule"
              className="w-full rounded-xl border border-border bg-input p-3 text-xs text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all resize-none"
            />
          </div>
        </form>

        {/* Modal Footer */}
        <div className="px-6 py-3.5 border-t border-border bg-card flex items-center justify-between gap-3">
          {typeof onOpenFullWizard === "function" ? (
            <button
              type="button"
              onClick={() => {
                onClose?.();
                onOpenFullWizard?.(policy);
              }}
              className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline font-medium border-none bg-transparent p-0 cursor-pointer"
            >
              <ArrowSquareOut size={14} />
              Need to change coverage rating? Open Full Re-Quote
            </button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="inline-flex items-center justify-center h-9 px-4 rounded-xl border border-border bg-background text-xs font-medium text-foreground hover:bg-muted transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={saving}
              className="inline-flex items-center justify-center gap-2 h-9 px-5 rounded-xl text-xs font-semibold cursor-pointer border-none hover:opacity-90 transition-opacity disabled:opacity-50"
              style={{
                background: "hsl(var(--primary))",
                color: "var(--primary-foreground)",
              }}
            >
              {saving ? (
                <>Saving...</>
              ) : (
                <>
                  <Check size={14} weight="bold" />
                  Save Corrections
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalContent, document.body) : modalContent;
});

export default PolicyQuickEditModal;
