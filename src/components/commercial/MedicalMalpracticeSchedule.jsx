import React, { useMemo, useEffect } from "react";
import {
  FirstAid,
  Plus,
  Trash,
  ArrowCounterClockwise,
  CheckCircle,
  Stethoscope,
  Hospital,
  ShieldCheck,
  VideoCamera,
} from "@phosphor-icons/react";
import { formatCurrency } from "../../utils/format.js";
import { safeArray } from "../../config/quoteFieldHelper.js";
import CommercialSelect from "./CommercialSelect.jsx";

const PRACTICE_CATEGORIES = [
  "Private Medical Clinic / Outpatient GP",
  "Specialist Consultation Center",
  "Day Surgery & Ambulatory Care Center",
  "Multi-Specialty Private Hospital",
  "Dental Surgery & Orthodontic Clinic",
  "Aesthetic, Dermatology & Cosmetic Surgery",
  "Diagnostic Imaging, Radiology & Pathology Lab",
  "Dialysis & Renal Care Center",
  "Ophthalmology & Eye Specialist Center",
  "Physiotherapy & Sports Rehabilitation",
];

const SPECIALTY_PRESETS = [
  "General Practitioners (GPs) / Medical Officers",
  "Specialists & Physicians (Non-Surgical)",
  "Surgeons (General, Orthopedic, Plastic)",
  "Anaesthesiologists & Critical Care",
  "Dentists & Dental Surgeons",
  "Registered Nurses & Midwives",
  "Allied Healthcare Staff (Pharmacists, Radiographers)",
];

const REGIONAL_REGULATORY_COUNCILS = {
  MY: { council: "MMC / Malaysian Medical Council", starterRate: 3200, starterLimit: 1000000, licensePlaceholder: "e.g. MOH/B/2026/04812" },
  SG: { council: "SMC / Singapore Medical Council", starterRate: 3800, starterLimit: 1000000, licensePlaceholder: "e.g. MOH-HCSA-2026-9021" },
  US: { council: "State Medical Board / FSMB", starterRate: 9500, starterLimit: 1000000, licensePlaceholder: "e.g. CA-MD-2026-0819" },
  UK: { council: "GMC / General Medical Council", starterRate: 4200, starterLimit: 1000000, licensePlaceholder: "e.g. CQC-1-98234123" },
  UAE: { council: "DHA / DoH / MOHAP", starterRate: 11500, starterLimit: 1000000, licensePlaceholder: "e.g. DHA-LIC-2026-0182" },
  IN: { council: "NMC / State Medical Council", starterRate: 28000, starterLimit: 10000000, licensePlaceholder: "e.g. CEA/MH/2026/4102" },
  PH: { council: "PRC / Board of Medicine", starterRate: 38000, starterLimit: 1000000, licensePlaceholder: "e.g. DOH-HFSRB-2026-19" },
  GLOBAL: { council: "National Medical Council", starterRate: 6500, starterLimit: 1000000, licensePlaceholder: "e.g. MED-REG-2026-01" },
};

export default function MedicalMalpracticeSchedule({
  medicalPractitioners: rawPractitioners,
  practiceProfile: rawProfile = {},
  currencySymbol = "$",
  countryCode = "MY",
  onChangePractitioners,
  onChangePracticeProfile,
  readOnly = false,
}) {
  const practitioners = safeArray(rawPractitioners);
  const profile = rawProfile || {};

  const regKey = String(countryCode || "MY").toUpperCase();
  const regConfig = REGIONAL_REGULATORY_COUNCILS[regKey] || REGIONAL_REGULATORY_COUNCILS.MY;

  const starterPractitioner = useMemo(
    () => ({
      id: crypto.randomUUID(),
      categoryName: "General Practitioners (GPs) / Medical Officers",
      headcount: 2,
      registrationCouncil: regConfig.council,
      limitPerPractitioner: regConfig.starterLimit,
      annualPremiumPerPractitioner: regConfig.starterRate,
    }),
    [regConfig]
  );

  // Auto-seed clean starter row if parent state is empty
  useEffect(() => {
    if (practitioners.length === 0 && typeof onChangePractitioners === "function") {
      onChangePractitioners([starterPractitioner]);
    }
  }, [practitioners.length, onChangePractitioners, starterPractitioner]);

  const currentPractitioners = practitioners.length > 0 ? practitioners : [starterPractitioner];

  const updateProfile = (key, val) => {
    if (typeof onChangePracticeProfile === "function") {
      onChangePracticeProfile({
        ...profile,
        [key]: val,
      });
    }
  };

  const handleAddTier = () => {
    const nextIndex = currentPractitioners.length;
    const defaultName = SPECIALTY_PRESETS[nextIndex % SPECIALTY_PRESETS.length] || `Specialty Tier ${nextIndex + 1}`;
    const newTier = {
      id: crypto.randomUUID(),
      categoryName: defaultName,
      headcount: 1,
      registrationCouncil: regConfig.council,
      limitPerPractitioner: regConfig.starterLimit,
      annualPremiumPerPractitioner: regConfig.starterRate,
    };
    onChangePractitioners([...currentPractitioners, newTier]);
  };

  const handleResetToClean = () => {
    onChangePractitioners([
      {
        id: crypto.randomUUID(),
        categoryName: "General Practitioners (GPs) / Medical Officers",
        headcount: 2,
        registrationCouncil: regConfig.council,
        limitPerPractitioner: regConfig.starterLimit,
        annualPremiumPerPractitioner: regConfig.starterRate,
      },
    ]);
  };

  const handleUpdate = (id, key, val) => {
    const next = currentPractitioners.map((item) => {
      if (item.id !== id) return item;
      return { ...item, [key]: val };
    });
    onChangePractitioners(next);
  };

  const handleRemove = (id) => {
    if (currentPractitioners.length <= 1) return;
    onChangePractitioners(currentPractitioners.filter((p) => p.id !== id));
  };

  const totalHeadcount = currentPractitioners.reduce(
    (sum, p) => sum + (Number(p.headcount) || 0),
    0
  );

  const totalAnnualPremium = currentPractitioners.reduce(
    (sum, p) =>
      sum +
      (Number(p.headcount) || 0) * (Number(p.annualPremiumPerPractitioner) || 0),
    0
  );

  return (
    <div className="space-y-4">
      {/* KPI Bar */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="p-3.5 rounded-lg border border-border bg-card">
          <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            Total Insured Practitioners
          </p>
          <p className="text-xl font-bold text-foreground mt-1">
            {totalHeadcount} Clinical Staff
          </p>
        </div>
        <div className="p-3.5 rounded-lg border border-border bg-card">
          <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            Practitioner Categories
          </p>
          <p className="text-xl font-bold text-foreground mt-1 text-primary">
            {currentPractitioners.length} Specialty Tiers
          </p>
        </div>
        <div className="p-3.5 rounded-lg border border-border bg-card">
          <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            Total Malpractice Rating
          </p>
          <p className="text-xl font-bold text-foreground mt-1 text-emerald-400">
            {formatCurrency(totalAnnualPremium, currencySymbol)}
          </p>
        </div>
      </div>

      {/* Card 1: Medical Institution Profile */}
      <div className="rounded-lg border border-border bg-card p-4 space-y-3">
        <div className="flex items-center gap-2.5 border-b border-border pb-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary/15 text-primary shrink-0">
            <Hospital size={16} weight="bold" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-foreground">
              Medical Facility & Practice Profile
            </h4>
            <p className="text-xs text-muted-foreground">
              Regulatory establishment licensing, practice category, patient exposure, and telemedicine
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <div className="lg:col-span-2">
            <CommercialSelect
              label="Practice Category / Establishment Type"
              value={profile.practiceCategory || PRACTICE_CATEGORIES[0]}
              onChange={(val) => updateProfile("practiceCategory", val)}
              options={PRACTICE_CATEGORIES}
              placeholder="Select practice category"
              disabled={readOnly}
            />
          </div>

          <div>
            <label className="text-xs font-medium text-foreground block mb-1.5">
              MOH / Regulatory License No.
            </label>
            <input
              type="text"
              readOnly={readOnly}
              value={profile.licenseNumber || ""}
              onChange={(e) => updateProfile("licenseNumber", e.target.value)}
              placeholder={regConfig.licensePlaceholder || "e.g. MOH/B/2026/04812"}
              className="w-full h-9 bg-input border border-border rounded-md px-3 text-xs outline-none focus:border-primary/70 text-foreground placeholder:text-muted-foreground/60 font-mono"
            />
          </div>

          <div>
            <label className="text-xs font-medium text-foreground block mb-1.5">
              Annual Patient Consultations
            </label>
            <input
              type="number"
              readOnly={readOnly}
              value={profile.annualPatientVisits ?? ""}
              onChange={(e) => updateProfile("annualPatientVisits", e.target.value)}
              placeholder="e.g. 15,000"
              className="w-full h-9 bg-input border border-border rounded-md px-3 text-xs outline-none focus:border-primary/70 text-foreground placeholder:text-muted-foreground/60 font-mono"
            />
          </div>

          <div>
            <label className="text-xs font-medium text-foreground block mb-1.5">
              Inpatient Bed Count
            </label>
            <input
              type="number"
              readOnly={readOnly}
              value={profile.inpatientBeds ?? ""}
              onChange={(e) => updateProfile("inpatientBeds", e.target.value)}
              placeholder="e.g. 0 (Outpatient Only)"
              className="w-full h-9 bg-input border border-border rounded-md px-3 text-xs outline-none focus:border-primary/70 text-foreground placeholder:text-muted-foreground/60 font-mono"
            />
          </div>

          <div className="lg:col-span-3 flex items-center justify-between p-2.5 rounded-md border border-border bg-background">
            <div className="flex items-center gap-2">
              <VideoCamera size={16} className="text-primary shrink-0" weight="bold" />
              <div>
                <p className="text-xs font-semibold text-foreground">
                  Telemedicine & Digital Health Consultations
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Extends clinical indemnity to remote video consultations and digital electronic prescriptions
                </p>
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                disabled={readOnly}
                checked={profile.hasTelemedicine !== false}
                onChange={(e) => updateProfile("hasTelemedicine", e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-9 h-5 bg-muted peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-primary"></div>
            </label>
          </div>
        </div>
      </div>

      {/* Card 2: Healthcare Practitioners & Staff Exposure Roster */}
      <div className="rounded-lg border border-border bg-card p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary/15 text-primary shrink-0">
              <Stethoscope size={16} weight="bold" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-foreground">
                Healthcare Practitioners & Clinical Staff Roster
              </h4>
              <p className="text-xs text-muted-foreground">
                Itemized clinical practitioner headcounts, council registrations, and individual indemnity limits
              </p>
            </div>
          </div>
          {!readOnly && (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleResetToClean}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-border bg-background text-muted-foreground hover:text-foreground text-xs font-medium cursor-pointer transition-colors shadow-xs"
                title="Reset roster to clean baseline"
              >
                <ArrowCounterClockwise size={13} />
                <span>Reset to Clean Roster</span>
              </button>
              <button
                type="button"
                onClick={handleAddTier}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 cursor-pointer shadow-xs"
              >
                <Plus size={13} weight="bold" />
                <span>Add Practitioner Tier</span>
              </button>
            </div>
          )}
        </div>

        <div className="overflow-x-auto rounded-md border border-border bg-background">
          <table className="w-full min-w-[860px] text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-muted/30 text-muted-foreground font-semibold">
                <th className="py-2.5 px-3">Practitioner Speciality / Category</th>
                <th className="py-2.5 px-3 text-right">Headcount</th>
                <th className="py-2.5 px-3">Registration Body / Council</th>
                <th className="py-2.5 px-3 text-right">Limit / Doctor ({currencySymbol})</th>
                <th className="py-2.5 px-3 text-right">Premium / Doctor ({currencySymbol})</th>
                {!readOnly && <th className="py-2.5 px-2 text-center w-8"></th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {currentPractitioners.map((practitioner) => (
                <tr key={practitioner.id} className="hover:bg-muted/15 transition-colors">
                  <td className="py-2 px-3 font-medium text-foreground min-w-[220px]">
                    <input
                      type="text"
                      readOnly={readOnly}
                      value={practitioner.categoryName || ""}
                      onChange={(e) => handleUpdate(practitioner.id, "categoryName", e.target.value)}
                      placeholder="e.g. General Practitioners (GPs)"
                      className="w-full h-8 bg-input border border-border rounded px-2.5 py-1 text-xs outline-none focus:border-primary/70 text-foreground font-semibold placeholder:text-muted-foreground/60 placeholder:font-normal"
                    />
                  </td>
                  <td className="py-2 px-3 text-right">
                    <input
                      type="number"
                      readOnly={readOnly}
                      value={practitioner.headcount === "" ? "" : (practitioner.headcount ?? "")}
                      onChange={(e) =>
                        handleUpdate(
                          practitioner.id,
                          "headcount",
                          e.target.value === "" ? "" : Number(e.target.value) || 0
                        )
                      }
                      placeholder="e.g. 2"
                      className="w-20 h-8 text-right bg-input border border-border rounded px-2.5 py-1 text-xs outline-none focus:border-primary/70 font-mono text-foreground placeholder:text-muted-foreground/60"
                    />
                  </td>
                  <td className="py-2 px-3 min-w-[180px]">
                    <input
                      type="text"
                      readOnly={readOnly}
                      value={practitioner.registrationCouncil || ""}
                      onChange={(e) => handleUpdate(practitioner.id, "registrationCouncil", e.target.value)}
                      placeholder="e.g. MMC / State Council"
                      className="w-full h-8 bg-input border border-border rounded px-2.5 py-1 text-xs outline-none focus:border-primary/70 text-foreground placeholder:text-muted-foreground/60"
                    />
                  </td>
                  <td className="py-2 px-3 text-right">
                    <input
                      type="number"
                      readOnly={readOnly}
                      value={
                        practitioner.limitPerPractitioner === ""
                          ? ""
                          : (practitioner.limitPerPractitioner ?? "")
                      }
                      onChange={(e) =>
                        handleUpdate(
                          practitioner.id,
                          "limitPerPractitioner",
                          e.target.value === "" ? "" : Number(e.target.value) || 0
                        )
                      }
                      placeholder="e.g. 1,000,000"
                      className="w-28 h-8 text-right bg-input border border-border rounded px-2.5 py-1 text-xs outline-none focus:border-primary/70 font-mono text-foreground placeholder:text-muted-foreground/60"
                    />
                  </td>
                  <td className="py-2 px-3 text-right font-bold text-foreground font-mono">
                    <input
                      type="number"
                      readOnly={readOnly}
                      value={
                        practitioner.annualPremiumPerPractitioner === ""
                          ? ""
                          : (practitioner.annualPremiumPerPractitioner ?? "")
                      }
                      onChange={(e) =>
                        handleUpdate(
                          practitioner.id,
                          "annualPremiumPerPractitioner",
                          e.target.value === "" ? "" : Number(e.target.value) || 0
                        )
                      }
                      placeholder="e.g. 2,200"
                      className="w-24 h-8 text-right bg-input border border-border rounded px-2.5 py-1 text-xs outline-none focus:border-primary/70 font-mono text-foreground placeholder:text-muted-foreground/60"
                    />
                  </td>
                  {!readOnly && (
                    <td className="py-2 px-2 text-center">
                      <button
                        type="button"
                        onClick={() => handleRemove(practitioner.id)}
                        disabled={currentPractitioners.length <= 1}
                        className="text-muted-foreground hover:text-destructive disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer p-1"
                        title={currentPractitioners.length <= 1 ? "At least one practitioner tier is required" : "Delete tier"}
                      >
                        <Trash size={13} />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
