import { useState, useMemo, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import {
  X,
  FileText,
  Calculator,
  UserPlus,
  NotePencil,
  ArrowsLeftRight,
  CurrencyDollar,
  MapPin,
  WarningCircle,
  CheckCircle,
  CaretDown,
  Check,
  ShieldCheck,
  CalendarBlank,
  Printer,
  Sparkle,
} from "@phosphor-icons/react";
import useAppStore from "../../store/useAppStore";
import { useSettings } from "../../SettingsContext";
import { useCurrency } from "../../hooks/useCurrency";
import { calculateProRataPremium } from "../../utils/documentStudio.js";
import DateField from "../ui/DateField";
import { formatDateHuman } from "../../utils/formatDate.js";

const ENDORSEMENT_TYPES = [
  { value: "ADD_DRIVER", label: "Add Named Driver", icon: UserPlus, desc: "Add additional authorized drivers to motor coverage" },
  { value: "REPLACE_VEHICLE", label: "Vehicle Swap / Substitution", icon: ArrowsLeftRight, desc: "Replace insured vehicle with new registration specs" },
  { value: "SUM_INSURED_CHANGE", label: "Sum Insured Adjustment", icon: CurrencyDollar, desc: "Increase or decrease asset limit of liability" },
  { value: "ADDRESS_CHANGE", label: "Risk Address Alteration", icon: MapPin, desc: "Update risk premises, registered office, or billing address" },
  { value: "CANCELLATION", label: "Mid-Term Policy Cancellation", icon: WarningCircle, desc: "Cancel policy before term expiry with pro-rata refund" },
  { value: "GENERAL", label: "General Policy Variation", icon: FileText, desc: "General wording endorsement, clause, or interest addition" },
];

function CustomSelect({ label, required, value, onChange, placeholder, options = [] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (ref.current && !ref.current.contains(e.target)) {
        setOpen(false);
      }
    };
    if (open) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  const safeOptions = Array.isArray(options) ? options.filter(Boolean) : [];
  const selected = safeOptions.find((opt) => opt && String(opt.value) === String(value));

  return (
    <div className="flex flex-col gap-1.5 relative w-full" ref={ref}>
      {label && (
        <label className="text-xs font-semibold text-foreground flex items-center gap-1">
          {label} {required && <span className="text-rose-500">*</span>}
        </label>
      )}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`w-full flex items-center justify-between rounded-xl border bg-card px-3.5 py-2.5 text-xs text-left transition-all cursor-pointer outline-none shadow-xs ${
          open
            ? "border-primary ring-2 ring-primary/20 shadow-md"
            : "border-border hover:border-primary/50 text-foreground"
        }`}
      >
        <span className={`truncate font-medium ${selected ? "text-foreground font-semibold" : "text-muted-foreground"}`}>
          {selected ? selected.label : placeholder || "-- Select --"}
        </span>
        <CaretDown
          size={14}
          className={`text-muted-foreground transition-transform duration-200 shrink-0 ml-2 ${
            open ? "rotate-180 text-primary" : ""
          }`}
        />
      </button>

      {open && (
        <div
          className="absolute top-[calc(100%+4px)] left-0 right-0 z-[100] max-h-60 overflow-y-auto rounded-xl border border-border bg-card shadow-2xl py-1 divide-y divide-border/20 animate-in fade-in zoom-in-95 duration-150"
          style={{ backgroundColor: "hsl(var(--card))" }}
        >
          {safeOptions.map((opt, idx) => {
            const isSelected = String(opt.value) === String(value);
            return (
              <button
                key={`${opt.value}-${idx}`}
                type="button"
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full px-3.5 py-2.5 text-xs flex items-center justify-between text-left cursor-pointer transition-colors border-none ${
                  isSelected
                    ? "bg-primary/15 text-primary font-semibold"
                    : "text-foreground hover:bg-muted/60"
                }`}
              >
                <div className="flex items-center gap-2">
                  {opt.icon && <opt.icon size={15} className="text-primary shrink-0" />}
                  <div>
                    <div className="font-medium text-foreground">{opt.label}</div>
                    {opt.desc && <div className="text-[10px] text-muted-foreground">{opt.desc}</div>}
                  </div>
                </div>
                {isSelected && <Check size={14} weight="bold" className="text-primary shrink-0 ml-2" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function EndorsementModal({
  isOpen,
  onClose = () => {},
  policy: initialPolicy,
  client: initialClient,
  policies = [],
  clients = [],
  onSuccess,
}) {
  const { fmt, symbol } = useCurrency();
  const { settings, regionPreset } = useSettings();
  const addEndorsement = useAppStore((s) => s.addEndorsement);
  const showNotification = useAppStore((s) => s.showNotification);
  const storePolicies = useAppStore((s) => s.policies);
  const storeClients = useAppStore((s) => s.clients);
  const getEndorsementsByPolicyId = useAppStore((s) => s.getEndorsementsByPolicyId);

  const availablePolicies = useMemo(() => {
    const list = Array.isArray(policies) && policies.length > 0 ? policies : storePolicies || [];
    return list.filter((p) => p && p.id);
  }, [policies, storePolicies]);

  const availableClients = useMemo(() => {
    return Array.isArray(clients) && clients.length > 0 ? clients : storeClients || [];
  }, [clients, storeClients]);

  const [selectedPolicyId, setSelectedPolicyId] = useState(() => initialPolicy?.id || "");

  useEffect(() => {
    if (initialPolicy?.id) {
      setSelectedPolicyId(initialPolicy.id);
    } else if (availablePolicies.length > 0 && !selectedPolicyId) {
      setSelectedPolicyId(availablePolicies[0]?.id || "");
    }
  }, [initialPolicy?.id, availablePolicies]);

  const policy = useMemo(() => {
    if (initialPolicy?.id && (!selectedPolicyId || selectedPolicyId === initialPolicy.id)) {
      return initialPolicy;
    }
    return availablePolicies.find((p) => String(p.id) === String(selectedPolicyId)) || initialPolicy || null;
  }, [initialPolicy, selectedPolicyId, availablePolicies]);

  const client = useMemo(() => {
    if (initialClient) return initialClient;
    if (!policy?.clientId) return null;
    return availableClients.find((c) => String(c.id) === String(policy.clientId)) || null;
  }, [initialClient, policy, availableClients]);

  const [endorsementType, setEndorsementType] = useState("ADD_DRIVER");
  const [effectiveDate, setEffectiveDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [reason, setReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Pro-rata premium inputs
  const [annualPremiumAdjustment, setAnnualPremiumAdjustment] = useState(0); // Delta annual premium (+ for AP, - for RP)
  const [deltaSumInsured, setDeltaSumInsured] = useState(0);

  // Driver fields
  const [driverName, setDriverName] = useState("");
  const [driverIdNumber, setDriverIdNumber] = useState("");
  const [driverDob, setDriverDob] = useState("");
  const [driverExperience, setDriverExperience] = useState("3");
  const [driverRelationship, setDriverRelationship] = useState("Insured / Policyholder");

  // Vehicle swap fields
  const [newRegPlate, setNewRegPlate] = useState("");
  const [newMakeModel, setNewMakeModel] = useState("");
  const [newMfgYear, setNewMfgYear] = useState(new Date().getFullYear().toString());
  const [newEngineCc, setNewEngineCc] = useState("1500");
  const [newVehicleSumInsured, setNewVehicleSumInsured] = useState("");

  // Address change fields
  const [newAddress, setNewAddress] = useState("");
  const [newCity, setNewCity] = useState("");
  const [newPostalCode, setNewPostalCode] = useState("");

  // Cancellation fields
  const [cancellationReason, setCancellationReason] = useState("Sold Vehicle / Asset Disposed");

  // Document Numbering State
  const [endorsementNo, setEndorsementNo] = useState("");
  const [isEditingDocNo, setIsEditingDocNo] = useState(false);

  // Auto-calculate sequential document numbering (e.g. END-POL-MY-2026-0001-01, -02)
  useEffect(() => {
    if (policy?.id) {
      const polRef = policy.policyNumber || policy.policyNo || policy.id || "POL";
      if (getEndorsementsByPolicyId) {
        getEndorsementsByPolicyId(policy.id)
          .then((existing) => {
            const count = Array.isArray(existing) ? existing.length : 0;
            const seq = String(count + 1).padStart(2, "0");
            setEndorsementNo(`END-${polRef}-${seq}`);
          })
          .catch(() => {
            setEndorsementNo(`END-${polRef}-01`);
          });
      } else {
        setEndorsementNo(`END-${polRef}-01`);
      }
    }
  }, [policy?.id, getEndorsementsByPolicyId]);

  // Reset form fields when opened
  useEffect(() => {
    if (isOpen) {
      setAnnualPremiumAdjustment(0);
      setDeltaSumInsured(0);
      setDriverName("");
      setDriverIdNumber("");
      setDriverDob("");
      setDriverExperience("3");
      setDriverRelationship("Insured / Policyholder");
      setNewRegPlate("");
      setNewMakeModel("");
      setNewVehicleSumInsured("");
      setNewAddress("");
      setNewCity("");
      setNewPostalCode("");
      setReason("");
      setIsEditingDocNo(false);
      setEffectiveDate(new Date().toISOString().split("T")[0]);
    }
  }, [isOpen]);

  const policyInception = policy?.inceptionDate || policy?.startDate || policy?.effectiveDate || new Date().toISOString().split("T")[0];
  const policyExpiry = policy?.expiryDate || policy?.endDate || new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split("T")[0];
  const currentGross = Number(policy?.grossPremium || policy?.premium || policy?.annualPremium || 0);
  const currentSumInsured = Number(policy?.sumInsured || policy?.sum_insured || 0);
  const commissionRate = Number(policy?.commissionRate || policy?.commission_rate || 15);
  const taxRate = Number(regionPreset?.taxRate ?? settings?.taxRate ?? 0.08);

  // Live Pro-Rata Calendar Calculation
  const proRataCalculation = useMemo(() => {
    return calculateProRataPremium(
      annualPremiumAdjustment,
      policyInception,
      policyExpiry,
      effectiveDate
    );
  }, [annualPremiumAdjustment, policyInception, policyExpiry, effectiveDate]);

  const proRataAmount = proRataCalculation.proRataAmount;
  const isAdditional = proRataAmount >= 0;
  const absProRata = Math.abs(proRataAmount);
  const taxAmount = Math.round(absProRata * taxRate * 100) / 100;
  const totalFinancialImpact = isAdditional ? absProRata + taxAmount : absProRata;
  const commissionAdjustment = Math.round(absProRata * (commissionRate / 100) * 100) / 100;

  // Auto set delta premium for vehicle swap or cancellation
  useEffect(() => {
    if (endorsementType === "CANCELLATION") {
      // Full remaining term refund
      setAnnualPremiumAdjustment(-currentGross);
    }
  }, [endorsementType, currentGross]);

  // Keyboard escape listener (must be called unconditionally with all hooks)
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!policy?.id) {
      showNotification?.("Please select an active policy to endorse.", "warning");
      return;
    }
    setIsSubmitting(true);

    try {
      let changesSummary = "";
      if (endorsementType === "ADD_DRIVER") {
        changesSummary = `Added named driver: ${driverName} (ID: ${driverIdNumber}, Exp: ${driverExperience} yrs, Rel: ${driverRelationship})`;
      } else if (endorsementType === "REPLACE_VEHICLE") {
        changesSummary = `Vehicle substitution: Plate ${newRegPlate}, ${newMakeModel} (${newMfgYear}, ${newEngineCc}cc). New Sum Insured: ${newVehicleSumInsured || currentSumInsured}`;
      } else if (endorsementType === "SUM_INSURED_CHANGE") {
        changesSummary = `Sum Insured adjusted from ${currentSumInsured} to ${Number(currentSumInsured) + Number(deltaSumInsured)} (Delta: ${deltaSumInsured})`;
      } else if (endorsementType === "ADDRESS_CHANGE") {
        changesSummary = `Risk / Postal Address relocated to: ${newAddress}, ${newCity} ${newPostalCode}`;
      } else if (endorsementType === "CANCELLATION") {
        changesSummary = `Policy surrendered / cancelled. Reason: ${cancellationReason}. Effective pro-rata surrender date: ${effectiveDate}`;
      } else {
        changesSummary = reason || "General policy wording / clause amendment";
      }

      const docNo = endorsementNo || `END-${policy.policyNumber || policy.policyNo || policy.id}-01`;

      const payload = {
        policyId: policy.id,
        endorsementNo: docNo,
        endorsementType,
        effectiveDate,
        expiryDate: policyExpiry,
        proRataDays: proRataCalculation.remainingDays,
        deltaSumInsured: Number(deltaSumInsured) || 0,
        additionalPremium: isAdditional ? absProRata : 0,
        returnPremium: !isAdditional ? absProRata : 0,
        commissionAdjustment,
        taxAdjustment: taxAmount,
        totalDue: totalFinancialImpact,
        status: "Active",
        reason: reason || changesSummary,
        changesSummary,
        notes: `Endorsement recorded via PelSure MTA Wizard on ${formatDateHuman(new Date())}`,
      };

      const saved = await addEndorsement(payload);

      showNotification?.(`Endorsement ${docNo} registered and posted to General Ledger.`, "success");
      onSuccess?.(saved, policy);
      onClose();
    } catch (err) {
      console.error("[EndorsementModal] Endorsement failed:", err);
      showNotification?.("Failed to register endorsement. Please check required fields.", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  const modalContent = (
    <div
      className="fixed inset-0 z-[150] flex items-center justify-center p-4 sm:p-6 animate-in fade-in duration-200"
      style={{ backgroundColor: "rgba(0, 0, 0, 0.75)", backdropFilter: "blur(8px)" }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl border border-border bg-card shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
        style={{ backgroundColor: "hsl(var(--card))" }}
      >
        {/* ── Modal Header ── */}
        <div className="shrink-0 flex items-center justify-between border-b border-border px-6 py-4 bg-muted/30">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <NotePencil size={20} weight="bold" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-foreground">Mid-Term Endorsement (MTA) Wizard</h2>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                {policy ? (
                  <>
                    Policy: <strong className="text-foreground">{policy.policyNumber || policy.policyNo || policy.id}</strong> · Client: {client?.displayName || policy.clientName || "Policyholder"}
                  </>
                ) : (
                  "Select an active underwritten policy to configure mid-term alteration"
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors border-none bg-transparent cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* ── Modal Body ── */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Policy Selector (when opened without a pre-selected policy) */}
          {!initialPolicy && (
            <div className="p-4 rounded-xl border border-primary/30 bg-primary/5 space-y-2">
              <label className="block text-xs font-bold text-foreground">
                Select Policy to Endorse <span className="text-destructive">*</span>
              </label>
              <CustomSelect
                value={selectedPolicyId}
                onChange={setSelectedPolicyId}
                placeholder="— Search or select policy to alter —"
                options={availablePolicies.map((p) => {
                  const cName = p.clientName || availableClients.find((c) => String(c.id) === String(p.clientId))?.displayName || "Client";
                  const polNo = p.policyNumber || p.policyNo || p.id;
                  const carrier = p.carrier || p.insurer || "Carrier";
                  return {
                    value: p.id,
                    label: `${polNo} — ${cName} (${carrier} · ${fmt(p.premium || p.grossPremium || 0)})`,
                  };
                })}
              />
            </div>
          )}
          {/* Row 1: Endorsement Category & Effective Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <CustomSelect
              label="Endorsement Category"
              required
              value={endorsementType}
              onChange={setEndorsementType}
              options={ENDORSEMENT_TYPES}
            />

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-foreground flex items-center gap-1">
                Effective Date of Change <span className="text-rose-500">*</span>
              </label>
              <DateField
                value={effectiveDate}
                onChange={setEffectiveDate}
                placeholder="YYYY-MM-DD"
              />
            </div>
          </div>

          {/* ── Dynamic Category Forms ── */}
          <div className="rounded-xl border border-border/80 bg-background/50 p-4 space-y-4">
            {endorsementType === "ADD_DRIVER" && (
              <div className="space-y-3.5">
                <div className="text-xs font-bold text-foreground flex items-center gap-1.5">
                  <UserPlus size={16} className="text-primary" /> Additional Driver Particulars
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-medium text-muted-foreground">Driver Full Name *</label>
                    <input
                      type="text"
                      required
                      value={driverName}
                      onChange={(e) => setDriverName(e.target.value)}
                      placeholder="e.g. Sarah Jenkins"
                      className="mt-1 w-full rounded-lg border border-border bg-card px-3 py-2 text-xs text-foreground outline-none focus:border-primary"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-muted-foreground">NRIC / Driving License No *</label>
                    <input
                      type="text"
                      required
                      value={driverIdNumber}
                      onChange={(e) => setDriverIdNumber(e.target.value)}
                      placeholder="e.g. S9876543A"
                      className="mt-1 w-full rounded-lg border border-border bg-card px-3 py-2 text-xs text-foreground font-mono outline-none focus:border-primary"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="text-[11px] font-medium text-muted-foreground">Date of Birth</label>
                    <DateField
                      value={driverDob}
                      onChange={setDriverDob}
                      placeholder="YYYY-MM-DD"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-muted-foreground">Driving Experience (Yrs)</label>
                    <input
                      type="number"
                      min="0"
                      value={driverExperience}
                      onChange={(e) => setDriverExperience(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-border bg-card px-3 py-2 text-xs text-foreground outline-none focus:border-primary"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-muted-foreground">Relationship</label>
                    <input
                      type="text"
                      value={driverRelationship}
                      onChange={(e) => setDriverRelationship(e.target.value)}
                      placeholder="Spouse / Employee / Named"
                      className="mt-1 w-full rounded-lg border border-border bg-card px-3 py-2 text-xs text-foreground outline-none focus:border-primary"
                    />
                  </div>
                </div>
              </div>
            )}

            {endorsementType === "REPLACE_VEHICLE" && (
              <div className="space-y-3.5">
                <div className="text-xs font-bold text-foreground flex items-center gap-1.5">
                  <ArrowsLeftRight size={16} className="text-primary" /> Vehicle Substitution Specifications
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-medium text-muted-foreground">New Registration Plate No *</label>
                    <input
                      type="text"
                      required
                      value={newRegPlate}
                      onChange={(e) => setNewRegPlate(e.target.value)}
                      placeholder="e.g. WXY 8899"
                      className="mt-1 w-full rounded-lg border border-border bg-card px-3 py-2 text-xs text-foreground font-mono font-bold outline-none focus:border-primary"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-muted-foreground">Make & Model *</label>
                    <input
                      type="text"
                      required
                      value={newMakeModel}
                      onChange={(e) => setNewMakeModel(e.target.value)}
                      placeholder="e.g. Toyota Camry 2.5V"
                      className="mt-1 w-full rounded-lg border border-border bg-card px-3 py-2 text-xs text-foreground outline-none focus:border-primary"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="text-[11px] font-medium text-muted-foreground">Mfg Year</label>
                    <input
                      type="number"
                      value={newMfgYear}
                      onChange={(e) => setNewMfgYear(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-border bg-card px-3 py-2 text-xs text-foreground outline-none focus:border-primary"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-muted-foreground">Engine Capacity (CC)</label>
                    <input
                      type="number"
                      value={newEngineCc}
                      onChange={(e) => setNewEngineCc(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-border bg-card px-3 py-2 text-xs text-foreground outline-none focus:border-primary"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-muted-foreground">New Vehicle Sum Insured ({symbol})</label>
                    <input
                      type="number"
                      value={newVehicleSumInsured}
                      onChange={(e) => setNewVehicleSumInsured(e.target.value)}
                      placeholder={currentSumInsured ? String(currentSumInsured) : "100000"}
                      className="mt-1 w-full rounded-lg border border-border bg-card px-3 py-2 text-xs text-foreground font-mono outline-none focus:border-primary"
                    />
                  </div>
                </div>
              </div>
            )}

            {endorsementType === "SUM_INSURED_CHANGE" && (
              <div className="space-y-3.5">
                <div className="text-xs font-bold text-foreground flex items-center gap-1.5">
                  <CurrencyDollar size={16} className="text-primary" /> Sum Insured / Liability Limit Variation
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="text-[11px] font-medium text-muted-foreground">Current Sum Insured</label>
                    <div className="mt-1 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs font-mono font-bold text-foreground">
                      {fmt(currentSumInsured)}
                    </div>
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-muted-foreground">Delta Adjustment (+ / -)</label>
                    <input
                      type="number"
                      value={deltaSumInsured}
                      onChange={(e) => setDeltaSumInsured(Number(e.target.value))}
                      placeholder="+25000 or -10000"
                      className="mt-1 w-full rounded-lg border border-border bg-card px-3 py-2 text-xs text-foreground font-mono font-bold outline-none focus:border-primary"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-muted-foreground">New Revised Sum Insured</label>
                    <div className="mt-1 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-xs font-mono font-bold text-primary">
                      {fmt(Number(currentSumInsured) + Number(deltaSumInsured))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {endorsementType === "ADDRESS_CHANGE" && (
              <div className="space-y-3.5">
                <div className="text-xs font-bold text-foreground flex items-center gap-1.5">
                  <MapPin size={16} className="text-primary" /> Risk Location / Postal Address Relocation
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="text-[11px] font-medium text-muted-foreground">New Street / Building Address *</label>
                    <input
                      type="text"
                      required
                      value={newAddress}
                      onChange={(e) => setNewAddress(e.target.value)}
                      placeholder="e.g. Unit 12-05, Tower B, Business Bay"
                      className="mt-1 w-full rounded-lg border border-border bg-card px-3 py-2 text-xs text-foreground outline-none focus:border-primary"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-muted-foreground">City / State</label>
                    <input
                      type="text"
                      value={newCity}
                      onChange={(e) => setNewCity(e.target.value)}
                      placeholder="City / Region"
                      className="mt-1 w-full rounded-lg border border-border bg-card px-3 py-2 text-xs text-foreground outline-none focus:border-primary"
                    />
                  </div>
                </div>
              </div>
            )}

            {endorsementType === "CANCELLATION" && (
              <div className="space-y-3.5">
                <div className="text-xs font-bold text-foreground flex items-center gap-1.5">
                  <WarningCircle size={16} className="text-rose-500" /> Policy Cancellation Terms & Surrender Reason
                </div>
                <div className="grid grid-cols-1 gap-3">
                  <div>
                    <label className="text-[11px] font-medium text-muted-foreground">Reason for Cancellation *</label>
                    <input
                      type="text"
                      required
                      value={cancellationReason}
                      onChange={(e) => setCancellationReason(e.target.value)}
                      placeholder="e.g. Asset sold to third party / Policyholder relocated"
                      className="mt-1 w-full rounded-lg border border-border bg-card px-3 py-2 text-xs text-foreground outline-none focus:border-primary"
                    />
                  </div>
                </div>
              </div>
            )}

            <div>
              <label className="text-[11px] font-medium text-muted-foreground">Endorsement Notes / Underwriting Reason</label>
              <textarea
                rows={2}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Provide internal broking notes or carrier reason for the alteration..."
                className="mt-1 w-full rounded-lg border border-border bg-card px-3 py-2 text-xs text-foreground outline-none focus:border-primary resize-none"
              />
            </div>
          </div>

          {/* ── Pro-Rata Calendar Calculator Section ── */}
          <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Calculator size={18} className="text-primary" />
                <span className="text-xs font-bold text-foreground">Pro-Rata Calendar Financial Engine</span>
              </div>
              <span className="text-[11px] font-mono text-muted-foreground">
                Term: {policyInception} &rarr; {policyExpiry} ({proRataCalculation.totalDays} days)
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-[11px] font-semibold text-foreground flex items-center justify-between">
                  <span>Annualized Premium Adjustment ({symbol})</span>
                  <span className="text-muted-foreground text-[10px]">Positive = Addition, Negative = Refund</span>
                </label>
                <div className="relative mt-1">
                  <input
                    type="number"
                    step="0.01"
                    value={annualPremiumAdjustment}
                    onChange={(e) => setAnnualPremiumAdjustment(Number(e.target.value))}
                    className="w-full rounded-lg border border-border bg-card px-3 py-2 text-xs font-mono font-bold text-foreground outline-none focus:border-primary"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-lg bg-card/80 border border-border p-2 text-center">
                  <div className="text-[10px] text-muted-foreground">Elapsed</div>
                  <div className="text-xs font-mono font-bold text-foreground mt-0.5">{proRataCalculation.elapsedDays}d</div>
                </div>
                <div className="rounded-lg bg-card/80 border border-border p-2 text-center">
                  <div className="text-[10px] text-muted-foreground">Remaining</div>
                  <div className="text-xs font-mono font-bold text-primary mt-0.5">{proRataCalculation.remainingDays}d</div>
                </div>
                <div className="rounded-lg bg-card/80 border border-border p-2 text-center">
                  <div className="text-[10px] text-muted-foreground">Factor</div>
                  <div className="text-xs font-mono font-bold text-foreground mt-0.5">
                    {Math.round(proRataCalculation.proRataFactor * 100)}%
                  </div>
                </div>
              </div>
            </div>

            {/* Financial Totals Breakdown */}
            <div className="rounded-lg border border-border bg-card p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Pro-Rata Net Premium Adjustment:</span>
                <span className={`font-mono font-bold ${isAdditional ? "text-purple-400" : "text-emerald-400"}`}>
                  {isAdditional ? "+" : "-"}{fmt(absProRata)}
                </span>
              </div>
              {taxAmount > 0 && (
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Applicable Tax ({(taxRate * 100).toFixed(0)}%):</span>
                  <span className="font-mono text-muted-foreground">+{fmt(taxAmount)}</span>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Brokerage Commission Adjustment ({commissionRate}%):</span>
                <span className="font-mono text-muted-foreground">{fmt(commissionAdjustment)}</span>
              </div>
              <div className="border-t border-border pt-2 flex items-center justify-between font-bold text-sm">
                <span className="text-foreground">
                  {isAdditional ? "Net Additional Premium Payable (Debit Note):" : "Net Return Premium Refundable (Credit Note):"}
                </span>
                <span className={`font-mono ${isAdditional ? "text-purple-400" : "text-emerald-400"}`}>
                  {fmt(totalFinancialImpact)}
                </span>
              </div>
            </div>
          </div>

          {/* ── Document Numbering & Audit Reference Controller ── */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs bg-muted/20 rounded-xl p-3.5 border border-border">
            <div className="flex items-center gap-2.5">
              <ShieldCheck size={18} className="text-purple-400 shrink-0" />
              <div>
                <span className="font-bold text-foreground block">Endorsement Document Number</span>
                <span className="text-[11px] text-muted-foreground">Official sequential audit reference stamped on Endorsement Schedule PDF</span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {isEditingDocNo ? (
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={endorsementNo}
                    onChange={(e) => setEndorsementNo(e.target.value)}
                    className="h-8 px-2.5 rounded-lg border border-purple-500/50 bg-background font-mono text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-purple-500"
                    placeholder="e.g. END-POL-01"
                  />
                  <button
                    type="button"
                    onClick={() => setIsEditingDocNo(false)}
                    className="h-8 px-3 rounded-lg bg-purple-600 text-white text-xs font-semibold cursor-pointer border-none"
                  >
                    Done
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-xs text-purple-400 bg-purple-500/10 px-2.5 py-1 rounded-md border border-purple-500/20">
                    {endorsementNo || "END-POL-01"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsEditingDocNo(true)}
                    className="text-[11px] text-muted-foreground hover:text-foreground underline cursor-pointer bg-transparent border-none"
                  >
                    Edit / Override
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* ── Modal Footer ── */}
          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded-xl border border-border bg-card px-4 py-2.5 text-xs font-semibold text-foreground hover:bg-muted transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-xs font-bold text-primary-foreground hover:opacity-90 shadow-md transition-all cursor-pointer border-none disabled:opacity-50"
            >
              <CheckCircle size={16} weight="bold" />
              {isSubmitting ? "Recording Endorsement..." : "Confirm & Endorse Policy"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalContent, document.body) : modalContent;
}
