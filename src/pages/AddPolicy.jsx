import { useEffect, useMemo, useState } from "react";
import { CalendarBlank, CurrencyDollar, FileText, IdentificationCard, User } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import useAppStore from "../store/useAppStore";
import { useSettings as useSettingsContext } from "../SettingsContext";
import FormField from "../components/shared/FormField";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../components/ui/card";
import { scrollToFirstError } from "../utils/validate";

const REGIONAL_POLICY_TYPES = {
  US: [
    "Commercial General Liability",
    "Commercial Property",
    "Workers' Compensation",
    "Commercial Auto",
    "Personal Auto",
    "Homeowners / Dwelling",
    "Umbrella / Excess",
    "Professional Liability (E&O)",
    "Inland Marine",
    "Cyber Liability",
    "Employee Benefits / Group Health",
    "Life / Term",
  ],
  MY: [
    "Motor",
    "Fire & Perils",
    "Industrial All Risk",
    "Public Liability",
    "Workmen Compensation / SOCSO",
    "Marine Cargo",
    "Employee Benefits",
    "Foreign Worker",
    "Personal Accident (PA)",
  ],
  DEFAULT: [
    "Motor",
    "Commercial Property",
    "General Liability",
    "Workers' Compensation",
    "Marine Cargo",
    "Employee Benefits",
    "Fire & Perils",
    "Personal Accident",
  ],
};

const POLICY_TYPE_OPTIONS = REGIONAL_POLICY_TYPES.DEFAULT;

const STATUS_OPTIONS = ["Active", "Expiring Soon", "Expired"];

const PAYMENT_PLAN_OPTIONS = [
  { value: "LUMP_SUM", label: "Single Lump Sum (100% Upfront)" },
  { value: "QUARTERLY", label: "Quarterly Split (4x Payments every 90 days)" },
  { value: "SEMI_ANNUAL", label: "Semi-Annual Split (2x Payments every 180 days)" },
  { value: "MONTHLY_10", label: "Monthly Financing (10x Installments)" },
  { value: "MONTHLY_12", label: "Monthly Financing (12x Installments)" },
];

function toNumber(value) {
  if (value === "" || value === null || value === undefined) return null;
  const parsed = Number(String(value).replace(/,/g, ""));
  return Number.isFinite(parsed) ? parsed : null;
}

function formatPercent(value) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? String(numeric) : "";
}

function formatMoney(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return "";
  return String(Math.round(numeric * 100) / 100);
}

function startOfDay(value) {
  if (!value) return null;
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function computePolicyStatus(expiryDate) {
  const expiry = startOfDay(expiryDate);
  if (!expiry) return "";

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const in30 = new Date(today);
  in30.setDate(in30.getDate() + 30);

  if (expiry < today) return "Expired";
  if (expiry <= in30) return "Expiring Soon";
  return "Active";
}

function getClientLabel(client) {
  if (!client) return "";
  return (
    client.displayName ||
    client.name ||
    client.fullName ||
    client.businessName ||
    `${client.firstName || ""} ${client.lastName || ""}`.trim() ||
    ""
  );
}

function createInitialForm(regionPreset) {
  return {
    client_id: "",
    policy_type: "",
    carrier: "",
    policy_number: "",
    carrier_policy_no: "",
    inception_date: "",
    expiry_date: "",
    sum_insured: "",
    gross_premium: "",
    commission_rate: "",
    commission_amount: "",
    tax_amount: "",
    total_premium: "",
    agent: "",
    status: "",
    notes: "",
    vehicle_registration: "",
    vehicle_make_model: "",
    payment_plan: "LUMP_SUM",
  };
}

function SectionCard({ icon, title, description, children }) {
  return (
    <Card className="overflow-hidden">
      <CardHeader className="border-b border-border bg-card/60">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            {icon}
          </div>
          <div className="min-w-0">
            <CardTitle>{title}</CardTitle>
            {description ? <CardDescription className="mt-1">{description}</CardDescription> : null}
          </div>
        </div>
      </CardHeader>
      <CardContent className="pt-5">
        {children}
      </CardContent>
    </Card>
  );
}

export default function AddPolicy() {
  const { t } = useTranslation();
  const { regionPreset } = useSettingsContext();
  const clients = useAppStore((s) => s.clients);
  const addPolicy = useAppStore((s) => s.addPolicy);
  const showNotification = useAppStore((s) => s.showNotification);
  const setActivePage = useAppStore((s) => s.setActivePage);

  const [form, setForm] = useState(() => createInitialForm(regionPreset));
  const [errors, setErrors] = useState({});

  const policyDraft = useAppStore((s) => s.policyDraft);

  useEffect(() => {
    setForm((prev) => ({
      ...prev,
      tax_rate: formatPercent((regionPreset?.taxRate ?? 0) * 100),
    }));
  }, [regionPreset]);

  useEffect(() => {
    if (policyDraft && policyDraft._revisionId !== form._revisionId) {
      const draftClientId = policyDraft.clientId || policyDraft.client_id || "";
      const draftClient = draftClientId ? (clients ?? []).find((c) => String(c.id) === String(draftClientId)) : null;
      const draftCarrier = policyDraft.carrier || draftClient?.preferredInsurer || draftClient?.preferredCarrier || "";
      setForm((prev) => ({
        ...prev,
        client_id: draftClientId || prev.client_id,
        policy_type: policyDraft.policyType || prev.policy_type,
        carrier: draftCarrier || prev.carrier,
        policy_number: policyDraft.policyNumber || prev.policy_number,
        carrier_policy_no: policyDraft.carrierPolicyNo || policyDraft.carrier_policy_no || prev.carrier_policy_no,
        inception_date: policyDraft.startDate || prev.inception_date,
        expiry_date: policyDraft.endDate || prev.expiry_date,
        sum_insured: policyDraft.sumInsured || prev.sum_insured,
        gross_premium: policyDraft.premiumAmount || prev.gross_premium,
        tax_amount: policyDraft.taxAmount || prev.tax_amount,
        total_premium: policyDraft.totalDue || prev.total_premium,
        vehicle_registration: policyDraft.vehicleRegistration || prev.vehicle_registration,
        vehicle_make_model: policyDraft.vehicleMakeModel || prev.vehicle_make_model,
        _revisionId: policyDraft._revisionId
      }));
    }
  }, [policyDraft, form._revisionId, clients]);

  useEffect(() => {
    setForm((prev) => {
      const grossPremium = toNumber(prev.gross_premium);
      const commissionRate = toNumber(prev.commission_rate);
      const taxRate = toNumber(prev.tax_rate);
      const commissionAmount = grossPremium != null && commissionRate != null ? formatMoney((grossPremium * commissionRate) / 100) : "";
      const taxAmount = grossPremium != null && taxRate != null ? formatMoney(grossPremium * (taxRate / 100)) : "";
      const totalPremium = grossPremium != null && taxAmount !== "" ? formatMoney(grossPremium + toNumber(taxAmount)) : "";
      const status = computePolicyStatus(prev.expiry_date);

      if (
        prev.commission_amount === commissionAmount &&
        prev.tax_amount === taxAmount &&
        prev.total_premium === totalPremium &&
        prev.status === status
      ) {
        return prev;
      }

      return {
        ...prev,
        commission_amount: commissionAmount,
        tax_amount: taxAmount,
        total_premium: totalPremium,
        status,
      };
    });
  }, [form.gross_premium, form.commission_rate, form.tax_rate, form.expiry_date]);

  const clientOptions = useMemo(
    () => (clients ?? [])
      .filter((client) => client && client.id)
      .map((client) => ({
        value: client.id,
        label: getClientLabel(client) || client.id,
      })),
    [clients]
  );

  const selectedClient = useMemo(
    () => (clients ?? []).find((c) => String(c.id) === String(form.client_id)),
    [clients, form.client_id]
  );

  const policyTypeOptions = useMemo(() => {
    const list = REGIONAL_POLICY_TYPES[regionPreset?.code] || REGIONAL_POLICY_TYPES.DEFAULT;
    return list.map((option) => ({ value: option, label: option }));
  }, [regionPreset?.code]);

  const statusOptions = useMemo(
    () => STATUS_OPTIONS.map((option) => ({ value: option, label: option })),
    []
  );

  const updateField = (name) => (event) => {
    const value = event?.target?.value ?? event ?? "";
    setForm((prev) => {
      const next = { ...prev, [name]: value };
      if (name === "client_id") {
        const clientObj = (clients ?? []).find((c) => String(c.id) === String(value));
        const pref = (clientObj?.preferredInsurer || clientObj?.preferredCarrier || "").trim();
        if (pref && !prev.carrier) {
          next.carrier = pref;
        }
      }
      return next;
    });
    setErrors((prev) => {
      if (!prev[name]) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
  };

  const validate = () => {
    const nextErrors = {};

    if (!form.client_id) nextErrors.client_id = t("Client is required");
    if (!form.policy_type) nextErrors.policy_type = t("Policy type is required");
    if (!form.carrier) nextErrors.carrier = t("Insurer / Carrier is required");
    // Policy number may be auto-generated by settings; do not require it here
    if (!form.inception_date) nextErrors.inception_date = t("Inception date is required");
    if (!form.expiry_date) nextErrors.expiry_date = t("Expiry date is required");
    if (!form.sum_insured) nextErrors.sum_insured = t("Sum insured is required");
    if (!form.gross_premium) nextErrors.gross_premium = t("Gross premium is required");

    setErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      scrollToFirstError(Object.keys(nextErrors)[0]);
      return false;
    }

    return true;
  };

  const buildPayload = () => {
    const selectedClient = clients.find((client) => String(client.id) === String(form.client_id));
    const grossPremium = toNumber(form.gross_premium);
    const commissionRate = toNumber(form.commission_rate);
    const commissionAmount = toNumber(form.commission_amount);
    const taxRate = toNumber(form.tax_rate);
    const taxAmount = toNumber(form.tax_amount);
    const totalPremium = toNumber(form.total_premium);
    const sumInsured = toNumber(form.sum_insured);

    return {
      clientId: form.client_id,
      clientName: getClientLabel(selectedClient),
      policyType: form.policy_type,
      carrier: form.carrier,
      insurer: form.carrier,
      insurerName: form.carrier,
      policyNumber: form.policy_number,
      policyNo: form.policy_number,
      carrierPolicyNo: form.carrier_policy_no?.trim() || null,
      carrier_policy_no: form.carrier_policy_no?.trim() || null,
      inceptionDate: form.inception_date,
      effectiveDate: form.inception_date,
      startDate: form.inception_date,
      expiryDate: form.expiry_date,
      sumInsured,
      premium: grossPremium,
      premiumAmount: grossPremium,
      annualPremium: grossPremium,
      grossPremium,
      netPremium: grossPremium,
      commissionRate,
      commissionAmount,
      commissionAmt: commissionAmount,
      taxRate,
      taxAmount,
      totalPremium,
      totalDue: totalPremium,
      vehicles: form.vehicle_registration ? [{ plateNo: form.vehicle_registration, makeModel: form.vehicle_make_model }] : null,
      agent: form.agent,
      status: form.status || computePolicyStatus(form.expiry_date),
      notes: form.notes,
      paymentPlan: form.payment_plan || "LUMP_SUM",
      payment_plan: form.payment_plan || "LUMP_SUM",
      tab: "commercial",
      lineOfBusiness: "commercial",
      policyData: {
        ...form,
        client_name: getClientLabel(selectedClient),
        gross_premium: grossPremium,
        commission_rate: commissionRate,
        commission_amount: commissionAmount,
        tax_rate: taxRate,
        tax_amount: taxAmount,
        total_premium: totalPremium,
        vehicle_registration: form.vehicle_registration,
        vehicle_make_model: form.vehicle_make_model,
        tab: "commercial",
      },
    };
  };

  const handleSubmit = async () => {
    if (!validate()) return;

    try {
      await addPolicy(buildPayload());
      showNotification?.(t("Policy saved successfully"), "success");
      setActivePage("policies");
    } catch (error) {
      console.error("[AddPolicy] Save failed", error);
      showNotification?.(t("Failed to save policy"), "error");
    }
  };

  const currencyPrefix = regionPreset?.currencySymbol || "";

  return (
    <div className="flex h-full flex-col bg-background">
      <div className="shrink-0 border-b border-border bg-card px-6 py-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <FileText size={22} weight="duotone" />
            </div>
            <div>
              <h1 className="text-lg font-semibold text-foreground">{t("Add Policy")}</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {t("Create a new policy record for any insurance line")}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md border border-border bg-background px-2.5 py-1 text-xs text-muted-foreground">
              {regionPreset?.currency || ""}
            </span>
            <span className="rounded-md border border-border bg-background px-2.5 py-1 text-xs text-muted-foreground">
              {t("Tax")} {formatPercent((regionPreset?.taxRate ?? 0) * 100)}%
            </span>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-5">
        <div className="grid grid-cols-1 gap-5">
          <SectionCard
            icon={<IdentificationCard size={18} />}
            title={t("Policy Information")}
            description={t("Select the client and enter the core policy details")}
          >
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-1">
              <FormField
                label="Client"
                name="client_id"
                type="select"
                required
                value={form.client_id}
                onChange={updateField("client_id")}
                options={clientOptions}
                placeholder="Select Client"
                error={errors.client_id}
              />
              <FormField
                label="Policy Type"
                name="policy_type"
                type="select"
                required
                value={form.policy_type}
                onChange={updateField("policy_type")}
                options={policyTypeOptions}
                placeholder="Select Type"
                error={errors.policy_type}
              />
              <div className="space-y-1">
                <FormField
                  label="Insurer / Carrier"
                  name="carrier"
                  type="text"
                  required
                  value={form.carrier}
                  onChange={updateField("carrier")}
                  placeholder={selectedClient?.preferredInsurer ? `e.g. ${selectedClient.preferredInsurer}` : "Enter insurer name"}
                  error={errors.carrier}
                  hint={selectedClient?.preferredInsurer ? `Client preferred underwriter: ${selectedClient.preferredInsurer}` : undefined}
                />
                {selectedClient?.preferredInsurer && form.carrier !== selectedClient.preferredInsurer && (
                  <button
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, carrier: selectedClient.preferredInsurer }))}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline cursor-pointer border-none bg-transparent p-0 pt-0.5"
                  >
                    <span>Prefill client expectation: <strong>{selectedClient.preferredInsurer}</strong></span>
                  </button>
                )}
              </div>
              <FormField
                label="PelSure System Policy No."
                name="policy_number"
                type="text"
                value={form.policy_number}
                onChange={updateField("policy_number")}
                placeholder="Auto-generated if left blank"
                error={errors.policy_number}
              />
              <FormField
                label="Carrier Policy Number (Underwriter Ref)"
                name="carrier_policy_no"
                type="text"
                value={form.carrier_policy_no}
                onChange={updateField("carrier_policy_no")}
                placeholder={regionPreset?.code === "US" ? "e.g. TRV-GL-2026-0100" : "e.g. MSIG/LIAB/2026/0100"}
              />
              <FormField
                label="Inception Date"
                name="inception_date"
                type="date"
                required
                value={form.inception_date}
                onChange={updateField("inception_date")}
                error={errors.inception_date}
              />
              <FormField
                label="Expiry Date"
                name="expiry_date"
                type="date"
                required
                value={form.expiry_date}
                onChange={updateField("expiry_date")}
                error={errors.expiry_date}
              />
              <FormField
                label="Sum Insured"
                name="sum_insured"
                type="decimal"
                required
                value={form.sum_insured}
                onChange={updateField("sum_insured")}
                placeholder="0"
                prefix={currencyPrefix}
                error={errors.sum_insured}
              />
              <FormField
                label="Gross Premium"
                name="gross_premium"
                type="decimal"
                required
                value={form.gross_premium}
                onChange={updateField("gross_premium")}
                placeholder="0"
                prefix={currencyPrefix}
                error={errors.gross_premium}
              />
              <FormField
                label="Vehicle Registration"
                name="vehicle_registration"
                type="text"
                value={form.vehicle_registration}
                onChange={updateField("vehicle_registration")}
                placeholder="e.g. JBK839"
              />
              <FormField
                label="Vehicle Make/Model"
                name="vehicle_make_model"
                type="text"
                value={form.vehicle_make_model}
                onChange={updateField("vehicle_make_model")}
                placeholder="e.g. NISSAN BLUEBIRD"
              />
            </div>
          </SectionCard>

          <SectionCard
            icon={<CurrencyDollar size={18} />}
            title={t("Commission")}
            description={t("Enter the commission rate and the amount will be calculated automatically")}
          >
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-1">
              <FormField
                label="Commission Rate (%)"
                name="commission_rate"
                type="decimal"
                value={form.commission_rate}
                onChange={updateField("commission_rate")}
                placeholder="0"
                suffix="%"
              />
              <FormField
                label="Commission Amount"
                name="commission_amount"
                type="decimal"
                value={form.commission_amount}
                onChange={updateField("commission_amount")}
                prefix={currencyPrefix}
                readOnly
              />
            </div>
          </SectionCard>

          <SectionCard
            icon={<CalendarBlank size={18} />}
            title={t("Tax & Total")}
            description={t("Tax is derived from the region preset and totals are computed live")}
          >
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-1">
              <FormField
                label="Tax Rate (%)"
                name="tax_rate"
                type="decimal"
                value={form.tax_rate}
                onChange={updateField("tax_rate")}
                suffix="%"
                readOnly
              />
              <FormField
                label="Tax Amount"
                name="tax_amount"
                type="decimal"
                value={form.tax_amount}
                onChange={updateField("tax_amount")}
                prefix={currencyPrefix}
                readOnly
              />
              <FormField
                label="Total Premium"
                name="total_premium"
                type="decimal"
                value={form.total_premium}
                onChange={updateField("total_premium")}
                prefix={currencyPrefix}
                readOnly
              />
            </div>
          </SectionCard>

          <SectionCard
            icon={<CurrencyDollar size={18} />}
            title={t("Payment Terms & Installments")}
            description={t("Select full lump sum or split policy premium into installment schedules")}
          >
            <div className="grid grid-cols-1 gap-4">
              <FormField
                label="Payment Terms / Installment Plan"
                name="payment_plan"
                type="select"
                value={form.payment_plan || "LUMP_SUM"}
                onChange={updateField("payment_plan")}
                options={PAYMENT_PLAN_OPTIONS}
              />
              {form.payment_plan && form.payment_plan !== "LUMP_SUM" && (
                <div className="rounded-xl border border-primary/20 bg-primary/5 p-3 text-xs space-y-1">
                  <div className="font-semibold text-primary flex items-center gap-1.5">
                    Automated Premium Installment Schedule
                  </div>
                  <p className="text-muted-foreground text-[11px]">
                    Upon saving, PelSure will automatically split {form.total_premium ? `${currencyPrefix} ${form.total_premium}` : "the total premium"} into {form.payment_plan === "QUARTERLY" ? "4 quarterly milestones (every 90 days)" : form.payment_plan === "SEMI_ANNUAL" ? "2 semi-annual milestones (every 180 days)" : form.payment_plan === "MONTHLY_10" ? "10 monthly milestones" : "12 monthly milestones"} with automatic overdue tracking.
                  </p>
                </div>
              )}
            </div>
          </SectionCard>

          <SectionCard
            icon={<User size={18} />}
            title={t("Meta")}
            description={t("Internal broker reference and derived policy status")}
          >
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-1">
              <FormField
                label="Agent Reference"
                name="agent"
                type="text"
                value={form.agent}
                onChange={updateField("agent")}
                placeholder="Enter agent reference"
              />
              <FormField
                label="Status"
                name="status"
                type="select"
                value={form.status}
                onChange={updateField("status")}
                options={statusOptions}
                readOnly
              />
              <div className="col-span-2">
                <FormField
                  label="Notes"
                  name="notes"
                  type="textarea"
                  value={form.notes}
                  onChange={updateField("notes")}
                  placeholder="Enter policy notes"
                />
              </div>
            </div>
          </SectionCard>
        </div>
      </div>

      <div className="flex justify-between mt-6 sticky bottom-0 bg-background border-t border-border px-6 py-3">
        <div>
          <button
            type="button"
            onClick={() => setActivePage("policies")}
            className="inline-flex h-10 items-center justify-center rounded-md border border-border bg-background px-4 text-sm font-medium transition-colors hover:bg-muted"
          >
            {t("Cancel")}
          </button>
        </div>
        <div>
          <button
            type="button"
            onClick={handleSubmit}
            className="inline-flex h-10 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 active:opacity-80"
          >
            {t("Save Policy")}
          </button>
        </div>
      </div>
    </div>
  );
}