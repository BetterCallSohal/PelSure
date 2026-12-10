// src/components/commercial/MoneyInsuranceSchedule.jsx
// Enterprise Underwriting Schedule for Money Insurance (Cash-in-Transit & Cash on Premises)
// Fully compliant with PelSure Tier-1 Design System (no native select, no raw emojis, Phosphor icons only)

import React, { useState } from "react";
import {
  CurrencyCircleDollar,
  ShieldCheck,
  Vault,
  Truck,
  Building,
  Key,
  Users,
  Info,
  CheckCircle,
  CaretDown,
  Check,
  WarningCircle,
  Plus,
  Trash,
  Lock,
} from "@phosphor-icons/react";
import { formatCurrency, formatCurrencyCompact } from "../../utils/format.js";

// Custom PelSure Popover Select (Enterprise Standard — No Native <select>)
function FloatingSelect({ value, onChange, options, placeholder = "Select option", icon: Icon }) {
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.value === value);

  return (
    <div className="relative w-full">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs rounded-md border border-input bg-card text-foreground hover:border-primary/60 transition-colors focus:outline-none focus:ring-1 focus:ring-primary shadow-xs"
      >
        <div className="flex items-center gap-2 truncate">
          {Icon && <Icon size={14} className="text-muted-foreground shrink-0" />}
          <span className="truncate">{selected ? selected.label : <span className="text-muted-foreground">{placeholder}</span>}</span>
        </div>
        <CaretDown size={12} className={`text-muted-foreground shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-[90]" onClick={() => setOpen(false)} />
          <div className="absolute left-0 top-full mt-1 w-full min-w-[200px] z-[100] max-h-56 overflow-y-auto rounded-md border border-border bg-card p-1 shadow-xl">
            {options.map((opt) => {
              const isSelected = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 text-xs rounded-sm text-left transition-colors ${
                    isSelected ? "bg-primary/10 text-primary font-medium" : "text-foreground hover:bg-muted"
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {isSelected && <Check size={12} className="text-primary shrink-0 ml-1" />}
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

const ESCORT_OPTIONS = [
  { value: "employees_1", label: "Single Authorized Employee / Messenger (Under Limit)" },
  { value: "employees_2", label: "Dual Custody (2 Able-bodied Regular Employees)" },
  { value: "employees_3_plus", label: "3 or More Employees Custody Group" },
  { value: "armed_guard", label: "Armed Security Guard Escort Company" },
  { value: "armored_carrier", label: "Licensed Armored Vehicle Service (Brink's / Securicor / Certis)" },
];

const SAFE_CLASSIFICATIONS = [
  { value: "class_1", label: "Class 1: Heavy Tested Burglar & Fire Resistant Safe (>500kg / Anchored)" },
  { value: "class_2", label: "Class 2: Standard Commercial Safe with Double Bitted Key / Combination" },
  { value: "strongroom", label: "Reinforced Concrete Strongroom / Vault with Time Lock" },
  { value: "cash_box", label: "Light Duty Metal Cash Box / Locked Filing Cabinet (<200kg)" },
];

const LOCK_MECHANISMS = [
  { value: "dual_key", label: "Dual Key Control (Two Separate Keyholders Required)" },
  { value: "key_combo", label: "Key Lock + 3-Wheel Combination Lock" },
  { value: "digital_biometric", label: "Electronic Digital Keypad + Biometric Fingerprint" },
  { value: "time_lock", label: "Time-Delay Electronic Lock with Audit Trail" },
  { value: "single_key", label: "Single Cylinder Key Only" },
];

const ROUTE_TYPES = [
  { value: "bank_to_premises", label: "Bank to Insured Premises (Cash for Payroll / Floats)" },
  { value: "premises_to_bank", label: "Insured Premises to Bank (Daily Collections Deposit)" },
  { value: "customer_collections", label: "Customer / Retail Premises Collections & Drop-off" },
  { value: "multisite_transfer", label: "Inter-Branch / Multi-Store Cash Float Transfers" },
];

export default function MoneyInsuranceSchedule({
  moneyData = {},
  currencySymbol = "RM",
  countryCode = "MY",
  clientRevenue = 0,
  onChangeMoney,
}) {
  const current = moneyData || {};

  const handleFieldChange = (field, value) => {
    if (typeof onChangeMoney === "function") {
      onChangeMoney({
        ...current,
        [field]: value,
      });
    }
  };

  // Safe numerical calculations for KPIs
  const transitLimit = Number(String(current.transitLimitAot || "50000").replace(/[^0-9.]/g, "")) || 0;
  const annualCarrying = Number(String(current.estimatedAnnualCarrying || "1200000").replace(/[^0-9.]/g, "")) || 0;
  const safeLimit = Number(String(current.safeLimitOutsideHours || "50000").replace(/[^0-9.]/g, "")) || 0;
  const tillLimit = Number(String(current.openTillLimitBusinessHours || current.tillLimitBusinessHours || "20000").replace(/[^0-9.]/g, "")) || 0;
  const totalExposureSum = transitLimit + safeLimit + tillLimit;

  return (
    <div className="space-y-6">
      {/* ── Top Underwriting KPI Summary Banner ─────────────────────────── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="p-3 rounded-lg border border-border/80 bg-card/60 shadow-xs">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-medium mb-1">
            <Truck size={14} className="text-primary" />
            <span>Any One Transit (AOT)</span>
          </div>
          <div className="text-lg font-bold text-foreground">
            {formatCurrency(transitLimit, currencySymbol)}
          </div>
          <div className="text-[10px] text-muted-foreground mt-0.5">
            Single Carrying Maximum
          </div>
        </div>

        <div className="p-3 rounded-lg border border-border/80 bg-card/60 shadow-xs">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-medium mb-1">
            <CurrencyCircleDollar size={14} className="text-emerald-500" />
            <span>Estimated Annual Carrying</span>
          </div>
          <div className="text-lg font-bold text-foreground">
            {formatCurrency(annualCarrying, currencySymbol)}
          </div>
          <div className="text-[10px] text-muted-foreground mt-0.5">
            Annual Bank & Transit Volume
          </div>
        </div>

        <div className="p-3 rounded-lg border border-border/80 bg-card/60 shadow-xs">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-medium mb-1">
            <Vault size={14} className="text-amber-500" />
            <span>Locked Safe Limit</span>
          </div>
          <div className="text-lg font-bold text-foreground">
            {formatCurrency(safeLimit, currencySymbol)}
          </div>
          <div className="text-[10px] text-muted-foreground mt-0.5">
            Outside Trading Hours in Safe
          </div>
        </div>

        <div className="p-3 rounded-lg border border-border/80 bg-card/60 shadow-xs">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-medium mb-1">
            <Building size={14} className="text-blue-500" />
            <span>Till & Counter Float</span>
          </div>
          <div className="text-lg font-bold text-foreground">
            {formatCurrency(tillLimit, currencySymbol)}
          </div>
          <div className="text-[10px] text-muted-foreground mt-0.5">
            During Business Hours on Premises
          </div>
        </div>
      </div>

      {/* ── Section A: Money in Transit (CIT) Underwriting ──────────────── */}
      <div className="rounded-lg border border-border/80 bg-card/40 p-4 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-border/60">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-md bg-primary/10 text-primary">
              <Truck size={16} />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-foreground">Section 1: Money in Transit (Cash-in-Transit)</h3>
              <p className="text-xs text-muted-foreground">
                Underwriting limits for money in transit between bank, business premises, collection sites, and branches
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold px-2 py-0.5 rounded bg-primary/10 text-primary border border-primary/20">
            Carrying Basis
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="text-xs font-medium text-foreground block mb-1">
              Any One Transit Limit (AOT) <span className="text-destructive">*</span>
            </label>
            <div className="relative">
              <span className="absolute left-3 top-2.5 text-xs text-muted-foreground font-medium">{currencySymbol}</span>
              <input
                type="text"
                value={current.transitLimitAot ?? ""}
                onChange={(e) => handleFieldChange("transitLimitAot", e.target.value.replace(/[^0-9.]/g, ""))}
                placeholder="e.g. 50000"
                className="w-full pl-10 pr-3 py-2 text-xs rounded-md border border-input bg-card text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-xs"
              />
            </div>
            <p className="text-[10px] text-muted-foreground mt-1">Maximum cash carried in any single journey</p>
          </div>

          <div>
            <label className="text-xs font-medium text-foreground block mb-1">
              Estimated Annual Carrying (EAC) <span className="text-destructive">*</span>
            </label>
            <div className="relative">
              <span className="absolute left-3 top-2.5 text-xs text-muted-foreground font-medium">{currencySymbol}</span>
              <input
                type="text"
                value={current.estimatedAnnualCarrying ?? ""}
                onChange={(e) => handleFieldChange("estimatedAnnualCarrying", e.target.value.replace(/[^0-9.]/g, ""))}
                placeholder="e.g. 1200000"
                className="w-full pl-10 pr-3 py-2 text-xs rounded-md border border-input bg-card text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-xs"
              />
            </div>
            <p className="text-[10px] text-muted-foreground mt-1">Total annual gross cash moved for premium rating</p>
          </div>

          <div>
            <label className="text-xs font-medium text-foreground block mb-1">
              Transit Escort & Security Protocol <span className="text-destructive">*</span>
            </label>
            <FloatingSelect
              value={current.transitEscortType || (current.escortProtocol === "dual_employee" ? "employees_2" : (current.escortProtocol || "employees_2"))}
              onChange={(val) => handleFieldChange("transitEscortType", val)}
              options={ESCORT_OPTIONS}
              icon={ShieldCheck}
            />
            <p className="text-[10px] text-muted-foreground mt-1">Underwriting security warranty compliance</p>
          </div>

          <div>
            <label className="text-xs font-medium text-foreground block mb-1">
              Primary Transit Route / Purpose
            </label>
            <FloatingSelect
              value={current.transitRouteType || "premises_to_bank"}
              onChange={(val) => handleFieldChange("transitRouteType", val)}
              options={ROUTE_TYPES}
              icon={Building}
            />
            <p className="text-[10px] text-muted-foreground mt-1">Standard journey pattern</p>
          </div>

          <div>
            <label className="text-xs font-medium text-foreground block mb-1">
              Transit Frequency
            </label>
            <input
              type="text"
              value={current.transitFrequency ?? ""}
              onChange={(e) => handleFieldChange("transitFrequency", e.target.value)}
              placeholder="e.g. Daily / 3 Times per Week"
              className="w-full px-3 py-2 text-xs rounded-md border border-input bg-card text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-xs"
            />
            <p className="text-[10px] text-muted-foreground mt-1">Frequency of bank deposits and withdrawals</p>
          </div>

          <div>
            <label className="text-xs font-medium text-foreground block mb-1">
              Maximum Transit Radius / Distance
            </label>
            <input
              type="text"
              value={current.maxTransitRadiusKm ?? ""}
              onChange={(e) => handleFieldChange("maxTransitRadiusKm", e.target.value)}
              placeholder="e.g. 25 km / Nationwide"
              className="w-full px-3 py-2 text-xs rounded-md border border-input bg-card text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-xs"
            />
            <p className="text-[10px] text-muted-foreground mt-1">Territorial journey radius from premises</p>
          </div>
        </div>
      </div>

      {/* ── Section B: Money on Premises Underwriting ───────────────────── */}
      <div className="rounded-lg border border-border/80 bg-card/40 p-4 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-border/60">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-md bg-amber-500/10 text-amber-500">
              <Vault size={16} />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-foreground">Section 2: Money on Premises & Safe Custody</h3>
              <p className="text-xs text-muted-foreground">
                Limits of indemnity for cash held inside safes, open counters, registers, and private residences
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold px-2 py-0.5 rounded bg-amber-500/10 text-amber-500 border border-amber-500/20">
            Premises Basis
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="text-xs font-medium text-foreground block mb-1">
              Locked in Safe / Strongroom <span className="text-destructive">*</span>
            </label>
            <div className="relative">
              <span className="absolute left-3 top-2.5 text-xs text-muted-foreground font-medium">{currencySymbol}</span>
              <input
                type="text"
                value={current.safeLimitOutsideHours ?? ""}
                onChange={(e) => handleFieldChange("safeLimitOutsideHours", e.target.value.replace(/[^0-9.]/g, ""))}
                placeholder="e.g. 50000"
                className="w-full pl-10 pr-3 py-2 text-xs rounded-md border border-input bg-card text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-xs"
              />
            </div>
            <p className="text-[10px] text-muted-foreground mt-1">Outside business hours in approved safe</p>
          </div>

          <div>
            <label className="text-xs font-medium text-foreground block mb-1">
              In Till / Open Counter Float <span className="text-destructive">*</span>
            </label>
            <div className="relative">
              <span className="absolute left-3 top-2.5 text-xs text-muted-foreground font-medium">{currencySymbol}</span>
              <input
                type="text"
                value={current.openTillLimitBusinessHours ?? current.tillLimitBusinessHours ?? ""}
                onChange={(e) => handleFieldChange("openTillLimitBusinessHours", e.target.value.replace(/[^0-9.]/g, ""))}
                placeholder="e.g. 20000"
                className="w-full pl-10 pr-3 py-2 text-xs rounded-md border border-input bg-card text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-xs"
              />
            </div>
            <p className="text-[10px] text-muted-foreground mt-1">During business trading hours</p>
          </div>

          <div>
            <label className="text-xs font-medium text-foreground block mb-1">
              Outside Safe (Locked Drawers)
            </label>
            <div className="relative">
              <span className="absolute left-3 top-2.5 text-xs text-muted-foreground font-medium">{currencySymbol}</span>
              <input
                type="text"
                value={current.outsideSafeLimit ?? current.outsideSafeLockedDrawer ?? ""}
                onChange={(e) => handleFieldChange("outsideSafeLimit", e.target.value.replace(/[^0-9.]/g, ""))}
                placeholder="e.g. 2500"
                className="w-full pl-10 pr-3 py-2 text-xs rounded-md border border-input bg-card text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-xs"
              />
            </div>
            <p className="text-[10px] text-muted-foreground mt-1">Outside business hours not in safe</p>
          </div>

          <div>
            <label className="text-xs font-medium text-foreground block mb-1">
              In Custody at Private Residence
            </label>
            <div className="relative">
              <span className="absolute left-3 top-2.5 text-xs text-muted-foreground font-medium">{currencySymbol}</span>
              <input
                type="text"
                value={current.privateResidenceLimit ?? current.custodyPrivateResidence ?? ""}
                onChange={(e) => handleFieldChange("privateResidenceLimit", e.target.value.replace(/[^0-9.]/g, ""))}
                placeholder="e.g. 5000"
                className="w-full pl-10 pr-3 py-2 text-xs rounded-md border border-input bg-card text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-xs"
              />
            </div>
            <p className="text-[10px] text-muted-foreground mt-1">Overnight by authorized director/manager</p>
          </div>
        </div>
      </div>

      {/* ── Section C: Safe & Strongroom Security Specifications ─────────── */}
      <div className="rounded-lg border border-border/80 bg-card/40 p-4 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-border/60">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-md bg-blue-500/10 text-blue-500">
              <ShieldCheck size={16} />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-foreground">Section 3: Safe, Strongroom & Vault Specifications</h3>
              <p className="text-xs text-muted-foreground">
                Technical details of physical storage units required for insurer warranty compliance
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold px-2 py-0.5 rounded bg-blue-500/10 text-blue-500 border border-blue-500/20">
            Physical Hardware
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="text-xs font-medium text-foreground block mb-1">
              Safe Make & Model
            </label>
            <input
              type="text"
              value={current.safeMakeModel ?? ""}
              onChange={(e) => handleFieldChange("safeMakeModel", e.target.value)}
              placeholder="e.g. Chubbsafes Fortress / Lion Sovereign"
              className="w-full px-3 py-2 text-xs rounded-md border border-input bg-card text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-xs"
            />
            <p className="text-[10px] text-muted-foreground mt-1">Manufacturer and series model</p>
          </div>

          <div>
            <label className="text-xs font-medium text-foreground block mb-1">
              Safe Classification / Burglary Rating <span className="text-destructive">*</span>
            </label>
            <FloatingSelect
              value={current.safeClassification || current.safeBurglaryRating || "class_1"}
              onChange={(val) => handleFieldChange("safeClassification", val)}
              options={SAFE_CLASSIFICATIONS}
              icon={Vault}
            />
            <p className="text-[10px] text-muted-foreground mt-1">Physical security construction class</p>
          </div>

          <div>
            <label className="text-xs font-medium text-foreground block mb-1">
              Locking Mechanism
            </label>
            <FloatingSelect
              value={current.lockMechanism || (current.safeLockType === "key_combination" ? "key_combo" : (current.safeLockType || "dual_key"))}
              onChange={(val) => handleFieldChange("lockMechanism", val)}
              options={LOCK_MECHANISMS}
              icon={Key}
            />
            <p className="text-[10px] text-muted-foreground mt-1">Access control mechanism</p>
          </div>

          <div>
            <label className="text-xs font-medium text-foreground block mb-1">
              Safe Weight (kg) & Concrete Anchoring
            </label>
            <input
              type="text"
              value={current.safeWeightKg ?? ""}
              onChange={(e) => handleFieldChange("safeWeightKg", e.target.value)}
              placeholder="e.g. 650 kg, Bolted to Reinforced Concrete"
              className="w-full px-3 py-2 text-xs rounded-md border border-input bg-card text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-xs"
            />
            <p className="text-[10px] text-muted-foreground mt-1">Safes &lt;350kg must be anchored by warranty</p>
          </div>

          <div>
            <label className="text-xs font-medium text-foreground block mb-1">
              Burglar Alarm & CMS Linkage
            </label>
            <input
              type="text"
              value={current.alarmLinkage ?? ""}
              onChange={(e) => handleFieldChange("alarmLinkage", e.target.value)}
              placeholder="e.g. 24/7 Central Monitoring Station (CMS) + Vibration Sensor"
              className="w-full px-3 py-2 text-xs rounded-md border border-input bg-card text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-xs"
            />
            <p className="text-[10px] text-muted-foreground mt-1">Seismic / vibration detection connected to alarm</p>
          </div>

          <div>
            <label className="text-xs font-medium text-foreground block mb-1">
              Safe Key Warranty Compliance
            </label>
            <div className="flex items-center gap-2 mt-2">
              <input
                type="checkbox"
                id="safeKeyWarranty"
                checked={current.safeKeyWarrantyComplied !== false}
                onChange={(e) => handleFieldChange("safeKeyWarrantyComplied", e.target.checked)}
                className="rounded border-input text-primary focus:ring-primary h-4 w-4"
              />
              <label htmlFor="safeKeyWarranty" className="text-xs text-foreground cursor-pointer select-none">
                Keys removed from premises nightly & never left unattended
              </label>
            </div>
            <p className="text-[10px] text-muted-foreground mt-1">Strict underwriter warranty condition</p>
          </div>
        </div>
      </div>

      {/* ── Section D: Damage to Safe & Custodian Assault Extensions ──────── */}
      <div className="rounded-lg border border-border/80 bg-card/40 p-4 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-border/60">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-md bg-emerald-500/10 text-emerald-500">
              <Users size={16} />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-foreground">Section 4: Hardware Damage & Custodian Assault Riders</h3>
              <p className="text-xs text-muted-foreground">
                Additional property protection and personal accident coverage for employees carrying cash
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
            Extensions
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="text-xs font-medium text-foreground block mb-1">
              Damage to Safe & Premises Limit
            </label>
            <div className="relative">
              <span className="absolute left-3 top-2.5 text-xs text-muted-foreground font-medium">{currencySymbol}</span>
              <input
                type="text"
                value={current.damageToSafeLimit ?? ""}
                onChange={(e) => handleFieldChange("damageToSafeLimit", e.target.value.replace(/[^0-9.]/g, ""))}
                placeholder="e.g. 10000"
                className="w-full pl-10 pr-3 py-2 text-xs rounded-md border border-input bg-card text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-xs"
              />
            </div>
            <p className="text-[10px] text-muted-foreground mt-1">Cost of repairing safe/strongroom after burglary</p>
          </div>

          <div>
            <label className="text-xs font-medium text-foreground block mb-1">
              PA Assault Rider (Death & PTD per Person)
            </label>
            <div className="relative">
              <span className="absolute left-3 top-2.5 text-xs text-muted-foreground font-medium">{currencySymbol}</span>
              <input
                type="text"
                value={current.paAssaultLimitPerPerson ?? current.assaultRiderLimit ?? ""}
                onChange={(e) => handleFieldChange("paAssaultLimitPerPerson", e.target.value.replace(/[^0-9.]/g, ""))}
                placeholder="e.g. 20000"
                className="w-full pl-10 pr-3 py-2 text-xs rounded-md border border-input bg-card text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-xs"
              />
            </div>
            <p className="text-[10px] text-muted-foreground mt-1">Bodily injury / death during robbery or hold-up</p>
          </div>

          <div>
            <label className="text-xs font-medium text-foreground block mb-1">
              Number of Insured Cashiers / Messengers
            </label>
            <input
              type="text"
              value={current.paAssaultHeadcount ?? current.cashierHeadcount ?? ""}
              onChange={(e) => handleFieldChange("paAssaultHeadcount", e.target.value.replace(/[^0-9]/g, ""))}
              placeholder="e.g. 4"
              className="w-full px-3 py-2 text-xs rounded-md border border-input bg-card text-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-xs"
            />
            <p className="text-[10px] text-muted-foreground mt-1">Employees covered under assault rider</p>
          </div>
        </div>
      </div>
    </div>
  );
}
