// src/components/ui/DateField.jsx
import { useState, useEffect, useLayoutEffect, useRef, forwardRef } from "react";
import { createPortal } from "react-dom";
import { formatDateHuman } from "../../utils/formatDate.js";

// ── Reusable base Input (unchanged) ─────────────────────────────────────────
const Input = forwardRef(function Input({
  className = "",
  value,
  autoComplete = "off",
  autoCorrect = "off",
  spellCheck = false,
  ...props
}, ref) {
  const normalizedValue = value ?? "";
  return (
    <input
      ref={ref}
      autoComplete={autoComplete}
      autoCorrect={autoCorrect}
      spellCheck={spellCheck}
      data-lpignore="true"
      className={`flex h-10 w-full rounded-sm border border-border bg-input px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground outline-none transition-colors focus:border-primary/60 focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
      value={normalizedValue}
      {...props}
    />
  );
});

// ── Helpers ──────────────────────────────────────────────────────────────────
const MONTHS = ["January","February","March","April","May","June",
                "July","August","September","October","November","December"];
const DAYS   = ["Su","Mo","Tu","We","Th","Fr","Sa"];

const MONTH_NAME_MAP = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

function parseInput(raw) {
  if (!raw) return "";
  const s = String(raw).trim();
  if (!s) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dmy = s.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})$/);
  if (dmy) {
    const [, d, m, y] = dmy;
    return `${y}-${m.padStart(2,"0")}-${d.padStart(2,"0")}`;
  }
  const textMatch1 = s.match(/^(\d{1,2})[\s\-\,\.\/]+([a-zA-Z]+)[\s\-\,\.\/]+(\d{4})$/);
  if (textMatch1) {
    const [, d, mStr, y] = textMatch1;
    const mNum = MONTH_NAME_MAP[mStr.toLowerCase()];
    if (mNum) return `${y}-${String(mNum).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  }
  const textMatch2 = s.match(/^([a-zA-Z]+)[\s\-\,\.\/]+(\d{1,2})[\s\-\,\.\/]+(\d{4})$/);
  if (textMatch2) {
    const [, mStr, d, y] = textMatch2;
    const mNum = MONTH_NAME_MAP[mStr.toLowerCase()];
    if (mNum) return `${y}-${String(mNum).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  }
  try {
    const d = new Date(s);
    if (!Number.isNaN(d.getTime())) {
      const y = d.getFullYear();
      if (y >= 1900 && y <= 2100) {
        return `${y}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      }
    }
  } catch {}
  return null;
}

function formatDisplay(iso) {
  if (!iso) return "";
  return formatDateHuman(iso);
}

function getDaysInMonth(year, month) {
  return new Date(year, month + 1, 0).getDate();
}

function isoToParts(iso) {
  if (!iso) return null;
  const d = new Date(iso + "T00:00:00");
  if (isNaN(d)) return null;
  return { year: d.getFullYear(), month: d.getMonth(), day: d.getDate() };
}

function getCalendarPosition(anchorEl) {
  if (!anchorEl || typeof window === "undefined") return null;
  const r = anchorEl.getBoundingClientRect();
  if (r.width === 0 && r.height === 0 && r.top === 0 && r.left === 0) return null;
  const popupW = 264;
  const popupH = 304;
  const spaceBelow = window.innerHeight - r.bottom;
  const openAbove = spaceBelow < popupH && r.top > popupH;
  let top = openAbove ? r.top - popupH - 2 : r.bottom + 4;
  let left = r.left;
  if (left + popupW > window.innerWidth - 8) {
    left = Math.max(8, window.innerWidth - popupW - 8);
  }
  if (left < 8) left = 8;
  top = Math.max(8, Math.min(top, window.innerHeight - popupH - 8));
  return { top, left, width: popupW };
}

// ── Custom Calendar Popup ────────────────────────────────────────────────────
function CalendarPopup({ value, onChange, onClose, anchorRef, minDate, maxDate }) {
  const today = new Date();
  const parts = isoToParts(value);
  const [viewYear,  setViewYear]  = useState(parts?.year  ?? today.getFullYear());
  const [viewMonth, setViewMonth] = useState(parts?.month ?? today.getMonth());
  const [mode, setMode] = useState("days"); // "days" | "months" | "years"
  const popupRef = useRef(null);
  const yearBase = Math.floor(viewYear / 16) * 16;
  const [pos, setPos] = useState(() => getCalendarPosition(anchorRef?.current));

  useLayoutEffect(() => {
    const handleReposition = () => {
      const p = getCalendarPosition(anchorRef?.current);
      if (p) setPos(p);
    };
    handleReposition();
    window.addEventListener("scroll", handleReposition, true);
    window.addEventListener("resize", handleReposition);
    return () => {
      window.removeEventListener("scroll", handleReposition, true);
      window.removeEventListener("resize", handleReposition);
    };
  }, [anchorRef]);

  // Close on outside click
  useEffect(() => {
    const handler = (e) => {
      if (popupRef.current && !popupRef.current.contains(e.target) &&
          anchorRef.current && !anchorRef.current.contains(e.target)) {
        onClose();
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [onClose, anchorRef]);

  const selectDay = (day) => {
    const iso = `${viewYear}-${String(viewMonth+1).padStart(2,"0")}-${String(day).padStart(2,"0")}`;
    onChange(iso);
    onClose();
  };

  const prevMonth = () => {
    if (viewMonth === 0) { setViewMonth(11); setViewYear(y => y-1); }
    else setViewMonth(m => m-1);
  };
  const nextMonth = () => {
    if (viewMonth === 11) { setViewMonth(0); setViewYear(y => y+1); }
    else setViewMonth(m => m+1);
  };

  // Build calendar grid
  const firstDow    = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = getDaysInMonth(viewYear, viewMonth);
  const cells = [];
  for (let i = 0; i < firstDow; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);

  const selParts   = isoToParts(value);
  const isSelected = (d) => selParts && d &&
    selParts.year === viewYear && selParts.month === viewMonth && selParts.day === d;
  const isToday    = (d) => d &&
    today.getFullYear() === viewYear && today.getMonth() === viewMonth && today.getDate() === d;

  const btnBase = "border-none bg-transparent cursor-pointer transition-colors";

  if (!pos) return null;

  return createPortal(
    <div
      ref={popupRef}
      style={{ position:"fixed", top:pos.top, left:pos.left, zIndex:9999, width:pos.width }}
      className="rounded border border-border bg-card shadow-2xl overflow-hidden pointer-events-auto"
      onMouseDown={e => e.stopPropagation()}
    >
      {/* ── Header ── */}
      <div className="flex items-center justify-between px-2 py-2 border-b border-border">
        {mode === "days" ? (
          <button type="button" onClick={prevMonth}
            className={`h-7 w-7 flex items-center justify-center rounded-sm hover:bg-muted text-muted-foreground hover:text-foreground ${btnBase}`}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M15 18l-6-6 6-6"/></svg>
          </button>
        ) : <div className="w-7" />}

        <div className="flex items-center gap-0.5">
          <button type="button"
            onClick={() => setMode(m => m === "months" ? "days" : "months")}
            className={`h-7 px-2 rounded-sm text-sm font-semibold text-foreground hover:bg-muted ${btnBase}`}>
            {MONTHS[viewMonth]}
          </button>
          <button type="button"
            onClick={() => setMode(m => m === "years" ? "days" : "years")}
            className={`h-7 px-2 rounded-sm text-sm font-semibold text-foreground hover:bg-muted ${btnBase}`}>
            {viewYear}
          </button>
        </div>

        {mode === "days" ? (
          <button type="button" onClick={nextMonth}
            className={`h-7 w-7 flex items-center justify-center rounded-sm hover:bg-muted text-muted-foreground hover:text-foreground ${btnBase}`}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M9 18l6-6-6-6"/></svg>
          </button>
        ) : <div className="w-7" />}
      </div>

      {/* ── Days view ── */}
      {mode === "days" && (
        <div className="p-2">
          <div className="grid grid-cols-7 mb-1">
            {DAYS.map(d => (
              <div key={d} className="h-7 flex items-center justify-center"
                style={{ fontSize:10, fontWeight:600, letterSpacing:"0.06em", color:"var(--muted-foreground)" }}>
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-px">
            {cells.map((day, i) => {
              const sel = isSelected(day);
              const tod = isToday(day);
              const dayIso = day ? `${viewYear}-${String(viewMonth+1).padStart(2,"0")}-${String(day).padStart(2,"0")}` : null;
              const isOutOfRange = !day || Boolean((minDate && dayIso < minDate) || (maxDate && dayIso > maxDate));
              return (
                <button key={i} type="button"
                  disabled={isOutOfRange}
                  onClick={() => day && !isOutOfRange && selectDay(day)}
                  className={`h-8 w-full flex items-center justify-center rounded-sm text-sm ${btnBase} ${!day ? "invisible" : ""} ${
                    isOutOfRange
                      ? "opacity-25 cursor-not-allowed text-muted-foreground pointer-events-none"
                      : !sel && !tod
                      ? "text-foreground hover:bg-muted"
                      : ""
                  }`}
                  style={
                    sel
                      ? { background:"hsl(var(--primary))", color:"var(--primary-foreground)", fontWeight:700 }
                      : tod && !isOutOfRange
                      ? { color:"hsl(var(--primary))", fontWeight:600, outline:"1px solid hsl(var(--primary)/0.4)", outlineOffset:"-1px" }
                      : {}
                  }>
                  {day}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Months view ── */}
      {mode === "months" && (
        <div className="grid grid-cols-3 gap-1 p-3">
          {MONTHS.map((m, i) => {
            const sel = i === viewMonth;
            return (
              <button key={m} type="button"
                onClick={() => { setViewMonth(i); setMode("days"); }}
                className={`h-9 rounded-sm text-sm font-medium ${btnBase} ${!sel ? "text-foreground hover:bg-muted" : ""}`}
                style={sel ? { background:"hsl(var(--primary))", color:"var(--primary-foreground)", fontWeight:700 } : {}}>
                {m.slice(0,3)}
              </button>
            );
          })}
        </div>
      )}

      {/* ── Years view ── */}
      {mode === "years" && (
        <div className="p-2">
          <div className="flex items-center justify-between mb-2 px-1">
            <button type="button" onClick={() => setViewYear(y => y - 16)}
              className={`h-7 w-7 flex items-center justify-center rounded-sm hover:bg-muted text-muted-foreground ${btnBase}`}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M15 18l-6-6 6-6"/></svg>
            </button>
            <span className="text-xs text-muted-foreground">{yearBase} – {yearBase+15}</span>
            <button type="button" onClick={() => setViewYear(y => y + 16)}
              className={`h-7 w-7 flex items-center justify-center rounded-sm hover:bg-muted text-muted-foreground ${btnBase}`}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M9 18l6-6-6-6"/></svg>
            </button>
          </div>
          <div className="grid grid-cols-4 gap-1">
            {Array.from({ length: 16 }, (_, i) => yearBase + i).map(y => {
              const sel = y === viewYear;
              return (
                <button key={y} type="button"
                  onClick={() => { setViewYear(y); setMode("days"); }}
                  className={`h-9 rounded-sm text-sm font-medium ${btnBase} ${!sel ? "text-foreground hover:bg-muted" : ""}`}
                  style={sel ? { background:"hsl(var(--primary))", color:"var(--primary-foreground)", fontWeight:700 } : {}}>
                  {y}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Footer ── */}
      <div className="border-t border-border px-3 py-1.5 flex justify-between items-center">
        <span style={{ fontSize:11, color:"var(--muted-foreground)" }}>
          Click month/year to jump
        </span>
        <button type="button"
          onClick={() => {
            const t = new Date();
            setViewYear(t.getFullYear());
            setViewMonth(t.getMonth());
            setMode("days");
          }}
          className={`text-xs font-medium ${btnBase}`}
          style={{ color:"hsl(var(--primary))" }}>
          Today
        </button>
      </div>
    </div>,
    document.body
  );
}

// ── DateField (default export) ───────────────────────────────────────────────
export default function DateField({ value = "", onChange, placeholder, min, max }) {
  const wrapRef   = useRef(null);
  const [open,    setOpen]    = useState(false);
  const [text,    setText]    = useState(value ? formatDisplay(value) : "");
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!editing) setText(value ? formatDisplay(value) : "");
  }, [value, editing]);

  const commit = (raw) => {
    setEditing(false);
    const parsed = parseInput(raw);
    if (parsed === null) { setText(value ? formatDisplay(value) : ""); return; }
    if (parsed !== value) onChange?.(parsed);
    setText(parsed ? formatDisplay(parsed) : "");
  };

  return (
    <div ref={wrapRef} className="relative flex items-center" style={{ minWidth: 0 }}>
      <Input
        type="text"
        value={editing ? text : value ? formatDisplay(value) : text}
        placeholder={placeholder || "DD/MM/YYYY"}
        className="pr-8"
        autoComplete="off"
        onFocus={() => { setEditing(true); setText(value || ""); }}
        onChange={(e) => setText(e.target.value)}
        onBlur={(e)  => commit(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter")  { e.preventDefault(); commit(e.target.value); }
          if (e.key === "Escape") { setEditing(false); setText(value ? formatDisplay(value) : ""); setOpen(false); }
        }}
      />

      <button
        type="button" tabIndex={-1} title="Pick date"
        onClick={() => setOpen(o => !o)}
        className="absolute right-2 flex items-center justify-center text-white/95 hover:text-white transition-colors cursor-pointer border-none bg-transparent p-0"
        style={{ height:20, width:20 }}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none"
          stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
          <line x1="16" y1="2" x2="16" y2="6"/>
          <line x1="8" y1="2" x2="8" y2="6"/>
          <line x1="3" y1="10" x2="21" y2="10"/>
        </svg>
      </button>

      {open && (
        <CalendarPopup
          value={value}
          minDate={min}
          maxDate={max}
          anchorRef={wrapRef}
          onChange={(iso) => { onChange?.(iso); setText(formatDisplay(iso)); setEditing(false); }}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}

export { Input };