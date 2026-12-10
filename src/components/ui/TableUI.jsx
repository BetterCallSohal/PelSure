import React, { useState, useRef, useEffect, createContext, useContext, isValidElement, cloneElement, startTransition } from "react";
import { createPortal } from "react-dom";
import {
  ArrowUpRight, CaretDown, CaretUp, MagnifyingGlass, Columns, X, Export,
  ArrowLeft, ArrowRight, ArrowLineLeft, ArrowLineRight, ArrowsLeftRight,
  Users, FileText, Circle, HouseLine, BuildingOffice, CoinVertical, Wallet,
  AddressBook, FilePlus, FileX, FileDashed,
  Files,
  UserCirclePlus, UserCircleCheck, Warning,
  HandArrowDown,
  Notepad, Hourglass, CheckCircle,
  CalendarX, UserPlus, UserMinus,
  CalendarDot, CalendarDots, WaveSawtooth, MoneyWavy, ChartLine, PhoneList,
  ClipboardText, Tray, Receipt, Sparkle,
  Clock, PaperPlaneTilt, ShieldCheck, Lightning,
} from "@phosphor-icons/react";
import { Card } from "./Card";

function getKPIIcon(label) {
  const value = String(label || "").toLowerCase();
  if (value.includes("followup") || value.includes("call")) return PhoneList;
  if (value.includes("for today") || value === "today") return CalendarDot;
  if (value.includes("total earned") || value.includes("commission earned")) return MoneyWavy;
  if (value.includes("this month")) return CalendarDots;
  if (value.includes("avg per policy") || value.includes("average per policy")) return ChartLine;
  if (value.includes("eligible policies")) return Files;
  if (value.includes("received")) return HandArrowDown;
  if (value.includes("unassigned") || value.includes("draft")) return FileDashed;
  if (value.includes("in-force") || value.includes("in force") || value.includes("book") || value.includes("wallet")) return Wallet;
  if (value.includes("lead") || value.includes("inbound") || value.includes("rfq")) return Lightning;
  if (value.includes("quotes sent") || value.includes("dispatch")) return PaperPlaneTilt;
  if (value.includes("quote") || value.includes("quoted")) return ClipboardText;
  if (value.includes("exposure") || value.includes("risk") || value.includes("compliant") || value.includes("aml")) return ShieldCheck;
  if (value.includes("total commission")) return Wallet;
  if (value.includes("total claimed")) return CoinVertical;
  if (value.includes("total claim")) return Notepad;
  if (value.includes("pending")) return Hourglass;
  if (value.includes("settled") || value.includes("bound") || value.includes("done")) return CheckCircle;
  if (value.includes("not contacted")) return UserMinus;
  if (value.includes("contacted")) return UserPlus;
  if (value.includes("total due") || value.includes("due")) return CalendarX;
  if (value.includes("total transactions")) return AddressBook;
  if (value.includes("new business")) return UserCirclePlus;
  if (value.includes("renewal")) return UserCircleCheck;
  if (value.includes("cancellation")) return Warning;
  if (value.includes("all policies") || value.includes("active policies")) return AddressBook;
  if (value.includes("expiring") || value.includes("radar")) return Clock;
  if (value.includes("lapsed")) return FileX;
  if (value.includes("overdue")) return UserMinus;
  if (value.includes("personal line")) return HouseLine;
  if (value.includes("commercial line")) return BuildingOffice;
  if (value.includes("premium")) return CoinVertical;
  if (value.includes("client") || value.includes("customer")) return Users;
  if (value.includes("commission") || value.includes("amount") || value.includes("claimed")) return Circle;
  return FileText;
}

function formatKPIValue(value) {
  if (value === null || value === undefined || value === "") return 0;
  return value;
}

// ─── KPI Card (Unified 10/10 Dashboard Executive Standard) ────────────────────
export function KPICard({
  label,
  title,
  value,
  sub,
  subtitle,
  trend,
  badge,
  trendTone = "positive",
  badgeTone,
  trendNote = "",
  badgeNote = "",
  valueColor = "text-primary",
  valueClass,
  dataPrivacy = null,
  onClick,
  icon: CustomIcon = null,
  iconBoxClassName = "",
  className = "",
  delay = 0,
}) {
  const displayLabel = title || label || "";
  const Icon = CustomIcon || getKPIIcon(displayLabel);
  const displayValue = formatKPIValue(value);
  const displayTrend = badge ?? trend;
  const resolvedTone = badgeTone ?? trendTone ?? "positive";
  const displayNote = badgeNote || trendNote || "vs last 30d";
  const displaySub = sub || subtitle || "";
  const isNegative = resolvedTone === "negative";
  const resolvedValueClass = valueClass || valueColor || "text-primary";

  const badgeClassName =
    resolvedTone === "negative"
      ? "bg-destructive/10 text-destructive ring-destructive/20"
      : resolvedTone === "neutral"
      ? "bg-muted/60 text-muted-foreground ring-border/50"
      : "bg-primary/10 text-primary ring-primary/20";

  return (
    <div
      onClick={onClick}
      style={delay ? { animationDelay: `${delay}ms` } : undefined}
      className={`@container/kpi group relative flex flex-col justify-between w-full min-h-[124px] sm:min-h-[134px] 2xl:min-h-[156px] rounded-xl sm:rounded-2xl border border-border bg-card p-3.5 sm:p-4 2xl:p-5 text-left shadow-xs transition-all hover:-translate-y-0.5 hover:border-border/80 hover:shadow-md min-w-0 overflow-hidden ${
        onClick ? "cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" : ""
      } ${className}`}
    >
      <div className="absolute inset-0 opacity-0 pointer-events-none bg-gradient-to-br from-primary/5 via-transparent to-primary/10 group-hover:opacity-100 transition-opacity rounded-xl sm:rounded-2xl" />

      <div className="relative space-y-2 2xl:space-y-2.5 w-full min-w-0">
        <div className="flex items-center justify-between gap-1.5 sm:gap-2 min-w-0">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
            <div className={`rounded-lg border p-1 sm:p-1.5 2xl:p-2 text-primary shrink-0 ${iconBoxClassName || "border-border bg-secondary"}`}>
              <Icon size={16} className="h-3.5 w-3.5 sm:h-4 sm:w-4 2xl:h-4.5 2xl:w-4.5" />
            </div>
            <p className="text-[11px] sm:text-xs 2xl:text-sm font-semibold text-muted-foreground truncate min-w-0" title={displayLabel}>
              {displayLabel}
            </p>
          </div>
          {displayTrend && (
            <span className={`inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 2xl:px-2 2xl:py-1 text-[10px] sm:text-[11px] 2xl:text-xs font-semibold ring-1 ring-inset shrink-0 whitespace-nowrap ${badgeClassName}`}>
              <ArrowUpRight className={`h-3 w-3 ${isNegative ? "rotate-180" : ""}`} />
              {displayTrend}
            </span>
          )}
        </div>

        {/* Large Prominent KPI Number */}
        <div
          className={`text-lg @[175px]/kpi:text-xl @[230px]/kpi:text-2xl 2xl:text-3xl font-bold tracking-tight leading-none tabular-nums truncate block min-w-0 kpi-value ${resolvedValueClass}`}
          data-privacy={dataPrivacy || "kpi"}
          data-testid="kpi-value"
          title={String(displayValue ?? "")}
        >
          {displayValue}
        </div>
      </div>

      <div className="relative pt-2 2xl:pt-3 border-t border-border/40 flex items-center justify-between gap-1.5 text-[10.5px] sm:text-xs 2xl:text-xs text-muted-foreground w-full min-w-0">
        <span className="truncate flex-1 min-w-0" title={displaySub !== displayLabel ? displaySub : undefined}>
          {displaySub !== displayLabel ? displaySub : ""}
        </span>
        {displayNote && (
          <span className="hidden @[185px]/kpi:inline shrink-0 text-[10px] sm:text-[11px] text-muted-foreground/80 whitespace-nowrap">
            {displayNote}
          </span>
        )}
      </div>
    </div>
  );
}

// ─── Search Bar ───────────────────────────────────────────────────────────────
export function SearchBar({
  value,
  onChange,
  onImmediateChange,
  placeholder = "Search...",
  debounceMs = 0,
  onArrowDown,
  className = "",
}) {
  const [localValue, setLocalValue] = useState(value || "");
  const inputRef = useRef(null);
  const debounceTimerRef = useRef(null);

  useEffect(() => {
    setLocalValue(value || "");
  }, [value]);

  const handleChange = (e) => {
    const next = e.target.value;
    setLocalValue(next);
    onImmediateChange?.(next);

    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    if (debounceMs <= 0) {
      onChange?.(next);
    } else {
      debounceTimerRef.current = setTimeout(() => {
        onChange?.(next);
      }, debounceMs);
    }
  };

  const handleClear = () => {
    setLocalValue("");
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    onImmediateChange?.("");
    onChange?.("");
    inputRef.current?.focus();
  };

  // Focus search input on Ctrl+K / Cmd+K
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key?.toLowerCase() === "k") {
        const tag = document.activeElement?.tagName;
        if (tag !== "INPUT" && tag !== "TEXTAREA") {
          e.preventDefault();
          inputRef.current?.focus();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const isMac = typeof window !== "undefined" &&
    (/Macintosh|MacIntel|MacPPC|Mac68K|Mac OS/i.test(navigator?.userAgent || navigator?.platform || ""));

  return (
    <div className={`flex items-center gap-1.5 bg-background border border-border focus-within:border-primary/70 focus-within:ring-1 focus-within:ring-primary/20 rounded-md h-8 pl-2.5 pr-1.5 ${className || "w-40 sm:w-48 2xl:w-60"} shrink-0 transition-all`}>
      <MagnifyingGlass size={14} className="text-muted-foreground shrink-0" />
      <input
        ref={inputRef}
        value={localValue}
        onChange={handleChange}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            inputRef.current?.blur();
            onArrowDown?.();
          }
        }}
        placeholder={placeholder}
        className="flex-1 bg-transparent outline-none border-none text-xs font-medium
          text-foreground placeholder:text-muted-foreground min-w-0"
      />
      {localValue ? (
        <button
          type="button"
          onClick={handleClear}
          className="h-5 w-5 text-muted-foreground hover:text-foreground rounded transition-colors cursor-pointer border-none bg-transparent flex items-center justify-center"
          title="Clear search"
        >
          <X size={13} weight="bold" />
        </button>
      ) : (
        <kbd className="hidden 2xl:inline-flex items-center justify-center h-5 px-1.5 text-[10px] font-semibold text-muted-foreground/80 bg-muted/60 border border-border/80 rounded select-none tracking-tight leading-none">
          {isMac ? "⌘K" : "Ctrl K"}
        </kbd>
      )}
    </div>
  );
}

// ─── Column Visibility Picker (Portal-based & Unclipped) ──────────────────────
export function ColumnPicker({ columns, visibleColumns, onChange, onReset }) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0 });
  const triggerRef = useRef(null);
  const dropdownRef = useRef(null);

  const toggle = (e) => {
    e.stopPropagation();
    if (!open && triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      const menuHeight = Math.min((columns?.length || 1) * 36 + 80, 360);
      const spaceBelow = window.innerHeight - rect.bottom;
      const top = spaceBelow < menuHeight && rect.top > menuHeight
        ? rect.top - menuHeight - 4
        : rect.bottom + 4;
      const left = Math.min(window.innerWidth - 10, Math.max(220, rect.right));
      setCoords({ top, left });
    }
    setOpen((prev) => !prev);
  };

  useEffect(() => {
    if (!open) return;
    const handleClick = (e) => {
      if (!triggerRef.current?.contains(e.target) && !dropdownRef.current?.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleScroll = (e) => {
      if (dropdownRef.current && dropdownRef.current.contains(e.target)) {
        return;
      }
      setOpen(false);
    };
    const handleKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleClick);
    window.addEventListener("scroll", handleScroll, true);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      window.removeEventListener("scroll", handleScroll, true);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  const handleToggle = (id) => {
    if (visibleColumns.includes(id)) {
      if (visibleColumns.length > 1) {
        onChange(visibleColumns.filter((x) => x !== id));
      }
    } else {
      onChange([...visibleColumns, id]);
    }
  };

  const handleSelectAll = () => {
    onChange(columns.map((c) => c.id));
  };

  return (
    <div className="relative inline-block">
      <button
        ref={triggerRef}
        type="button"
        onClick={toggle}
        className="inline-flex items-center justify-center gap-1.5 h-8 px-2.5 2xl:px-3 bg-background border border-border rounded-md text-xs font-semibold text-foreground cursor-pointer hover:bg-muted transition-colors box-border leading-none whitespace-nowrap"
      >
        <Columns size={14} /> Columns
      </button>

      {open &&
        createPortal(
          <div
            ref={dropdownRef}
            style={{
              position: "fixed",
              top: coords.top,
              left: coords.left,
              transform: "translateX(-100%)",
              minWidth: 220,
              maxHeight: 360,
              zIndex: 99999,
              backgroundColor: "hsl(var(--card, 222 47% 11%))",
              boxShadow: "0 12px 36px -4px rgba(0, 0, 0, 0.75), 0 0 0 1px hsl(var(--border))",
            }}
            onClick={(e) => e.stopPropagation()}
            className="rounded-xl border border-border bg-card p-2.5 shadow-2xl flex flex-col gap-1 text-xs"
          >
            <div className="flex items-center justify-between px-1 mb-1.5 pb-1.5 border-b border-border/60">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Display Columns
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSelectAll}
                  className="text-[11px] text-primary hover:underline font-medium bg-transparent border-none cursor-pointer p-0"
                >
                  All
                </button>
                {onReset && (
                  <button
                    type="button"
                    onClick={onReset}
                    className="text-[11px] text-muted-foreground hover:text-foreground font-medium bg-transparent border-none cursor-pointer p-0"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-0.5 overflow-y-auto max-h-[240px]">
              {columns.map((col) => {
                const isChecked = visibleColumns.includes(col.id);
                return (
                  <label
                    key={col.id}
                    className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg hover:bg-muted/60 cursor-pointer transition-colors"
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => handleToggle(col.id)}
                      className="w-4 h-4 rounded border-border accent-primary cursor-pointer"
                    />
                    <span className={`text-xs select-none ${isChecked ? "text-foreground font-medium" : "text-muted-foreground"}`}>
                      {col.label}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

// ─── Table Checkbox ───────────────────────────────────────────────────────────
export function TableCheckbox({ checked, onChange, indeterminate = false }) {
  return (
    <label
      data-table-checkbox="true"
      className="flex items-center justify-center cursor-pointer"
      style={{ width: 16, height: 16 }}
      onClick={(e) => { e.stopPropagation(); onChange(); }}
    >
      <div style={{
        width: 16,
        height: 16,
        borderRadius: 4,
        border: checked || indeterminate ? "none" : "1.5px solid #4B5563",
        background: checked || indeterminate ? "var(--primary)" : "transparent",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
        transition: "all 120ms ease",
      }}>
        {checked && (
          <svg width="10" height="8" viewBox="0 0 10 8" fill="none">
            <path d="M1 4L3.5 6.5L9 1" stroke="white" strokeWidth="1.8"
              strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
        {!checked && indeterminate && (
          <svg width="8" height="2" viewBox="0 0 8 2" fill="none">
            <path d="M1 1H7" stroke="white" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        )}
      </div>
    </label>
  );
}

// ─── Portal Dropdown ──────────────────────────────────────────────────────────
function PortalDropdown({ triggerRef, open, onClose, options, value, onChange, minWidth = 120 }) {
  const dropdownRef = useRef(null);
  const [coords, setCoords] = useState({ top: 0, left: 0 });

  useEffect(() => {
    if (open && triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const menuHeight = Math.min((options?.length || 1) * 36 + 16, 280);
      const top = spaceBelow < menuHeight && rect.top > menuHeight
        ? rect.top - menuHeight - 4
        : rect.bottom + 4;
      const left = Math.min(window.innerWidth - 10, Math.max(minWidth + 10, rect.right));
      setCoords({ top, left });
    }
  }, [open, minWidth, options]);

  useEffect(() => {
    if (!open) return;
    const h = (e) => {
      if (!triggerRef.current?.contains(e.target) && !dropdownRef.current?.contains(e.target))
        onClose();
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const h = (e) => {
      if (dropdownRef.current && dropdownRef.current.contains(e.target)) {
        return;
      }
      onClose();
    };
    const handleKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("scroll", h, true);
    document.addEventListener("keydown", handleKey);
    return () => {
      window.removeEventListener("scroll", h, true);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      ref={dropdownRef}
      className="rounded-md border border-border bg-card shadow-2xl overflow-y-auto"
      style={{
        position: "fixed",
        top: coords.top,
        left: coords.left,
        transform: "translateX(-100%)",
        minWidth,
        maxHeight: 280,
        zIndex: 99999,
        backgroundColor: "hsl(var(--card, 222 47% 11%))",
        boxShadow: "0 12px 36px -4px rgba(0, 0, 0, 0.75), 0 0 0 1px hsl(var(--border))",
      }}
    >
      <div className="p-1 flex flex-col">
        {options.map((opt) => (
          <button
            key={opt}
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => { onChange(opt); onClose(); }}
            className={`w-full text-left px-2.5 py-1.5 rounded-md text-xs
              transition-colors cursor-pointer whitespace-nowrap border-none
              ${String(value) === String(opt)
                ? "bg-primary/10 text-primary font-semibold"
                : "text-foreground hover:bg-muted/70 bg-transparent font-normal"
              }`}
          >
            {opt}
          </button>
        ))}
      </div>
    </div>,
    document.body
  );
}

// ─── Custom Select ────────────────────────────────────────────────────────────
export function CustomSelect({ value, onChange, options, small = false }) {
  const [open, setOpen] = useState(false);
  const triggerRef      = useRef(null);

  return (
    <>
      <div
        ref={triggerRef}
        onClick={() => setOpen((o) => !o)}
        className={`flex items-center justify-between gap-2 px-3 bg-background border border-border
          rounded-md cursor-pointer select-none hover:bg-muted transition-colors ${small ? "h-7 text-[11px]" : "h-8 text-xs font-semibold text-foreground"}`}
      >
        <span className="whitespace-nowrap">
          {value}
        </span>
        <CaretDown size={11} className={`text-muted-foreground transition-transform duration-150 shrink-0 ${open ? "rotate-180" : ""}`} />
      </div>
      <PortalDropdown
        triggerRef={triggerRef} open={open} onClose={() => setOpen(false)}
        options={options} value={value} onChange={onChange} minWidth={160}
      />
    </>
  );
}

// ─── Rows Per Page Select ─────────────────────────────────────────────────────
export function RowsSelect({ value, onChange, options = [25, 50, 100, 200] }) {
  const [open, setOpen] = useState(false);
  const triggerRef      = useRef(null);

  return (
    <div className="flex items-center gap-2">
      <span className="text-xs sm:text-sm font-medium text-foreground whitespace-nowrap">
        Rows per page
      </span>
      <div
        ref={triggerRef}
        onClick={() => setOpen((o) => !o)}
        className="h-8 px-2.5 bg-background border border-border rounded-md
          flex items-center gap-1.5 cursor-pointer select-none min-w-[64px] hover:border-primary/50 transition-colors"
      >
        <span className="text-xs font-semibold text-foreground flex-1 tabular-nums">{value}</span>
        <CaretDown size={11} className={`text-muted-foreground transition-transform duration-150 shrink-0 ${open ? "rotate-180" : ""}`} />
      </div>
      <PortalDropdown
        triggerRef={triggerRef} open={open} onClose={() => setOpen(false)}
        options={options} value={value}
        onChange={(v) => onChange(Number(v))} minWidth={75}
      />
    </div>
  );
}

// ─── Pagination ───────────────────────────────────────────────────────────────
export function Pagination({ page, totalPages, onPageChange }) {
  const nav = [
    { Icon: ArrowLineLeft,  action: () => onPageChange(1),               disabled: page === 1 },
    { Icon: ArrowLeft,      action: () => onPageChange(page - 1),        disabled: page === 1 },
    { Icon: ArrowRight,     action: () => onPageChange(page + 1),        disabled: page >= totalPages },
    { Icon: ArrowLineRight, action: () => onPageChange(totalPages || 1), disabled: page >= totalPages },
  ];

  return (
    <div className="flex items-center gap-1.5">
      {nav.map(({ Icon, action, disabled }, i) => (
        <button
          key={i}
          onClick={action}
          disabled={disabled}
          className="w-8 h-8 flex items-center justify-center bg-background
            border border-border rounded-[5px] disabled:opacity-30
            hover:bg-muted hover:border-foreground/30
            transition-all duration-150 cursor-pointer disabled:cursor-not-allowed"
        >
          <Icon size={14} className="text-foreground" weight="bold" />
        </button>
      ))}
    </div>
  );
}

// ─── Filter Tabs ──────────────────────────────────────────────────────────────
export function FilterTabs({ tabs = [], moreTabs = [], activeTab, onChange, getCount }) {
  const [moreOpen, setMoreOpen] = useState(false);
  const btnRef = useRef(null);
  const menuRef = useRef(null);
  const [coords, setCoords] = useState({ top: 0, left: 0 });

  const isMoreActive = Array.isArray(moreTabs) && moreTabs.includes(activeTab);

  const toggleMore = (e) => {
    e.stopPropagation();
    if (!moreOpen && btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      const menuHeight = 220;
      const spaceBelow = window.innerHeight - rect.bottom;
      if (spaceBelow < menuHeight) {
        setCoords({
          top: Math.max(10, rect.top - menuHeight - 4),
          left: Math.max(10, rect.left),
        });
      } else {
        setCoords({
          top: rect.bottom + 4,
          left: Math.max(10, rect.left),
        });
      }
    }
    setMoreOpen((prev) => !prev);
  };

  useEffect(() => {
    if (!moreOpen) return;
    const onDocClick = (e) => {
      if (
        btnRef.current && !btnRef.current.contains(e.target) &&
        menuRef.current && !menuRef.current.contains(e.target)
      ) {
        setMoreOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === "Escape") setMoreOpen(false);
    };
    const onScroll = () => setMoreOpen(false);

    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [moreOpen]);

  return (
    <div className="flex items-center gap-1 2xl:gap-1.5 flex-nowrap overflow-x-auto no-scrollbar max-w-full">
      {tabs.map((tab) => {
        const count = getCount ? getCount(tab) : null;
        return (
          <button
            key={tab}
            type="button"
            onClick={() => {
              React.startTransition(() => {
                onChange(tab);
              });
            }}
            className={`h-8 px-2.5 2xl:px-3 text-xs font-semibold rounded-md border box-border leading-none
              transition-colors cursor-pointer whitespace-nowrap inline-flex items-center justify-center gap-1.5
              ${activeTab === tab
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-background text-foreground border-border hover:bg-muted"
              }`}
          >
            <span>{tab}</span>
            {count != null && count > 0 && (
              <span
                className={`text-[11px] font-bold px-1.5 py-0.5 rounded-full leading-none tabular-nums ${
                  activeTab === tab
                    ? "bg-primary-foreground/20 text-primary-foreground"
                    : "bg-muted text-muted-foreground"
                }`}
                data-privacy="count"
              >
                {count}
              </span>
            )}
          </button>
        );
      })}

      {Array.isArray(moreTabs) && moreTabs.length > 0 && (
        <div className="relative inline-block">
          <button
            ref={btnRef}
            type="button"
            onClick={toggleMore}
            className={`h-8 px-2.5 2xl:px-3 text-xs font-semibold rounded-md border box-border leading-none
              transition-colors cursor-pointer whitespace-nowrap inline-flex items-center justify-center gap-1.5
              ${isMoreActive
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-background text-foreground border-border hover:bg-muted"
              }`}
          >
            <span>{isMoreActive ? activeTab : "More"}</span>
            {isMoreActive && getCount && getCount(activeTab) > 0 && (
              <span className="text-[11px] font-bold px-1.5 py-0.5 rounded-full bg-primary-foreground/20 text-primary-foreground leading-none">
                {getCount(activeTab)}
              </span>
            )}
            <CaretDown size={12} weight={isMoreActive ? "bold" : "regular"} />
          </button>

          {moreOpen &&
            createPortal(
              <div
                ref={menuRef}
                style={{
                  position: "fixed",
                  top: coords.top,
                  left: coords.left,
                  minWidth: 170,
                  zIndex: 99999,
                  backgroundColor: "hsl(var(--card))",
                  boxShadow: "0 12px 36px -4px rgba(0, 0, 0, 0.75), 0 0 0 1px hsl(var(--border))",
                }}
                className="rounded-xl border border-border bg-card p-1.5 shadow-2xl flex flex-col gap-0.5 text-xs"
                onClick={(e) => e.stopPropagation()}
              >
                {moreTabs.map((tab) => {
                  const count = getCount ? getCount(tab) : null;
                  const isSelected = activeTab === tab;
                  return (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => {
                        React.startTransition(() => {
                          onChange(tab);
                        });
                        setMoreOpen(false);
                      }}
                      className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                        isSelected
                          ? "bg-primary/10 text-primary font-semibold"
                          : "text-foreground hover:bg-muted/70"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span className={`w-1.5 h-1.5 rounded-full ${isSelected ? "bg-primary" : "bg-muted-foreground/60"}`} />
                        <span>{tab}</span>
                      </div>
                      {count != null && count > 0 && (
                        <span className={`text-[11px] px-1.5 py-0.5 rounded-full ${isSelected ? "bg-primary/20 text-primary font-bold" : "bg-muted text-muted-foreground"}`}>
                          {count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>,
              document.body
            )}
        </div>
      )}
    </div>
  );
}

// ─── Status Badge ─────────────────────────────────────────────────────────────
export const DEFAULT_STATUS_MAP = {
  // Active / Live
  Active:       "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  Renewed:      "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  Bound:        "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  Issued:       "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  Live:         "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  "In Force":   "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  "In-Force":   "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  Done:         "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  Approved:     "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  Settled:      "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  Closed:       "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  Received:     "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  Paid:         "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  Remitted:     "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  Reconciled:   "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",

  // Pending / Review
  Pending:      "bg-blue-500/10 text-blue-400 border-blue-500/20",
  "In Review":  "bg-blue-500/10 text-blue-400 border-blue-500/20",
  "In Process": "bg-blue-500/10 text-blue-400 border-blue-500/20",
  Underwriting: "bg-blue-500/10 text-blue-400 border-blue-500/20",
  Draft:        "bg-blue-500/10 text-blue-400 border-blue-500/20",
  Quote:        "bg-blue-500/10 text-blue-400 border-blue-500/20",
  Quoted:       "bg-blue-500/10 text-blue-400 border-blue-500/20",
  Submitted:    "bg-blue-500/10 text-blue-400 border-blue-500/20",
  "Under Review":"bg-blue-500/10 text-blue-400 border-blue-500/20",
  New:          "bg-blue-500/10 text-blue-400 border-blue-500/20",
  Open:         "bg-blue-500/10 text-blue-400 border-blue-500/20",

  // Expiring / Warning / VIP
  Expiring:     "bg-amber-500/10 text-amber-400 border-amber-500/20",
  "Expiring Soon": "bg-amber-500/10 text-amber-400 border-amber-500/20",
  VIP:          "bg-purple-500/10 text-purple-400 border-purple-500/20",

  // Lapsed / Cancelled / Negative / Discrepancies
  Lapsed:       "bg-rose-500/10 text-rose-400 border-rose-500/20",
  Cancelled:    "bg-rose-500/10 text-rose-400 border-rose-500/20",
  Canceled:     "bg-rose-500/10 text-rose-400 border-rose-500/20",
  Rejected:     "bg-rose-500/10 text-rose-400 border-rose-500/20",
  Denied:       "bg-rose-500/10 text-rose-400 border-rose-500/20",
  Void:         "bg-rose-500/10 text-rose-400 border-rose-500/20",
  Lost:         "bg-rose-500/10 text-rose-400 border-rose-500/20",
  Disputed:     "bg-rose-500/10 text-rose-400 border-rose-500/20",
  Discrepancy:  "bg-rose-500/10 text-rose-400 border-rose-500/20",
  "Pending Discrepancy": "bg-rose-500/10 text-rose-400 border-rose-500/20",

  // Expired / Inactive / Neutral
  Expired:      "bg-muted/60 text-muted-foreground border-border",
  Inactive:     "bg-muted/60 text-muted-foreground border-border",
  Archived:     "bg-muted/60 text-muted-foreground border-border",
};

export function StatusBadge({ status, map }) {
  const normKey = Object.keys(DEFAULT_STATUS_MAP).find(
    (k) => k.toLowerCase() === String(status || "").trim().toLowerCase()
  );
  const cls = map?.[status] || (normKey ? DEFAULT_STATUS_MAP[normKey] : "bg-muted/60 text-muted-foreground border-border");
  return (
    <span className={`text-xs font-medium px-2.5 py-1 rounded-lg border flex items-center gap-1.5 w-fit whitespace-nowrap ${cls}`}>
      <span className="w-1.5 h-1.5 rounded-full bg-current" />
      {status || "—"}
    </span>
  );
}

// ─── Client Avatar ────────────────────────────────────────────────────────────
export function ClientAvatar({ name, photo, size = "sm", isVip = false }) {
  const initial = (name || "?").charAt(0).toUpperCase();
  const dim     = size === "sm" ? "w-7 h-7 text-xs" : "w-9 h-9 text-sm";
  const vipRing = isVip ? "ring-2 ring-amber-500/70 shadow-xs" : "";
  return photo ? (
    <img src={photo} alt={name}
      className={`${dim} rounded-full object-cover shrink-0 ${vipRing}`} />
  ) : (
    <div className={`${dim} rounded-full ${isVip ? "bg-amber-500/20 text-amber-400 font-bold" : "bg-primary/15 text-primary font-bold"} flex items-center
      justify-center shrink-0 ${vipRing}`}>
      {initial}
    </div>
  );
}

// ─── Empty State ──────────────────────────────────────────────────────────────
export function EmptyState({ icon = "inbox", title, subtitle, colSpan, align = "center", action }) {
  const isLeftAligned = align === "left";
  const tableContext = useContext(TableColumnContext);

  const numColSpan = Number(colSpan);
  const resolvedColSpan =
    (colSpan != null && numColSpan > 0 && numColSpan < 50)
      ? numColSpan
      : (tableContext?.totalColumns || (numColSpan > 0 && numColSpan < 50 ? numColSpan : 1));

  const renderIcon = () => {
    // If it's a string or emoji, map to sleek Phosphor duotone icon
    if (typeof icon === "string") {
      const s = icon.trim();
      if (s === "📋" || s.toLowerCase().includes("followup") || s.toLowerCase().includes("task")) {
        return <ClipboardText size={24} weight="duotone" className="text-primary" />;
      }
      if (s === "📭" || s.toLowerCase().includes("quote") || s.toLowerCase().includes("mail") || s.toLowerCase().includes("inbox")) {
        return <FileText size={24} weight="duotone" className="text-primary" />;
      }
      if (s === "⏳" || s.toLowerCase().includes("loading") || s.toLowerCase().includes("wait")) {
        return <Hourglass size={24} weight="duotone" className="text-primary animate-pulse" />;
      }
      if (s === "🔍" || s.toLowerCase().includes("search")) {
        return <MagnifyingGlass size={24} weight="duotone" className="text-primary" />;
      }
      if (s === "👥" || s.toLowerCase().includes("client") || s.toLowerCase().includes("user")) {
        return <Users size={24} weight="duotone" className="text-primary" />;
      }
      if (s === "💰" || s.toLowerCase().includes("commission") || s.toLowerCase().includes("money")) {
        return <MoneyWavy size={24} weight="duotone" className="text-primary" />;
      }
      return <FileText size={24} weight="duotone" className="text-primary" />;
    }

    // If it's a React element, render it cleanly
    if (isValidElement(icon)) {
      return icon;
    }

    return <FileText size={24} weight="duotone" className="text-primary" />;
  };

  return (
    <tr>
      <td
        colSpan={resolvedColSpan}
        className={`py-16 px-4 align-middle ${isLeftAligned ? "text-left" : "text-center"}`}
      >
        <div className={`w-full flex flex-col gap-2 max-w-sm mx-auto ${isLeftAligned ? "items-start text-left" : "items-center text-center justify-center"}`}>
          <div className="w-12 h-12 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shadow-xs mb-1 shrink-0 [&>svg]:w-6 [&>svg]:h-6 [&>svg]:shrink-0">
            {renderIcon()}
          </div>
          <span className="text-sm font-semibold text-foreground tracking-tight">{title}</span>
          {subtitle && (
            <span className="text-xs text-muted-foreground leading-relaxed">{subtitle}</span>
          )}
          {action && (
            <div className="mt-2">{action}</div>
          )}
        </div>
      </td>
    </tr>
  );
}

// ─── TABLE SHELL ──────────────────────────────────────────────────────────────
// Drop-in wrapper used by ALL table pages for 100% unified Tier-1 Enterprise styling.
export const TableColumnContext = createContext({ colWidths: {}, totalColumns: undefined });
export const useTableColumns = () => useContext(TableColumnContext);

export function TableShell({
  // Search
  search, onSearch, onImmediateSearch, searchPlaceholder = "Search...", searchDebounceMs = 0,
  // Tabs
  tabs, moreTabs, activeTab, onTabChange, getCount,
  // Sort
  sortOptions, sortBy, onSortChange, onSortHeader,
  // Export CSV
  onExportCsv,
  // Primary Action (custom right-most button)
  primaryAction,
  // Extra toolbar buttons (optional JSX)
  extraActions,
  // Left-hand filter controls (e.g. secondary dropdown alongside tabs)
  filterSlot,
  // Result count & label
  resultCount,
  entityLabel = "record(s)",
  // Table headers (after the checkbox col)
  headers,
  // tbody content
  children,
  // Select-all checkbox
  selectable = true,
  selectedCount = 0,
  totalCount    = 0,
  allChecked    = false,
  someChecked   = false,
  onSelectAll,
  // Two-Tier Predicate Selection
  selectAllMatching = false,
  onSelectAllMatching,
  // Pagination
  rowsPerPage = 50, onRowsChange,
  page = 1, totalPages, onPageChange,
  // Column width control & resizing
  colWidths: externalColWidths,
  onColWidthsChange: externalOnColWidthsChange,
  minWidth: customMinWidth,
}) {
  const displayTotal = totalCount || resultCount || 0;
  const effectiveSelectedCount = selectAllMatching ? displayTotal : selectedCount;
  const startIdx = displayTotal > 0 ? (page - 1) * (rowsPerPage || 50) + 1 : 0;
  const endIdx = displayTotal > 0 ? Math.min(page * (rowsPerPage || 50), displayTotal) : 0;

  // Persisted column widths per table type
  const storageKey = `pelsure_col_widths_${String(entityLabel || "default").replace(/[^a-zA-Z0-9]/g, "_")}`;

  const [internalColWidths, setInternalColWidths] = useState(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return {};
  });

  const isControlled = externalColWidths !== undefined;
  const colWidths = isControlled ? externalColWidths : internalColWidths;

  const tableContainerRef = useRef(null);
  const tbodyRef = useRef(null);
  const [focusedRowIndex, setFocusedRowIndex] = useState(-1);

  const getRows = () => {
    if (!tbodyRef.current) return [];
    return Array.from(tbodyRef.current.children).filter(
      (el) => el.tagName === "TR" && !el.querySelector("td[colspan]")
    );
  };

  // Keep DOM row styling and scroll position in sync with focusedRowIndex
  const prevFocusedRef = useRef(-1);
  useEffect(() => {
    if (focusedRowIndex === -1 && prevFocusedRef.current === -1) return;
    prevFocusedRef.current = focusedRowIndex;
    const rows = getRows();
    rows.forEach((row, i) => {
      if (i === focusedRowIndex) {
        row.classList.add("table-row-focused");
        row.setAttribute("data-table-row-focused", "true");
        row.scrollIntoView({ block: "nearest", behavior: "smooth" });
      } else {
        row.classList.remove("table-row-focused");
        row.removeAttribute("data-table-row-focused");
      }
    });
  }, [focusedRowIndex]);

  // Reset focus when query, page or active tab changes
  useEffect(() => {
    setFocusedRowIndex(-1);
  }, [search, page, activeTab]);

  // Click on a table row syncs keyboard focusedRowIndex
  const handleTbodyClick = (e) => {
    const tr = e.target.closest("tr");
    if (!tr || !tbodyRef.current?.contains(tr)) return;
    const rows = getRows();
    const idx = rows.indexOf(tr);
    if (idx !== -1) {
      setFocusedRowIndex(idx);
    }
  };

  // Keyboard navigation dispatcher
  useEffect(() => {
    const handleKeyDown = (e) => {
      // Guard: do not intercept if typing in form inputs, textareas, selects or editable elements
      const activeEl = document.activeElement;
      const isInput =
        activeEl &&
        (activeEl.tagName === "INPUT" ||
          activeEl.tagName === "TEXTAREA" ||
          activeEl.tagName === "SELECT" ||
          activeEl.isContentEditable ||
          activeEl.getAttribute("role") === "textbox");
      if (isInput) return;

      // Guard: do not intercept if a modal, drawer or dialog overlay is active
      const hasModal = Boolean(
        document.querySelector("[role='dialog']") ||
        document.querySelector(".fixed.inset-0")
      );
      if (hasModal) return;

      const rows = getRows();
      if (!rows.length) return;

      if (e.key === "ArrowDown") {
        e.preventDefault();
        setFocusedRowIndex((prev) => {
          if (prev < 0) return 0;
          return prev + 1 >= rows.length ? 0 : prev + 1;
        });
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setFocusedRowIndex((prev) => {
          if (prev <= 0) return rows.length - 1;
          return prev - 1;
        });
      } else if (e.key === "Escape") {
        if (focusedRowIndex >= 0) {
          e.preventDefault();
          setFocusedRowIndex(-1);
        }
      } else if (e.key === "Enter") {
        if (focusedRowIndex >= 0 && focusedRowIndex < rows.length) {
          e.preventDefault();
          const targetRow = rows[focusedRowIndex];
          targetRow.click();
          const actionBtn = targetRow.querySelector(
            "button[data-primary='true'], button[title*='Edit'], button[title*='View'], td:last-child button"
          );
          if (actionBtn && !targetRow.onclick) {
            actionBtn.click();
          }
        }
      } else if (e.key === " " || e.code === "Space") {
        if (focusedRowIndex >= 0 && focusedRowIndex < rows.length) {
          e.preventDefault();
          const targetRow = rows[focusedRowIndex];
          const checkbox = targetRow.querySelector(
            "[data-table-checkbox='true'], input[type='checkbox']"
          );
          if (checkbox) {
            checkbox.click();
          }
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [focusedRowIndex]);

  const getDefaultColWidth = (colKey, label) => {
    const k = String(colKey || label || "").toLowerCase();
    if (k === "rownum" || k === "#") return 50;
    if (k.includes("client") || k.includes("insured") || k.includes("proposer")) return 240;
    if (k.includes("policyno") || k.includes("policynumber") || k.includes("policyref") || k.includes("policy ref") || k.includes("receiptno") || k.includes("invoiceno")) return 185;
    if (k.includes("insurer") || k.includes("underwriter") || k.includes("carrier")) return 220;
    if (k.includes("policytype") || k.includes("lob") || k.includes("lineofbusiness") || k.includes("line of business")) return 170;
    if (k.includes("date")) return 135;
    if (k.includes("status") || k.includes("compliance")) return 130;
    if (k.includes("premium") || k.includes("amount") || k.includes("invoiced") || k.includes("settled") || k.includes("tax") || k.includes("commission")) return 125;
    if (k.includes("action")) return 160;
    return 140;
  };

  const getMinColWidth = (colKey, label) => {
    const k = String(colKey || label || "").toLowerCase();
    if (k === "rownum" || k === "#") return 45;
    if (k.includes("action")) return 150;
    if (k.includes("date")) return 125;
    if (k.includes("status") || k.includes("compliance")) return 115;
    if (k.includes("priority")) return 95;
    if (k.includes("type")) return 110;
    return 80;
  };

  const isSelectable = selectable !== false && Boolean(onSelectAll || selectedCount > 0 || allChecked || someChecked);
  const totalColumns = (Array.isArray(headers) ? headers.length : 0) + (isSelectable ? 1 : 0);

  const totalColsWidth = (Array.isArray(headers) ? headers : []).reduce((acc, h) => {
    const isObj = typeof h === "object" && h !== null;
    const label = isObj ? h.label : h;
    const colKey = isObj ? (h.id || h.key || h.label) : h;
    const rawW =
      colWidths?.[colKey] ??
      colWidths?.[label] ??
      (isObj && h.style?.width ? parseInt(h.style.width, 10) : undefined) ??
      getDefaultColWidth(colKey, label);
    const w = Math.max(getMinColWidth(colKey, label), Number(rawW || 140));
    return acc + w;
  }, isSelectable ? 44 : 0);

  const calcMinWidth = customMinWidth
    ? (typeof customMinWidth === "number" ? `${customMinWidth}px` : customMinWidth)
    : `${Math.max(totalColsWidth, 980)}px`;


  const updateColWidths = (updater) => {
    if (isControlled) {
      const next = typeof updater === "function" ? updater(colWidths) : updater;
      externalOnColWidthsChange?.(next);
    } else {
      setInternalColWidths((prev) => {
        const next = typeof updater === "function" ? updater(prev) : updater;
        try {
          localStorage.setItem(storageKey, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    }
  };

  const activeResizeRef = useRef(null);
  const [resizingCol, setResizingCol] = useState(null);

  const handleStartResize = (colKey, e) => {
    e.preventDefault();
    e.stopPropagation();
    const thElement = e.currentTarget.closest("th");
    const initialWidth = thElement ? thElement.offsetWidth : 150;
    activeResizeRef.current = {
      colKey,
      startX: e.clientX,
      initialWidth,
    };
    setResizingCol(colKey);
    document.body.style.userSelect = "none";
    document.body.style.cursor = "col-resize";
  };

  useEffect(() => {
    if (!resizingCol) return;

    const handleMouseMove = (e) => {
      if (!activeResizeRef.current) return;
      const { colKey, startX, initialWidth } = activeResizeRef.current;
      const deltaX = e.clientX - startX;
      const minW = getMinColWidth(colKey, colKey);
      const newWidth = Math.max(minW, Math.min(650, initialWidth + deltaX));
      updateColWidths((prev) => ({
        ...prev,
        [colKey]: newWidth,
      }));
    };

    const handleMouseUp = () => {
      if (activeResizeRef.current) {
        activeResizeRef.current = null;
        setResizingCol(null);
        document.body.style.userSelect = "";
        document.body.style.cursor = "";
      }
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
    };
  }, [resizingCol]);

  const handleResetColWidth = (colKey, e) => {
    e.preventDefault();
    e.stopPropagation();
    updateColWidths((prev) => {
      const next = { ...prev };
      delete next[colKey];
      return next;
    });
  };

  const handleHeaderSortClick = (colKey, label, isSortable) => {
    if (!isSortable) return;
    if (onSortHeader) {
      onSortHeader(colKey, label);
      return;
    }
    if (!onSortChange || !sortOptions) return;
    const k = String(colKey || label || "").toLowerCase();
    const l = String(label || "").toLowerCase();

    if (k.includes("amount") || l.includes("amount") || k.includes("premium") || l.includes("premium") || k.includes("commission") || l.includes("commission") || k.includes("suminsured") || l.includes("sum insured")) {
      const highOpt = sortOptions.find((o) => {
        const lo = o.toLowerCase();
        return (lo.includes("high-low") || lo.includes("high to low") || lo.includes("descending") || lo.includes("desc")) && (lo.includes("premium") || lo.includes("amount") || lo.includes("commission") || lo.includes("sum insured"));
      }) || (sortOptions.includes("Amount High-Low") ? "Amount High-Low" : sortOptions[0]);

      const lowOpt = sortOptions.find((o) => {
        const lo = o.toLowerCase();
        return (lo.includes("low-high") || lo.includes("low to high") || lo.includes("ascending") || lo.includes("asc")) && (lo.includes("premium") || lo.includes("amount") || lo.includes("commission") || lo.includes("sum insured"));
      }) || (sortOptions.includes("Amount Low-High") ? "Amount Low-High" : sortOptions[1] || sortOptions[0]);

      if (sortBy === highOpt) onSortChange(lowOpt);
      else onSortChange(highOpt);
      onPageChange?.(1);
    } else if (k.includes("settled") || l.includes("settled")) {
      if (sortBy === "Settled High-Low") onSortChange("Settled Low-High");
      else onSortChange("Settled High-Low");
      onPageChange?.(1);
    } else if (k.includes("date") || l.includes("date") || k.includes("expiry") || l.includes("expiry")) {
      const soonOpt = sortOptions.find((o) => {
        const lo = o.toLowerCase();
        return lo.includes("soonest") || lo.includes("earliest") || lo.includes("newest");
      }) || "Newest First";
      const lateOpt = sortOptions.find((o) => {
        const lo = o.toLowerCase();
        return lo.includes("furthest") || lo.includes("latest") || lo.includes("oldest");
      }) || "Oldest First";

      if (sortBy === soonOpt) onSortChange(lateOpt);
      else onSortChange(soonOpt);
      onPageChange?.(1);
    } else if (k.includes("client") || l.includes("client") || k.includes("name") || l.includes("name")) {
      const azOpt = sortOptions.find((o) => {
        const lo = o.toLowerCase();
        return (lo.includes("a-z") || lo.includes("ascending") || lo.includes("a to z")) && (lo.includes("client") || lo.includes("name"));
      }) || "Client: Ascending";

      const zaOpt = sortOptions.find((o) => {
        const lo = o.toLowerCase();
        return (lo.includes("z-a") || lo.includes("descending") || lo.includes("z to a")) && (lo.includes("client") || lo.includes("name"));
      }) || "Client: Descending";

      if (sortBy === azOpt) onSortChange(zaOpt);
      else onSortChange(azOpt);
      onPageChange?.(1);
    } else if (k.includes("claimno") || k.includes("claim no") || l.includes("claim no")) {
      if (sortBy === "Claim No (A-Z)") onSortChange("Claim No (Z-A)");
      else onSortChange("Claim No (A-Z)");
      onPageChange?.(1);
    } else if (k.includes("policyno") || k.includes("policy no") || l.includes("policy no") || k.includes("clientno") || k.includes("client no") || l.includes("client no")) {
      const ascOpt = sortOptions.find((o) => {
        const lo = o.toLowerCase();
        return (lo.includes("asc") || lo.includes("a-z") || lo.includes("a to z")) && (lo.includes("no") || lo.includes("number"));
      });
      const descOpt = sortOptions.find((o) => {
        const lo = o.toLowerCase();
        return (lo.includes("desc") || lo.includes("z-a") || lo.includes("z to a")) && (lo.includes("no") || lo.includes("number"));
      });
      if (ascOpt && descOpt) {
        if (sortBy === ascOpt) onSortChange(descOpt);
        else onSortChange(ascOpt);
        onPageChange?.(1);
      }
    } else if (k.includes("status") || l.includes("status")) {
      if (sortOptions.includes("Status")) {
        onSortChange("Status");
        onPageChange?.(1);
      }
    }
  };

  const getHeaderSortIcon = (colKey, label) => {
    if (!sortBy) return null;
    const k = String(colKey || label || "").toLowerCase();
    const l = String(label || "").toLowerCase();
    const sb = String(sortBy).toLowerCase();

    if ((k.includes("amount") || l.includes("amount") || k.includes("premium") || l.includes("premium") || k.includes("commission") || l.includes("commission") || k.includes("suminsured") || l.includes("sum insured")) && (sb.includes("amount") || sb.includes("premium") || sb.includes("commission") || sb.includes("sum insured"))) {
      if (sb.includes("high-low") || sb.includes("high to low") || sb.includes("desc")) return <CaretDown size={12} weight="bold" className="text-primary shrink-0" />;
      if (sb.includes("low-high") || sb.includes("low to high") || sb.includes("asc")) return <CaretUp size={12} weight="bold" className="text-primary shrink-0" />;
    }
    if ((k.includes("settled") || l.includes("settled")) && sb.includes("settled")) {
      if (sb.includes("high-low") || sb.includes("desc")) return <CaretDown size={12} weight="bold" className="text-primary shrink-0" />;
      if (sb.includes("low-high") || sb.includes("asc")) return <CaretUp size={12} weight="bold" className="text-primary shrink-0" />;
    }
    if ((k.includes("date") || l.includes("date") || k.includes("expiry") || l.includes("expiry")) && (sb.includes("first") || sb.includes("date") || sb.includes("due") || sb.includes("expiry"))) {
      if (sb.includes("newest") || sb.includes("recent") || sb.includes("earliest") || sb.includes("soonest")) return <CaretDown size={12} weight="bold" className="text-primary shrink-0" />;
      if (sb.includes("oldest") || sb.includes("latest") || sb.includes("furthest")) return <CaretUp size={12} weight="bold" className="text-primary shrink-0" />;
    }
    if ((k.includes("client") || l.includes("client") || k.includes("name") || l.includes("name")) && (sb.includes("client") || sb.includes("name"))) {
      if (sb.includes("z-a") || sb.includes("desc")) return <CaretDown size={12} weight="bold" className="text-primary shrink-0" />;
      if (sb.includes("a-z") || sb.includes("asc")) return <CaretUp size={12} weight="bold" className="text-primary shrink-0" />;
    }
    if ((k.includes("claim") || l.includes("claim") || k.includes("no") || l.includes("no")) && (sb.includes("claim no") || sb.includes("policy no") || sb.includes("client no"))) {
      if (sb.includes("z-a") || sb.includes("desc")) return <CaretDown size={12} weight="bold" className="text-primary shrink-0" />;
      if (sb.includes("a-z") || sb.includes("asc")) return <CaretUp size={12} weight="bold" className="text-primary shrink-0" />;
    }
    if ((k.includes("status") || l.includes("status")) && sb.includes("status")) {
      return <CaretDown size={12} weight="bold" className="text-primary shrink-0" />;
    }
    return null;
  };

  return (
    <Card className="flex flex-col flex-1 min-h-0 overflow-hidden border border-border bg-card shadow-xs">

      {/* ── Toolbar ── */}
      <div className="shrink-0 flex items-center justify-between gap-2 px-3.5 py-2 border-b border-border bg-card overflow-x-auto no-scrollbar">

        {/* Left: Search & Filter Tabs */}
        <div className="flex items-center gap-2 min-w-0 flex-nowrap shrink-0">
          <SearchBar
            value={search}
            onChange={(v) => { onSearch(v); onPageChange?.(1); }}
            onImmediateChange={onImmediateSearch}
            placeholder={searchPlaceholder}
            debounceMs={searchDebounceMs}
            className={!tabs && !filterSlot ? "w-52 sm:w-64 md:w-72 2xl:w-80" : ""}
            onArrowDown={() => {
              const rows = getRows();
              if (rows.length > 0) {
                setFocusedRowIndex(0);
              }
            }}
          />

          {tabs && (
            <FilterTabs
              tabs={tabs}
              moreTabs={moreTabs}
              activeTab={activeTab}
              onChange={(tab) => { onTabChange(tab); onPageChange?.(1); }}
              getCount={getCount}
            />
          )}

          {filterSlot}
        </div>

        {/* Right: Actions, Columns, Sort & Primary Export */}
        <div className="flex items-center gap-1.5 shrink-0 ml-auto flex-nowrap">
          {extraActions}

          {sortOptions && (
            <CustomSelect
              value={sortBy}
              onChange={(v) => {
                onSortChange?.(v);
                onPageChange?.(1);
              }}
              options={sortOptions}
            />
          )}

          {onExportCsv && (
            <button
              type="button"
              onClick={onExportCsv}
              className={`flex items-center justify-center gap-1.5 h-8 px-3 rounded-md text-xs font-semibold cursor-pointer shadow-xs box-border leading-none transition-all shrink-0 whitespace-nowrap ${
                primaryAction
                  ? "bg-background border border-border text-foreground hover:bg-muted"
                  : "bg-primary text-primary-foreground border border-primary hover:opacity-90 ml-0.5"
              }`}
              title="Export table data to CSV"
            >
              <Export size={14} weight="bold" /> Export CSV
            </button>
          )}

          {primaryAction}
        </div>
      </div>

      {/* ── Two-Tier Enterprise Selection Banner ── */}
      {isSelectable && allChecked && displayTotal > (rowsPerPage || 50) && (
        <div className="shrink-0 bg-primary/10 border-b border-primary/25 px-4 py-2 flex items-center justify-center gap-2 text-xs text-foreground transition-all">
          {!selectAllMatching ? (
            <>
              <span>
                All <strong>{Math.min(rowsPerPage || 50, displayTotal).toLocaleString()}</strong> {entityLabel || "records"} on this page are selected.
              </span>
              <button
                type="button"
                onClick={() => onSelectAllMatching?.(true)}
                className="text-primary hover:underline font-semibold cursor-pointer border-none bg-transparent p-0 ml-1 inline-flex items-center gap-1"
              >
                Select all {displayTotal.toLocaleString()} {entityLabel || "records"} matching this filter
              </button>
            </>
          ) : (
            <>
              <span className="flex items-center gap-1.5 text-primary font-semibold">
                <CheckCircle size={14} weight="bold" />
                All {displayTotal.toLocaleString()} {entityLabel || "records"} matching this filter are selected.
              </span>
              <button
                type="button"
                onClick={() => onSelectAllMatching?.(false)}
                className="text-muted-foreground hover:text-foreground underline cursor-pointer border-none bg-transparent p-0 ml-2 text-[11px]"
              >
                Clear selection
              </button>
            </>
          )}
        </div>
      )}

      {/* ── Table with Sticky Header ── */}
      <div
        ref={tableContainerRef}
        className="flex-1 overflow-y-auto overflow-x-auto min-h-0 relative custom-scrollbar pelsure-table-scroll-container"
        style={{
          willChange: "scroll-position",
          transform: "translateZ(0)",
          contain: "paint layout",
          WebkitOverflowScrolling: "touch",
        }}
      >
        <table
          className="w-full border-collapse pelsure-table-fixed"
          style={{ minWidth: calcMinWidth, tableLayout: "fixed" }}
        >
          <colgroup>
            {isSelectable && <col style={{ width: "44px", minWidth: "44px" }} />}
            {headers.map((h, idx) => {
              const isObj = typeof h === "object" && h !== null;
              const label = isObj ? h.label : h;
              const colKey = isObj ? (h.id || h.key || h.label || idx) : h;
              const rawWidth =
                colWidths?.[colKey] ??
                (typeof colKey === "string"
                  ? colWidths?.[colKey.toLowerCase()] ??
                    colWidths?.[colKey.replace(/\s+/g, "")] ??
                    colWidths?.[label] ??
                    colWidths?.[label?.toLowerCase()]
                  : undefined) ??
                (isObj && h.style?.width ? parseInt(h.style.width, 10) : undefined) ??
                getDefaultColWidth(colKey, label);
              const customWidth = Math.max(getMinColWidth(colKey, label), Number(rawWidth || 140));
              return (
                <col
                  key={colKey}
                  style={{
                    width: `${customWidth}px`,
                    minWidth: `${customWidth}px`,
                  }}
                />
              );
            })}
          </colgroup>
          <thead className="sticky top-0 z-10 bg-[#121b2b] shadow-xs" style={{ willChange: "transform" }}>
            <tr className="border-b border-border/80 bg-[#121b2b]">

              {/* Checkbox col */}
              {isSelectable && (
                <th className="w-9 2xl:w-10 px-2.5 2xl:px-4 py-2.5 2xl:py-3 text-center align-middle bg-[#121b2b]">
                  <TableCheckbox
                    checked={allChecked}
                    indeterminate={someChecked && !allChecked}
                    onChange={onSelectAll}
                  />
                </th>
              )}

              {headers.map((h, idx) => {
                const isObj = typeof h === "object" && h !== null;
                const label = isObj ? h.label : h;
                const colKey = isObj ? (h.id || h.key || h.label || idx) : h;
                const isResizable = label !== "#" && label !== "Actions" && label !== "Action";
                const rawWidth =
                  colWidths?.[colKey] ??
                  (typeof colKey === "string"
                    ? colWidths?.[colKey.toLowerCase()] ??
                      colWidths?.[colKey.replace(/\s+/g, "")] ??
                      colWidths?.[label] ??
                      colWidths?.[label?.toLowerCase()]
                    : undefined) ??
                  (isObj && h.style?.width ? parseInt(h.style.width, 10) : undefined) ??
                  getDefaultColWidth(colKey, label);
                const customWidth = Math.max(getMinColWidth(colKey, label), Number(rawWidth || 140));

                const alignClass =
                  label === "#"
                    ? "w-12 text-left"
                    : isObj && h.align
                      ? `text-${h.align}`
                      : isObj && h.className?.includes("text-left")
                        ? "text-left"
                        : isObj && h.className?.includes("text-right")
                          ? "text-right"
                          : isObj && h.className?.includes("text-center")
                            ? "text-center"
                            : label === "Actions" || label === "Action"
                              ? "text-right pr-3 2xl:pr-4"
                              : "text-left";
                const customClass = isObj && h.className ? h.className : "";
                const isBeingResized = resizingCol === colKey;

                const colStyle = {
                  ...(isObj && h.style ? h.style : {}),
                  ...(customWidth ? { width: `${customWidth}px`, minWidth: `${customWidth}px` } : {}),
                };

                const isSortable = (isObj ? (h.sortable !== false) : (label !== "#" && label !== "Actions" && label !== "Action")) && Boolean(onSortHeader || onSortChange);
                const sortIcon = getHeaderSortIcon(colKey, label);

                return (
                  <th
                    key={colKey}
                    style={colStyle}
                    className={`relative px-3 2xl:px-4 py-2.5 2xl:py-3 text-[11px] 2xl:text-xs font-semibold text-slate-300 uppercase tracking-wider bg-[#121b2b] whitespace-nowrap align-middle select-none group/th ${alignClass} ${customClass} ${isBeingResized ? "bg-slate-800 ring-1 ring-primary/40" : ""}`}
                  >
                    <div className="flex items-center justify-between gap-1.5 min-w-0 pr-1">
                      <div
                        onClick={() => handleHeaderSortClick(colKey, label, isSortable)}
                        className={`flex items-center gap-1.5 min-w-0 ${
                          isSortable
                            ? "cursor-pointer hover:text-white transition-colors"
                            : ""
                        }`}
                        title={isSortable ? `Click to sort by ${label}` : undefined}
                      >
                        <span className="whitespace-nowrap">{label}</span>
                        {sortIcon}
                      </div>
                      {isResizable && (
                        <span
                          onMouseDown={(e) => handleStartResize(colKey, e)}
                          className="opacity-0 group-hover/th:opacity-100 transition-opacity text-slate-400 hover:text-primary cursor-col-resize p-0.5 rounded hover:bg-slate-800/80 shrink-0"
                          title="Click & drag left/right to resize column (Double-click border to reset)"
                        >
                          <ArrowsLeftRight size={12} weight="bold" />
                        </span>
                      )}
                    </div>

                    {/* Right-border Drag Resizer Handle */}
                    {isResizable && (
                      <div
                        onMouseDown={(e) => handleStartResize(colKey, e)}
                        onDoubleClick={(e) => handleResetColWidth(colKey, e)}
                        className="absolute right-0 top-0 bottom-0 w-3 cursor-col-resize z-20 flex items-center justify-center group/handle hover:bg-primary/30 active:bg-primary/50 transition-colors select-none"
                        title="Drag left/right to resize (Double-click to reset)"
                      >
                        <div
                          className={`w-[1.5px] rounded-full transition-all ${
                            isBeingResized
                              ? "h-full bg-primary w-[2px]"
                              : "h-3.5 bg-slate-600/70 group-hover/handle:h-full group-hover/handle:bg-primary group-hover/handle:w-[2px]"
                          }`}
                        />
                      </div>
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <TableColumnContext.Provider value={{ colWidths, isResizing: !!resizingCol, totalColumns }}>
            <tbody ref={tbodyRef} onClick={handleTbodyClick}>
              {children}
            </tbody>
          </TableColumnContext.Provider>
        </table>
      </div>

      {/* ── Pagination Footer ── */}
      <div className="shrink-0 flex items-center justify-between gap-3 px-4 py-3 border-t border-border bg-card">
        <div className="flex-1">
          <span className="text-xs text-muted-foreground">
            {effectiveSelectedCount > 0
              ? `${effectiveSelectedCount.toLocaleString()} of ${displayTotal.toLocaleString()} ${entityLabel} selected`
              : displayTotal > 0
                ? `Showing ${startIdx.toLocaleString()} - ${endIdx.toLocaleString()} of ${displayTotal.toLocaleString()} ${entityLabel}`
                : `No ${entityLabel}`}
          </span>
        </div>
        {totalPages !== undefined && (
          <div className="flex items-center gap-6">
            <RowsSelect
              value={rowsPerPage}
              onChange={(n) => { onRowsChange(n); onPageChange(1); }}
            />
            <span className="text-sm font-medium text-foreground whitespace-nowrap">
              Page {page} of {totalPages || 1}
            </span>
            <Pagination
              page={page}
              totalPages={totalPages}
              onPageChange={onPageChange}
            />
          </div>
        )}
      </div>

    </Card>
  );
}