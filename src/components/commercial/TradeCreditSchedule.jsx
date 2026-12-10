// src/components/commercial/TradeCreditSchedule.jsx
// Enterprise Underwriting Schedule for Trade Credit Insurance (Accounts Receivable Protection)
// Fully compliant with PelSure Tier-1 Design System (1:1 parity with Step 2 BusinessSection)

import React, { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  TrendUp,
  Buildings,
  ShieldCheck,
  Receipt,
  CaretDown,
  Check,
  Plus,
  Trash,
  CalendarCheck,
  Percent,
} from "@phosphor-icons/react";
import { formatCurrency } from "../../utils/format.js";

const INPUT_CLS = "flex h-9 w-full rounded-sm border border-border bg-input px-3 text-sm text-foreground placeholder:text-muted-foreground outline-none transition-colors focus:border-primary/60 focus:ring-1 focus:ring-primary/20 hover:border-primary/40 text-left";
const CARD_CLS = "rounded border border-border bg-card shadow-sm overflow-hidden";

// ── Shared Design System SectionCard (Matches Step 2 1:1) ─────────────────
function SectionCard({ icon, title, subtitle, action, children }) {
  return (
    <div className={CARD_CLS}>
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-border">
        <div className="flex items-center gap-2.5">
          <div
            className="flex h-7 w-7 items-center justify-center rounded-sm shrink-0"
            style={{ background: "color-mix(in srgb, hsl(var(--primary)) 15%, transparent)" }}
          >
            <span style={{ color: "hsl(var(--primary))" }}>{icon}</span>
          </div>
          <div>
            <p className="text-sm font-semibold text-foreground">{title}</p>
            {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
          </div>
        </div>
        {action && <div>{action}</div>}
      </div>
      <div className="p-4">{children}</div>
    </div>
  );
}

// ── Shared Design System Dropdown (Matches Step 2 1:1) ─────────────────────
function Dropdown({
  label,
  required,
  value,
  onChange,
  options = [],
  placeholder = "Select",
  hint,
  error,
  className = "",
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0, width: 0 });
  const btnRef = useRef(null);
  const listRef = useRef(null);

  const updatePosition = () => {
    if (!btnRef.current) return;
    const r = btnRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - r.bottom;
    const listHeight = Math.min(options.length * 36 + 10, 240);
    const placeAbove = spaceBelow < listHeight && r.top > listHeight;

    setPos({
      top: placeAbove ? r.top - listHeight - 4 : r.bottom + 4,
      left: r.left,
      width: r.width,
    });
  };

  const toggle = () => {
    if (!open) updatePosition();
    setOpen((prev) => !prev);
  };

  useEffect(() => {
    if (!open) return;
    const handleScroll = () => setOpen(false);
    const handleClickOutside = (e) => {
      if (
        btnRef.current &&
        !btnRef.current.contains(e.target) &&
        listRef.current &&
        !listRef.current.contains(e.target)
      ) {
        setOpen(false);
      }
    };
    window.addEventListener("scroll", handleScroll, true);
    window.addEventListener("mousedown", handleClickOutside);
    return () => {
      window.removeEventListener("scroll", handleScroll, true);
      window.removeEventListener("mousedown", handleClickOutside);
    };
  }, [open]);

  const select = (v) => {
    onChange(v);
    setOpen(false);
  };

  const getLabel = (v) => {
    const m = (options || []).find((o) => (typeof o === "string" ? o : o.value) === v);
    return m ? (typeof m === "string" ? m : m.label) : null;
  };

  return (
    <div className={"flex flex-col gap-1 " + className}>
      {label && (
        <label className="text-xs font-medium text-muted-foreground flex items-center justify-between gap-2">
          <span>
            {label}
            {required && <span className="ml-0.5 text-destructive font-bold">*</span>}
          </span>
        </label>
      )}
      <button
        ref={btnRef}
        type="button"
        onClick={toggle}
        className={
          INPUT_CLS +
          " flex items-center justify-between gap-2 cursor-pointer " +
          (open ? "border-primary/60 ring-1 ring-primary/20" : "")
        }
      >
        <span className={"truncate " + (value ? "" : "text-muted-foreground")}>
          {value ? (getLabel(value) ?? value) : placeholder}
        </span>
        <CaretDown
          size={12}
          className="shrink-0 text-muted-foreground transition-transform duration-200"
          style={{ transform: open ? "rotate(180deg)" : "rotate(0deg)" }}
        />
      </button>
      {open &&
        createPortal(
          <div
            ref={listRef}
            style={{
              position: "fixed",
              top: pos.top,
              left: pos.left,
              width: pos.width,
              zIndex: 99999,
              backgroundColor: "hsl(var(--card))",
            }}
            className="rounded border border-border bg-card shadow-2xl overflow-hidden"
          >
            <div className="overflow-y-auto py-1 max-h-60">
              {options.map((o) => {
                const v = typeof o === "string" ? o : o.value;
                const l = typeof o === "string" ? o : o.label;
                const sel = v === value;
                return (
                  <button
                    key={v}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      select(v);
                    }}
                    className={
                      "w-full flex items-center justify-between px-3 py-2 text-xs cursor-pointer border-none transition-colors " +
                      (sel
                        ? "font-medium"
                        : "bg-transparent text-foreground hover:bg-muted/60")
                    }
                    style={
                      sel
                        ? {
                            background:
                              "color-mix(in srgb, hsl(var(--primary)) 12%, transparent)",
                            color: "hsl(var(--primary))",
                          }
                        : {}
                    }
                  >
                    <span className="truncate">{l}</span>
                    {sel && <Check size={11} style={{ color: "hsl(var(--primary))" }} />}
                  </button>
                );
              })}
            </div>
          </div>,
          document.body
        )}
      {error && (
        <span className="text-[11px] text-destructive flex items-center gap-1 font-medium mt-0.5">
          ✕ {error}
        </span>
      )}
      {!error && hint && (
        <span className="text-[11px] text-muted-foreground mt-0.5">{hint}</span>
      )}
    </div>
  );
}

const PAYMENT_TERMS_OPTIONS = [
  { value: "30_days", label: "30 Days Open Account (OA 30)" },
  { value: "60_days", label: "60 Days Open Account (OA 60)" },
  { value: "90_days", label: "90 Days Open Account (OA 90)" },
  { value: "120_days", label: "120 Days Extended Credit (OA 120)" },
  { value: "lc_at_sight", label: "Irrevocable Letter of Credit (LC at Sight)" },
  { value: "cad", label: "Cash Against Documents (CAD / DP)" },
];

const WAITING_PERIOD_OPTIONS = [
  { value: "90_days", label: "90 Days Waiting Period (Standard Commercial Default)" },
  { value: "120_days", label: "120 Days Waiting Period (Extended Insolvency)" },
  { value: "180_days", label: "180 Days Waiting Period (Export & Cross-Border)" },
  { value: "60_days", label: "60 Days Expedited Default (Accelerated)" },
];

const INDEMNITY_OPTIONS = [
  { value: 85, label: "85% Indemnity (15% Co-Insurance Share)" },
  { value: 90, label: "90% Indemnity (10% Co-Insurance Share - Market Standard)" },
  { value: 95, label: "95% Indemnity (5% Co-Insurance Share - Prime Accounts)" },
];

const BUYER_RISK_GRADES = [
  { value: "grade_1", label: "Grade 1: Prime / Blue Chip / Multinationals (Lowest Risk)" },
  { value: "grade_2", label: "Grade 2: Established Tier-1 Corporation (Low Risk)" },
  { value: "grade_3", label: "Grade 3: Standard SME / Commercial Trading (Moderate Risk)" },
  { value: "grade_4", label: "Grade 4: Leveraged / Volatile Cashflow (Watched Risk)" },
  { value: "grade_5", label: "Grade 5: High Risk / Extended Past Dues (Special Review)" },
];

export default function TradeCreditSchedule({
  creditData = {},
  currencySymbol = "RM",
  countryCode = "MY",
  clientRevenue = 0,
  onChangeCredit,
}) {
  const current = creditData || {};

  const handleFieldChange = (field, value) => {
    if (typeof onChangeCredit === "function") {
      onChangeCredit({
        ...current,
        [field]: value,
      });
    }
  };

  const buyers = Array.isArray(current.namedBuyers) ? current.namedBuyers : [];
  const totalBuyersLimit = buyers.reduce(
    (sum, b) =>
      sum + (Number(String(b.creditLimit || 0).replace(/[^0-9.]/g, "")) || 0),
    0
  );

  const handleAddBuyer = () => {
    const newBuyer = {
      id: "buyer_" + (buyers.length + 1) + "_" + Date.now().toString().slice(-4),
      buyerName: "",
      registrationNumber: "",
      country: countryCode === "IN" ? "India" : countryCode === "SG" ? "Singapore" : countryCode === "US" ? "United States" : "Malaysia",
      creditLimit: "",
      paymentTerms: "60_days",
      riskGrade: "grade_2",
    };
    handleFieldChange("namedBuyers", [...buyers, newBuyer]);
  };

  const handleUpdateBuyer = (index, field, val) => {
    const updated = buyers.map((b, idx) => {
      if (idx !== index) return b;
      return { ...b, [field]: val };
    });
    handleFieldChange("namedBuyers", updated);
  };

  const handleRemoveBuyer = (index) => {
    const updated = buyers.filter((_, idx) => idx !== index);
    handleFieldChange("namedBuyers", updated);
  };

  // Safe turnover initial value: use clientRevenue if insurableTurnover is not set yet
  const effectiveTurnover = current.insurableTurnover ?? (clientRevenue ? String(clientRevenue) : "");

  return (
    <div className="flex flex-col gap-4">
      {/* ── Section 1: Credit Turnover & Sales Terms Profile ────────────── */}
      <SectionCard
        icon={<TrendUp size={14} />}
        title="Credit Turnover & Sales Terms"
        subtitle="Turnover volume, export ratio, credit terms, and discretionary credit limits"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {/* Gross Annual Credit Turnover */}
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-muted-foreground flex items-center justify-between gap-2">
              <span>
                Gross Annual Credit Turnover
                <span className="ml-0.5 text-destructive font-bold">*</span>
              </span>
            </label>
            <div className="flex items-center border rounded-md overflow-hidden bg-input border-border focus-within:border-primary/60 focus-within:ring-1 focus-within:ring-primary/20">
              <span className="px-3 py-2 text-sm text-muted-foreground border-r border-border bg-muted whitespace-nowrap">
                {currencySymbol}
              </span>
              <input
                type="text"
                inputMode="decimal"
                maxLength={14}
                value={effectiveTurnover}
                onChange={(e) =>
                  handleFieldChange(
                    "insurableTurnover",
                    e.target.value.replace(/[^0-9.]/g, "")
                  )
                }
                placeholder="e.g. 10000000"
                className="flex-1 bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground outline-none text-left"
                style={{ textAlign: "left", direction: "ltr" }}
              />
            </div>
            <span className="text-[11px] text-muted-foreground mt-0.5">
              Total annual eligible B2B sales on open credit terms
            </span>
          </div>

          {/* Domestic Sales Ratio (%) */}
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-muted-foreground flex items-center justify-between gap-2">
              <span>
                Domestic Sales Ratio (%)
                <span className="ml-0.5 text-destructive font-bold">*</span>
              </span>
            </label>
            <div className="flex items-center border rounded-md overflow-hidden bg-input border-border focus-within:border-primary/60 focus-within:ring-1 focus-within:ring-primary/20">
              <input
                type="number"
                min="0"
                max="100"
                value={current.domesticSalesPct ?? ""}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === "") {
                    handleFieldChange("domesticSalesPct", "");
                  } else {
                    const dom = Math.max(0, Math.min(100, Number(val) || 0));
                    handleFieldChange("domesticSalesPct", dom);
                    handleFieldChange("exportSalesPct", 100 - dom);
                  }
                }}
                placeholder="e.g. 70"
                className="flex-1 bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground outline-none text-left"
                style={{ textAlign: "left", direction: "ltr" }}
              />
              <span className="px-3 py-2 text-sm text-muted-foreground border-l border-border bg-muted whitespace-nowrap">
                %
              </span>
            </div>
            <span className="text-[11px] text-muted-foreground mt-0.5">
              Percentage of credit sales within primary home market
            </span>
          </div>

          {/* Export Cross-Border Sales Ratio (%) */}
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-muted-foreground flex items-center justify-between gap-2">
              <span>Export Cross-Border Sales Ratio (%)</span>
            </label>
            <div className="flex items-center border rounded-md overflow-hidden bg-input border-border focus-within:border-primary/60 focus-within:ring-1 focus-within:ring-primary/20">
              <input
                type="number"
                min="0"
                max="100"
                value={current.exportSalesPct ?? ""}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === "") {
                    handleFieldChange("exportSalesPct", "");
                  } else {
                    const exp = Math.max(0, Math.min(100, Number(val) || 0));
                    handleFieldChange("exportSalesPct", exp);
                    handleFieldChange("domesticSalesPct", 100 - exp);
                  }
                }}
                placeholder="e.g. 30"
                className="flex-1 bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground outline-none text-left"
                style={{ textAlign: "left", direction: "ltr" }}
              />
              <span className="px-3 py-2 text-sm text-muted-foreground border-l border-border bg-muted whitespace-nowrap">
                %
              </span>
            </div>
            <span className="text-[11px] text-muted-foreground mt-0.5">
              International exports subject to sovereign risk
            </span>
          </div>

          {/* Maximum Credit Terms Allowed */}
          <Dropdown
            label="Maximum Credit Terms Allowed"
            required
            value={current.maxCreditDays || "60_days"}
            onChange={(val) => handleFieldChange("maxCreditDays", val)}
            options={PAYMENT_TERMS_OPTIONS}
            placeholder="Select payment terms"
            hint="Longest standard payment window extended to any buyer"
          />

          {/* Discretionary Credit Limit (DCL) */}
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-muted-foreground flex items-center justify-between gap-2">
              <span>
                Discretionary Credit Limit (DCL)
                <span className="ml-0.5 text-destructive font-bold">*</span>
              </span>
            </label>
            <div className="flex items-center border rounded-md overflow-hidden bg-input border-border focus-within:border-primary/60 focus-within:ring-1 focus-within:ring-primary/20">
              <span className="px-3 py-2 text-sm text-muted-foreground border-r border-border bg-muted whitespace-nowrap">
                {currencySymbol}
              </span>
              <input
                type="text"
                inputMode="decimal"
                maxLength={14}
                value={current.discretionaryCreditLimit ?? ""}
                onChange={(e) =>
                  handleFieldChange(
                    "discretionaryCreditLimit",
                    e.target.value.replace(/[^0-9.]/g, "")
                  )
                }
                placeholder={countryCode === "IN" ? "e.g. 500000" : "e.g. 50000"}
                className="flex-1 bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground outline-none text-left"
                style={{ textAlign: "left", direction: "ltr" }}
              />
            </div>
            <span className="text-[11px] text-muted-foreground mt-0.5">
              Autonomous trading limit without individual underwriter credit check
            </span>
          </div>

          {/* Average Days Sales Outstanding (DSO) */}
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-muted-foreground flex items-center justify-between gap-2">
              <span>Average Days Sales Outstanding (DSO)</span>
            </label>
            <div className="flex items-center border rounded-md overflow-hidden bg-input border-border focus-within:border-primary/60 focus-within:ring-1 focus-within:ring-primary/20">
              <input
                type="number"
                min="0"
                value={current.avgDsoDays ?? ""}
                onChange={(e) => handleFieldChange("avgDsoDays", e.target.value)}
                placeholder="e.g. 45"
                className="flex-1 bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground outline-none text-left"
                style={{ textAlign: "left", direction: "ltr" }}
              />
              <span className="px-3 py-2 text-sm text-muted-foreground border-l border-border bg-muted whitespace-nowrap">
                Days
              </span>
            </div>
            <span className="text-[11px] text-muted-foreground mt-0.5">
              Historical collection velocity cycle
            </span>
          </div>
        </div>
      </SectionCard>

      {/* ── Section 2: Key Named Buyers Portfolio Schedule ──────────────── */}
      <SectionCard
        icon={<Buildings size={14} />}
        title="Key Named Buyers Portfolio Schedule"
        subtitle="Itemized underwritten buyer credit limits requiring individual credit assessment"
        action={
          <button
            type="button"
            onClick={handleAddBuyer}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 transition-colors shadow-xs cursor-pointer"
          >
            <Plus size={13} weight="bold" />
            <span>Add Named Buyer</span>
          </button>
        }
      >
        {buyers.length === 0 ? (
          <div className="py-8 text-center border border-dashed border-border rounded bg-muted/20">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary mx-auto mb-2">
              <Buildings size={20} />
            </div>
            <p className="text-xs font-semibold text-foreground">No Named Buyers Added</p>
            <p className="text-[11px] text-muted-foreground mt-0.5 max-w-md mx-auto">
              All accounts will operate under the baseline Discretionary Credit Limit (DCL). Click &quot;Add Named Buyer&quot; to specify customized underwriting limits for major key accounts.
            </p>
            <button
              type="button"
              onClick={handleAddBuyer}
              className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 transition-colors cursor-pointer shadow-xs"
            >
              <Plus size={13} weight="bold" />
              <span>Add First Key Buyer</span>
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="overflow-x-auto rounded border border-border">
              <table className="w-full min-w-[860px] text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-muted/40 text-muted-foreground font-semibold text-[11px] border-b border-border">
                    <th className="py-2.5 px-3 min-w-[200px]">Buyer Company Name</th>
                    <th className="py-2.5 px-3 min-w-[130px]">Reg / Tax ID</th>
                    <th className="py-2.5 px-3 min-w-[130px]">Country / Market</th>
                    <th className="py-2.5 px-3 min-w-[120px]">Credit Limit ({currencySymbol})</th>
                    <th className="py-2.5 px-3 min-w-[140px]">Payment Terms</th>
                    <th className="py-2.5 px-3 min-w-[110px]">Risk Rating</th>
                    <th className="py-2.5 px-3 w-10 text-center"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {buyers.map((buyer, idx) => (
                    <tr key={buyer.id || idx} className="hover:bg-muted/20 transition-colors">
                      <td className="py-2 px-3">
                        <input
                          type="text"
                          value={buyer.buyerName ?? ""}
                          onChange={(e) => handleUpdateBuyer(idx, "buyerName", e.target.value)}
                          placeholder="e.g. Apex Industrial Supplies Ltd"
                          className="w-full h-8 px-2.5 text-xs rounded-sm border border-border bg-input text-foreground placeholder:text-muted-foreground outline-none focus:border-primary/60 transition-colors"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="text"
                          value={buyer.registrationNumber ?? ""}
                          onChange={(e) => handleUpdateBuyer(idx, "registrationNumber", e.target.value.toUpperCase())}
                          placeholder="e.g. 201801024567"
                          className="w-full h-8 px-2.5 text-xs rounded-sm border border-border bg-input text-foreground placeholder:text-muted-foreground outline-none uppercase font-mono focus:border-primary/60 transition-colors"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="text"
                          value={buyer.country ?? ""}
                          onChange={(e) => handleUpdateBuyer(idx, "country", e.target.value)}
                          placeholder="e.g. Malaysia"
                          className="w-full h-8 px-2.5 text-xs rounded-sm border border-border bg-input text-foreground placeholder:text-muted-foreground outline-none focus:border-primary/60 transition-colors"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="text"
                          inputMode="decimal"
                          value={buyer.creditLimit ?? ""}
                          onChange={(e) => handleUpdateBuyer(idx, "creditLimit", e.target.value.replace(/[^0-9.]/g, ""))}
                          placeholder="e.g. 250000"
                          className="w-full h-8 px-2.5 text-xs rounded-sm border border-border bg-input text-foreground placeholder:text-muted-foreground outline-none font-semibold focus:border-primary/60 transition-colors"
                        />
                      </td>
                      <td className="py-2 px-3 min-w-[150px]">
                        <Dropdown
                          value={buyer.paymentTerms || "60_days"}
                          onChange={(val) => handleUpdateBuyer(idx, "paymentTerms", val)}
                          options={PAYMENT_TERMS_OPTIONS}
                          placeholder="Select terms"
                        />
                      </td>
                      <td className="py-2 px-3 min-w-[160px]">
                        <Dropdown
                          value={buyer.riskGrade || "grade_2"}
                          onChange={(val) => handleUpdateBuyer(idx, "riskGrade", val)}
                          options={BUYER_RISK_GRADES}
                          placeholder="Select rating"
                        />
                      </td>
                      <td className="py-2 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => handleRemoveBuyer(idx)}
                          className="flex h-7 w-7 items-center justify-center rounded-sm border border-border bg-background text-muted-foreground hover:bg-destructive/10 hover:text-destructive hover:border-destructive/30 transition-colors cursor-pointer"
                          title="Remove buyer"
                        >
                          <Trash size={13} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between pt-1 text-xs text-muted-foreground">
              <span>{buyers.length} Named Account{buyers.length !== 1 ? "s" : ""} on Schedule</span>
              <span className="font-semibold text-foreground">
                Total Portfolio Limit: {formatCurrency(totalBuyersLimit, currencySymbol)}
              </span>
            </div>
          </div>
        )}
      </SectionCard>

      {/* ── Section 3: Covered Perils & Default Triggers ─────────────────── */}
      <SectionCard
        icon={<ShieldCheck size={14} />}
        title="Covered Perils & Default Triggers"
        subtitle="Commercial insolvency, protracted default waiting periods, and specialty risk riders"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          <Dropdown
            label="Protracted Default Waiting Period"
            required
            value={current.waitingPeriod || "90_days"}
            onChange={(val) => handleFieldChange("waitingPeriod", val)}
            options={WAITING_PERIOD_OPTIONS}
            placeholder="Select waiting period"
            hint="Days past due date before claim qualifies as default"
          />

          <Dropdown
            label="Indemnity Percentage / Risk Share"
            required
            value={Number(current.indemnityPercentage || 90)}
            onChange={(val) => handleFieldChange("indemnityPercentage", Number(val))}
            options={INDEMNITY_OPTIONS}
            placeholder="Select indemnity percentage"
            hint="Underwriter coverage percentage per valid loss"
          />

          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-muted-foreground">
              Core &amp; Specialty Policy Extensions
            </label>
            <div className="flex flex-col gap-2 pt-1 border border-border rounded-sm bg-input/40 p-2.5">
              <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={current.hasInsolvency !== false}
                  onChange={(e) => handleFieldChange("hasInsolvency", e.target.checked)}
                  className="h-4 w-4 rounded-sm border-border text-primary focus:ring-primary/20 accent-primary cursor-pointer"
                />
                <span>Commercial Insolvency &amp; Liquidation</span>
              </label>

              <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={current.hasProtractedDefault !== false}
                  onChange={(e) => handleFieldChange("hasProtractedDefault", e.target.checked)}
                  className="h-4 w-4 rounded-sm border-border text-primary focus:ring-primary/20 accent-primary cursor-pointer"
                />
                <span>Protracted Default (Slow Payment / Non-payment)</span>
              </label>

              <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={current.hasPoliticalRisk !== false}
                  onChange={(e) => handleFieldChange("hasPoliticalRisk", e.target.checked)}
                  className="h-4 w-4 rounded-sm border-border text-primary focus:ring-primary/20 accent-primary cursor-pointer"
                />
                <span>Political Risk &amp; Export Currency Embargo</span>
              </label>

              <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={Boolean(current.hasPreShipment)}
                  onChange={(e) => handleFieldChange("hasPreShipment", e.target.checked)}
                  className="h-4 w-4 rounded-sm border-border text-primary focus:ring-primary/20 accent-primary cursor-pointer"
                />
                <span>Pre-Shipment Manufacturing Loss Rider</span>
              </label>
            </div>
          </div>
        </div>
      </SectionCard>

      {/* ── Section 4: Thresholds, Deductibles & Bad Debt History ───────── */}
      <SectionCard
        icon={<Receipt size={14} />}
        title="Thresholds, Deductibles & Bad Debt History"
        subtitle="Non-Qualifying Loss (NQL) floor, annual aggregate retention, and overdue debt status"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Non-Qualifying Loss (NQL) Floor */}
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-muted-foreground flex items-center justify-between gap-2">
              <span>
                Non-Qualifying Loss (NQL) Floor
                <span className="ml-0.5 text-destructive font-bold">*</span>
              </span>
            </label>
            <div className="flex items-center border rounded-md overflow-hidden bg-input border-border focus-within:border-primary/60 focus-within:ring-1 focus-within:ring-primary/20">
              <span className="px-3 py-2 text-sm text-muted-foreground border-r border-border bg-muted whitespace-nowrap">
                {currencySymbol}
              </span>
              <input
                type="text"
                inputMode="decimal"
                maxLength={14}
                value={current.nqlThreshold ?? ""}
                onChange={(e) =>
                  handleFieldChange(
                    "nqlThreshold",
                    e.target.value.replace(/[^0-9.]/g, "")
                  )
                }
                placeholder={countryCode === "IN" ? "e.g. 25000" : "e.g. 5000"}
                className="flex-1 bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground outline-none text-left"
                style={{ textAlign: "left", direction: "ltr" }}
              />
            </div>
            <span className="text-[11px] text-muted-foreground mt-0.5">
              Small losses under this floor are retained by client
            </span>
          </div>

          {/* Annual Aggregate Deductible (AAD) */}
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-muted-foreground flex items-center justify-between gap-2">
              <span>Annual Aggregate Deductible (AAD)</span>
            </label>
            <div className="flex items-center border rounded-md overflow-hidden bg-input border-border focus-within:border-primary/60 focus-within:ring-1 focus-within:ring-primary/20">
              <span className="px-3 py-2 text-sm text-muted-foreground border-r border-border bg-muted whitespace-nowrap">
                {currencySymbol}
              </span>
              <input
                type="text"
                inputMode="decimal"
                maxLength={14}
                value={current.annualAggregateDeductible ?? ""}
                onChange={(e) =>
                  handleFieldChange(
                    "annualAggregateDeductible",
                    e.target.value.replace(/[^0-9.]/g, "")
                  )
                }
                placeholder={countryCode === "IN" ? "e.g. 150000" : "e.g. 25000"}
                className="flex-1 bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground outline-none text-left"
                style={{ textAlign: "left", direction: "ltr" }}
              />
            </div>
            <span className="text-[11px] text-muted-foreground mt-0.5">
              First-loss deductible retained per policy year
            </span>
          </div>

          {/* Past 3-Year Bad Debt Write-offs */}
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-muted-foreground flex items-center justify-between gap-2">
              <span>Past 3-Year Bad Debt Write-offs</span>
            </label>
            <div className="flex items-center border rounded-md overflow-hidden bg-input border-border focus-within:border-primary/60 focus-within:ring-1 focus-within:ring-primary/20">
              <span className="px-3 py-2 text-sm text-muted-foreground border-r border-border bg-muted whitespace-nowrap">
                {currencySymbol}
              </span>
              <input
                type="text"
                inputMode="decimal"
                maxLength={14}
                value={current.pastBadDebtLosses ?? ""}
                onChange={(e) =>
                  handleFieldChange(
                    "pastBadDebtLosses",
                    e.target.value.replace(/[^0-9.]/g, "")
                  )
                }
                placeholder="e.g. 0"
                className="flex-1 bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground outline-none text-left"
                style={{ textAlign: "left", direction: "ltr" }}
              />
            </div>
            <span className="text-[11px] text-muted-foreground mt-0.5">
              Total credit defaults incurred in past 36 months
            </span>
          </div>

          {/* Currently Overdue Debts (60+ Days) */}
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-muted-foreground flex items-center justify-between gap-2">
              <span>Currently Overdue Debts (60+ Days)</span>
            </label>
            <div className="flex items-center border rounded-md overflow-hidden bg-input border-border focus-within:border-primary/60 focus-within:ring-1 focus-within:ring-primary/20">
              <span className="px-3 py-2 text-sm text-muted-foreground border-r border-border bg-muted whitespace-nowrap">
                {currencySymbol}
              </span>
              <input
                type="text"
                inputMode="decimal"
                maxLength={14}
                value={current.currentOverdueDebts ?? ""}
                onChange={(e) =>
                  handleFieldChange(
                    "currentOverdueDebts",
                    e.target.value.replace(/[^0-9.]/g, "")
                  )
                }
                placeholder="e.g. 0"
                className="flex-1 bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground outline-none text-left"
                style={{ textAlign: "left", direction: "ltr" }}
              />
            </div>
            <span className="text-[11px] text-muted-foreground mt-0.5">
              Existing unpaid debts past agreed credit terms
            </span>
          </div>
        </div>
      </SectionCard>
    </div>
  );
}
