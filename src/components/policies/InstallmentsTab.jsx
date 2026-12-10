import { useState, useMemo, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import {
  CurrencyDollar,
  CalendarBlank,
  CheckCircle,
  Clock,
  WarningCircle,
  WhatsappLogo,
  Receipt,
  Sparkle,
  ArrowsClockwise,
  Plus,
  ShieldCheck,
  CaretDown,
  Check,
  X,
  Bank,
  Hash,
} from "@phosphor-icons/react";
import useAppStore from "../../store/useAppStore";
import { useCurrency } from "../../hooks/useCurrency";
import { openExternalUrl } from "../../utils/openExternalUrl.js";

const PLAN_OPTIONS = [
  { value: "QUARTERLY", label: "Quarterly Split (4x Payments every 90 days)" },
  { value: "SEMI_ANNUAL", label: "Semi-Annual Split (2x Payments every 180 days)" },
  { value: "MONTHLY_10", label: "Monthly Financing (10x Installments)" },
  { value: "MONTHLY_12", label: "Monthly Financing (12x Installments)" },
];

export default function InstallmentsTab({ client, policies = [], settings = {}, fmt = (v) => `$${v}` }) {
  const { symbol } = useCurrency();
  const showNotification = useAppStore((s) => s.showNotification);
  const getPolicyInstallments = useAppStore((s) => s.getPolicyInstallments);
  const updateInstallmentStatus = useAppStore((s) => s.updateInstallmentStatus);
  const generatePolicyInstallments = useAppStore((s) => s.generatePolicyInstallments);

  const [installments, setInstallments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedPolicyId, setSelectedPolicyId] = useState("all");
  const [filterOpen, setFilterOpen] = useState(false);
  const filterRef = useRef(null);
  const [generatingForPolicy, setGeneratingForPolicy] = useState(null);
  const [chosenPlan, setChosenPlan] = useState("QUARTERLY");
  const [isGenerating, setIsGenerating] = useState(false);
  const [paymentModalInst, setPaymentModalInst] = useState(null);
  const [isConfirmingPayment, setIsConfirmingPayment] = useState(false);

  useEffect(() => {
    const handleOutside = (e) => {
      if (filterRef.current && !filterRef.current.contains(e.target)) {
        setFilterOpen(false);
      }
    };
    if (filterOpen) {
      document.addEventListener("mousedown", handleOutside);
    }
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [filterOpen]);

  useEffect(() => {
    if (!generatingForPolicy) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") setGeneratingForPolicy(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [generatingForPolicy]);

  const clientPolicies = useMemo(() => {
    return Array.isArray(policies)
      ? policies.filter((p) => p && String(p.clientId) === String(client?.id))
      : [];
  }, [policies, client?.id]);

  const loadAllInstallments = async () => {
    setLoading(true);
    try {
      const allResults = [];
      for (const pol of clientPolicies) {
        if (pol?.id) {
          const list = await getPolicyInstallments(pol.id);
          if (Array.isArray(list)) {
            allResults.push(...list.map((item) => ({ ...item, policyRef: pol })));
          }
        }
      }
      // Sort by due date ascending
      allResults.sort((a, b) => new Date(a.dueDate || 0) - new Date(b.dueDate || 0));
      setInstallments(allResults);
    } catch (err) {
      console.error("[InstallmentsTab] Failed to fetch installments:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAllInstallments();
  }, [clientPolicies]);

  // Filtered installments
  const filteredInstallments = useMemo(() => {
    if (selectedPolicyId === "all") return installments;
    return installments.filter((item) => String(item.policyId) === String(selectedPolicyId));
  }, [installments, selectedPolicyId]);

  // Aggregate financial metrics
  const metrics = useMemo(() => {
    let totalPortfolio = 0;
    let totalPaid = 0;
    let totalOverdue = 0;
    let totalPending = 0;
    const today = new Date().toISOString().split("T")[0];

    installments.forEach((inst) => {
      const amt = Number(inst.amount || 0);
      totalPortfolio += amt;
      const st = String(inst.status || "Pending").toLowerCase();

      if (st === "paid") {
        totalPaid += amt;
      } else if (inst.dueDate && inst.dueDate < today) {
        totalOverdue += amt;
      } else {
        totalPending += amt;
      }
    });

    return { totalPortfolio, totalPaid, totalOverdue, totalPending };
  }, [installments]);

  const handleMarkPaid = async (installment) => {
    try {
      await updateInstallmentStatus(installment.id, "Paid");
      showNotification?.(`Installment ${installment.installmentNo || installment.id} marked as Paid.`, "success");
      await loadAllInstallments();
    } catch (err) {
      console.error("[InstallmentsTab] Mark paid failed:", err);
      showNotification?.("Failed to update installment status.", "error");
    }
  };

  const handleSendWhatsAppReminder = (installment) => {
    const rawPhone = client?.whatsapp || client?.phone || "";
    const cleanPhone = rawPhone.replace(/\D/g, "");
    if (!cleanPhone) {
      showNotification?.("Client does not have a valid WhatsApp or phone number recorded.", "warning");
      return;
    }

    const polNumber = installment.policyRef?.policyNumber || installment.policyRef?.policyNo || "Policy";
    const agencyName = settings.agencyName || settings.docAgencyName || "PelSure Agency";
    const msg = `Dear ${client.displayName || client.name || "Client"},\n\nThis is a polite reminder from ${agencyName} regarding your insurance installment schedule.\n\n*Policy Ref:* ${polNumber}\n*Milestone:* ${installment.installmentNo}\n*Amount Due:* ${fmt(installment.amount)}\n*Due Date:* ${installment.dueDate}\n\nPlease settle this installment to ensure uninterrupted coverage. Thank you!`;

    const encoded = encodeURIComponent(msg);
    const url = `https://wa.me/${cleanPhone}?text=${encoded}`;
    openExternalUrl(url);
  };

  const handleGenerateSchedule = async () => {
    if (!generatingForPolicy) return;
    setIsGenerating(true);

    try {
      const pol = generatingForPolicy;
      const totalAmount = Number(pol.totalPremium || pol.totalDue || pol.grossPremium || pol.premium || 0);
      const startDate = pol.effectiveDate || pol.inceptionDate || pol.startDate || new Date().toISOString().split("T")[0];
      const commRate = Number(pol.commissionRate || 0);
      const taxRate = Number(pol.taxRate || 0);

      await generatePolicyInstallments({
        policyId: pol.id,
        policyNumber: pol.policyNumber || pol.policyNo || pol.id,
        clientId: client.id,
        planType: chosenPlan,
        totalAmount,
        startDate,
        commissionRate: commRate,
        taxRate,
      });

      showNotification?.(`Installment schedule generated for ${pol.policyNumber || pol.id}.`, "success");
      setGeneratingForPolicy(null);
      await loadAllInstallments();
    } catch (err) {
      console.error("[InstallmentsTab] Failed to generate schedule:", err);
      showNotification?.("Failed to generate installment schedule.", "error");
    } finally {
      setIsGenerating(false);
    }
  };

  const todayStr = new Date().toISOString().split("T")[0];

  return (
    <div className="flex min-h-full w-full flex-col bg-background p-6 lg:p-8 space-y-6">
      {/* ── Top Header ── */}
      <div className="flex items-center justify-between border-b border-border pb-4 gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-lg font-bold text-foreground tracking-tight">Premium Installments & Split Financing</h2>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-primary/10 text-primary border border-primary/20">
              <Sparkle size={13} weight="bold" /> {installments.length} {installments.length === 1 ? "Milestone" : "Milestones"}
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Automated scheduled payment milestones, overdue tracking, and 1-tap client payment reminders.
          </p>
        </div>

        {/* Policy Filter Dropdown */}
        {clientPolicies.length > 1 && (
          <div className="flex items-center gap-2">
            <label className="text-xs text-muted-foreground font-medium">Filter Policy:</label>
            <div className="relative" ref={filterRef}>
              <button
                type="button"
                onClick={() => setFilterOpen(!filterOpen)}
                className="flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-1.5 text-xs text-foreground hover:border-primary/50 transition-colors shadow-2xs cursor-pointer"
              >
                <span>
                  {selectedPolicyId === "all"
                    ? `All Policies (${installments.length})`
                    : clientPolicies.find((p) => String(p.id) === String(selectedPolicyId))?.policyNumber ||
                      clientPolicies.find((p) => String(p.id) === String(selectedPolicyId))?.policyNo ||
                      selectedPolicyId}
                </span>
                <CaretDown size={12} className={`text-muted-foreground transition-transform ${filterOpen ? "rotate-180 text-primary" : ""}`} />
              </button>
              {filterOpen && (
                <div
                  className="absolute right-0 top-full mt-1.5 z-50 min-w-[220px] rounded-xl border border-border bg-card p-1 shadow-xl animate-in fade-in zoom-in-95 duration-150"
                  style={{ backgroundColor: "hsl(var(--card))" }}
                >
                  <button
                    type="button"
                    onClick={() => { setSelectedPolicyId("all"); setFilterOpen(false); }}
                    className={`w-full flex items-center justify-between px-3 py-2 text-xs rounded-lg text-left transition-colors cursor-pointer border-none ${selectedPolicyId === "all" ? "bg-primary/15 text-primary font-semibold" : "text-foreground hover:bg-muted/60"}`}
                  >
                    <span>All Policies ({installments.length})</span>
                    {selectedPolicyId === "all" && <Check size={14} className="text-primary" />}
                  </button>
                  {clientPolicies.map((p) => {
                    const isSelected = String(selectedPolicyId) === String(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => { setSelectedPolicyId(p.id); setFilterOpen(false); }}
                        className={`w-full flex items-center justify-between px-3 py-2 text-xs rounded-lg text-left transition-colors cursor-pointer border-none ${isSelected ? "bg-primary/15 text-primary font-semibold" : "text-foreground hover:bg-muted/60"}`}
                      >
                        <span className="truncate">{p.policyNumber || p.policyNo || p.id} ({p.carrier || p.insurer || "Carrier"})</span>
                        {isSelected && <Check size={14} className="text-primary shrink-0 ml-1.5" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ── Top Summary KPI Cards ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5 lg:gap-4 w-full">
        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Total Financed</span>
            <CurrencyDollar size={18} className="text-primary" />
          </div>
          <div className="text-xl font-bold text-foreground tracking-tight tabular-nums">
            {fmt(metrics.totalPortfolio)}
          </div>
          <div className="text-[11px] text-muted-foreground">All active schedule commitments</div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Collected / Paid</span>
            <CheckCircle size={18} className="text-emerald-500" />
          </div>
          <div className="text-xl font-bold text-emerald-500 tracking-tight tabular-nums">
            {fmt(metrics.totalPaid)}
          </div>
          <div className="text-[11px] text-emerald-600/80">Received into Trust / Carrier</div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Pending Balance</span>
            <Clock size={18} className="text-amber-500" />
          </div>
          <div className="text-xl font-bold text-amber-500 tracking-tight tabular-nums">
            {fmt(metrics.totalPending)}
          </div>
          <div className="text-[11px] text-muted-foreground">Future upcoming installments</div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Overdue Amount</span>
            <WarningCircle size={18} className="text-rose-500" />
          </div>
          <div className="text-xl font-bold text-rose-500 tracking-tight tabular-nums">
            {fmt(metrics.totalOverdue)}
          </div>
          <div className="text-[11px] text-rose-500/80">Passed scheduled due date</div>
        </div>
      </div>

      {/* ── Installments Ledger Table ── */}
      {filteredInstallments.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-8 text-center space-y-4 shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <CurrencyDollar size={24} />
          </div>
          <div>
            <h3 className="text-sm font-bold text-foreground">No Installment Schedules Recorded</h3>
            <p className="text-xs text-muted-foreground mt-1 max-w-md mx-auto">
              Policies for this client were registered as single lump-sum payments or have not been split into recurring installments.
            </p>
          </div>

          {clientPolicies.length > 0 && (
            <div className="pt-2">
              <button
                type="button"
                onClick={() => setGeneratingForPolicy(clientPolicies[0])}
                className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-primary-foreground hover:opacity-90 shadow-sm cursor-pointer border-none"
              >
                <Plus size={14} weight="bold" /> Split Policy into Installments
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-sm">
          <div className="overflow-x-auto w-full">
            <table className="w-full min-w-[840px] text-xs text-left border-collapse table-auto">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-muted-foreground font-semibold">
                  <th className="py-3.5 px-4 text-xs font-semibold whitespace-nowrap">Installment Ref</th>
                  <th className="py-3.5 px-4 text-xs font-semibold whitespace-nowrap">Policy & Underwriter</th>
                  <th className="py-3.5 px-4 text-xs font-semibold whitespace-nowrap">Due Date</th>
                  <th className="py-3.5 px-4 text-xs font-semibold whitespace-nowrap text-right">Milestone Amount</th>
                  <th className="py-3.5 px-4 text-xs font-semibold whitespace-nowrap text-right">Premium / Tax / Comm</th>
                  <th className="py-3.5 px-4 text-xs font-semibold whitespace-nowrap text-center">Status</th>
                  <th className="py-3.5 px-4 text-xs font-semibold whitespace-nowrap text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredInstallments.map((inst) => {
                  const pol = inst.policyRef || {};
                  const isPaid = String(inst.status).toLowerCase() === "paid";
                  const isOverdue = !isPaid && inst.dueDate && inst.dueDate < todayStr;
                  const amt = Number(inst.amount || 0);
                  const premPortion = Number(inst.premiumPortion || (amt * 0.92));
                  const taxPortion = Number(inst.taxPortion || (amt * 0.08));
                  const commPortion = Number(inst.commissionPortion || 0);

                  return (
                    <tr key={inst.id} className="hover:bg-muted/20 transition-colors">
                      {/* 1. Installment Ref */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-mono font-bold text-foreground text-sm">
                          {inst.installmentNo || `INST-${inst.sequence}`}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          Seq #{inst.sequence}
                        </div>
                      </td>

                      {/* 2. Policy & Underwriter */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-semibold text-foreground">
                          {pol.policyNumber || pol.policyNo || inst.policyId}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {pol.carrier || pol.insurer || "Carrier"} · {pol.policyType || "General"}
                        </div>
                      </td>

                      {/* 3. Due Date */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className={`font-mono text-xs ${isOverdue ? "text-rose-500 font-bold" : "text-foreground font-medium"}`}>
                          {inst.dueDate || "—"}
                        </div>
                        {isOverdue && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-500">
                            <WarningCircle size={12} weight="bold" /> Overdue
                          </span>
                        )}
                      </td>

                      {/* 4. Milestone Amount */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="font-mono font-bold text-foreground text-sm tabular-nums">
                          {fmt(amt)}
                        </div>
                      </td>

                      {/* 5. Breakdown */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap text-muted-foreground text-[11px] font-mono">
                        <div>Prem: {fmt(premPortion)}</div>
                        <div className="text-[10px]">Tax: {fmt(taxPortion)} {commPortion > 0 ? `· Comm: ${fmt(commPortion)}` : ""}</div>
                      </td>

                      {/* 6. Status Badge */}
                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                            isPaid
                              ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20"
                              : isOverdue
                              ? "bg-rose-500/10 text-rose-500 border-rose-500/20"
                              : "bg-amber-500/10 text-amber-500 border-amber-500/20"
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isPaid ? "bg-emerald-500" : isOverdue ? "bg-rose-500" : "bg-amber-500"
                            }`}
                          />
                          {isPaid ? "Paid" : isOverdue ? "Overdue" : "Pending"}
                        </span>
                      </td>

                      {/* 7. Actions */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          {!isPaid && (
                            <button
                              type="button"
                              onClick={() => setPaymentModalInst(inst)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500/20 text-xs font-semibold cursor-pointer transition-colors shadow-xs"
                              title="Record payment for this installment"
                            >
                              <CheckCircle size={13} weight="bold" /> Mark Paid
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleSendWhatsAppReminder(inst)}
                            className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-card border border-border hover:bg-emerald-500/10 hover:text-emerald-500 text-foreground transition-colors cursor-pointer shadow-xs"
                            title="Send WhatsApp Payment Reminder to Client"
                          >
                            <WhatsappLogo size={15} weight="fill" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── Generator Modal ── */}
      {generatingForPolicy && typeof document !== "undefined" && createPortal(
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setGeneratingForPolicy(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-2xl space-y-4 animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
            style={{ backgroundColor: "hsl(var(--card))" }}
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="font-bold text-foreground text-sm">
                Split Policy into Installments
              </div>
              <button
                type="button"
                onClick={() => setGeneratingForPolicy(null)}
                className="text-muted-foreground hover:text-foreground border-none bg-transparent cursor-pointer"
              >
                &times;
              </button>
            </div>

            <div className="text-xs text-muted-foreground">
              Policy: <strong className="text-foreground">{generatingForPolicy.policyNumber || generatingForPolicy.id}</strong>
              <br />
              Total Premium: <strong className="text-foreground">{fmt(generatingForPolicy.totalPremium || generatingForPolicy.premium || 0)}</strong>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-foreground">Select Payment Plan:</label>
              <div className="space-y-1.5">
                {PLAN_OPTIONS.map((plan) => (
                  <button
                    key={plan.value}
                    type="button"
                    onClick={() => setChosenPlan(plan.value)}
                    className={`w-full flex items-center justify-between p-3 rounded-xl border text-xs text-left cursor-pointer transition-colors ${
                      chosenPlan === plan.value
                        ? "border-primary bg-primary/10 text-primary font-semibold"
                        : "border-border bg-card text-foreground hover:bg-muted"
                    }`}
                  >
                    <span>{plan.label}</span>
                    {chosenPlan === plan.value && <Check size={14} weight="bold" />}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
              <button
                type="button"
                onClick={() => setGeneratingForPolicy(null)}
                className="px-4 py-2 rounded-xl border border-border bg-card text-xs font-medium text-foreground hover:bg-muted cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isGenerating}
                onClick={handleGenerateSchedule}
                className="px-4 py-2 rounded-xl bg-primary text-xs font-bold text-primary-foreground hover:opacity-90 cursor-pointer border-none"
              >
                {isGenerating ? "Generating..." : "Generate Schedule"}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ── Record Payment Modal ── */}
      {paymentModalInst && (
        <RecordInstallmentPaymentModal
          installment={paymentModalInst}
          client={client}
          settings={settings}
          fmt={fmt}
          symbol={symbol}
          isSaving={isConfirmingPayment}
          onClose={() => setPaymentModalInst(null)}
          onSave={async (paymentDetails) => {
            setIsConfirmingPayment(true);
            try {
              await updateInstallmentStatus(paymentModalInst.id, "Paid", undefined, paymentDetails);
              showNotification?.(`Installment ${paymentModalInst.installmentNo || paymentModalInst.id} marked as Paid.`, "success");
              setPaymentModalInst(null);
              await loadAllInstallments();
            } catch (err) {
              console.error("[InstallmentsTab] Record payment failed:", err);
              showNotification?.("Failed to record installment payment.", "error");
            } finally {
              setIsConfirmingPayment(false);
            }
          }}
        />
      )}
    </div>
  );
}

function InstallmentSelect({ label, value, onChange, options = [] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    if (open) document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [open]);

  const safeOptions = Array.isArray(options) ? options.filter(Boolean) : [];
  const selected = safeOptions.find((o) => o?.value === value) || safeOptions[0];

  return (
    <div className="flex flex-col gap-1.5 relative w-full" ref={ref}>
      {label && <label className="text-xs font-semibold text-foreground">{label}</label>}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`w-full flex items-center justify-between rounded-xl border bg-background px-3.5 py-2.5 text-xs text-left transition-all cursor-pointer outline-none shadow-xs ${
          open ? "border-primary ring-2 ring-primary/20 shadow-md" : "border-border hover:border-primary/50 text-foreground"
        }`}
      >
        <span className="truncate font-medium text-foreground">{selected?.label || value}</span>
        <CaretDown size={14} className={`text-muted-foreground transition-transform duration-200 shrink-0 ml-2 ${open ? "rotate-180 text-primary" : ""}`} />
      </button>

      {open && (
        <div
          className="absolute top-[calc(100%+4px)] left-0 right-0 z-[100] max-h-56 overflow-y-auto rounded-xl border border-border bg-card shadow-2xl py-1 divide-y divide-border/20 animate-in fade-in zoom-in-95 duration-150"
          style={{ backgroundColor: "hsl(var(--card))" }}
        >
          {safeOptions.map((opt, idx) => {
            const isSelected = opt.value === value;
            return (
              <button
                key={`${opt.value}-${idx}`}
                type="button"
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between px-3.5 py-2 text-xs text-left transition-colors cursor-pointer ${
                  isSelected ? "bg-primary/10 text-primary font-semibold" : "text-foreground hover:bg-muted"
                }`}
              >
                <span>{opt.label}</span>
                {isSelected && <Check size={13} weight="bold" className="text-primary shrink-0 ml-2" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function RecordInstallmentPaymentModal({ installment, client, settings, fmt, symbol, isSaving, onClose, onSave }) {
  const countryCode = String(settings?.countryCode || settings?.region || "MY").toUpperCase();
  const defaultMethods = useMemo(() => {
    if (countryCode === "MY") {
      return [
        { value: "FPX Online Banking", label: "FPX Online Banking" },
        { value: "DuitNow / QR Pay", label: "DuitNow / QR Pay" },
        { value: "Bank Wire / Transfer", label: "Bank Wire / Transfer" },
        { value: "JomPAY", label: "JomPAY" },
        { value: "Cheque Deposit", label: "Cheque Deposit" },
        { value: "Credit Card", label: "Credit Card" },
        { value: "Cash Payment", label: "Cash Payment" },
      ];
    }
    return [
      { value: "Bank Wire / Transfer", label: "Bank Wire / Transfer" },
      { value: "Credit Card", label: "Credit Card" },
      { value: "Cheque Deposit", label: "Cheque Deposit" },
      { value: "Cash Payment", label: "Cash Payment" },
    ];
  }, [countryCode]);

  const [amount, setAmount] = useState(installment?.amount || 0);
  const [paidDate, setPaidDate] = useState(new Date().toISOString().split("T")[0]);
  const [paymentMethod, setPaymentMethod] = useState(defaultMethods[0].value);
  const [bankReference, setBankReference] = useState("");
  const [notes, setNotes] = useState("");

  const polNo = installment.policyRef?.policyNumber || installment.policyRef?.policyNo || "Policy";
  const clientName = client?.displayName || client?.name || "Client";

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const handleSubmit = (e) => {
    e?.preventDefault();
    if (!amount || Number(amount) <= 0 || isSaving) return;
    onSave({
      amount: Number(amount),
      paidDate,
      paymentMethod,
      bankReference: bankReference.trim(),
      notes: notes.trim(),
    });
  };

  const modalJsx = (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={(e) => e.target === e.currentTarget && onClose?.()}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-border bg-card shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        style={{ backgroundColor: "hsl(var(--card))" }}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-6 py-4 bg-muted/20">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center border border-emerald-500/20">
              <CurrencyDollar size={18} weight="bold" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-foreground">Record Installment Payment</h3>
              <p className="text-xs text-muted-foreground font-mono mt-0.5">
                {installment.installmentNo} · {polNo} · {clientName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
          {/* Amount & Date */}
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-foreground">Amount Received ({symbol}) *</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-muted-foreground">
                  {symbol}
                </span>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background pl-10 pr-3.5 py-2.5 text-xs font-mono font-bold text-foreground focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-foreground">Date Received *</label>
              <input
                type="date"
                required
                value={paidDate}
                onChange={(e) => setPaidDate(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-xs text-foreground focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
              />
            </div>
          </div>

          {/* Payment Method */}
          <InstallmentSelect
            label="Payment Method / Mode *"
            value={paymentMethod}
            onChange={setPaymentMethod}
            options={defaultMethods}
          />

          {/* Bank Reference */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-foreground">Bank Reference / Transaction ID</label>
            <input
              type="text"
              placeholder="e.g. MBB-9812401, DUITNOW-77189, CHQ-00129"
              value={bankReference}
              onChange={(e) => setBankReference(e.target.value)}
              className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-xs font-mono text-foreground focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
            />
          </div>

          {/* Notes / Memo */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-foreground">Receipt Memo / Notes</label>
            <input
              type="text"
              placeholder="Optional payment remarks..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-xs text-foreground focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
            />
          </div>

          {/* Fiduciary Notice */}
          <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3.5 flex items-start gap-2.5 text-xs text-muted-foreground">
            <ShieldCheck size={16} className="text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <strong className="text-foreground font-semibold">General Ledger & Trust Accounting:</strong>
              <div className="mt-0.5 text-[11px] leading-relaxed">
                Deposits into <span className="font-mono text-emerald-400 font-bold">1010 Client Trust Bank Account</span> and credits <span className="font-mono text-cyan-400 font-bold">1200 Accounts Receivable</span> to clear client balance.
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="px-4 py-2.5 rounded-xl border border-border bg-card text-xs font-semibold text-foreground hover:bg-muted cursor-pointer transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving || !amount || Number(amount) <= 0}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-xs font-bold text-white cursor-pointer transition-colors shadow-xs flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <CheckCircle size={14} weight="bold" />
              <span>{isSaving ? "Recording..." : `Confirm Payment (${fmt(amount)})`}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalJsx, document.body) : modalJsx;
}
