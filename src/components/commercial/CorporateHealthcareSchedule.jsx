import React, { useMemo, useEffect } from "react";
import {
  Heartbeat,
  Plus,
  Trash,
  UserCheck,
  FirstAid,
  Hospital,
  ShieldPlus,
  ArrowCounterClockwise,
} from "@phosphor-icons/react";
import { formatCurrency } from "../../utils/format.js";
import { safeArray } from "../../config/quoteFieldHelper.js";

export default function CorporateHealthcareSchedule({
  benefitPlans: rawBenefitPlans,
  currencySymbol = "$",
  employeeCount = 0,
  onChangeBenefitPlans,
  onHeadcountChange,
  readOnly = false,
}) {
  const benefitPlans = safeArray(rawBenefitPlans);

  const starterTier = useMemo(
    () => ({
      id: crypto.randomUUID(),
      tierName: "Tier 1 — All Staff / Employees",
      eligibleHeadcount: employeeCount > 0 ? employeeCount : "",
      roomAndBoardDailyLimit: "",
      overallAnnualLimit: "",
      hasOutpatientClinical: 1,
      outpatientClinicalAnnualLimit: "",
      hasDependentCover: 0,
      termLifeSumInsured: "",
      personalAccidentSumInsured: "",
      deductiblePerDisability: 0,
      annualPremiumPerMember: "",
    }),
    [employeeCount]
  );

  // If no benefit plans exist, auto-initialize with a clean starter tier
  useEffect(() => {
    if (benefitPlans.length === 0 && typeof onChangeBenefitPlans === "function") {
      onChangeBenefitPlans([starterTier]);
    }
  }, [benefitPlans.length, onChangeBenefitPlans, starterTier]);

  const currentPlans = benefitPlans.length > 0 ? benefitPlans : [starterTier];

  const handleAddTier = () => {
    const newTier = {
      id: crypto.randomUUID(),
      tierName: `Tier ${currentPlans.length + 1} — Staff Category`,
      eligibleHeadcount: "",
      roomAndBoardDailyLimit: "",
      overallAnnualLimit: "",
      hasOutpatientClinical: 1,
      outpatientClinicalAnnualLimit: "",
      hasDependentCover: 0,
      termLifeSumInsured: "",
      personalAccidentSumInsured: "",
      deductiblePerDisability: 0,
      annualPremiumPerMember: "",
    };
    onChangeBenefitPlans([...currentPlans, newTier]);
  };

  const handleResetToClean = () => {
    onChangeBenefitPlans([
      {
        id: crypto.randomUUID(),
        tierName: "Tier 1 — All Staff / Employees",
        eligibleHeadcount: employeeCount > 0 ? employeeCount : "",
        roomAndBoardDailyLimit: "",
        overallAnnualLimit: "",
        hasOutpatientClinical: 1,
        outpatientClinicalAnnualLimit: "",
        hasDependentCover: 0,
        termLifeSumInsured: "",
        personalAccidentSumInsured: "",
        deductiblePerDisability: 0,
        annualPremiumPerMember: "",
      },
    ]);
  };

  const handleUpdate = (id, key, val) => {
    const next = currentPlans.map((item) => {
      if (item.id !== id) return item;
      return { ...item, [key]: val };
    });
    onChangeBenefitPlans(next);
  };

  const handleRemove = (id) => {
    if (currentPlans.length <= 1) return;
    onChangeBenefitPlans(currentPlans.filter((p) => p.id !== id));
  };

  const totalHeadcount = currentPlans.reduce(
    (sum, p) => sum + (Number(p.eligibleHeadcount) || 0),
    0
  );

  const totalAnnualPremium = currentPlans.reduce(
    (sum, p) =>
      sum +
      (Number(p.eligibleHeadcount) || 0) * (Number(p.annualPremiumPerMember) || 0),
    0
  );

  // Keep Step 2 employeeCount synchronized with total lives in benefit tiers
  useEffect(() => {
    if (totalHeadcount > 0 && typeof onHeadcountChange === "function") {
      onHeadcountChange(totalHeadcount);
    }
  }, [totalHeadcount, onHeadcountChange]);

  return (
    <div className="space-y-4">
      {/* KPI Bar */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="p-3.5 rounded-lg border border-border bg-card">
          <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            Total Insured Lives
          </p>
          <p className="text-xl font-bold text-foreground mt-1">
            {totalHeadcount} Members
          </p>
        </div>
        <div className="p-3.5 rounded-lg border border-border bg-card">
          <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            Benefit Plan Categories
          </p>
          <p className="text-xl font-bold text-foreground mt-1 text-primary">
            {currentPlans.length} Tier{currentPlans.length === 1 ? "" : "s"}
          </p>
        </div>
        <div className="p-3.5 rounded-lg border border-border bg-card">
          <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            Total Group Medical Premium
          </p>
          <p className="text-xl font-bold text-foreground mt-1 text-emerald-400">
            {formatCurrency(totalAnnualPremium, currencySymbol)}
          </p>
        </div>
      </div>

      {/* Main Benefit Tiers Schedule */}
      <div className="rounded-lg border border-border bg-card p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary/15 text-primary shrink-0">
              <Hospital size={16} weight="bold" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-foreground">
                Corporate Group Hospitalization & Surgical (GHS/GTL) Benefit Tiers
              </h4>
              <p className="text-xs text-muted-foreground">
                Executive, managerial, and staff benefit structures with clinical outpatient riders
              </p>
            </div>
          </div>
          {!readOnly && (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleResetToClean}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-border bg-background text-muted-foreground hover:text-foreground text-xs font-medium cursor-pointer transition-colors shadow-xs"
                title="Reset schedule to a single clean tier matching corporate employer headcount"
              >
                <ArrowCounterClockwise size={13} />
                <span>Reset to Clean Plan</span>
              </button>
              <button
                type="button"
                onClick={handleAddTier}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 cursor-pointer shadow-xs"
              >
                <Plus size={13} weight="bold" />
                <span>Add Benefit Tier</span>
              </button>
            </div>
          )}
        </div>

        <div className="overflow-x-auto rounded-md border border-border bg-background">
          <table className="w-full min-w-[960px] text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-muted/30 text-muted-foreground font-semibold">
                <th className="py-2.5 px-3">Plan Tier Name</th>
                <th className="py-2.5 px-3 text-right">Headcount</th>
                <th className="py-2.5 px-3 text-right">R&B / Day ({currencySymbol})</th>
                <th className="py-2.5 px-3 text-right">Overall Annual Limit ({currencySymbol})</th>
                <th className="py-2.5 px-3 text-center">Outpatient GP</th>
                <th className="py-2.5 px-3 text-right">GP Limit</th>
                <th className="py-2.5 px-3 text-right">GTL Sum Insured</th>
                <th className="py-2.5 px-3 text-right">Premium / Head</th>
                {!readOnly && <th className="py-2.5 px-2 text-center w-8"></th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {currentPlans.map((tier) => (
                <tr key={tier.id} className="hover:bg-muted/15 transition-colors">
                  <td className="py-2 px-3 font-medium text-foreground">
                    <input
                      type="text"
                      readOnly={readOnly}
                      value={tier.tierName || ""}
                      onChange={(e) => handleUpdate(tier.id, "tierName", e.target.value)}
                      placeholder="e.g. Tier 1 — All Staff"
                      className="w-full h-8 bg-input border border-border rounded px-2.5 py-1 text-xs outline-none focus:border-primary/70 text-foreground font-semibold placeholder:text-muted-foreground/60 placeholder:font-normal"
                    />
                  </td>
                  <td className="py-2 px-3 text-right">
                    <input
                      type="number"
                      readOnly={readOnly}
                      value={tier.eligibleHeadcount === "" ? "" : (tier.eligibleHeadcount ?? "")}
                      onChange={(e) =>
                        handleUpdate(
                          tier.id,
                          "eligibleHeadcount",
                          e.target.value === "" ? "" : Number(e.target.value) || 0
                        )
                      }
                      placeholder={employeeCount > 0 ? `e.g. ${employeeCount}` : "e.g. 20"}
                      className="w-20 h-8 text-right bg-input border border-border rounded px-2.5 py-1 text-xs outline-none focus:border-primary/70 font-mono text-foreground placeholder:text-muted-foreground/60"
                    />
                  </td>
                  <td className="py-2 px-3 text-right">
                    <input
                      type="number"
                      readOnly={readOnly}
                      value={tier.roomAndBoardDailyLimit === "" ? "" : (tier.roomAndBoardDailyLimit ?? "")}
                      onChange={(e) =>
                        handleUpdate(
                          tier.id,
                          "roomAndBoardDailyLimit",
                          e.target.value === "" ? "" : Number(e.target.value) || 0
                        )
                      }
                      placeholder="e.g. 250"
                      className="w-20 h-8 text-right bg-input border border-border rounded px-2.5 py-1 text-xs outline-none focus:border-primary/70 font-mono text-foreground placeholder:text-muted-foreground/60"
                    />
                  </td>
                  <td className="py-2 px-3 text-right">
                    <input
                      type="number"
                      readOnly={readOnly}
                      value={tier.overallAnnualLimit === "" ? "" : (tier.overallAnnualLimit ?? "")}
                      onChange={(e) =>
                        handleUpdate(
                          tier.id,
                          "overallAnnualLimit",
                          e.target.value === "" ? "" : Number(e.target.value) || 0
                        )
                      }
                      placeholder="e.g. 50,000"
                      className="w-24 h-8 text-right bg-input border border-border rounded px-2.5 py-1 text-xs outline-none focus:border-primary/70 font-mono text-foreground placeholder:text-muted-foreground/60"
                    />
                  </td>
                  <td className="py-2 px-3 text-center">
                    <input
                      type="checkbox"
                      disabled={readOnly}
                      checked={Boolean(tier.hasOutpatientClinical)}
                      onChange={(e) =>
                        handleUpdate(tier.id, "hasOutpatientClinical", e.target.checked ? 1 : 0)
                      }
                      className="rounded border-border text-primary focus:ring-0 h-4 w-4 cursor-pointer accent-primary"
                    />
                  </td>
                  <td className="py-2 px-3 text-right">
                    <input
                      type="number"
                      readOnly={readOnly || !tier.hasOutpatientClinical}
                      value={
                        tier.outpatientClinicalAnnualLimit === ""
                          ? ""
                          : (tier.outpatientClinicalAnnualLimit ?? "")
                      }
                      onChange={(e) =>
                        handleUpdate(
                          tier.id,
                          "outpatientClinicalAnnualLimit",
                          e.target.value === "" ? "" : Number(e.target.value) || 0
                        )
                      }
                      disabled={!tier.hasOutpatientClinical}
                      placeholder="e.g. 2,000"
                      className="w-20 h-8 text-right bg-input border border-border rounded px-2.5 py-1 text-xs outline-none focus:border-primary/70 font-mono text-foreground disabled:opacity-40 placeholder:text-muted-foreground/60"
                    />
                  </td>
                  <td className="py-2 px-3 text-right">
                    <input
                      type="number"
                      readOnly={readOnly}
                      value={tier.termLifeSumInsured === "" ? "" : (tier.termLifeSumInsured ?? "")}
                      onChange={(e) =>
                        handleUpdate(
                          tier.id,
                          "termLifeSumInsured",
                          e.target.value === "" ? "" : Number(e.target.value) || 0
                        )
                      }
                      placeholder="e.g. 100,000"
                      className="w-24 h-8 text-right bg-input border border-border rounded px-2.5 py-1 text-xs outline-none focus:border-primary/70 font-mono text-foreground placeholder:text-muted-foreground/60"
                    />
                  </td>
                  <td className="py-2 px-3 text-right font-bold text-foreground font-mono">
                    <input
                      type="number"
                      readOnly={readOnly}
                      value={tier.annualPremiumPerMember === "" ? "" : (tier.annualPremiumPerMember ?? "")}
                      onChange={(e) =>
                        handleUpdate(
                          tier.id,
                          "annualPremiumPerMember",
                          e.target.value === "" ? "" : Number(e.target.value) || 0
                        )
                      }
                      placeholder="e.g. 1,200"
                      className="w-20 h-8 text-right bg-input border border-border rounded px-2.5 py-1 text-xs outline-none focus:border-primary/70 font-mono text-foreground placeholder:text-muted-foreground/60"
                    />
                  </td>
                  {!readOnly && (
                    <td className="py-2 px-2 text-center">
                      <button
                        type="button"
                        onClick={() => handleRemove(tier.id)}
                        disabled={currentPlans.length <= 1}
                        className="text-muted-foreground hover:text-destructive disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer p-1"
                        title={currentPlans.length <= 1 ? "At least one plan tier is required" : "Delete tier"}
                      >
                        <Trash size={13} />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
              {currentPlans.length === 0 && (
                <tr>
                  <td
                    colSpan={9}
                    className="py-6 text-center text-xs text-muted-foreground italic"
                  >
                    No benefit tiers configured. Click "Add Benefit Tier" above.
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
