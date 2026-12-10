import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import {
  ShieldWarning,
  WarningOctagon,
  Trash,
  XCircle,
  X,
  FileText,
  CurrencyDollar,
  CheckCircle,
  Archive,
  Clock,
  ArrowRight,
  Info,
  CaretDown,
  Check,
} from "@phosphor-icons/react";
import useAppStore from "../../store/useAppStore";
import { useCurrency } from "../../hooks/useCurrency";
import { showToast } from "../../utils/showToast.js";

const CANCELLATION_REASONS = [
  "Insured's Request / Voluntary",
  "Non-Payment of Premium",
  "Vehicle / Property Sold",
  "Replaced by Another Policy",
  "Found Better Market Rate",
  "Insurer / Carrier Underwriting Cancellation",
  "Business Closed / Liquidation",
  "Test / Imported Record Created in Error",
];

const CLAIM_CLOSURE_REASONS = [
  "Withdrawn by Insured / Client",
  "Settled & Finalized with Carrier",
  "Declined / Repudiated by Carrier",
  "Closed Without Payment",
  "Duplicate / Erroneous Entry Discarded",
];

function DropdownSelect({ value, onChange, options, label }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    function handleClickOutside(e) {
      if (ref.current && !ref.current.contains(e.target)) {
        setOpen(false);
      }
    }
    if (open) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      {label && <label className="text-[11px] font-medium text-muted-foreground block mb-1">{label}</label>}
      <div
        onClick={() => setOpen((prev) => !prev)}
        className="h-8 px-3 bg-background border border-border rounded-[7px] flex items-center justify-between cursor-pointer select-none"
      >
        <span className="text-[12.44px] font-medium text-foreground truncate">{value || "Select reason..."}</span>
        <CaretDown size={11} className={`text-foreground transition-transform duration-150 shrink-0 ml-2 ${open ? "rotate-180" : ""}`} />
      </div>

      {open && (
        <div
          className="absolute top-full left-0 w-full mt-1 z-50 rounded-[7px] border border-border bg-card p-1 max-h-56 overflow-y-auto"
          style={{
            boxShadow: "0 8px 24px color-mix(in srgb, var(--foreground) 10%, transparent)",
          }}
        >
          <div className="flex flex-col gap-0.5">
            {options.map((opt) => {
              const isSelected = String(opt) === String(value);
              return (
                <button
                  key={opt}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    onChange(opt);
                    setOpen(false);
                  }}
                  className={`w-full text-left px-2.5 py-[6px] rounded-[4px] text-[12.44px] transition-colors cursor-pointer border-none flex items-center justify-between ${
                    isSelected
                      ? "bg-primary/10 text-primary font-medium"
                      : "text-foreground hover:bg-muted bg-transparent font-normal"
                  }`}
                >
                  <span className="truncate">{opt}</span>
                  {isSelected && <Check size={13} className="text-primary shrink-0 ml-2" weight="bold" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export default function DeleteGuardModal({
  isOpen,
  onClose = () => {},
  entityType = "policy", // "policy" | "client" | "claim"
  entity = null,
  onSuccess,
}) {
  const { symbol, fmt } = useCurrency();
  const inspectPolicy = useAppStore((s) => s.inspectPolicyDependencies);
  const cancelPolicy = useAppStore((s) => s.cancelPolicy);
  const deletePolicy = useAppStore((s) => s.deletePolicy);
  const inspectClient = useAppStore((s) => s.inspectClientDependencies);
  const inspectClientsBulk = useAppStore((s) => s.inspectClientsBulk);
  const archiveClient = useAppStore((s) => s.archiveClient);
  const archiveClients = useAppStore((s) => s.archiveClients);
  const deleteClient = useAppStore((s) => s.deleteClient);
  const forcePurgeClient = useAppStore((s) => s.forcePurgeClient);
  const forcePurgeClients = useAppStore((s) => s.forcePurgeClients);
  const updateClaim = useAppStore((s) => s.updateClaim);
  const deleteClaim = useAppStore((s) => s.deleteClaim);
  const clients = useAppStore((s) => s.clients) || [];

  const [loading, setLoading] = useState(true);
  const [dependencies, setDependencies] = useState(null);
  const [activeTab, setActiveTab] = useState("cancel"); // "cancel" | "purge"

  // Cancellation / closure form state
  const isClaim = entityType === "claim";
  const [cancelReason, setCancelReason] = useState(isClaim ? CLAIM_CLOSURE_REASONS[0] : CANCELLATION_REASONS[0]);
  const [cancelDate, setCancelDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [refundAmount, setRefundAmount] = useState("");
  const [cancelNotes, setCancelNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Force purge checkbox
  const [confirmForcePurge, setConfirmForcePurge] = useState(false);

  useEffect(() => {
    if (entityType === "claim") {
      setCancelReason(CLAIM_CLOSURE_REASONS[0]);
    } else {
      setCancelReason(CANCELLATION_REASONS[0]);
    }
  }, [entityType]);

  const entityKey = entity ? (Array.isArray(entity.ids) ? entity.ids.join(",") : String(entity.id || "")) : "";

  useEffect(() => {
    if (!isOpen) return;
    if (!entity?.id && !entity?.ids?.length) {
      setDependencies(null);
      setLoading(false);
      return;
    }

    let isMounted = true;
    setLoading(true);
    setConfirmForcePurge(false);
    setActiveTab("cancel");

    const runInspection = async () => {
      try {
        if (entityType === "policy" && typeof inspectPolicy === "function") {
          const res = await inspectPolicy(entity.id);
          if (isMounted) setDependencies(res);
        } else if (entityType === "client" && typeof inspectClient === "function") {
          const res = await inspectClient(entity.id);
          if (isMounted) setDependencies(res);
        } else if (entityType === "bulk-client") {
          const ids = entity?.ids || [];
          if (typeof inspectClientsBulk === "function" && ids.length > 0) {
            const bulkRes = await inspectClientsBulk(ids);
            if (isMounted) {
              setDependencies({
                policiesCount: bulkRes.policiesCount || 0,
                activePoliciesCount: bulkRes.activePoliciesCount || 0,
                claimsCount: bulkRes.claimsCount || 0,
              });
            }
          } else {
            let totalPolicies = 0;
            let activePolicies = 0;
            let totalClaims = 0;
            const sampleIds = ids.slice(0, 50);
            for (const cId of sampleIds) {
              if (typeof inspectClient === "function") {
                const res = await inspectClient(cId);
                if (res) {
                  totalPolicies += res.policiesCount || 0;
                  activePolicies += res.activePoliciesCount || 0;
                  totalClaims += res.claimsCount || 0;
                }
              }
            }
            if (isMounted) {
              setDependencies({
                policiesCount: totalPolicies,
                activePoliciesCount: activePolicies,
                claimsCount: totalClaims,
              });
            }
          }
        }
      } catch (err) {
        console.warn("[DeleteGuardModal] Inspection error:", err);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    runInspection();

    return () => {
      isMounted = false;
    };
  }, [isOpen, entityKey, entityType]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !entity) return null;

  const isPolicy = entityType === "policy";
  const isBulkClient = entityType === "bulk-client";
  const policyStatus = String(entity?.status || dependencies?.status || "").toLowerCase();
  const isPolicyActiveOrBound = isPolicy && (
    policyStatus === "active" ||
    policyStatus === "pending" ||
    policyStatus === "expiring" ||
    policyStatus === "renewed"
  );

  const claimStatus = String(entity?.status || "").toLowerCase();
  const isClaimActive = isClaim && (
    claimStatus === "submitted" ||
    claimStatus === "under review" ||
    claimStatus === "under_review" ||
    claimStatus === "approved" ||
    claimStatus === "settled" ||
    Number(entity.claimAmount) > 0
  );

  const resolvedClientName = isPolicy || isClaim
    ? (entity.clientName && entity.clientName !== "Unknown" && entity.clientName !== "Unknown Client"
        ? entity.clientName
        : (clients.find((c) => c.id === entity.clientId)?.displayName ||
           clients.find((c) => c.id === entity.clientId)?.name ||
           clients.find((c) => c.id === entity.clientId)?.businessName ||
           dependencies?.clientName ||
           "Unknown Client"))
    : isBulkClient
    ? `${entity.count || entity.ids?.length || 0} Clients Selected`
    : (entity.displayName || entity.name || entity.businessName || "Unknown Client");

  const hasDependencies = isPolicy
    ? (dependencies?.claimsCount > 0 || dependencies?.commissionsCount > 0 || dependencies?.transactionsCount > 0 || dependencies?.isBound || isPolicyActiveOrBound)
    : isClaim
    ? isClaimActive
    : isBulkClient
    ? true
    : (dependencies?.activePoliciesCount > 0 || dependencies?.policiesCount > 0 || dependencies?.claimsCount > 0);

  const handleCancelPolicySubmit = async () => {
    setIsSubmitting(true);
    try {
      if (typeof cancelPolicy === "function") {
        await cancelPolicy(entity.id, {
          cancellationDate: cancelDate,
          reason: cancelReason,
          refundAmount: parseFloat(refundAmount) || 0,
          notes: cancelNotes,
        });
      }
      showToast("Policy cancelled successfully", "success");
      try {
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("pelsure:entity_mutation", {
            detail: { entity: "policy", action: "cancelled", id: entity.id }
          }));
        }
      } catch (_) {}
      onSuccess?.({ action: "cancelled", id: entity.id, entityType: "policy" });
      onClose();
    } catch (err) {
      console.error("[DeleteGuardModal] Policy cancellation failed:", err);
      showToast("Failed to cancel policy: " + (err.message || "Unknown error"), "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCloseClaimSubmit = async () => {
    setIsSubmitting(true);
    try {
      if (typeof updateClaim === "function") {
        await updateClaim({
          ...entity,
          status: cancelReason.includes("Declined") ? "Rejected" : "Closed",
          remarks: (entity.remarks ? entity.remarks + "\n" : "") + `[Closed on ${cancelDate}]: ${cancelReason}. ${cancelNotes}`.trim(),
        });
      }
      showToast("Claim closed successfully", "success");
      try {
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("pelsure:entity_mutation", {
            detail: { entity: "claim", action: "closed", id: entity.id }
          }));
        }
      } catch (_) {}
      onSuccess?.({ action: "closed", id: entity.id, entityType: "claim" });
      onClose();
    } catch (err) {
      console.error("[DeleteGuardModal] Claim closure failed:", err);
      showToast("Failed to close claim: " + (err.message || "Unknown error"), "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleArchiveClientSubmit = async () => {
    setIsSubmitting(true);
    try {
      if (isBulkClient) {
        const ids = entity.ids || [];
        if (typeof archiveClients === "function" && ids.length > 0) {
          await archiveClients(ids, cancelReason);
        } else {
          for (const id of ids) {
            if (typeof archiveClient === "function") {
              await archiveClient(id, cancelReason);
            }
          }
        }
        showToast(`${ids.length} clients archived successfully`, "success");
        try {
          if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("pelsure:entity_mutation", {
              detail: { entity: "client", action: "archived", ids }
            }));
          }
        } catch (_) {}
        onSuccess?.({ action: "archived", ids, entityType: "client" });
      } else {
        if (typeof archiveClient === "function") {
          await archiveClient(entity.id, cancelReason);
        }
        showToast("Client archived successfully", "success");
        try {
          if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("pelsure:entity_mutation", {
              detail: { entity: "client", action: "archived", id: entity.id }
            }));
          }
        } catch (_) {}
        onSuccess?.({ action: "archived", id: entity.id, entityType: "client" });
      }
      onClose();
    } catch (err) {
      console.error("[DeleteGuardModal] Client archive failed:", err);
      showToast("Failed to archive client: " + (err.message || "Unknown error"), "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePermanentPurge = async () => {
    setIsSubmitting(true);
    try {
      const targetId = entity?.id;
      const targetIds = entity?.ids || (entity?.id ? [entity.id] : []);
      if (isPolicy) {
        if (typeof deletePolicy === "function") {
          await deletePolicy(entity.id);
        }
      } else if (isClaim) {
        if (typeof deleteClaim === "function") {
          await deleteClaim(entity.id);
        }
      } else if (isBulkClient) {
        const ids = entity.ids || [];
        if (typeof forcePurgeClients === "function") {
          await forcePurgeClients(ids);
        } else if (typeof forcePurgeClient === "function") {
          for (const id of ids) {
            await forcePurgeClient(id);
          }
        }
      } else {
        if (hasDependencies && typeof forcePurgeClient === "function") {
          await forcePurgeClient(entity.id);
        } else if (typeof deleteClient === "function") {
          await deleteClient(entity.id);
        }
      }

      const purgeLabel = isPolicy
        ? "Policy permanently purged"
        : isClaim
        ? "Claim record purged"
        : isBulkClient
        ? `${targetIds.length} clients permanently purged`
        : "Client record permanently purged";
      showToast(purgeLabel, "success");

      try {
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("pelsure:entity_mutation", {
            detail: { entity: entityType, action: "purged", id: targetId, ids: targetIds }
          }));
        }
      } catch (_) {}

      onSuccess?.({ action: "purged", id: targetId, ids: targetIds, entityType });
      onClose();
    } catch (err) {
      console.error("[DeleteGuardModal] Permanent purge failed:", err);
      showToast("Purge failed: " + (err.message || "Unknown error"), "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="relative w-full max-w-lg rounded-xl border border-border bg-card shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-muted/40">
          <div className="flex items-center gap-3">
            <div
              className="w-9 h-9 rounded-lg flex items-center justify-center"
              style={{
                background: hasDependencies ? "rgba(245, 158, 11, 0.15)" : "rgba(239, 68, 68, 0.15)",
                color: hasDependencies ? "#f59e0b" : "hsl(var(--destructive))",
              }}
            >
              {hasDependencies ? <ShieldWarning size={20} weight="duotone" /> : <Trash size={20} />}
            </div>
            <div>
              <h3 className="text-sm font-semibold text-foreground">
                {isPolicy
                  ? "Policy Governance & Retention"
                  : isClaim
                  ? "Claim Governance & Audit Shield"
                  : isBulkClient
                  ? "Bulk Client Account Governance"
                  : "Client Account Governance"}
              </h3>
              <p className="text-xs text-muted-foreground">
                {isPolicy
                  ? `Policy: ${entity.policyNumber || entity.policyNo || "Unnumbered"} (${resolvedClientName})`
                  : isClaim
                  ? `Claim: ${entity.claimNumber || entity.claimNo || "CLM-RECORD"} (${resolvedClientName})`
                  : isBulkClient
                  ? `${entity.count || entity.ids?.length || 0} Clients Selected`
                  : `Client: ${resolvedClientName}`}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground p-1 rounded-md transition-colors bg-transparent border-none cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 flex flex-col gap-4 max-h-[75vh] overflow-y-auto">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-8 gap-2 text-muted-foreground">
              <Clock className="animate-spin" size={24} />
              <p className="text-xs">Inspecting database relationships & ledger history...</p>
            </div>
          ) : hasDependencies ? (
            <>
              {/* Warning Banner */}
              <div className="p-3.5 rounded-lg bg-amber-500/10 border border-amber-500/20 flex items-start gap-3">
                <WarningOctagon size={20} className="text-amber-500 shrink-0 mt-0.5" />
                <div className="text-xs space-y-1">
                  <p className="font-semibold text-amber-500">
                    {isPolicy
                      ? "Active Contract with Financial Audit History"
                      : isClaim
                      ? "Active Claim with Carrier & Settlement Trail"
                      : isBulkClient
                      ? "Selected Accounts Hold Active Policy History"
                      : "Client Holds Active Policies & Records"}
                  </p>
                  <p className="text-muted-foreground leading-relaxed">
                    {isPolicy
                      ? "Under insurance compliance rules (IRDAI, FCA, NAIC, BNM), active contracts with ledger history must be Cancelled rather than hard-deleted to preserve legal proof of coverage and tax trails."
                      : isClaim
                      ? "This claim is currently lodged with the insurer. Under compliance regulations, active claims cannot be deleted. Enterprise best practice is to mark the claim as Closed, Settled, or Withdrawn."
                      : isBulkClient
                      ? "Selected client accounts contain active contracts or ledger records. Bulk hard-deletion is blocked. Enterprise compliance standard is to Bulk Archive."
                      : "This client currently holds policies or claims. Hard-deleting active policyholders breaks accounting records. Enterprise best practice is to Archive the account."}
                  </p>
                </div>
              </div>

              {/* Dependency Breakdown Cards */}
              <div className="grid grid-cols-3 gap-2.5">
                {isPolicy ? (
                  <>
                    <div className="p-3 rounded-lg border border-border bg-background flex flex-col">
                      <span className="text-[11px] text-muted-foreground">Attached Claims</span>
                      <span className="text-base font-bold text-foreground mt-0.5">
                        {dependencies?.claimsCount ?? 0}
                      </span>
                    </div>
                    <div className="p-3 rounded-lg border border-border bg-background flex flex-col">
                      <span className="text-[11px] text-muted-foreground">Commissions</span>
                      <span className="text-base font-bold text-foreground mt-0.5">
                        {dependencies?.commissionsCount ?? 0}
                      </span>
                    </div>
                    <div className="p-3 rounded-lg border border-border bg-background flex flex-col">
                      <span className="text-[11px] text-muted-foreground">Ledger Logs</span>
                      <span className="text-base font-bold text-foreground mt-0.5">
                        {dependencies?.transactionsCount ?? 0}
                      </span>
                    </div>
                  </>
                ) : isClaim ? (
                  <>
                    <div className="p-3 rounded-lg border border-border bg-background flex flex-col">
                      <span className="text-[11px] text-muted-foreground">Claim Status</span>
                      <span className="text-sm font-bold text-foreground mt-0.5 capitalize">
                        {entity.status || "Submitted"}
                      </span>
                    </div>
                    <div className="p-3 rounded-lg border border-border bg-background flex flex-col">
                      <span className="text-[11px] text-muted-foreground">Claim Amount</span>
                      <span className="text-sm font-bold text-foreground mt-0.5">
                        {fmt(Number(entity.claimAmount) || 0)}
                      </span>
                    </div>
                    <div className="p-3 rounded-lg border border-border bg-background flex flex-col">
                      <span className="text-[11px] text-muted-foreground">Settled Amount</span>
                      <span className="text-sm font-bold text-foreground mt-0.5">
                        {fmt(Number(entity.settledAmount) || 0)}
                      </span>
                    </div>
                  </>
                ) : isBulkClient ? (
                  <>
                    <div className="p-3 rounded-lg border border-border bg-background flex flex-col">
                      <span className="text-[11px] text-muted-foreground">Selected Clients</span>
                      <span className="text-base font-bold text-foreground mt-0.5">
                        {entity.count || entity.ids?.length || 0}
                      </span>
                    </div>
                    <div className="p-3 rounded-lg border border-border bg-background flex flex-col">
                      <span className="text-[11px] text-muted-foreground">Active Policies</span>
                      <span className="text-base font-bold text-foreground mt-0.5">
                        {dependencies?.activePoliciesCount ?? 0}
                      </span>
                    </div>
                    <div className="p-3 rounded-lg border border-border bg-background flex flex-col">
                      <span className="text-[11px] text-muted-foreground">Claims Logged</span>
                      <span className="text-base font-bold text-foreground mt-0.5">
                        {dependencies?.claimsCount ?? 0}
                      </span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="p-3 rounded-lg border border-border bg-background flex flex-col">
                      <span className="text-[11px] text-muted-foreground">Active Policies</span>
                      <span className="text-base font-bold text-foreground mt-0.5">
                        {dependencies?.activePoliciesCount ?? 0}
                      </span>
                    </div>
                    <div className="p-3 rounded-lg border border-border bg-background flex flex-col">
                      <span className="text-[11px] text-muted-foreground">Total Policies</span>
                      <span className="text-base font-bold text-foreground mt-0.5">
                        {dependencies?.policiesCount ?? 0}
                      </span>
                    </div>
                    <div className="p-3 rounded-lg border border-border bg-background flex flex-col">
                      <span className="text-[11px] text-muted-foreground">Claims Logged</span>
                      <span className="text-base font-bold text-foreground mt-0.5">
                        {dependencies?.claimsCount ?? 0}
                      </span>
                    </div>
                  </>
                )}
              </div>

              {/* Tab Selector */}
              <div className="flex border-b border-border text-xs font-medium">
                <button
                  type="button"
                  onClick={() => setActiveTab("cancel")}
                  className={`pb-2 px-3 border-b-2 transition-colors cursor-pointer bg-transparent ${
                    activeTab === "cancel"
                      ? "border-primary text-primary font-semibold"
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {isPolicy
                    ? "Cancel Policy (Recommended)"
                    : isClaim
                    ? "Close / Withdraw Claim (Recommended)"
                    : isBulkClient
                    ? `Archive ${entity.count || entity.ids?.length || 0} Clients (Recommended)`
                    : "Archive Client (Recommended)"}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("purge")}
                  className={`pb-2 px-3 border-b-2 transition-colors cursor-pointer bg-transparent ${
                    activeTab === "purge"
                      ? "border-destructive text-destructive font-semibold"
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Force Purge Test Draft
                </button>
              </div>

              {/* Tab 1: Legal Cancellation / Archive / Claim Close */}
              {activeTab === "cancel" && (
                <div className="space-y-3.5 pt-1">
                  {isPolicy ? (
                    <>
                      <DropdownSelect
                        label="Cancellation Reason"
                        value={cancelReason}
                        onChange={setCancelReason}
                        options={CANCELLATION_REASONS}
                      />

                      <div className="grid grid-cols-2 gap-3 pt-1">
                        <div>
                          <label className="text-[11px] font-medium text-muted-foreground block mb-1">
                            Effective Cancellation Date
                          </label>
                          <input
                            type="date"
                            value={cancelDate}
                            onChange={(e) => setCancelDate(e.target.value)}
                            className="w-full h-9 px-3 text-xs rounded-lg border border-border bg-card text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-sm"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] font-medium text-muted-foreground block mb-1">
                            Refund / Premium Adjustment ({symbol})
                          </label>
                          <input
                            type="number"
                            placeholder="0.00"
                            value={refundAmount}
                            onChange={(e) => setRefundAmount(e.target.value)}
                            className="w-full h-9 px-3 text-xs rounded-lg border border-border bg-card text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-sm"
                          />
                        </div>
                      </div>

                      <div className="pt-1">
                        <label className="text-[11px] font-medium text-muted-foreground block mb-1">
                          Audit Notes (Optional)
                        </label>
                        <textarea
                          rows={2}
                          placeholder="Add internal endorsement / cancellation note..."
                          value={cancelNotes}
                          onChange={(e) => setCancelNotes(e.target.value)}
                          className="w-full p-2.5 text-xs rounded-lg border border-border bg-card text-foreground focus:outline-none focus:ring-1 focus:ring-primary resize-none shadow-sm"
                        />
                      </div>
                    </>
                  ) : isClaim ? (
                    <>
                      <DropdownSelect
                        label="Closure / Resolution Reason"
                        value={cancelReason}
                        onChange={setCancelReason}
                        options={CLAIM_CLOSURE_REASONS}
                      />

                      <div className="pt-1">
                        <label className="text-[11px] font-medium text-muted-foreground block mb-1">
                          Effective Date
                        </label>
                        <input
                          type="date"
                          value={cancelDate}
                          onChange={(e) => setCancelDate(e.target.value)}
                          className="w-full h-9 px-3 text-xs rounded-lg border border-border bg-card text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-sm"
                        />
                      </div>

                      <div className="pt-1">
                        <label className="text-[11px] font-medium text-muted-foreground block mb-1">
                          Adjuster / Resolution Notes (Optional)
                        </label>
                        <textarea
                          rows={2}
                          placeholder="Add carrier settlement or repudiation details for the audit trail..."
                          value={cancelNotes}
                          onChange={(e) => setCancelNotes(e.target.value)}
                          className="w-full p-2.5 text-xs rounded-lg border border-border bg-card text-foreground focus:outline-none focus:ring-1 focus:ring-primary resize-none shadow-sm"
                        />
                      </div>
                    </>
                  ) : (
                    <div className="space-y-3">
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        Archiving preserves the client's past policies and claims history for tax and legal audits while removing them from active renewal lists.
                      </p>
                      <div>
                        <label className="text-[11px] font-medium text-muted-foreground block mb-1">
                          Archive Reason
                        </label>
                        <input
                          type="text"
                          value={cancelReason}
                          onChange={(e) => setCancelReason(e.target.value)}
                          placeholder="e.g. Account closed, moved to different agency..."
                          className="w-full h-9 px-3 text-xs rounded-lg border border-border bg-card text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-sm"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Tab 2: Force Purge */}
              {activeTab === "purge" && (
                <div className="space-y-3 pt-1">
                  <div className="p-3 rounded-lg border border-destructive/20 bg-destructive/5 text-xs text-destructive space-y-1">
                    <p className="font-semibold flex items-center gap-1.5"><ShieldWarning size={15} className="text-destructive shrink-0" /> Administrative Force Purge</p>
                    <p className="text-muted-foreground">
                      This will permanently wipe this record from the database. Only use this for test data or migration trial imports.
                    </p>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={confirmForcePurge}
                      onChange={(e) => setConfirmForcePurge(e.target.checked)}
                      className="rounded border-border"
                    />
                    <span>I confirm this is dummy/test data and understand this cannot be undone.</span>
                  </label>
                </div>
              )}
            </>
          ) : (
            /* Clean Empty Draft Case */
            <div className="space-y-3 py-2">
              <p className="text-xs text-muted-foreground leading-relaxed">
                This record has no attached claims, commissions, or live ledger transactions. Deleting it will cleanly remove the draft record.
              </p>
              <div className="p-3 rounded-lg border border-border bg-background flex items-center gap-2 text-xs text-muted-foreground">
                <Info size={16} className="text-primary shrink-0" />
                <span>Zero active dependencies detected. Safe to remove.</span>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-border bg-muted/20">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="inline-flex items-center h-8 px-4 rounded-md border border-border bg-background text-xs font-medium text-foreground hover:bg-muted cursor-pointer transition-colors disabled:opacity-50"
          >
            Cancel
          </button>

          {hasDependencies ? (
            activeTab === "cancel" ? (
              <button
                type="button"
                onClick={
                  isPolicy
                    ? handleCancelPolicySubmit
                    : isClaim
                    ? handleCloseClaimSubmit
                    : handleArchiveClientSubmit
                }
                disabled={isSubmitting}
                className="inline-flex items-center gap-1.5 h-8 px-4 rounded-md text-xs font-medium text-white cursor-pointer transition-colors disabled:opacity-50 border-none"
                style={{ background: "#2563eb" }}
              >
                {isSubmitting ? (
                  "Processing..."
                ) : (
                  <>
                    <CheckCircle size={14} />
                    {isPolicy
                      ? "Confirm Legal Cancellation"
                      : isClaim
                      ? "Mark Claim as Closed / Withdrawn"
                      : isBulkClient
                      ? `Archive ${entity.count || entity.ids?.length || 0} Clients`
                      : "Archive Client Account"}
                  </>
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={handlePermanentPurge}
                disabled={!confirmForcePurge || isSubmitting}
                className="inline-flex items-center gap-1.5 h-8 px-4 rounded-md text-xs font-medium text-white cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed border-none"
                style={{ background: "hsl(var(--destructive))" }}
              >
                {isSubmitting ? "Purging..." : <><Trash size={14} /> {isBulkClient ? `Force Purge ${entity.count || entity.ids?.length || 0} Clients` : "Force Purge Record"}</>}
              </button>
            )
          ) : (
            <button
              type="button"
              onClick={handlePermanentPurge}
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 h-8 px-4 rounded-md text-xs font-medium text-white cursor-pointer transition-colors disabled:opacity-50 border-none"
              style={{ background: "hsl(var(--destructive))" }}
            >
              {isSubmitting ? "Deleting..." : <><Trash size={14} /> Delete Draft</>}
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalContent, document.body) : modalContent;
}
