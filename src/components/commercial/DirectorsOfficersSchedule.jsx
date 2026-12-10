import React, { useMemo, useEffect } from "react";
import {
  UsersFour,
  Plus,
  Trash,
  ArrowCounterClockwise,
  ShieldCheck,
  BuildingOffice,
  CurrencyDollar,
  TrendUp,
  Scales,
  FileText,
  IdentificationBadge,
} from "@phosphor-icons/react";
import { formatCurrency } from "../../utils/format.js";
import { safeArray } from "../../config/quoteFieldHelper.js";
import CommercialSelect from "./CommercialSelect.jsx";

export const DO_COMPANY_STRUCTURES = [
  "Private Limited Company (Sdn Bhd / Ltd / LLC)",
  "Public Listed Corporation (Bursa Malaysia / SGX / NYSE / LSE / International Exchange)",
  "Venture-Backed / High-Growth Tech / Pre-IPO Entity",
  "Non-Profit / Charity / Educational Foundation / NGO",
  "Holding Company / Conglomerate / Family Office",
];

export const DO_SOLVENCY_STATUSES = [
  "Confirmed Solvent & Profitable / Positive Operating Cash Flow",
  "Solvent with Reinvestment Phase (Break-even Operations)",
  "Pre-Revenue / Funded Development Phase (Venture-Backed)",
  "Turnaround / Balance Sheet Debt Restructuring Phase",
];

export const DO_MA_ACTIVITIES = [
  "None Contemplated (Stable Ongoing Capital Structure)",
  "Contemplated Private Placement / Debt Financing within 12 Months",
  "Active Mergers & Acquisitions (M&A) or Asset Acquisition",
  "Planned Initial Public Offering (IPO) or Spin-Off",
];

export const DO_ROLES = [
  "Executive Chairman / Board Chair",
  "Chief Executive Officer (CEO) / Managing Director",
  "Chief Financial Officer (CFO) / Finance Director",
  "Independent Non-Executive Director (INED)",
  "Non-Executive Director / Board Member",
  "Chief Operating Officer (COO)",
  "Company Secretary / Chief Legal Officer",
];

const DEFAULT_BOARD_ROSTER = [
  {
    id: "do_1",
    name: "",
    role: "Executive Chairman / Board Chair",
    qualifications: "Fellow Director / Institute of Directors",
    tenureYears: "",
    shareholdingPct: "",
  },
  {
    id: "do_2",
    name: "",
    role: "Chief Executive Officer (CEO) / Managing Director",
    qualifications: "Degree / C-Suite Executive",
    tenureYears: "",
    shareholdingPct: "",
  },
  {
    id: "do_3",
    name: "",
    role: "Chief Financial Officer (CFO) / Finance Director",
    qualifications: "Chartered Accountant (CA / CPA)",
    tenureYears: "",
    shareholdingPct: "",
  },
  {
    id: "do_4",
    name: "",
    role: "Independent Non-Executive Director (INED)",
    qualifications: "Senior Professional / Industry Leader",
    tenureYears: "",
    shareholdingPct: "",
  },
];

export default function DirectorsOfficersSchedule({
  doProfile: propDoProfile,
  doData: propDoData,
  boardRoster: propBoardRoster,
  currencySymbol = "$",
  countryCode = "MY",
  clientRevenue = "",
  onChangeDoProfile,
  onChangeDo,
  onChangeBoardRoster,
  readOnly = false,
}) {
  const profile = propDoProfile || propDoData || {};
  const rawRoster = propBoardRoster || profile.boardRoster;
  const roster = safeArray(rawRoster);
  const currentRoster = roster.length > 0 ? roster : DEFAULT_BOARD_ROSTER;

  const didSeedRef = React.useRef(false);

  // Auto-seed clean baseline if empty
  useEffect(() => {
    if (didSeedRef.current) return;
    if (!profile.companyStructure) {
      didSeedRef.current = true;
      const initialTurnover = Number(clientRevenue) || 1000000;
      const starter = {
        companyStructure: profile.companyStructure || DO_COMPANY_STRUCTURES[0],
        totalAssets: profile.totalAssets ?? "",
        totalLiabilities: profile.totalLiabilities ?? "",
        annualRevenue: profile.annualRevenue || initialTurnover,
        netProfit: profile.netProfit ?? "",
        solvencyStatus: profile.solvencyStatus || DO_SOLVENCY_STATUSES[0],
        usSecuritiesExposurePct: profile.usSecuritiesExposurePct ?? "",
        maActivity: profile.maActivity || DO_MA_ACTIVITIES[0],
        shareholderCount: profile.shareholderCount ?? "",
        boardRoster: currentRoster,
      };
      if (typeof onChangeDoProfile === "function") {
        onChangeDoProfile(starter);
      }
      if (typeof onChangeDo === "function") {
        onChangeDo(starter);
      }
      if (typeof onChangeBoardRoster === "function") {
        onChangeBoardRoster(currentRoster);
      }
    }
  }, []);

  const emitDoChange = (updatedProfile, updatedRoster) => {
    const nextRoster = updatedRoster || currentRoster;
    const nextProfile = {
      ...updatedProfile,
      boardRoster: nextRoster,
    };
    if (typeof onChangeDoProfile === "function") {
      onChangeDoProfile(nextProfile);
    }
    if (typeof onChangeDo === "function") {
      onChangeDo(nextProfile);
    }
    if (updatedRoster && typeof onChangeBoardRoster === "function") {
      onChangeBoardRoster(updatedRoster);
    }
  };

  const updateProfile = (key, val) => {
    emitDoChange(
      {
        ...profile,
        [key]: val,
      },
      currentRoster
    );
  };

  const handleUpdateRoster = (id, key, val) => {
    const nextRoster = currentRoster.map((item) => {
      if (item.id !== id) return item;
      return { ...item, [key]: val };
    });
    emitDoChange(profile, nextRoster);
  };

  const handleAddDirector = () => {
    const newMember = {
      id: crypto.randomUUID ? crypto.randomUUID() : "do_" + Date.now(),
      name: "",
      role: DO_ROLES[3], // Independent Non-Executive Director
      qualifications: "Director / Professional Member",
      tenureYears: "",
      shareholdingPct: "",
    };
    emitDoChange(profile, [...currentRoster, newMember]);
  };

  const handleRemoveDirector = (id) => {
    if (currentRoster.length <= 1) return;
    emitDoChange(
      profile,
      currentRoster.filter((r) => r.id !== id)
    );
  };

  const handleResetToClean = () => {
    const initialTurnover = Number(clientRevenue) || 1000000;
    const clean = {
      companyStructure: DO_COMPANY_STRUCTURES[0],
      totalAssets: "",
      totalLiabilities: "",
      annualRevenue: initialTurnover,
      netProfit: "",
      solvencyStatus: DO_SOLVENCY_STATUSES[0],
      usSecuritiesExposurePct: "",
      maActivity: DO_MA_ACTIVITIES[0],
      shareholderCount: "",
      boardRoster: DEFAULT_BOARD_ROSTER,
    };
    emitDoChange(clean, DEFAULT_BOARD_ROSTER);
  };

  const totalBoardMembers = currentRoster.length;
  const totalAssetsNum = Number(profile.totalAssets || 0);
  const annualRevNum = Number(profile.annualRevenue || clientRevenue || 0);
  const usSecExposure = Number(profile.usSecuritiesExposurePct || 0);

  return (
    <div className="space-y-4">
      {/* KPI Header Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-lg border border-border bg-card">
          <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            Total Board & Officers
          </p>
          <p className="text-xl font-bold text-foreground mt-1">
            {totalBoardMembers} Insured Executives
          </p>
        </div>

        <div className="p-3.5 rounded-lg border border-border bg-card">
          <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            Consolidated Assets
          </p>
          <p className="text-xl font-bold text-primary mt-1 font-mono">
            {totalAssetsNum > 0 ? formatCurrency(totalAssetsNum, currencySymbol) : "To Be Specified"}
          </p>
        </div>

        <div className="p-3.5 rounded-lg border border-border bg-card">
          <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            Annual Gross Turnover
          </p>
          <p className="text-xl font-bold text-emerald-400 mt-1 font-mono">
            {annualRevNum > 0 ? formatCurrency(annualRevNum, currencySymbol) : "To Be Specified"}
          </p>
        </div>

        <div className="p-3.5 rounded-lg border border-border bg-card">
          <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            USA / Canada Securities Exposure
          </p>
          <p className={`text-xl font-bold mt-1 ${usSecExposure > 0 ? "text-amber-400" : "text-muted-foreground"}`}>
            {usSecExposure}% Share Exposure
          </p>
        </div>
      </div>

      {/* Card 1: Corporate Governance & Financial Standing Profile */}
      <div className="rounded-lg border border-border bg-card p-4 space-y-3">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary/15 text-primary shrink-0">
              <BuildingOffice size={16} weight="bold" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-foreground">
                Corporate Governance & Financial Standing Profile
              </h4>
              <p className="text-xs text-muted-foreground">
                Company structure, balance sheet indicators, solvency standing, and capital raising plans
              </p>
            </div>
          </div>
          {!readOnly && (
            <button
              type="button"
              onClick={handleResetToClean}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-border bg-background text-muted-foreground hover:text-foreground text-xs font-medium cursor-pointer transition-colors shadow-xs"
              title="Reset D&O profile to clean baseline"
            >
              <ArrowCounterClockwise size={13} />
              <span>Reset Profile</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <div className="lg:col-span-2">
            <CommercialSelect
              label="Corporate Entity & Ownership Structure *"
              value={profile.companyStructure || DO_COMPANY_STRUCTURES[0]}
              onChange={(val) => updateProfile("companyStructure", val)}
              options={DO_COMPANY_STRUCTURES}
              placeholder="Select company structure"
              disabled={readOnly}
            />
          </div>

          <div>
            <label className="text-xs font-medium text-foreground block mb-1.5">
              Total Consolidated Assets ({currencySymbol}) *
            </label>
            <input
              type="number"
              readOnly={readOnly}
              value={profile.totalAssets === "" ? "" : (profile.totalAssets ?? "")}
              onChange={(e) => {
                const val = e.target.value;
                updateProfile("totalAssets", val === "" ? "" : isNaN(Number(val)) ? val : Number(val));
              }}
              placeholder="e.g. 5,000,000"
              className="w-full h-9 bg-input border border-border rounded-md px-3 text-xs outline-none focus:border-primary/70 text-foreground placeholder:text-muted-foreground/60 font-mono font-bold"
            />
          </div>

          <div>
            <label className="text-xs font-medium text-foreground block mb-1.5">
              Total Debt / Liabilities ({currencySymbol})
            </label>
            <input
              type="number"
              readOnly={readOnly}
              value={profile.totalLiabilities === "" ? "" : (profile.totalLiabilities ?? "")}
              onChange={(e) => {
                const val = e.target.value;
                updateProfile("totalLiabilities", val === "" ? "" : isNaN(Number(val)) ? val : Number(val));
              }}
              placeholder="e.g. 1,200,000"
              className="w-full h-9 bg-input border border-border rounded-md px-3 text-xs outline-none focus:border-primary/70 text-foreground placeholder:text-muted-foreground/60 font-mono"
            />
          </div>

          <div>
            <label className="text-xs font-medium text-foreground block mb-1.5">
              Annual Gross Revenue ({currencySymbol}) *
            </label>
            <input
              type="number"
              readOnly={readOnly}
              value={profile.annualRevenue === "" ? "" : (profile.annualRevenue ?? "")}
              onChange={(e) => {
                const val = e.target.value;
                updateProfile("annualRevenue", val === "" ? "" : isNaN(Number(val)) ? val : Number(val));
              }}
              placeholder="e.g. 10,000,000"
              className="w-full h-9 bg-input border border-border rounded-md px-3 text-xs outline-none focus:border-primary/70 text-foreground placeholder:text-muted-foreground/60 font-mono font-bold"
            />
          </div>

          <div>
            <label className="text-xs font-medium text-foreground block mb-1.5">
              Net Profit / Loss Before Tax ({currencySymbol})
            </label>
            <input
              type="number"
              readOnly={readOnly}
              value={profile.netProfit === "" ? "" : (profile.netProfit ?? "")}
              onChange={(e) => {
                const val = e.target.value;
                updateProfile("netProfit", val === "" ? "" : isNaN(Number(val)) ? val : Number(val));
              }}
              placeholder="e.g. 850,000"
              className="w-full h-9 bg-input border border-border rounded-md px-3 text-xs outline-none focus:border-primary/70 text-foreground placeholder:text-muted-foreground/60 font-mono"
            />
          </div>

          <div className="lg:col-span-2">
            <CommercialSelect
              label="Solvency & Going Concern Status"
              value={profile.solvencyStatus || DO_SOLVENCY_STATUSES[0]}
              onChange={(val) => updateProfile("solvencyStatus", val)}
              options={DO_SOLVENCY_STATUSES}
              disabled={readOnly}
            />
          </div>

          <div>
            <label className="text-xs font-medium text-foreground block mb-1.5">
              USA / Canada Securities Exposure (%)
            </label>
            <input
              type="number"
              min="0"
              max="100"
              readOnly={readOnly}
              value={profile.usSecuritiesExposurePct === "" ? "" : (profile.usSecuritiesExposurePct ?? "")}
              onChange={(e) => {
                const val = e.target.value;
                updateProfile("usSecuritiesExposurePct", val === "" ? "" : isNaN(Number(val)) ? val : Number(val));
              }}
              placeholder="e.g. 0% (Domestic Only)"
              className="w-full h-9 bg-input border border-border rounded-md px-3 text-xs outline-none focus:border-primary/70 text-foreground placeholder:text-muted-foreground/60 font-mono"
            />
          </div>

          <div className="lg:col-span-3">
            <CommercialSelect
              label="Major M&A, Capital Raising or Shareholder Restructuring in Next 12 Months"
              value={profile.maActivity || DO_MA_ACTIVITIES[0]}
              onChange={(val) => updateProfile("maActivity", val)}
              options={DO_MA_ACTIVITIES}
              disabled={readOnly}
            />
          </div>
        </div>
      </div>

      {/* Card 2: Board of Directors & Executive Leadership Roster */}
      <div className="rounded-lg border border-border bg-card p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary/15 text-primary shrink-0">
              <UsersFour size={16} weight="bold" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-foreground">
                Board of Directors & Executive Leadership Roster
              </h4>
              <p className="text-xs text-muted-foreground">
                Itemized schedule of insured executive directors, independent board members, and officers
              </p>
            </div>
          </div>
          {!readOnly && (
            <button
              type="button"
              onClick={handleAddDirector}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 cursor-pointer shadow-xs shrink-0"
            >
              <Plus size={13} weight="bold" />
              <span>Add Director / Officer</span>
            </button>
          )}
        </div>

        <div className="overflow-x-auto rounded-md border border-border bg-background">
          <table className="w-full min-w-[860px] text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-muted/30 text-muted-foreground font-semibold">
                <th className="py-2.5 px-3">Director / Officer Full Name</th>
                <th className="py-2.5 px-3">Executive Role / Board Position</th>
                <th className="py-2.5 px-3">Professional Qualifications / Background</th>
                <th className="py-2.5 px-3 text-right">Tenure (Yrs)</th>
                <th className="py-2.5 px-3 text-right">Shareholding (%)</th>
                {!readOnly && <th className="py-2.5 px-2 text-center w-8"></th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {currentRoster.map((item) => (
                <tr key={item.id} className="hover:bg-muted/15 transition-colors">
                  <td className="py-2 px-3 font-medium text-foreground min-w-[200px]">
                    <input
                      type="text"
                      readOnly={readOnly}
                      value={item.name || ""}
                      onChange={(e) => handleUpdateRoster(item.id, "name", e.target.value)}
                      placeholder="e.g. Tan Sri / Datuk / Director Name"
                      className="w-full h-8 bg-input border border-border rounded px-2.5 py-1 text-xs outline-none focus:border-primary/70 text-foreground font-semibold placeholder:text-muted-foreground/60 placeholder:font-normal"
                    />
                  </td>
                  <td className="py-2 px-3 min-w-[220px]">
                    <CommercialSelect
                      size="sm"
                      disabled={readOnly}
                      value={item.role || DO_ROLES[0]}
                      onChange={(val) => handleUpdateRoster(item.id, "role", val)}
                      options={DO_ROLES}
                      placeholder="Select Role"
                    />
                  </td>
                  <td className="py-2 px-3 min-w-[200px]">
                    <input
                      type="text"
                      readOnly={readOnly}
                      value={item.qualifications || ""}
                      onChange={(e) => handleUpdateRoster(item.id, "qualifications", e.target.value)}
                      placeholder="e.g. CA / Bar / CFA / MBA"
                      className="w-full h-8 bg-input border border-border rounded px-2.5 py-1 text-xs outline-none focus:border-primary/70 text-foreground placeholder:text-muted-foreground/60"
                    />
                  </td>
                  <td className="py-2 px-3 text-right font-mono text-foreground">
                    <input
                      type="number"
                      readOnly={readOnly}
                      value={item.tenureYears === "" ? "" : (item.tenureYears ?? "")}
                      onChange={(e) => {
                        const val = e.target.value;
                        handleUpdateRoster(
                          item.id,
                          "tenureYears",
                          val === "" ? "" : isNaN(Number(val)) ? val : Number(val)
                        );
                      }}
                      placeholder="e.g. 5"
                      className="w-16 h-8 text-right bg-input border border-border rounded px-2 py-1 text-xs outline-none focus:border-primary/70 font-mono text-foreground placeholder:text-muted-foreground/60"
                    />
                  </td>
                  <td className="py-2 px-3 text-right font-mono text-foreground">
                    <input
                      type="number"
                      step="0.1"
                      readOnly={readOnly}
                      value={item.shareholdingPct === "" ? "" : (item.shareholdingPct ?? "")}
                      onChange={(e) => {
                        const val = e.target.value;
                        handleUpdateRoster(
                          item.id,
                          "shareholdingPct",
                          val === "" ? "" : isNaN(Number(val)) ? val : Number(val)
                        );
                      }}
                      placeholder="e.g. 15%"
                      className="w-20 h-8 text-right bg-input border border-border rounded px-2 py-1 text-xs outline-none focus:border-primary/70 font-mono text-foreground placeholder:text-muted-foreground/60"
                    />
                  </td>
                  {!readOnly && (
                    <td className="py-2 px-2 text-center">
                      <button
                        type="button"
                        onClick={() => handleRemoveDirector(item.id)}
                        disabled={currentRoster.length <= 1}
                        className="text-muted-foreground hover:text-destructive disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer p-1"
                        title="Delete director"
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
