import React from "react";
import {
  FileLock,
  Certificate,
  Handshake,
  ShieldCheck,
  CalendarCheck,
} from "@phosphor-icons/react";
import { formatCurrency } from "../../utils/format.js";
import { safeArray } from "../../config/quoteFieldHelper.js";
import CommercialSelect from "./CommercialSelect.jsx";
import DateField from "../ui/DateField";

const BOND_TYPES = [
  { value: "performance_bond", label: "Performance Bond (Standard Contract Execution)" },
  { value: "tender_bond", label: "Tender / Bid Bond (Tender Participation Guarantee)" },
  { value: "advance_payment_bond", label: "Advance Payment Bond (Mobilization / Advance Guarantee)" },
  { value: "maintenance_bond", label: "Maintenance / Defect Liability Bond" },
  { value: "customs_bond", label: "Customs & Excise Security Bond" },
  { value: "supply_bond", label: "Materials Supply & Delivery Guarantee" },
];

const COLLATERAL_TYPES = [
  "Fixed Deposit (FD) Lien / 100% Margin",
  "Fixed Deposit (FD) Lien / 50% Margin",
  "Clean / Unsecured (Based on Corporate Rating)",
  "Director's Joint & Several Personal Guarantee",
  "Holding Company Corporate Guarantee",
  "Bank Counter-Guarantee (SBLC)",
];

export default function BondsScheduleManager({
  bondsSchedules: rawBondsSchedules,
  currencySymbol = "$",
  onChangeBondsSchedules,
  readOnly = false,
}) {
  const bondsSchedules = safeArray(rawBondsSchedules);
  const activeBond = bondsSchedules[0] || {
    id: crypto.randomUUID(),
    bondType: "performance_bond",
    beneficiaryName: "",
    contractReferenceNo: "",
    contractSum: "",
    bondPercentage: 5.0,
    guaranteeAmount: "",
    bondAmount: 0,
    guaranteeCommenceDate: new Date().toISOString().slice(0, 10),
    guaranteeExpiryDate: new Date(Date.now() + 365 * 24 * 3600 * 1000)
      .toISOString()
      .slice(0, 10),
    collateralType: COLLATERAL_TYPES[3],
    collateralSecurityType: COLLATERAL_TYPES[3],
  };

  const initializedRef = React.useRef(false);
  React.useEffect(() => {
    if (!initializedRef.current && bondsSchedules.length === 0 && onChangeBondsSchedules) {
      initializedRef.current = true;
      onChangeBondsSchedules([activeBond]);
    }
  }, [bondsSchedules.length, onChangeBondsSchedules]);

  const updateField = (key, value) => {
    const updated = { ...activeBond, [key]: value };
    if (key === "contractSum" || key === "bondPercentage") {
      const sum = Number(key === "contractSum" ? value : updated.contractSum) || 0;
      const pct = Number(key === "bondPercentage" ? value : updated.bondPercentage) || 0;
      const calcVal = (sum * pct) / 100;
      updated.guaranteeAmount = calcVal || "";
      updated.bondAmount = calcVal;
    }
    if (key === "guaranteeAmount") {
      updated.bondAmount = Number(value) || 0;
    }
    if (key === "collateralType") {
      updated.collateralSecurityType = value;
    }
    onChangeBondsSchedules([updated]);
  };

  return (
    <div className="space-y-4">
      {/* KPI Banner */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="p-3.5 rounded-lg border border-border bg-card/60">
          <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            Total Contract Sum
          </p>
          <p className="text-xl font-bold text-foreground mt-1">
            {formatCurrency(activeBond.contractSum || 0, currencySymbol)}
          </p>
        </div>
        <div className="p-3.5 rounded-lg border border-border bg-card/60">
          <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            Required Guarantee Amount ({activeBond.bondPercentage}%)
          </p>
          <p className="text-xl font-bold text-foreground mt-1 text-primary">
            {formatCurrency(activeBond.guaranteeAmount || 0, currencySymbol)}
          </p>
        </div>
        <div className="p-3.5 rounded-lg border border-border bg-card/60">
          <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            Security / Counter-Indemnity Basis
          </p>
          <p className="text-sm font-bold text-foreground mt-1 text-emerald-400 truncate">
            {activeBond.collateralType}
          </p>
        </div>
      </div>

      {/* Bond Underwriting Parameters Card */}
      <div className="rounded-lg border border-border bg-card p-4 space-y-4">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary/15 text-primary">
              <Certificate size={16} weight="bold" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-foreground">
                Bonds & Financial Guarantee Underwriting Schedule
              </h4>
              <p className="text-xs text-muted-foreground">
                Beneficiary obligee, contract references, bond amounts, and collateral securities
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          <div className="md:col-span-2">
            <CommercialSelect
              label="Bond Guarantee Type"
              required
              disabled={readOnly}
              value={activeBond.bondType}
              onChange={(val) => updateField("bondType", val)}
              options={BOND_TYPES}
              placeholder="Select guarantee type"
            />
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-muted-foreground flex items-center">
              <span>Contract Reference No</span>
              <span className="ml-0.5 text-destructive font-bold">*</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              value={activeBond.contractReferenceNo || ""}
              onChange={(e) => updateField("contractReferenceNo", e.target.value)}
              placeholder="e.g. JKR/T/2026/0488-B"
              className="w-full h-10 rounded-md border border-border bg-input px-3 text-sm text-foreground font-mono outline-none transition-colors hover:border-primary/50 focus:border-primary/60 focus:ring-1 focus:ring-primary/20"
            />
          </div>

          <div className="md:col-span-2 space-y-1">
            <label className="font-semibold text-muted-foreground flex items-center">
              <span>Beneficiary / Obligee Entity</span>
              <span className="ml-0.5 text-destructive font-bold">*</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              value={activeBond.beneficiaryName || ""}
              onChange={(e) => updateField("beneficiaryName", e.target.value)}
              placeholder="e.g. Ministry of Works / Principal Corporation"
              className="w-full h-10 rounded-md border border-border bg-input px-3 text-sm text-foreground outline-none transition-colors hover:border-primary/50 focus:border-primary/60 focus:ring-1 focus:ring-primary/20"
            />
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-muted-foreground flex items-center">
              <span>Contract Sum ({currencySymbol})</span>
              <span className="ml-0.5 text-destructive font-bold">*</span>
            </label>
            <input
              type="number"
              readOnly={readOnly}
              value={activeBond.contractSum ?? ""}
              onChange={(e) => updateField("contractSum", e.target.value === "" ? "" : Number(e.target.value))}
              placeholder="e.g. 5,000,000"
              className="w-full h-10 rounded-md border border-border bg-input px-3 text-sm text-foreground font-mono outline-none transition-colors hover:border-primary/50 focus:border-primary/60 focus:ring-1 focus:ring-primary/20"
            />
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-muted-foreground flex items-center">
              <span>Bond Percentage (%)</span>
              <span className="ml-0.5 text-destructive font-bold">*</span>
            </label>
            <input
              type="number"
              step="0.1"
              readOnly={readOnly}
              value={activeBond.bondPercentage ?? ""}
              onChange={(e) => updateField("bondPercentage", e.target.value === "" ? "" : Number(e.target.value))}
              className="w-full h-10 rounded-md border border-border bg-input px-3 text-sm text-foreground font-mono outline-none transition-colors hover:border-primary/50 focus:border-primary/60 focus:ring-1 focus:ring-primary/20"
            />
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-muted-foreground flex items-center">
              <span>Guarantee Amount ({currencySymbol})</span>
              <span className="ml-0.5 text-destructive font-bold">*</span>
            </label>
            <input
              type="number"
              readOnly={readOnly}
              value={activeBond.guaranteeAmount ?? ""}
              onChange={(e) => updateField("guaranteeAmount", e.target.value === "" ? "" : Number(e.target.value))}
              placeholder="0.00"
              className="w-full h-10 rounded-md border border-border bg-input px-3 text-sm text-foreground font-mono outline-none transition-colors hover:border-primary/50 focus:border-primary/60 focus:ring-1 focus:ring-primary/20 font-bold text-primary"
            />
          </div>

          <div>
            <CommercialSelect
              label="Security / Collateral Structure"
              disabled={readOnly}
              value={activeBond.collateralType}
              onChange={(val) => updateField("collateralType", val)}
              options={COLLATERAL_TYPES}
              placeholder="Select collateral structure"
            />
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-muted-foreground flex items-center">
              <span>Guarantee Commencement Date</span>
              <span className="ml-0.5 text-destructive font-bold">*</span>
            </label>
            <DateField
              disabled={readOnly}
              readOnly={readOnly}
              value={activeBond.guaranteeCommenceDate || ""}
              onChange={(val) => updateField("guaranteeCommenceDate", val)}
              placeholder="Select commencement date"
            />
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-muted-foreground flex items-center">
              <span>Guarantee Expiry Date</span>
              <span className="ml-0.5 text-destructive font-bold">*</span>
            </label>
            <DateField
              disabled={readOnly}
              readOnly={readOnly}
              value={activeBond.guaranteeExpiryDate || ""}
              onChange={(val) => updateField("guaranteeExpiryDate", val)}
              min={activeBond.guaranteeCommenceDate || ""}
              placeholder="Select expiry date"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
