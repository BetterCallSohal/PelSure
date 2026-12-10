import React, { useMemo, useEffect } from "react";
import {
  Wrench,
  HardHat,
  CalendarCheck,
  ShieldWarning,
  MapPin,
  Building,
} from "@phosphor-icons/react";
import { formatCurrency } from "../../utils/format.js";
import { safeArray } from "../../config/quoteFieldHelper.js";
import DateField from "../ui/DateField";

function getRegionSitePlaceholder(countryCode = "MY") {
  const code = String(countryCode || "MY").toUpperCase();
  switch (code) {
    case "SG":
      return "e.g. 10 Jurong Port Road, Jurong Industrial Estate, Singapore";
    case "UAE":
    case "AE":
      return "e.g. Plot 342, Al Quoz Industrial Area 3, Dubai, UAE";
    case "IN":
      return "e.g. Plot C-12, MIDC Industrial Area, Hinjawadi, Pune, Maharashtra";
    case "US":
      return "e.g. 1500 Engineering Blvd, Austin, TX 78701";
    case "UK":
    case "GB":
      return "e.g. Unit 4, Trafford Park Industrial Estate, Manchester, M17 1EH";
    case "PH":
      return "e.g. Lot 5 Block 3, Laguna Technopark, Biñan, Laguna";
    case "AU":
      return "e.g. 45 Commercial Drive, Dandenong South, VIC 3175";
    default:
      return "e.g. Plot 42, Cyberjaya Tech Park, Selangor";
  }
}

function getRegionContractorPlaceholder(countryCode = "MY") {
  const code = String(countryCode || "MY").toUpperCase();
  switch (code) {
    case "SG":
      return "e.g. Jurong Engineering Pte Ltd / Shimizu SG";
    case "UAE":
    case "AE":
      return "e.g. Arabtec Construction LLC / Al Habtoor Engineering";
    case "IN":
      return "e.g. Larsen & Toubro (L&T) Construction / Tata Projects";
    case "US":
      return "e.g. Bechtel Infrastructure Corp / Turner Construction";
    case "UK":
    case "GB":
      return "e.g. Balfour Beatty Engineering Services Ltd";
    case "PH":
      return "e.g. EEI Corporation / Megawide Construction";
    case "AU":
      return "e.g. CPB Contractors Pty Ltd / CIMIC Group";
    default:
      return "e.g. Apex Infrastructure & Engineering Sdn Bhd";
  }
}

export default function EngineeringProjectSchedule({
  policyType = "Contractor's All Risk (CAR)",
  engineeringProjects: rawEngineeringProjects,
  currencySymbol = "$",
  countryCode = "MY",
  onChangeEngineeringProjects,
  readOnly = false,
}) {
  const engineeringProjects = safeArray(rawEngineeringProjects);
  const isEar =
    String(policyType || "").toLowerCase().includes("erection") ||
    String(policyType || "").toLowerCase().includes("ear");

  const blankProject = useMemo(() => ({
    id: crypto.randomUUID(),
    contractTitle: "",
    principalName: "",
    mainContractorName: "",
    subContractors: "",
    siteAddress: "",
    contractWorksValue: "",
    plantMachineryValue: "",
    materialsSuppliedByPrincipal: "",
    removalOfDebrisLimit: "",
    thirdPartyLiabilityLimit: "",
    constructionCommenceDate: "",
    constructionExpiryDate: "",
    maintenancePeriodMonths: "",
    testingPeriodWeeks: "",
  }), []);

  const activeProject = engineeringProjects[0] || blankProject;

  // Auto-sync clean schedule item on mount if parent state is empty
  useEffect(() => {
    if (engineeringProjects.length === 0 && typeof onChangeEngineeringProjects === "function") {
      onChangeEngineeringProjects([blankProject]);
    }
  }, [engineeringProjects.length, onChangeEngineeringProjects, blankProject]);

  const updateField = (key, value) => {
    const updated = { ...activeProject, [key]: value };
    onChangeEngineeringProjects([updated]);
  };

  const totalInsuredProjectSum =
    (Number(activeProject.contractWorksValue) || 0) +
    (Number(activeProject.plantMachineryValue) || 0) +
    (Number(activeProject.materialsSuppliedByPrincipal) || 0) +
    (Number(activeProject.removalOfDebrisLimit) || 0);

  const sitePlaceholder = getRegionSitePlaceholder(countryCode);
  const contractorPlaceholder = getRegionContractorPlaceholder(countryCode);

  return (
    <div className="space-y-4">
      {/* Top KPI Bar */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="p-3.5 rounded-lg border border-border bg-card/60">
          <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            {isEar ? "Erection Works Value" : "Contract Works Value"}
          </p>
          <p className="text-xl font-bold text-foreground mt-1 text-primary">
            {formatCurrency(Number(activeProject.contractWorksValue) || 0, currencySymbol)}
          </p>
        </div>
        <div className="p-3.5 rounded-lg border border-border bg-card/60">
          <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            {isEar ? "Total Insured Erection Value (Section I)" : "Total Insured Project Value (Section I)"}
          </p>
          <p className="text-xl font-bold text-foreground mt-1 text-emerald-400">
            {formatCurrency(totalInsuredProjectSum, currencySymbol)}
          </p>
        </div>
        <div className="p-3.5 rounded-lg border border-border bg-card/60">
          <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            Third-Party Liability Limit (Section II)
          </p>
          <p className="text-xl font-bold text-foreground mt-1">
            {formatCurrency(Number(activeProject.thirdPartyLiabilityLimit) || 0, currencySymbol)}
          </p>
        </div>
      </div>

      {/* Main Engineering Project Details Card */}
      <div className="rounded-lg border border-border bg-card p-4 space-y-4">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary/15 text-primary">
              <HardHat size={16} weight="bold" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-foreground">
                {isEar
                  ? "Erection All Risks (EAR) & Plant Installation Schedule"
                  : `${policyType || "Contractor's All Risk (CAR)"} & Engineering Project Schedule`}
              </h4>
              <p className="text-xs text-muted-foreground">
                {isEar
                  ? "Erection parties, machinery & plant values, testing/commissioning, and site liabilities"
                  : "Project parties, contract works values, site liabilities, and testing periods"}
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          <div className="md:col-span-2 space-y-1">
            <label className="font-semibold text-muted-foreground flex items-center">
              <span>{isEar ? "Erection / Contract Title" : "Project / Contract Title"}</span>
              <span className="ml-0.5 text-destructive font-bold">*</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              value={activeProject.contractTitle || ""}
              onChange={(e) => updateField("contractTitle", e.target.value)}
              placeholder={isEar ? "e.g. Installation & Erection of Turbines, Machinery or Industrial Plant" : "e.g. Construction of Commercial Office Complex & Substructure"}
              className="w-full h-10 rounded-md border border-border bg-input px-3 text-sm text-foreground outline-none transition-colors hover:border-primary/50 focus:border-primary/60 focus:ring-1 focus:ring-primary/20"
            />
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-muted-foreground flex items-center">
              <span>Principal / Employer</span>
              <span className="ml-0.5 text-destructive font-bold">*</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              value={activeProject.principalName || ""}
              onChange={(e) => updateField("principalName", e.target.value)}
              placeholder="e.g. Megaworld Real Estate Holdings Bhd / Project Owner"
              className="w-full h-10 rounded-md border border-border bg-input px-3 text-sm text-foreground outline-none transition-colors hover:border-primary/50 focus:border-primary/60 focus:ring-1 focus:ring-primary/20"
            />
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-muted-foreground flex items-center">
              <span>{isEar ? "Main Contractor / Erection Engineer" : "Main Contractor"}</span>
              <span className="ml-0.5 text-destructive font-bold">*</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              value={activeProject.mainContractorName || ""}
              onChange={(e) => updateField("mainContractorName", e.target.value)}
              placeholder={contractorPlaceholder}
              className="w-full h-10 rounded-md border border-border bg-input px-3 text-sm text-foreground outline-none transition-colors hover:border-primary/50 focus:border-primary/60 focus:ring-1 focus:ring-primary/20"
            />
          </div>

          <div className="md:col-span-2 space-y-1">
            <label className="font-semibold text-muted-foreground">
              Named Sub-Contractors
            </label>
            <input
              type="text"
              readOnly={readOnly}
              value={activeProject.subContractors || ""}
              onChange={(e) => updateField("subContractors", e.target.value)}
              placeholder={isEar ? "e.g. Electrical, Hydraulic, Rigging Specialists (or all bona-fide sub-contractors)" : "e.g. M&E, Piling, Façade Specialists (or all bona-fide sub-contractors)"}
              className="w-full h-10 rounded-md border border-border bg-input px-3 text-sm text-foreground outline-none transition-colors hover:border-primary/50 focus:border-primary/60 focus:ring-1 focus:ring-primary/20"
            />
          </div>

          <div className="md:col-span-3 space-y-1">
            <label className="font-semibold text-muted-foreground flex items-center">
              <span>Site Address / Risk Location</span>
              <span className="ml-0.5 text-destructive font-bold">*</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              value={activeProject.siteAddress || ""}
              onChange={(e) => updateField("siteAddress", e.target.value)}
              placeholder={sitePlaceholder}
              className="w-full h-10 rounded-md border border-border bg-input px-3 text-sm text-foreground outline-none transition-colors hover:border-primary/50 focus:border-primary/60 focus:ring-1 focus:ring-primary/20"
            />
          </div>

          {/* Values Section */}
          <div className="space-y-1">
            <label className="font-semibold text-muted-foreground flex items-center">
              <span>{isEar ? "Erection / Contract Works Value" : "Contract Works Value"} ({currencySymbol})</span>
              <span className="ml-0.5 text-destructive font-bold">*</span>
            </label>
            <input
              type="number"
              readOnly={readOnly}
              value={activeProject.contractWorksValue !== undefined && activeProject.contractWorksValue !== null ? activeProject.contractWorksValue : ""}
              onChange={(e) => updateField("contractWorksValue", e.target.value === "" ? "" : (Number(e.target.value) || 0))}
              placeholder="e.g. 45000000"
              className="w-full h-10 rounded-md border border-border bg-input px-3 text-sm text-foreground font-mono outline-none transition-colors hover:border-primary/50 focus:border-primary/60 focus:ring-1 focus:ring-primary/20"
            />
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-muted-foreground">
              {isEar ? "Plant & Machinery to be Erected" : "Plant & Machinery Value"} ({currencySymbol})
            </label>
            <input
              type="number"
              readOnly={readOnly}
              value={activeProject.plantMachineryValue !== undefined && activeProject.plantMachineryValue !== null ? activeProject.plantMachineryValue : ""}
              onChange={(e) => updateField("plantMachineryValue", e.target.value === "" ? "" : (Number(e.target.value) || 0))}
              placeholder="e.g. 5000000"
              className="w-full h-10 rounded-md border border-border bg-input px-3 text-sm text-foreground font-mono outline-none transition-colors hover:border-primary/50 focus:border-primary/60 focus:ring-1 focus:ring-primary/20"
            />
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-muted-foreground">
              Materials Supplied by Principal ({currencySymbol})
            </label>
            <input
              type="number"
              readOnly={readOnly}
              value={activeProject.materialsSuppliedByPrincipal !== undefined && activeProject.materialsSuppliedByPrincipal !== null ? activeProject.materialsSuppliedByPrincipal : ""}
              onChange={(e) => updateField("materialsSuppliedByPrincipal", e.target.value === "" ? "" : (Number(e.target.value) || 0))}
              placeholder="e.g. 2500000"
              className="w-full h-10 rounded-md border border-border bg-input px-3 text-sm text-foreground font-mono outline-none transition-colors hover:border-primary/50 focus:border-primary/60 focus:ring-1 focus:ring-primary/20"
            />
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-muted-foreground">
              Removal of Debris Limit ({currencySymbol})
            </label>
            <input
              type="number"
              readOnly={readOnly}
              value={activeProject.removalOfDebrisLimit !== undefined && activeProject.removalOfDebrisLimit !== null ? activeProject.removalOfDebrisLimit : ""}
              onChange={(e) => updateField("removalOfDebrisLimit", e.target.value === "" ? "" : (Number(e.target.value) || 0))}
              placeholder="e.g. 1500000"
              className="w-full h-10 rounded-md border border-border bg-input px-3 text-sm text-foreground font-mono outline-none transition-colors hover:border-primary/50 focus:border-primary/60 focus:ring-1 focus:ring-primary/20"
            />
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-muted-foreground flex items-center">
              <span>Third-Party Liability Limit ({currencySymbol})</span>
              <span className="ml-0.5 text-destructive font-bold">*</span>
            </label>
            <input
              type="number"
              readOnly={readOnly}
              value={activeProject.thirdPartyLiabilityLimit !== undefined && activeProject.thirdPartyLiabilityLimit !== null ? activeProject.thirdPartyLiabilityLimit : ""}
              onChange={(e) => updateField("thirdPartyLiabilityLimit", e.target.value === "" ? "" : (Number(e.target.value) || 0))}
              placeholder="e.g. 10000000"
              className="w-full h-10 rounded-md border border-border bg-input px-3 text-sm text-foreground font-mono outline-none transition-colors hover:border-primary/50 focus:border-primary/60 focus:ring-1 focus:ring-primary/20"
            />
          </div>

          {/* Dates & Periods */}
          <div className="space-y-1">
            <label className="font-semibold text-muted-foreground flex items-center">
              <span>{isEar ? "Erection Commencement Date" : "Construction Commencement Date"}</span>
              <span className="ml-0.5 text-destructive font-bold">*</span>
            </label>
            <DateField
              disabled={readOnly}
              readOnly={readOnly}
              value={activeProject.constructionCommenceDate || ""}
              onChange={(val) => updateField("constructionCommenceDate", val)}
              placeholder="Select commencement date"
            />
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-muted-foreground flex items-center">
              <span>{isEar ? "Erection Completion Date" : "Construction Completion Date"}</span>
              <span className="ml-0.5 text-destructive font-bold">*</span>
            </label>
            <DateField
              disabled={readOnly}
              readOnly={readOnly}
              value={activeProject.constructionExpiryDate || ""}
              onChange={(val) => updateField("constructionExpiryDate", val)}
              min={activeProject.constructionCommenceDate || ""}
              placeholder="Select completion date"
            />
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-muted-foreground">
              Defect Liability / Maintenance (Months)
            </label>
            <input
              type="number"
              readOnly={readOnly}
              value={activeProject.maintenancePeriodMonths !== undefined && activeProject.maintenancePeriodMonths !== null ? activeProject.maintenancePeriodMonths : ""}
              onChange={(e) => updateField("maintenancePeriodMonths", e.target.value === "" ? "" : (Number(e.target.value) || 0))}
              placeholder="e.g. 12"
              className="w-full h-10 rounded-md border border-border bg-input px-3 text-sm text-foreground outline-none transition-colors hover:border-primary/50 focus:border-primary/60 focus:ring-1 focus:ring-primary/20"
            />
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-muted-foreground">
              Testing & Commissioning Period (Weeks)
            </label>
            <input
              type="number"
              readOnly={readOnly}
              value={activeProject.testingPeriodWeeks !== undefined && activeProject.testingPeriodWeeks !== null ? activeProject.testingPeriodWeeks : ""}
              onChange={(e) => updateField("testingPeriodWeeks", e.target.value === "" ? "" : (Number(e.target.value) || 0))}
              placeholder="e.g. 4"
              className="w-full h-10 rounded-md border border-border bg-input px-3 text-sm text-foreground outline-none transition-colors hover:border-primary/50 focus:border-primary/60 focus:ring-1 focus:ring-primary/20"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
