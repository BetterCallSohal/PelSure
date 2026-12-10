// src/components/leads/SmartDeleteLeadModal.jsx — Enterprise Regulatory Smart Deletion Modal
import { useEffect, useRef } from "react";
import {
  ShieldWarning,
  Archive,
  Trash,
  X,
  ShieldCheck,
  WarningCircle,
} from "@phosphor-icons/react";

export default function SmartDeleteLeadModal({
  lead,
  isOpen,
  onClose = () => {},
  onMarkLost,
  onPermanentDelete,
}) {
  const modalRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !lead) return null;

  const quoteRef = lead.convertedQuoteNumber || lead.convertedQuoteId || "Associated Quote";
  const leadNo = lead.leadNumber || lead.name || "Inbound Lead";

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={(e) => {
        if (modalRef.current && !modalRef.current.contains(e.target)) {
          onClose();
        }
      }}
    >
      <div
        ref={modalRef}
        className="w-full max-w-lg rounded-2xl border border-border bg-card shadow-2xl overflow-hidden flex flex-col"
        style={{ backgroundColor: "hsl(var(--card))" }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-muted/20">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-500 flex items-center justify-center">
              <ShieldWarning size={20} weight="fill" />
            </div>
            <div>
              <h3 className="text-base font-bold text-foreground">
                Smart Deletion & Regulatory Compliance
              </h3>
              <p className="text-xs text-muted-foreground">
                {leadNo} • {lead.name}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer border-none bg-transparent"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 flex flex-col gap-4">
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 flex items-start gap-3">
            <WarningCircle size={20} className="text-amber-500 shrink-0 mt-0.5" weight="fill" />
            <div className="text-xs text-foreground leading-relaxed">
              <p className="font-semibold text-amber-500 mb-1">
                Formal Quote History Detected ({quoteRef})
              </p>
              Under insurance regulatory standards (BNM/MAS/FCA compliance), retaining quote and proposal history protects your agency during broker audits and dispute reviews.
            </div>
          </div>

          <div className="flex flex-col gap-3">
            {/* Option 1: Mark as Lost (Recommended) */}
            <div className="rounded-xl border-2 border-primary/40 bg-primary/5 p-4 flex flex-col gap-2 transition-colors hover:border-primary">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldCheck size={18} weight="fill" className="text-primary" />
                  <span className="text-xs font-bold text-foreground">
                    Mark as Lost / Archive
                  </span>
                </div>
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-primary/20 text-primary border border-primary/30">
                  Recommended for Compliance
                </span>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Removes the lead from active pipeline while preserving the formal quote record and system audit trail.
              </p>
              <button
                type="button"
                onClick={() => onMarkLost(lead)}
                className="mt-2 w-full py-2 px-4 rounded-lg bg-primary text-primary-foreground text-xs font-bold hover:opacity-90 transition-opacity cursor-pointer flex items-center justify-center gap-2 shadow-xs"
              >
                <Archive size={15} weight="bold" />
                <span>Mark as Lost & Archive Record</span>
              </button>
            </div>

            {/* Option 2: Permanent Delete with Tombstone */}
            <div className="rounded-xl border border-border bg-card p-4 flex flex-col gap-2">
              <div className="flex items-center gap-2">
                <Trash size={16} className="text-destructive" />
                <span className="text-xs font-bold text-foreground">
                  Permanent Delete (Hard Erase)
                </span>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Permanently purges the lead record. An immutable regulatory tombstone will be recorded in the audit log.
              </p>
              <button
                type="button"
                onClick={() => onPermanentDelete(lead)}
                className="mt-2 w-full py-2 px-4 rounded-lg border border-destructive/30 bg-destructive/10 text-destructive text-xs font-bold hover:bg-destructive/20 transition-colors cursor-pointer flex items-center justify-center gap-2"
              >
                <Trash size={15} />
                <span>Permanently Delete Lead</span>
              </button>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-border bg-muted/10 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg text-xs font-semibold text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
