import React from "react";
import {
  Users,
  Plus,
  Trash,
  ShieldCheck,
  Briefcase,
  CurrencyDollar,
  UserCheck,
} from "@phosphor-icons/react";
import { formatCurrency } from "../../utils/format.js";
import { safeArray } from "../../config/quoteFieldHelper.js";
import CommercialSelect from "./CommercialSelect.jsx";

const OCCUPATION_TIERS = [
  { value: "class_1_clerical", label: "Class 1 — Clerical & Administrative (Low Risk)" },
  { value: "class_2_supervisory", label: "Class 2 — Supervisory & Technical (Moderate Risk)" },
  { value: "class_3_manual", label: "Class 3 — Skilled & Manual Trades (Higher Risk)" },
  { value: "class_4_hazardous", label: "Class 4 — Hazardous / Heavy Plant & Rigging (High Risk)" },
];

const STATUTORY_ACTS_BY_REGION = {
  MY: ["SOCSO / PERKESO", "FWCS (Foreign Workers)", "SKHPPA", "Workmen's Compensation Act 1952"],
  SG: ["WICA 2019 (Work Injury Compensation Act)", "Non-WICA Common Law"],
  IN: ["Employees' Compensation Act 1923", "ESIC (Employees State Insurance)"],
  US: ["NCCI Workers' Compensation Standard", "Monopolistic State Fund", "Longshore (USL&H)"],
  UK: ["Employers' Liability (Compulsory Insurance) Act 1969"],
  UAE: ["UAE Labour Law Federal Decree No. 33 / 2021", "WCA & Employer's Liability"],
  PH: ["ECC (Employees' Compensation Commission)", "SSS / Labor Code Title II", "Employer's Liability Common Law"],
  GLOBAL: ["Workers' Compensation & Employer's Liability"],
};

export default function WorkforceScheduleManager({
  workforceSchedules: rawWorkforceSchedules,
  countryCode = "MY",
  currencySymbol = "$",
  onChangeWorkforceSchedules,
  readOnly = false,
  policyType = "",
}) {
  const workforceSchedules = safeArray(rawWorkforceSchedules);
  const code = String(countryCode || "MY").toUpperCase();
  const ptLower = String(policyType || "").toLowerCase();

  const isForeignWorkers = ptLower.includes("foreign") || ptLower.includes("fwcs") || ptLower.includes("skhppa");
  const isWorkmen = ptLower.includes("workmen") || ptLower.includes("wca");

  const regionalActs = STATUTORY_ACTS_BY_REGION[code] || STATUTORY_ACTS_BY_REGION.GLOBAL;
  const availableStatutoryActs = isForeignWorkers
    ? ["FWCS (Foreign Workers)", "SKHPPA", "SOCSO / PERKESO", "Workmen's Compensation Act 1952"]
    : isWorkmen
    ? ["Workmen's Compensation Act 1952", "SOCSO / PERKESO", "FWCS (Foreign Workers)", "SKHPPA"]
    : regionalActs;

  const resolveDefaultStatute = (index = 0) => {
    if (isForeignWorkers) {
      return (index % 4 === 3) ? "SKHPPA" : "FWCS (Foreign Workers)";
    }
    if (isWorkmen) return "Workmen's Compensation Act 1952";
    if (ptLower.includes("wica")) return "WICA 2019 (Work Injury Compensation Act)";
    return availableStatutoryActs[0] || "Statutory Act";
  };

  const handleAddTier = () => {
    const newTier = {
      id: crypto.randomUUID(),
      occupationTier: OCCUPATION_TIERS[workforceSchedules.length % OCCUPATION_TIERS.length].value,
      jobDescription: "General Staff & Operations",
      employeeHeadcount: 5,
      annualWageroll: 180000,
      ratePct: 0.85,
      calculatedPremium: 1530,
      statutoryActCode: resolveDefaultStatute(workforceSchedules.length),
      medicalExpenseLimit: 25000,
    };
    onChangeWorkforceSchedules([...workforceSchedules, newTier]);
  };

  const handleUpdate = (id, key, val) => {
    const next = workforceSchedules.map((item) => {
      if (item.id !== id) return item;
      const updated = { ...item, [key]: val };
      if (key === "annualWageroll" || key === "ratePct") {
        const roll = Number(key === "annualWageroll" ? val : updated.annualWageroll) || 0;
        const rate = Number(key === "ratePct" ? val : updated.ratePct) || 0;
        updated.calculatedPremium = (roll * rate) / 100;
      }
      return updated;
    });
    onChangeWorkforceSchedules(next);
  };

  const handleRemove = (id) => {
    onChangeWorkforceSchedules(workforceSchedules.filter((w) => w.id !== id));
  };

  const totalHeadcount = workforceSchedules.reduce(
    (sum, w) => sum + (Number(w.employeeHeadcount) || 0),
    0
  );

  const totalWageroll = workforceSchedules.reduce(
    (sum, w) => sum + (Number(w.annualWageroll) || 0),
    0
  );

  const totalPremium = workforceSchedules.reduce(
    (sum, w) => sum + (Number(w.calculatedPremium) || 0),
    0
  );

  return (
    <div className="space-y-4">
      {/* KPI Bar */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="p-3.5 rounded-lg border border-border bg-card/60">
          <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            Total Insured Workforce
          </p>
          <p className="text-xl font-bold text-foreground mt-1">
            {totalHeadcount} Employees
          </p>
        </div>
        <div className="p-3.5 rounded-lg border border-border bg-card/60">
          <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            Total Annual Wage Roll
          </p>
          <p className="text-xl font-bold text-foreground mt-1 text-primary">
            {formatCurrency(totalWageroll, currencySymbol)}
          </p>
        </div>
        <div className="p-3.5 rounded-lg border border-border bg-card/60">
          <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            Statutory Rating Premium
          </p>
          <p className="text-xl font-bold text-foreground mt-1 text-emerald-400">
            {formatCurrency(totalPremium, currencySymbol)}
          </p>
        </div>
      </div>

      {/* Schedule Table */}
      <div className="rounded-lg border border-border bg-card p-4 space-y-3">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary/15 text-primary">
              <Users size={16} weight="bold" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-foreground">
                Workforce Classification & Statutory Wage Roll
              </h4>
              <p className="text-xs text-muted-foreground">
                Itemized occupation risk tiers under regional compensation statutes
              </p>
            </div>
          </div>
          {!readOnly && (
            <button
              type="button"
              onClick={handleAddTier}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 cursor-pointer shadow-xs"
            >
              <Plus size={13} weight="bold" />
              <span>Add Occupation Tier</span>
            </button>
          )}
        </div>

        <div className="overflow-x-auto rounded-md border border-border bg-background">
          <table className="w-full min-w-[960px] text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-muted/30 text-muted-foreground font-semibold">
                <th className="py-2.5 px-3">Risk Tier</th>
                <th className="py-2.5 px-3">Job Title / Duties</th>
                <th className="py-2.5 px-3 text-right">Headcount</th>
                <th className="py-2.5 px-3 text-right">Annual Wage Roll ({currencySymbol})</th>
                <th className="py-2.5 px-3 text-right">Rate (%)</th>
                <th className="py-2.5 px-3 text-right">Premium ({currencySymbol})</th>
                <th className="py-2.5 px-3">Statute / Act</th>
                <th className="py-2.5 px-3 text-right">Med. Limit</th>
                {!readOnly && <th className="py-2.5 px-2 text-center w-8"></th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {workforceSchedules.map((row) => (
                <tr key={row.id} className="hover:bg-muted/15 transition-colors">
                  <td className="py-2 px-3 font-medium text-foreground">
                    <div className="w-[190px]">
                      <CommercialSelect
                        size="sm"
                        disabled={readOnly}
                        value={row.occupationTier}
                        onChange={(val) => handleUpdate(row.id, "occupationTier", val)}
                        options={OCCUPATION_TIERS}
                        placeholder="Select Tier"
                      />
                    </div>
                  </td>
                  <td className="py-2 px-3">
                    <input
                      type="text"
                      readOnly={readOnly}
                      value={row.jobDescription || ""}
                      onChange={(e) => handleUpdate(row.id, "jobDescription", e.target.value)}
                      placeholder="e.g. Operations / Administration"
                      className="w-full bg-transparent border border-border rounded px-2 py-1 text-xs outline-none focus:border-primary text-foreground placeholder:text-muted-foreground/60"
                    />
                  </td>
                  <td className="py-2 px-3 text-right">
                    <input
                      type="number"
                      readOnly={readOnly}
                      value={row.employeeHeadcount ?? ""}
                      onChange={(e) => handleUpdate(row.id, "employeeHeadcount", e.target.value)}
                      placeholder="e.g. 5"
                      className="w-16 text-right bg-transparent border border-border rounded px-2 py-1 text-xs outline-none focus:border-primary font-mono text-foreground placeholder:text-muted-foreground/60"
                    />
                  </td>
                  <td className="py-2 px-3 text-right">
                    <input
                      type="number"
                      readOnly={readOnly}
                      value={row.annualWageroll ?? ""}
                      onChange={(e) => handleUpdate(row.id, "annualWageroll", e.target.value)}
                      placeholder="e.g. 180,000"
                      className="w-28 text-right bg-transparent border border-border rounded px-2 py-1 text-xs outline-none focus:border-primary font-mono text-foreground placeholder:text-muted-foreground/60"
                    />
                  </td>
                  <td className="py-2 px-3 text-right">
                    <input
                      type="number"
                      step="0.01"
                      readOnly={readOnly}
                      value={row.ratePct ?? ""}
                      onChange={(e) => handleUpdate(row.id, "ratePct", e.target.value)}
                      placeholder="e.g. 0.85"
                      className="w-16 text-right bg-transparent border border-border rounded px-2 py-1 text-xs outline-none focus:border-primary font-mono text-foreground placeholder:text-muted-foreground/60"
                    />
                  </td>
                  <td className="py-2 px-3 text-right font-bold text-foreground font-mono">
                    {formatCurrency(row.calculatedPremium || 0, "")}
                  </td>
                  <td className="py-2 px-3">
                    <div className="w-[170px]">
                      <CommercialSelect
                        size="sm"
                        disabled={readOnly}
                        value={row.statutoryActCode || availableStatutoryActs[0]}
                        onChange={(val) => handleUpdate(row.id, "statutoryActCode", val)}
                        options={availableStatutoryActs}
                        placeholder="Select Act"
                      />
                    </div>
                  </td>
                  <td className="py-2 px-3 text-right">
                    <input
                      type="number"
                      readOnly={readOnly}
                      value={row.medicalExpenseLimit ?? ""}
                      onChange={(e) => handleUpdate(row.id, "medicalExpenseLimit", e.target.value)}
                      placeholder="e.g. 25,000"
                      className="w-20 text-right bg-transparent border border-border rounded px-2 py-1 text-xs outline-none focus:border-primary font-mono text-foreground placeholder:text-muted-foreground/60"
                    />
                  </td>
                  {!readOnly && (
                    <td className="py-2 px-2 text-center">
                      <button
                        type="button"
                        onClick={() => handleRemove(row.id)}
                        className="text-muted-foreground hover:text-destructive cursor-pointer p-1"
                        title="Delete tier"
                      >
                        <Trash size={13} />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
              {workforceSchedules.length === 0 && (
                <tr>
                  <td
                    colSpan={9}
                    className="py-6 text-center text-xs text-muted-foreground italic"
                  >
                    No workforce tiers configured. Click "Add Occupation Tier" above to add staff categories.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
