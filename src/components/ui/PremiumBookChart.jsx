// src/components/ui/PremiumBookChart.jsx — High-Precision Executive Production Visualizer
import { useMemo, useState } from "react";
import { CustomSelect } from "./TableUI";
import { useCurrency } from "../../hooks/useCurrency";
import { useSettings } from "../../context/SettingsContext";
import {
  TrendUp,
  TrendDown,
  ChartLineUp,
  ChartBar,
  CaretLeft,
  CaretRight,
  CaretDown,
  CheckCircle,
  CalendarBlank,
  ArrowCounterClockwise
} from "@phosphor-icons/react";

const RANGE_FILTERS = ["Today", "30 Days", "6 Months", "Year"];

function formatChartAxis(val, symbol = "") {
  if (val === null || val === undefined || isNaN(val)) return "0";
  const num = Math.round(Number(val));
  if (num === 0) return "0";
  const abs = Math.abs(num);
  const prefix = symbol ? `${symbol} ` : "";

  if (abs >= 1_000_000_000) {
    const formatted = (abs / 1_000_000_000).toFixed(1).replace(/\.0$/, "");
    return `${prefix}${num < 0 ? "-" : ""}${formatted}B`;
  }
  if (abs >= 1_000_000) {
    const formatted = (abs / 1_000_000).toFixed(1).replace(/\.0$/, "");
    return `${prefix}${num < 0 ? "-" : ""}${formatted}M`;
  }
  if (abs >= 10_000) {
    const formatted = (abs / 1_000).toFixed(0);
    return `${prefix}${num < 0 ? "-" : ""}${formatted}K`;
  }
  if (abs >= 1_000) {
    const formatted = (abs / 1_000).toFixed(1).replace(/\.0$/, "");
    return `${prefix}${num < 0 ? "-" : ""}${formatted}K`;
  }
  return `${prefix}${num}`;
}

function getPolicyDate(p) {
  if (!p) return null;
  const raw = p.createdAt || p.created_at || p.effectiveDate || p.effective_date || p.startDate || p.start_date || p.issueDate || p.updatedAt || p.updated_at;
  if (!raw) return null;
  const d = new Date(raw);
  return isNaN(d.getTime()) ? null : d;
}

function sumValue(policies, start, end, mode = "premium") {
  const startMs = start.getTime();
  const endMs = end.getTime();
  let total = 0;
  for (let i = 0; i < policies.length; i++) {
    const policy = policies[i];
    const raw = policy.createdAt || policy.created_at || policy.effectiveDate || policy.effective_date || policy.startDate || policy.start_date || policy.issueDate || policy.updatedAt || policy.updated_at;
    if (!raw) continue;
    const dMs = new Date(raw).getTime();
    if (dMs >= startMs && dMs < endMs) {
      const prem = Number(policy.premium || policy.annualPremium || policy.amount) || 0;
      if (mode === "commission") {
        const rate = Number(policy.commissionRate || pCommission(policy) || 15);
        total += (prem * rate) / 100;
      } else {
        total += prem;
      }
    }
  }
  return total;
}

function pCommission(p) {
  return Number(p.commissionRate || p.commission || 15);
}

function countPoliciesInPeriod(policies, start, end) {
  const startMs = start.getTime();
  const endMs = end.getTime();
  let count = 0;
  for (let i = 0; i < policies.length; i++) {
    const policy = policies[i];
    const raw = policy.createdAt || policy.created_at || policy.effectiveDate || policy.effective_date || policy.startDate || policy.start_date || policy.issueDate || policy.updatedAt || policy.updated_at;
    if (!raw) continue;
    const dMs = new Date(raw).getTime();
    if (dMs >= startMs && dMs < endMs) count++;
  }
  return count;
}

function getPeriodComparison(policies, filter, offset, selectedYear, mode = "premium") {
  const now = new Date();
  const startOfDay = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const addDays = (date, days) => {
    const copy = new Date(date);
    copy.setDate(copy.getDate() + days);
    return copy;
  };
  const startOfMonth = (date) => new Date(date.getFullYear(), date.getMonth(), 1);
  const addMonths = (date, months) => new Date(date.getFullYear(), date.getMonth() + months, 1);

  let currentStart;
  let currentEnd;

  if (filter === "Today") {
    const base = addDays(now, offset);
    currentStart = startOfDay(base);
    currentEnd = addDays(currentStart, 1);
  } else if (filter === "30 Days") {
    const base = addDays(now, offset * 30);
    currentEnd = addDays(startOfDay(base), 1);
    currentStart = addDays(currentEnd, -30);
  } else if (filter === "6 Months") {
    const baseMonth = addMonths(now, offset * 6);
    currentEnd = addDays(startOfDay(baseMonth), 1);
    currentStart = addMonths(startOfMonth(baseMonth), -5);
  } else {
    const year = (selectedYear || now.getFullYear()) + offset;
    currentStart = new Date(year, 0, 1);
    currentEnd = new Date(year + 1, 0, 1);
  }

  const durationMs = currentEnd.getTime() - currentStart.getTime();
  const previousStart = new Date(currentStart.getTime() - durationMs);
  const previousEnd = currentStart;

  return {
    currentStart,
    currentEnd,
    currentTotal: sumValue(policies, currentStart, currentEnd, mode),
    previousTotal: sumValue(policies, previousStart, previousEnd, mode),
    policyCount: countPoliciesInPeriod(policies, currentStart, currentEnd),
  };
}

function getFilteredData(policies, filter, offset, selectedYear, mode = "premium") {
  const now = new Date();
  const addDays = (date, days) => {
    const copy = new Date(date);
    copy.setDate(copy.getDate() + days);
    return copy;
  };
  const addMonths = (date, months) => new Date(date.getFullYear(), date.getMonth() + months, 1);

  const extractVal = (p) => {
    const prem = Number(p.premium || p.annualPremium || p.amount) || 0;
    if (mode === "commission") {
      const rate = Number(p.commissionRate || pCommission(p) || 15);
      return (prem * rate) / 100;
    }
    return prem;
  };

  if (filter === "Today") {
    const base = addDays(now, offset);
    const hours = Array.from({ length: 24 }, (_, i) => ({
      label: `${i}:00`,
      key: i,
      total: 0,
      policiesCount: 0,
    }));
    policies.forEach((p) => {
      const d = getPolicyDate(p);
      if (!d) return;
      if (
        d.getFullYear() === base.getFullYear() &&
        d.getMonth() === base.getMonth() &&
        d.getDate() === base.getDate()
      ) {
        const h = d.getHours();
        hours[h].total += extractVal(p);
        hours[h].policiesCount += 1;
      }
    });
    return hours;
  }

  if (filter === "30 Days") {
    const base = addDays(now, offset * 30);
    const dayMap = new Map();
    const days = Array.from({ length: 30 }, (_, i) => {
      const d = new Date(base);
      d.setDate(base.getDate() - (29 - i));
      const item = {
        label: `${d.getDate()} ${d.toLocaleString("default", { month: "short" })}`,
        key: d.toDateString(),
        total: 0,
        policiesCount: 0,
      };
      dayMap.set(item.key, item);
      return item;
    });
    for (let i = 0; i < policies.length; i++) {
      const d = getPolicyDate(policies[i]);
      if (!d) continue;
      const match = dayMap.get(d.toDateString());
      if (match) {
        match.total += extractVal(policies[i]);
        match.policiesCount += 1;
      }
    }
    return days;
  }

  if (filter === "6 Months") {
    const base = addMonths(now, offset * 6);
    const monthMap = new Map();
    const months = Array.from({ length: 6 }, (_, i) => {
      const d = new Date(base.getFullYear(), base.getMonth() - (5 - i), 1);
      const item = {
        label: d.toLocaleString("default", { month: "short" }),
        month: d.getMonth(),
        year: d.getFullYear(),
        total: 0,
        policiesCount: 0,
      };
      monthMap.set(`${item.year}-${item.month}`, item);
      return item;
    });
    for (let i = 0; i < policies.length; i++) {
      const d = getPolicyDate(policies[i]);
      if (!d) continue;
      const match = monthMap.get(`${d.getFullYear()}-${d.getMonth()}`);
      if (match) {
        match.total += extractVal(policies[i]);
        match.policiesCount += 1;
      }
    }
    return months;
  }

  // Year — Jan to Dec
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const year = (selectedYear || now.getFullYear()) + offset;
  const months = MONTHS.map((label, i) => ({
    label,
    month: i,
    year,
    total: 0,
    policiesCount: 0,
  }));

  policies.forEach((p) => {
    const d = getPolicyDate(p);
    if (!d) return;
    if (d.getFullYear() === year) {
      const m = d.getMonth();
      months[m].total += extractVal(p);
      months[m].policiesCount += 1;
    }
  });
  return months;
}

export default function PremiumBookChart({ policies = [] }) {
  const currentYear = new Date().getFullYear();
  const [filter, setFilter] = useState("30 Days");
  const [periodOffset, setPeriodOffset] = useState(0); // 0 = current, -1 = prev period, 1 = next
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [metricMode, setMetricMode] = useState("premium"); // "premium" | "commission"
  const [chartType, setChartType] = useState("area"); // "area" | "bar"
  const [hoveredIndex, setHoveredIndex] = useState(null);
  const [showRangeDropdown, setShowRangeDropdown] = useState(false);

  const { fmt, symbol } = useCurrency();
  const { settings } = useSettings();
  const resolvedAccent = settings?.accentColor
    ? (settings.accentColor.startsWith("#") ? settings.accentColor : `#${settings.accentColor}`)
    : "#00C0EB";
  const isCommission = metricMode === "commission";
  const primaryAccent = isCommission ? "#10b981" : resolvedAccent;

  const data = useMemo(
    () => getFilteredData(policies, filter, periodOffset, selectedYear, metricMode),
    [policies, filter, periodOffset, selectedYear, metricMode]
  );
  const maxValue = Math.max(...data.map((d) => d.total), 1);
  
  const trend = useMemo(
    () => getPeriodComparison(policies, filter, periodOffset, selectedYear, metricMode),
    [policies, filter, periodOffset, selectedYear, metricMode]
  );
  
  const trendChange =
    trend.previousTotal > 0
      ? ((trend.currentTotal - trend.previousTotal) / trend.previousTotal) * 100
      : trend.currentTotal > 0
      ? 100
      : 0;
  const trendIsUp = trendChange >= 0;

  // Period Range Label
  const periodRangeLabel = useMemo(() => {
    if (filter === "Year") {
      const y = (selectedYear || currentYear) + periodOffset;
      return `Year ${y}`;
    }
    if (!trend.currentStart || !trend.currentEnd) return "";
    const startStr = `${trend.currentStart.getDate()} ${trend.currentStart.toLocaleString("default", { month: "short" })}`;
    const endYear = trend.currentEnd.getFullYear();
    const isCurrentYear = endYear === currentYear && trend.currentStart.getFullYear() === currentYear;
    const endStr = `${trend.currentEnd.getDate()} ${trend.currentEnd.toLocaleString("default", { month: "short" })}${isCurrentYear ? "" : ` ${endYear}`}`;
    return `${startStr} – ${endStr}`;
  }, [filter, selectedYear, currentYear, periodOffset, trend]);

  // SVG Dimension Math with Real Y-Axis & Insets (Generous Left Margin for 3-4 Letter Currencies)
  const svgWidth = 780;
  const svgHeight = 240;
  const padLeft = 100; // Generous space for 3-4 letter currencies & numbers without left clipping
  const padRight = 24;
  const chartWidth = svgWidth - padLeft - padRight;
  const baseY = 195;
  const chartHeight = 135;
  
  const step = chartWidth / (data.length > 1 ? data.length - 1 : 1);
  const barStep = chartWidth / data.length;
  const barWidth = data.length <= 12 ? 30 : data.length <= 24 ? 16 : 10;

  // X-Axis tick label filtering (Evenly spaced ticks without right-edge overlap)
  const shouldShowXLabel = (index, totalLength) => {
    if (totalLength <= 12) return true;
    if (totalLength <= 24) return index % 3 === 0;
    return index % 5 === 0; // 30-day view: indices 0, 5, 10, 15, 20, 25 (6 perfectly spaced labels)
  };

  // Build points
  const points = useMemo(() => {
    return data.map((item, index) => {
      const x = padLeft + (chartType === "bar" ? barStep * index + barStep / 2 : step * index);
      const normalizedH = (item.total / maxValue) * chartHeight;
      const y = baseY - normalizedH;
      return {
        x,
        y,
        total: item.total,
        label: item.label,
        policiesCount: item.policiesCount,
        index,
      };
    });
  }, [data, maxValue, step, barStep, padLeft, baseY, chartHeight, chartType]);

  const activePoint = hoveredIndex !== null ? points[hoveredIndex] : null;

  // Smooth Spline Curve Path
  const areaPath = useMemo(() => {
    if (points.length === 0) return "";
    let d = `M ${points[0].x} ${baseY} L ${points[0].x} ${points[0].y}`;
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[i];
      const p1 = points[i + 1];
      const cp1x = p0.x + (p1.x - p0.x) / 2;
      const cp1y = p0.y;
      const cp2x = p0.x + (p1.x - p0.x) / 2;
      const cp2y = p1.y;
      d += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p1.x} ${p1.y}`;
    }
    d += ` L ${points[points.length - 1].x} ${baseY} Z`;
    return d;
  }, [points, baseY]);

  const linePath = useMemo(() => {
    if (points.length === 0) return "";
    let d = `M ${points[0].x} ${points[0].y}`;
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[i];
      const p1 = points[i + 1];
      const cp1x = p0.x + (p1.x - p0.x) / 2;
      const cp1y = p0.y;
      const cp2x = p0.x + (p1.x - p0.x) / 2;
      const cp2y = p1.y;
      d += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p1.x} ${p1.y}`;
    }
    return d;
  }, [points]);

  return (
    <div className="flex flex-col h-full justify-between gap-2.5 min-w-0">
      {/* ─── Top Control Header (Adaptive Single Line: Dropdown on 1366, Full Pills on 1920) ─── */}
      <div className="flex items-center justify-between gap-2 border-b border-border pb-3 min-w-0">
        {/* Left Title & Subtitle */}
        <div className="flex flex-col min-w-0">
          <h3 className="text-sm sm:text-base font-bold text-foreground tracking-tight whitespace-nowrap leading-tight">
            {isCommission ? "Commission Revenue" : "Gross Written Premium"}
          </h3>
          <p className="text-[11px] sm:text-xs font-normal text-muted-foreground whitespace-nowrap truncate mt-0.5">
            Executive Production Radar
          </p>
        </div>

        {/* Right Controls (Time Filters, Timeline Scrubber & View Toggle) */}
        <div className="flex items-center gap-1.5 shrink-0 min-w-0">
          {/* 1366 Display: Range Select Dropdown Menu */}
          <div className="relative shrink-0 2xl:hidden" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setShowRangeDropdown((v) => !v)}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-border bg-secondary/80 hover:bg-secondary text-foreground text-xs font-semibold transition-all cursor-pointer shrink-0"
            >
              <span>{filter}</span>
              <CaretDown size={11} className={`text-muted-foreground transition-transform ${showRangeDropdown ? "rotate-180" : ""}`} />
            </button>

            {showRangeDropdown && (
              <div className="absolute top-9 right-0 w-32 bg-card border border-border rounded-xl shadow-2xl z-[120] p-1 flex flex-col gap-0.5 animate-in fade-in-50 zoom-in-95 duration-100">
                {RANGE_FILTERS.map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => {
                      setFilter(f);
                      setPeriodOffset(0);
                      setShowRangeDropdown(false);
                    }}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer flex items-center justify-between ${
                      filter === f
                        ? "bg-primary/10 text-primary font-semibold"
                        : "text-muted-foreground hover:text-foreground hover:bg-secondary"
                    }`}
                  >
                    <span>{f}</span>
                    {filter === f && <CheckCircle size={12} weight="bold" className="text-primary shrink-0" />}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 1920 Display: Full Inline 4-Pill Selector (Exclusively visible on 1920+ wide viewports) */}
          <div className="hidden 2xl:inline-flex rounded-lg bg-secondary/80 p-0.5 border border-border shrink-0">
            {RANGE_FILTERS.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => {
                  setFilter(f);
                  setPeriodOffset(0);
                }}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                  filter === f
                    ? isCommission
                      ? "bg-emerald-500 text-white shadow-xs"
                      : "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          {/* Timeline Slider / Period Navigators */}
          <div className="inline-flex items-center gap-0.5 sm:gap-1 rounded-lg border border-border bg-secondary/50 px-1 py-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setPeriodOffset((o) => o - 1)}
              title="Previous Period"
              className="p-1 rounded hover:bg-card text-muted-foreground hover:text-foreground transition-all cursor-pointer"
            >
              <CaretLeft size={13} weight="bold" />
            </button>
            
            <span className="text-[10.5px] sm:text-[11px] font-semibold text-foreground px-1 whitespace-nowrap">
              {periodRangeLabel}
            </span>

            <button
              type="button"
              onClick={() => setPeriodOffset((o) => Math.min(0, o + 1))}
              disabled={periodOffset >= 0}
              title="Next Period"
              className={`p-1 rounded transition-all ${
                periodOffset >= 0
                  ? "text-muted-foreground/30 cursor-not-allowed"
                  : "hover:bg-card text-muted-foreground hover:text-foreground cursor-pointer"
              }`}
            >
              <CaretRight size={13} weight="bold" />
            </button>

            {periodOffset !== 0 && (
              <button
                type="button"
                onClick={() => setPeriodOffset(0)}
                title="Reset to Present"
                className={`p-1 rounded hover:bg-card transition-all cursor-pointer ml-0.5 ${isCommission ? "text-emerald-400" : "text-primary"}`}
              >
                <ArrowCounterClockwise size={12} weight="bold" />
              </button>
            )}
          </div>

          {/* Visual Mode Toggle (Curve vs Bar) */}
          <div className="inline-flex rounded-lg bg-secondary/50 p-0.5 border border-border/60 shrink-0">
            <button
              type="button"
              onClick={() => setChartType("area")}
              title="Smooth Curve View"
              className={`p-1 rounded-md transition-all cursor-pointer ${
                chartType === "area"
                  ? isCommission ? "bg-card text-emerald-400 shadow-xs" : "bg-card text-primary shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <ChartLineUp size={14} weight="bold" />
            </button>
            <button
              type="button"
              onClick={() => setChartType("bar")}
              title="Bar Chart View"
              className={`p-1 rounded-md transition-all cursor-pointer ${
                chartType === "bar"
                  ? isCommission ? "bg-card text-emerald-400 shadow-xs" : "bg-card text-primary shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <ChartBar size={14} weight="bold" />
            </button>
          </div>
        </div>
      </div>

      {/* ─── SVG Chart Area with Solid Y-Axis & Dynamic Theme (Cyan/Emerald) ─── */}
      <div className="w-full overflow-hidden my-auto py-1 relative select-none" data-privacy="amount">
        <svg viewBox={`0 0 ${svgWidth} ${svgHeight}`} className="w-full h-auto overflow-visible">
          <defs>
            <linearGradient id="chartAreaGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={primaryAccent} stopOpacity="0.32" />
              <stop offset="85%" stopColor={primaryAccent} stopOpacity="0.02" />
              <stop offset="100%" stopColor={primaryAccent} stopOpacity="0" />
            </linearGradient>
            <linearGradient id="chartBarGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={primaryAccent} stopOpacity="1" />
              <stop offset="100%" stopColor={primaryAccent} stopOpacity="0.8" />
            </linearGradient>
          </defs>

          {/* Solid Y-Axis Line on the Left */}
          <line x1={padLeft} y1={baseY - chartHeight - 10} x2={padLeft} y2={baseY} stroke="#475569" strokeWidth="1.5" />

          {/* Solid X-Axis Line on the Bottom */}
          <line x1={padLeft} y1={baseY} x2={svgWidth - padRight} y2={baseY} stroke="#475569" strokeWidth="1.5" />

          {/* Horizontal Grid Guide Lines with Tick Marks on Y-Axis */}
          <line x1={padLeft} y1={baseY - chartHeight} x2={svgWidth - padRight} y2={baseY - chartHeight} stroke="#334155" strokeWidth="1" strokeDasharray="3 3" opacity="0.5" />
          <line x1={padLeft - 5} y1={baseY - chartHeight} x2={padLeft} y2={baseY - chartHeight} stroke="#475569" strokeWidth="1.5" />
          
          <line x1={padLeft} y1={baseY - chartHeight / 2} x2={svgWidth - padRight} y2={baseY - chartHeight / 2} stroke="#334155" strokeWidth="1" strokeDasharray="3 3" opacity="0.5" />
          <line x1={padLeft - 5} y1={baseY - chartHeight / 2} x2={padLeft} y2={baseY - chartHeight / 2} stroke="#475569" strokeWidth="1.5" />
          
          <line x1={padLeft - 5} y1={baseY} x2={padLeft} y2={baseY} stroke="#475569" strokeWidth="1.5" />

          {/* Anchored High-Contrast Y-Axis Values on Left */}
          <text x={padLeft - 10} y={baseY - chartHeight + 4} textAnchor="end" fill="#cbd5e1" fontSize="11.5" fontWeight="600">
            {formatChartAxis(maxValue, symbol)}
          </text>
          <text x={padLeft - 10} y={baseY - chartHeight / 2 + 4} textAnchor="end" fill="#cbd5e1" fontSize="11.5" fontWeight="600">
            {formatChartAxis(maxValue / 2, symbol)}
          </text>
          <text x={padLeft - 10} y={baseY + 4} textAnchor="end" fill="#cbd5e1" fontSize="11.5" fontWeight="600">
            0
          </text>

          {/* AREA CURVE VIEW */}
          {chartType === "area" && (
            <>
              <path d={areaPath} fill="url(#chartAreaGradient)" />
              <path d={linePath} fill="none" stroke={primaryAccent} strokeWidth="2.5" strokeLinecap="round" />
              
              {points.map((p, index) => {
                const isHovered = hoveredIndex === index;
                const hasData = p.total > 0;

                return (
                  <g
                    key={index}
                    onMouseEnter={() => setHoveredIndex(index)}
                    onMouseLeave={() => setHoveredIndex(null)}
                    className="cursor-pointer"
                  >
                    {/* Hover Vertical Guide */}
                    {isHovered && (
                      <line x1={p.x} y1={baseY - chartHeight} x2={p.x} y2={baseY} stroke={primaryAccent} strokeWidth="1.5" strokeDasharray="3 3" opacity="0.9" />
                    )}

                    {/* Tick Mark on X-Axis */}
                    <line x1={p.x} y1={baseY} x2={p.x} y2={baseY + 4} stroke="#475569" strokeWidth="1" />

                    {/* Interactive Node */}
                    <circle
                      cx={p.x}
                      cy={hasData ? p.y : baseY}
                      r={isHovered ? 6 : hasData ? 3.5 : 2}
                      fill={hasData ? primaryAccent : "#475569"}
                      stroke="hsl(var(--background))"
                      strokeWidth="2"
                      className="transition-all duration-150"
                    />

                    {/* X-Axis Date/Month Labels (Equally Spaced, Zero Right-Edge Overlap) */}
                    {shouldShowXLabel(index, data.length) && (
                      <text
                        x={p.x}
                        y={baseY + 18}
                        textAnchor="middle"
                        fill={isHovered ? "#ffffff" : "#cbd5e1"}
                        fontSize="11.5"
                        fontWeight="600"
                        className="transition-colors select-none"
                      >
                        {p.label}
                      </text>
                    )}
                  </g>
                );
              })}
            </>
          )}

          {/* BAR VIEW */}
          {chartType === "bar" && (
            <>
              {data.map((item, index) => {
                const barH = Math.max(item.total > 0 ? 8 : 4, Math.round((item.total / maxValue) * chartHeight));
                const x = padLeft + barStep * index + (barStep - barWidth) / 2;
                const y = baseY - barH;
                const isEmpty = item.total === 0;
                const isHovered = hoveredIndex === index;

                return (
                  <g
                    key={index}
                    onMouseEnter={() => setHoveredIndex(index)}
                    onMouseLeave={() => setHoveredIndex(null)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={x}
                      y={isEmpty ? baseY - 4 : y}
                      width={barWidth}
                      height={isEmpty ? 4 : barH}
                      rx="4"
                      fill={isEmpty ? "#334155" : "url(#chartBarGradient)"}
                      opacity={isEmpty ? 0.35 : isHovered ? 1 : 0.85}
                      className="transition-all hover:opacity-100"
                    />
                    
                    {/* Tick Mark on X-Axis */}
                    <line x1={x + barWidth / 2} y1={baseY} x2={x + barWidth / 2} y2={baseY + 4} stroke="#475569" strokeWidth="1" />

                    {shouldShowXLabel(index, data.length) && (
                      <text
                        x={x + barWidth / 2}
                        y={baseY + 18}
                        textAnchor="middle"
                        fill={isHovered ? "#ffffff" : "#cbd5e1"}
                        fontSize="11.5"
                        fontWeight="600"
                        className="transition-colors select-none"
                      >
                        {item.label}
                      </text>
                    )}
                  </g>
                );
              })}
            </>
          )}

          {/* ─── Premium Redesigned Tooltip (Spacious, Large, Clear & Uncluttered) ─── */}
          {activePoint && activePoint.total > 0 && (
            <g
              transform={`translate(${Math.max(120, Math.min(svgWidth - 90, activePoint.x))}, ${Math.max(40, activePoint.y - 42)})`}
              className="pointer-events-none transition-all duration-100"
            >
              {/* Tooltip Card Body */}
              <rect
                x="-72"
                y="-32"
                width="144"
                height="54"
                rx="10"
                fill="hsl(var(--card))"
                stroke={primaryAccent}
                strokeWidth="1.5"
                filter="drop-shadow(0 8px 16px rgba(0, 0, 0, 0.5))"
              />
              
              {/* Date / Month Header */}
              <text x="0" y="-16" textAnchor="middle" fill="hsl(var(--muted-foreground))" fontSize="10" fontWeight="500">
                {activePoint.label}
              </text>
              
              {/* Large, Prominent Currency Value */}
              <text x="0" y="2" textAnchor="middle" fill="hsl(var(--foreground))" fontSize="13" fontWeight="800" letterSpacing="-0.02em">
                {fmt(Math.round(activePoint.total))}
              </text>
              
              {/* Policies Badge */}
              {activePoint.policiesCount > 0 && (
                <text x="0" y="14" textAnchor="middle" fill={primaryAccent} fontSize="9" fontWeight="700">
                  {activePoint.policiesCount} {activePoint.policiesCount === 1 ? "Policy Bound" : "Policies Bound"}
                </text>
              )}
            </g>
          )}
        </svg>
      </div>

      {/* ─── Bottom Footer Summary (Strict Single Line Alignment & Adaptive Detail) ─── */}
      <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-border/60 text-xs min-w-0">
        {/* Left: Mode Toggle (GWP / Commission) */}
        <div className="inline-flex rounded-lg bg-secondary/80 p-0.5 border border-border shrink-0">
          <button
            type="button"
            onClick={() => setMetricMode("premium")}
            className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer ${
              !isCommission
                ? "bg-primary text-primary-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            GWP
          </button>
          <button
            type="button"
            onClick={() => setMetricMode("commission")}
            className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer ${
              isCommission
                ? "bg-emerald-500 text-white shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Commission
          </button>
        </div>

        {/* Right: Trend and Period Volume Metrics (Adaptive detail on 1920 displays) */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0 ml-auto text-xs whitespace-nowrap">
          <div className="flex items-center gap-1 font-semibold">
            {trendIsUp ? (
              <span className="text-emerald-400 flex items-center gap-1">
                <TrendUp size={13} weight="bold" /> Trending up
              </span>
            ) : (
              <span className="text-rose-400 flex items-center gap-1">
                <TrendDown size={13} weight="bold" /> Trending down
              </span>
            )}
            <span className="text-muted-foreground font-normal 2xl:hidden">
              ({trendIsUp ? "+" : ""}{trendChange.toFixed(0)}%)
            </span>
            <span className="text-muted-foreground font-normal hidden 2xl:inline">
              by {Math.abs(trendChange).toFixed(trendChange >= 10 ? 0 : 1)}% vs previous period
            </span>
          </div>

          <span className="text-border">|</span>

          <p className="text-muted-foreground">
            <span className="2xl:hidden">Volume: </span>
            <span className="hidden 2xl:inline">Production Volume: </span>
            <span className="text-foreground font-bold" data-privacy="amount">{fmt(Math.round(trend.currentTotal))}</span>
            {trend.policyCount > 0 && (
              <span className="ml-1 text-muted-foreground font-normal">
                <span className="2xl:hidden">({trend.policyCount})</span>
                <span className="hidden 2xl:inline">({trend.policyCount} Policies Bound)</span>
              </span>
            )}
          </p>
        </div>
      </div>
    </div>
  );
}