import React, { useMemo, useEffect } from "react";
import {
  Briefcase,
  Plus,
  Trash,
  ArrowCounterClockwise,
  CheckCircle,
  FileText,
  IdentificationCard,
  UsersThree,
  ShieldCheck,
  GlobeHemisphereWest,
  Scales,
  TrendUp,
} from "@phosphor-icons/react";
import { formatCurrency } from "../../utils/format.js";
import { safeArray } from "../../config/quoteFieldHelper.js";
import CommercialSelect from "./CommercialSelect.jsx";

export const PI_DISCIPLINES = [
  "IT & Software Development / Cybersecurity / SaaS",
  "Management, Business & Strategy Consultancy",
  "Accounting, Auditing, Tax & Bookkeeping",
  "Legal Practice / Advocates & Solicitors",
  "Civil, Structural & MEP Engineering Consultancy",
  "Architecture & Interior Design Consultancy",
  "Real Estate Agency / Property Valuation & Management",
  "Financial Advisory & Investment Consultancy",
  "Quantity Surveying (QS) & Construction Cost Estimating",
  "Marketing, Digital Media & Advertising Agency",
  "Human Resources & Executive Recruitment",
  "Environmental & Safety Consulting",
];

export const PI_REGULATORY_COUNCILS = {
  MY: {
    councils: [
      "Bar Council Malaysia",
      "MIA (Malaysian Institute of Accountants)",
      "BEM (Board of Engineers Malaysia)",
      "LAM (Lembaga Arkitek Malaysia)",
      "BOVAEP (Valuers & Estate Agents)",
      "PIKOM (National Tech Association)",
      "MIM (Malaysian Institute of Management)",
    ],
    defaultCouncil: "Bar Council / MIA / BEM",
    licensePlaceholder: "e.g. BC/L/2026/0921 or MIA-48192",
    minTurnover: 250000,
  },
  SG: {
    councils: [
      "Law Society of Singapore",
      "ISCA (Institute of Singapore Chartered Accountants)",
      "PEB (Professional Engineers Board Singapore)",
      "BOA (Board of Architects Singapore)",
      "CEA (Council for Estate Agencies)",
      "SGTech (Singapore Tech Guild)",
    ],
    defaultCouncil: "Law Society / ISCA / PEB",
    licensePlaceholder: "e.g. LS-PRACT-2026-4412",
    minTurnover: 350000,
  },
  US: {
    councils: [
      "State Bar Association",
      "AICPA / State Board of Accountancy",
      "State Board of Professional Engineers (NCEES)",
      "AIA (American Institute of Architects)",
      "IEEE / CompTIA Tech Standards",
    ],
    defaultCouncil: "State Bar / AICPA / NCEES",
    licensePlaceholder: "e.g. NY-BAR-2026-91823",
    minTurnover: 500000,
  },
  UK: {
    councils: [
      "SRA (Solicitors Regulation Authority)",
      "ICAEW / ACCA",
      "Engineering Council / ICE",
      "RIBA (Royal Institute of British Architects)",
      "RICS (Royal Institution of Chartered Surveyors)",
    ],
    defaultCouncil: "SRA / ICAEW / Engineering Council",
    licensePlaceholder: "e.g. SRA-REG-829102",
    minTurnover: 300000,
  },
  UAE: {
    councils: [
      "Ministry of Justice / Dubai Legal Affairs",
      "UAE Accountants & Auditors Association (AAA)",
      "Dubai Municipality Engineering Dept",
      "DIFC / ADGM Professional Registrar",
    ],
    defaultCouncil: "Ministry of Justice / AAA",
    licensePlaceholder: "e.g. DLAD-LIC-2026-781",
    minTurnover: 750000,
  },
  IN: {
    councils: [
      "Bar Council of India (BCI)",
      "ICAI (Institute of Chartered Accountants of India)",
      "Council of Architecture (COA)",
      "Institution of Engineers (India) - IEI",
      "NASSCOM Tech Council",
    ],
    defaultCouncil: "BCI / ICAI / COA",
    licensePlaceholder: "e.g. ICAI-MEM-2026-58190",
    minTurnover: 2500000,
  },
  PH: {
    councils: [
      "Integrated Bar of the Philippines (IBP)",
      "PRC Board of Accountancy",
      "PRC Board of Civil Engineering",
      "PRC Board of Architecture",
    ],
    defaultCouncil: "IBP / PRC Board of Accountancy",
    licensePlaceholder: "e.g. PRC-LIC-2026-38192",
    minTurnover: 3000000,
  },
  GLOBAL: {
    councils: [
      "National / International Professional Bar",
      "Chartered Professional Institute",
      "International Chamber of Commerce",
    ],
    defaultCouncil: "Chartered Professional Institute",
    licensePlaceholder: "e.g. INT-PROF-2026-001",
    minTurnover: 400000,
  },
};

const DEFAULT_STAFF_ROSTER = [
  {
    id: "tier_1",
    tierName: "Partners, Directors & Principals",
    headcount: "",
    qualifications: "Fully Qualified / Certified Practicing",
    avgExperienceYears: "",
  },
  {
    id: "tier_2",
    tierName: "Senior Qualified Consultants / Associates",
    headcount: "",
    qualifications: "Degree / Professional Accreditation",
    avgExperienceYears: "",
  },
  {
    id: "tier_3",
    tierName: "Technical & Junior Staff",
    headcount: "",
    qualifications: "Technical Support / Analyst",
    avgExperienceYears: "",
  },
];

export default function ProfessionalIndemnitySchedule({
  practiceProfile: propPracticeProfile,
  practiceData: propPracticeData,
  staffRoster: propStaffRoster,
  currencySymbol = "$",
  countryCode = "MY",
  clientRevenue = "",
  onChangePracticeProfile,
  onChangePractice,
  onChangeStaffRoster,
  readOnly = false,
}) {
  const profile = propPracticeProfile || propPracticeData || {};
  const rawRoster = propStaffRoster || profile.staffRoster;
  const roster = safeArray(rawRoster);
  const currentRoster = roster.length > 0 ? roster : DEFAULT_STAFF_ROSTER;

  const regKey = String(countryCode || "MY").toUpperCase();
  const regConfig = PI_REGULATORY_COUNCILS[regKey] || PI_REGULATORY_COUNCILS.MY;

  const didSeedRef = React.useRef(false);

  // Auto-seed clean starter profile & staff roster only once if empty
  useEffect(() => {
    if (didSeedRef.current) return;
    if (!profile.discipline || !profile.annualFeeTurnover) {
      didSeedRef.current = true;
      const initialTurnover = Number(clientRevenue) || regConfig.minTurnover;
      const starter = {
        discipline: profile.discipline || PI_DISCIPLINES[0],
        registrationCouncil: profile.registrationCouncil || "",
        licenseNumber: profile.licenseNumber || "",
        annualFeeTurnover: profile.annualFeeTurnover || initialTurnover,
        usExposurePct: profile.usExposurePct ?? "",
        otherOverseasPct: profile.otherOverseasPct ?? "",
        largestContractValue: profile.largestContractValue ?? "",
        subcontractorPct: profile.subcontractorPct ?? "",
        standardContractUsed: profile.standardContractUsed || "Always (100% Written Terms of Engagement)",
        yearsInPractice: profile.yearsInPractice ?? "",
        staffRoster: currentRoster,
      };
      if (typeof onChangePracticeProfile === "function") {
        onChangePracticeProfile(starter);
      }
      if (typeof onChangePractice === "function") {
        onChangePractice(starter);
      }
      if (typeof onChangeStaffRoster === "function") {
        onChangeStaffRoster(currentRoster);
      }
    }
  }, []);

  const emitPracticeChange = (updatedProfile, updatedRoster) => {
    const nextRoster = updatedRoster || currentRoster;
    const nextProfile = {
      ...updatedProfile,
      staffRoster: nextRoster,
    };
    if (typeof onChangePracticeProfile === "function") {
      onChangePracticeProfile(nextProfile);
    }
    if (typeof onChangePractice === "function") {
      onChangePractice(nextProfile);
    }
    if (updatedRoster && typeof onChangeStaffRoster === "function") {
      onChangeStaffRoster(updatedRoster);
    }
  };

  const updateProfile = (key, val) => {
    emitPracticeChange({
      ...profile,
      [key]: val,
    }, currentRoster);
  };

  const handleUpdateRoster = (id, key, val) => {
    const nextRoster = currentRoster.map((item) => {
      if (item.id !== id) return item;
      return { ...item, [key]: val };
    });
    emitPracticeChange(profile, nextRoster);
  };

  const handleAddRosterTier = () => {
    const newTier = {
      id: crypto.randomUUID ? crypto.randomUUID() : "tier_" + Date.now(),
      tierName: `Specialist Tier ${currentRoster.length + 1}`,
      headcount: "",
      qualifications: "Specialist Consultant",
      avgExperienceYears: "",
    };
    emitPracticeChange(profile, [...currentRoster, newTier]);
  };

  const handleRemoveRosterTier = (id) => {
    if (currentRoster.length <= 1) return;
    emitPracticeChange(profile, currentRoster.filter((r) => r.id !== id));
  };

  const handleResetToClean = () => {
    const initialTurnover = Number(clientRevenue) || regConfig.minTurnover;
    const cleanProfile = {
      discipline: PI_DISCIPLINES[0],
      registrationCouncil: "",
      licenseNumber: "",
      annualFeeTurnover: initialTurnover,
      usExposurePct: "",
      otherOverseasPct: "",
      largestContractValue: "",
      subcontractorPct: "",
      standardContractUsed: "Always (100% Written Terms of Engagement)",
      yearsInPractice: "",
      staffRoster: DEFAULT_STAFF_ROSTER,
    };
    emitPracticeChange(cleanProfile, DEFAULT_STAFF_ROSTER);
  };

  const totalHeadcount = currentRoster.reduce((sum, r) => sum + (Number(r.headcount) || 0), 0);
  const partnersCount = Number(currentRoster[0]?.headcount) || 0;
  const annualTurnover = Number(profile.annualFeeTurnover || clientRevenue || regConfig.minTurnover);

  return (
    <div className="space-y-4">
      {/* KPI Header Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-lg border border-border bg-card">
          <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            Annual Professional Fee Turnover
          </p>
          <p className="text-xl font-bold text-emerald-400 mt-1 font-mono">
            {formatCurrency(annualTurnover, currencySymbol)}
          </p>
        </div>

        <div className="p-3.5 rounded-lg border border-border bg-card">
          <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            Total Professional Staff
          </p>
          <p className="text-xl font-bold text-foreground mt-1">
            {totalHeadcount} Personnel
          </p>
        </div>

        <div className="p-3.5 rounded-lg border border-border bg-card">
          <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            Key Partners / Principals
          </p>
          <p className="text-xl font-bold text-primary mt-1">
            {partnersCount} Decision Makers
          </p>
        </div>

        <div className="p-3.5 rounded-lg border border-border bg-card">
          <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            US / Canada Exposure
          </p>
          <p className={`text-xl font-bold mt-1 ${Number(profile.usExposurePct) > 0 ? "text-amber-400" : "text-muted-foreground"}`}>
            {Number(profile.usExposurePct) || 0}% Fee Share
          </p>
        </div>
      </div>

      {/* Card 1: Professional Practice & Engagement Profile */}
      <div className="rounded-lg border border-border bg-card p-4 space-y-3">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary/15 text-primary shrink-0">
              <Briefcase size={16} weight="bold" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-foreground">
                Professional Practice & Engagement Profile
              </h4>
              <p className="text-xs text-muted-foreground">
                Professional discipline, fee turnover breakdown, territorial scope, and contract controls
              </p>
            </div>
          </div>
          {!readOnly && (
            <button
              type="button"
              onClick={handleResetToClean}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-border bg-background text-muted-foreground hover:text-foreground text-xs font-medium cursor-pointer transition-colors shadow-xs"
              title="Reset practice profile to clean baseline"
            >
              <ArrowCounterClockwise size={13} />
              <span>Reset Profile</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <div className="lg:col-span-2">
            <CommercialSelect
              label="Professional Discipline / Practice Category *"
              value={profile.discipline || PI_DISCIPLINES[0]}
              onChange={(val) => updateProfile("discipline", val)}
              options={PI_DISCIPLINES}
              placeholder="Select professional discipline"
              disabled={readOnly}
            />
          </div>

          <div>
            <label className="text-xs font-medium text-foreground block mb-1.5">
              Registration Body / Institute
            </label>
            <input
              type="text"
              readOnly={readOnly}
              value={profile.registrationCouncil || ""}
              onChange={(e) => updateProfile("registrationCouncil", e.target.value)}
              placeholder={`e.g. ${regConfig.defaultCouncil}`}
              className="w-full h-9 bg-input border border-border rounded-md px-3 text-xs outline-none focus:border-primary/70 text-foreground placeholder:text-muted-foreground/60"
            />
          </div>

          <div>
            <label className="text-xs font-medium text-foreground block mb-1.5">
              Membership / Practice License No.
            </label>
            <input
              type="text"
              readOnly={readOnly}
              value={profile.licenseNumber || ""}
              onChange={(e) => updateProfile("licenseNumber", e.target.value)}
              placeholder={regConfig.licensePlaceholder}
              className="w-full h-9 bg-input border border-border rounded-md px-3 text-xs outline-none focus:border-primary/70 text-foreground placeholder:text-muted-foreground/60 font-mono"
            />
          </div>

          <div>
            <label className="text-xs font-medium text-foreground block mb-1.5">
              Annual Gross Fee Turnover ({currencySymbol}) *
            </label>
            <input
              type="number"
              readOnly={readOnly}
              value={profile.annualFeeTurnover === "" ? "" : (profile.annualFeeTurnover ?? "")}
              onChange={(e) => {
                const val = e.target.value;
                updateProfile("annualFeeTurnover", val === "" ? "" : isNaN(Number(val)) ? val : Number(val));
              }}
              placeholder={`e.g. ${regConfig.minTurnover.toLocaleString()}`}
              className="w-full h-9 bg-input border border-border rounded-md px-3 text-xs outline-none focus:border-primary/70 text-foreground placeholder:text-muted-foreground/60 font-mono font-bold"
            />
          </div>

          <div>
            <label className="text-xs font-medium text-foreground block mb-1.5">
              Largest Single Contract Fee ({currencySymbol})
            </label>
            <input
              type="number"
              readOnly={readOnly}
              value={profile.largestContractValue === "" ? "" : (profile.largestContractValue ?? "")}
              onChange={(e) => {
                const val = e.target.value;
                updateProfile("largestContractValue", val === "" ? "" : isNaN(Number(val)) ? val : Number(val));
              }}
              placeholder="e.g. 150,000"
              className="w-full h-9 bg-input border border-border rounded-md px-3 text-xs outline-none focus:border-primary/70 text-foreground placeholder:text-muted-foreground/60 font-mono"
            />
          </div>

          <div>
            <label className="text-xs font-medium text-foreground block mb-1.5">
              USA / Canada Fee Exposure (%)
            </label>
            <input
              type="number"
              min="0"
              max="100"
              readOnly={readOnly}
              value={profile.usExposurePct === "" ? "" : (profile.usExposurePct ?? "")}
              onChange={(e) => {
                const val = e.target.value;
                updateProfile("usExposurePct", val === "" ? "" : isNaN(Number(val)) ? val : Number(val));
              }}
              placeholder="e.g. 0% (Domestic Only)"
              className="w-full h-9 bg-input border border-border rounded-md px-3 text-xs outline-none focus:border-primary/70 text-foreground placeholder:text-muted-foreground/60 font-mono"
            />
          </div>

          <div>
            <label className="text-xs font-medium text-foreground block mb-1.5">
              Subcontracted Work (% of Fees)
            </label>
            <input
              type="number"
              min="0"
              max="100"
              readOnly={readOnly}
              value={profile.subcontractorPct === "" ? "" : (profile.subcontractorPct ?? "")}
              onChange={(e) => {
                const val = e.target.value;
                updateProfile("subcontractorPct", val === "" ? "" : isNaN(Number(val)) ? val : Number(val));
              }}
              placeholder="e.g. 10%"
              className="w-full h-9 bg-input border border-border rounded-md px-3 text-xs outline-none focus:border-primary/70 text-foreground placeholder:text-muted-foreground/60 font-mono"
            />
          </div>

          <div className="lg:col-span-2">
            <CommercialSelect
              label="Standard Written Terms of Engagement in Use"
              value={profile.standardContractUsed || "Always (100% Written Terms of Engagement)"}
              onChange={(val) => updateProfile("standardContractUsed", val)}
              options={[
                "Always (100% Written Terms of Engagement)",
                "Standard Institute / Council Client Agreement",
                "Majority of Assignments (> 80%)",
                "Custom Written Client Proposals",
                "Informal / Purchase Order Agreements",
              ]}
              disabled={readOnly}
            />
          </div>

          <div>
            <label className="text-xs font-medium text-foreground block mb-1.5">
              Years Practice Established
            </label>
            <input
              type="number"
              min="0"
              readOnly={readOnly}
              value={profile.yearsInPractice === "" ? "" : (profile.yearsInPractice ?? "")}
              onChange={(e) => {
                const val = e.target.value;
                updateProfile("yearsInPractice", val === "" ? "" : isNaN(Number(val)) ? val : Number(val));
              }}
              placeholder="e.g. 8 Years"
              className="w-full h-9 bg-input border border-border rounded-md px-3 text-xs outline-none focus:border-primary/70 text-foreground placeholder:text-muted-foreground/60 font-mono"
            />
          </div>
        </div>
      </div>

      {/* Card 2: Professional Staff & Practice Roster */}
      <div className="rounded-lg border border-border bg-card p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary/15 text-primary shrink-0">
              <UsersThree size={16} weight="bold" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-foreground">
                Professional Staff & Technical Practice Roster
              </h4>
              <p className="text-xs text-muted-foreground">
                Itemized breakdown of qualified partners, consultant headcount, qualifications, and experience
              </p>
            </div>
          </div>
          {!readOnly && (
            <button
              type="button"
              onClick={handleAddRosterTier}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 cursor-pointer shadow-xs shrink-0"
            >
              <Plus size={13} weight="bold" />
              <span>Add Staff Tier</span>
            </button>
          )}
        </div>

        <div className="overflow-x-auto rounded-md border border-border bg-background">
          <table className="w-full min-w-[860px] text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-muted/30 text-muted-foreground font-semibold">
                <th className="py-2.5 px-3">Professional Staff Category / Seniority Tier</th>
                <th className="py-2.5 px-3 text-right">Headcount</th>
                <th className="py-2.5 px-3">Qualifications & Accreditations</th>
                <th className="py-2.5 px-3 text-right">Avg Experience (Yrs)</th>
                {!readOnly && <th className="py-2.5 px-2 text-center w-8"></th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {currentRoster.map((item) => (
                <tr key={item.id} className="hover:bg-muted/15 transition-colors">
                  <td className="py-2 px-3 font-medium text-foreground min-w-[240px]">
                    <input
                      type="text"
                      readOnly={readOnly}
                      value={item.tierName || ""}
                      onChange={(e) => handleUpdateRoster(item.id, "tierName", e.target.value)}
                      placeholder="e.g. Partners / Directors"
                      className="w-full h-8 bg-input border border-border rounded px-2.5 py-1 text-xs outline-none focus:border-primary/70 text-foreground font-semibold placeholder:text-muted-foreground/60 placeholder:font-normal"
                    />
                  </td>
                  <td className="py-2 px-3 text-right">
                    <input
                      type="number"
                      readOnly={readOnly}
                      value={item.headcount === "" ? "" : (item.headcount ?? "")}
                      onChange={(e) => {
                        const val = e.target.value;
                        handleUpdateRoster(
                          item.id,
                          "headcount",
                          val === "" ? "" : isNaN(Number(val)) ? val : Number(val)
                        );
                      }}
                      placeholder="e.g. 2"
                      className="w-20 h-8 text-right bg-input border border-border rounded px-2.5 py-1 text-xs outline-none focus:border-primary/70 font-mono text-foreground placeholder:text-muted-foreground/60"
                    />
                  </td>
                  <td className="py-2 px-3 min-w-[220px]">
                    <input
                      type="text"
                      readOnly={readOnly}
                      value={item.qualifications || ""}
                      onChange={(e) => handleUpdateRoster(item.id, "qualifications", e.target.value)}
                      placeholder="e.g. Degree / Certified Practicing"
                      className="w-full h-8 bg-input border border-border rounded px-2.5 py-1 text-xs outline-none focus:border-primary/70 text-foreground placeholder:text-muted-foreground/60"
                    />
                  </td>
                  <td className="py-2 px-3 text-right font-mono text-foreground">
                    <input
                      type="number"
                      readOnly={readOnly}
                      value={item.avgExperienceYears === "" ? "" : (item.avgExperienceYears ?? "")}
                      onChange={(e) => {
                        const val = e.target.value;
                        handleUpdateRoster(
                          item.id,
                          "avgExperienceYears",
                          val === "" ? "" : isNaN(Number(val)) ? val : Number(val)
                        );
                      }}
                      placeholder="e.g. 10"
                      className="w-20 h-8 text-right bg-input border border-border rounded px-2.5 py-1 text-xs outline-none focus:border-primary/70 font-mono text-foreground placeholder:text-muted-foreground/60"
                    />
                  </td>
                  {!readOnly && (
                    <td className="py-2 px-2 text-center">
                      <button
                        type="button"
                        onClick={() => handleRemoveRosterTier(item.id)}
                        disabled={currentRoster.length <= 1}
                        className="text-muted-foreground hover:text-destructive disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer p-1"
                        title={currentRoster.length <= 1 ? "At least one staff tier is required" : "Delete tier"}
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
