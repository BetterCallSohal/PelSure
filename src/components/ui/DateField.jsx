import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CaretLeft, CaretRight, CalendarBlank } from "@phosphor-icons/react";
import { Input } from '@/components/ui/input';
import { formatDateHuman, formatDisplayDate, toStorageIsoDate, getSystemDateFormat } from "@/utils/formatDate.js";

const TRIGGER_CLS =
  "relative flex h-10 w-full items-center rounded-sm border border-border bg-input px-3 pr-10 text-sm text-foreground outline-none transition-colors hover:border-primary/50 focus-within:border-primary/60 focus-within:ring-2 focus-within:ring-primary/20";
const WEEK_DAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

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

export function extractYmd(value) {
  if (!value) return "";
  const iso = toStorageIsoDate(value);
  if (iso) return iso;
  const s = String(value).trim();
  // ISO with timestamp e.g. 1998-11-04T00:00:00.000Z
  const isoTime = s.match(/^(\d{4})-(\d{2})-(\d{2})T/);
  if (isoTime) {
    const y = parseInt(isoTime[1], 10);
    if (y >= 1900 && y <= 2100) return `${isoTime[1]}-${isoTime[2]}-${isoTime[3]}`;
  }

  // 1. Strict Match ISO: YYYY-MM-DD or YYYY/MM/DD or YYYY.MM.DD
  const isoMatch = s.match(/^(\d{4})[\/\-.](0?[1-9]|1[0-2])[\/\-.](0?[1-9]|[12]\d|3[01])$/);
  if (isoMatch) {
    const y = parseInt(isoMatch[1], 10);
    if (y >= 1900 && y <= 2100) {
      return `${y}-${isoMatch[2].padStart(2, "0")}-${isoMatch[3].padStart(2, "0")}`;
    }
  }

  // 2. Strict Match DMY: DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY or DD MM YYYY
  const dmyMatch = s.match(/^(0?[1-9]|[12]\d|3[01])[\/\-. ](0?[1-9]|1[0-2])[\/\-. ](\d{4})$/);
  if (dmyMatch) {
    const y = parseInt(dmyMatch[3], 10);
    if (y >= 1900 && y <= 2100) {
      return `${y}-${dmyMatch[2].padStart(2, "0")}-${dmyMatch[1].padStart(2, "0")}`;
    }
  }

  // 2b. Strict Match MDY (US / North America format e.g. 09/30/2026 where day > 12)
  const mdyMatch = s.match(/^(0?[1-9]|1[0-2])[\/\-. ](1[3-9]|[23]\d)[\/\-. ](\d{4})$/);
  if (mdyMatch) {
    const y = parseInt(mdyMatch[3], 10);
    if (y >= 1900 && y <= 2100) {
      return `${y}-${mdyMatch[1].padStart(2, "0")}-${mdyMatch[2].padStart(2, "0")}`;
    }
  }

  // 2c. Text Month Match DMY: 30 Sept 2026, 30-Sep-2026, 30 September 2026
  const textMatch1 = s.match(/^(\d{1,2})[\s\-\,\.\/]+([a-zA-Z]+)[\s\-\,\.\/]+(\d{4})$/);
  if (textMatch1) {
    const [, d, mStr, yStr] = textMatch1;
    const mNum = MONTH_NAME_MAP[mStr.toLowerCase()];
    const y = parseInt(yStr, 10);
    const day = parseInt(d, 10);
    if (mNum && y >= 1900 && y <= 2100 && day >= 1 && day <= 31) {
      return `${y}-${String(mNum).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }

  // 2d. Text Month Match MDY: Sept 30 2026, September 30, 2026
  const textMatch2 = s.match(/^([a-zA-Z]+)[\s\-\,\.\/]+(\d{1,2})[\s\-\,\.\/]+(\d{4})$/);
  if (textMatch2) {
    const [, mStr, d, yStr] = textMatch2;
    const mNum = MONTH_NAME_MAP[mStr.toLowerCase()];
    const y = parseInt(yStr, 10);
    const day = parseInt(d, 10);
    if (mNum && y >= 1900 && y <= 2100 && day >= 1 && day <= 31) {
      return `${y}-${String(mNum).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }

  // 3. Compact 8-digit without separators:
  if (/^\d{8}$/.test(s)) {
    const first4 = parseInt(s.slice(0, 4), 10);
    const last4 = parseInt(s.slice(4, 8), 10);
    if (first4 >= 1900 && first4 <= 2100) {
      const m = parseInt(s.slice(4, 6), 10);
      const d = parseInt(s.slice(6, 8), 10);
      if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
        return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
      }
    }
    if (last4 >= 1900 && last4 <= 2100) {
      const d = parseInt(s.slice(0, 2), 10);
      const m = parseInt(s.slice(2, 4), 10);
      if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
        return `${s.slice(4, 8)}-${s.slice(2, 4)}-${s.slice(0, 2)}`;
      }
    }
  }

  // 4. Safe Native Date Fallback
  try {
    const d = new Date(s);
    if (!Number.isNaN(d.getTime())) {
      const y = d.getFullYear();
      if (y >= 1900 && y <= 2100) {
        return `${y}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      }
    }
  } catch {}

  return "";
}

export function addOneYear(iso) {
  if (!iso) return "";
  const clean = extractYmd(iso);
  if (!clean || !isValidYmd(clean)) return "";
  const [y, m, d] = clean.split("-").map(Number);
  const targetYear = y + 1;
  const maxDays = new Date(targetYear, m, 0).getDate();
  const targetDay = Math.min(d, maxDays);
  return `${targetYear}-${String(m).padStart(2, "0")}-${String(targetDay).padStart(2, "0")}`;
}

export function isValidYmd(ymd) {
  if (!ymd || typeof ymd !== "string") return false;
  const parts = ymd.split("-");
  if (parts.length !== 3) return false;
  const [year, month, day] = parts.map(Number);
  if (!year || !month || !day) return false;
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

function parseYmd(value) {
  if (!value) return null;
  const clean = extractYmd(value);
  if (!clean || !isValidYmd(clean)) return null;
  const [year, month, day] = clean.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function parseTypedDate(value) {
  const text = String(value || "").trim();
  if (!text) return "";

  const ymd = extractYmd(text);
  if (ymd && isValidYmd(ymd)) {
    return ymd;
  }

  return null;
}

function toYmd(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatDateLabel(value, placeholder) {
  if (!value) return placeholder || getSystemDateFormat();
  const human = formatDateHuman(value);
  return human === "—" ? (placeholder || getSystemDateFormat()) : human;
}

export default function DateField({
  value,
  onChange,
  onBlur,
  disabled = false,
  readOnly = false,
  placeholder = "",
  invalid = false,
  error = false,
  className = "",
  min = "",
  max = "",
}) {
  const isDisabled = disabled || readOnly;
  const activeFormatPlaceholder = placeholder || getSystemDateFormat();
  const ref = useRef(null);
  const inputRef = useRef(null);
  const popupRef = useRef(null);
  const minYmd = useMemo(() => (min ? extractYmd(min) : ""), [min]);
  const maxYmd = useMemo(() => (max ? extractYmd(max) : ""), [max]);
  const todayYmd = useMemo(() => toYmd(new Date()), []);
  const selectedDate = useMemo(() => parseYmd(value), [value]);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState("days");
  const [viewDate, setViewDate] = useState(() => {
    if (selectedDate && (!minYmd || extractYmd(value) >= minYmd)) return selectedDate;
    if (minYmd && todayYmd < minYmd) {
      const parsedMin = parseYmd(minYmd);
      if (parsedMin) return parsedMin;
    }
    if (maxYmd && todayYmd > maxYmd) {
      const parsedMax = parseYmd(maxYmd);
      if (parsedMax) return parsedMax;
    }
    return new Date();
  });

  const calculatePopupPosition = (targetMode = mode) => {
    if (!ref.current) return null;
    const rect = ref.current.getBoundingClientRect();
    if (!rect || (rect.width === 0 && rect.height === 0 && rect.top === 0 && rect.left === 0)) {
      return null;
    }
    const popupWidth = 284;
    const popupHeight = targetMode === "years" ? 304 : targetMode === "months" ? 196 : 338;
    const spaceBelow = window.innerHeight - rect.bottom;
    const openAbove = spaceBelow < popupHeight && rect.top > popupHeight;
    const top = openAbove ? Math.max(8, rect.top - popupHeight - 6) : rect.bottom + 6;
    const maxLeft = Math.max(8, window.innerWidth - popupWidth - 8);
    const left = Math.min(Math.max(8, rect.left), maxLeft);
    return { top, left, width: popupWidth };
  };

  const formatInputDisplay = (val) => {
    if (!val) return "";
    const formatted = formatDisplayDate(val);
    return formatted === "—" ? (extractYmd(val) || String(val)) : formatted;
  };

  const [popupStyle, setPopupStyle] = useState(null);
  const isTypingRef = useRef(false);
  const [textValue, setTextValue] = useState(() => formatInputDisplay(value));

  useEffect(() => {
    if (isTypingRef.current) return;
    setTextValue(formatInputDisplay(value));
    if (selectedDate) setViewDate(selectedDate);
  }, [value, selectedDate]);

  useEffect(() => {
    if (!open) return;
    const parsed = parseYmd(value);
    const valClean = extractYmd(value);
    if (parsed && (!minYmd || valClean >= minYmd) && (!maxYmd || valClean <= maxYmd)) {
      setViewDate(parsed);
      setMode("days");
    } else if (minYmd && todayYmd < minYmd) {
      const parsedMin = parseYmd(minYmd);
      if (parsedMin) {
        setViewDate(parsedMin);
        setMode("days");
      }
    } else if (maxYmd && todayYmd > maxYmd) {
      const parsedMax = parseYmd(maxYmd);
      if (parsedMax) {
        setViewDate(parsedMax);
        setMode("days");
      }
    } else {
      setViewDate(new Date());
      setMode("days");
    }
  }, [open, value, maxYmd, minYmd, todayYmd]);

  useLayoutEffect(() => {
    if (!open) return;
    let rafId = null;
    const handleReposition = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        const pos = calculatePopupPosition(mode);
        if (pos) setPopupStyle(pos);
      });
    };
    const initialPos = calculatePopupPosition(mode);
    if (initialPos) setPopupStyle(initialPos);

    window.addEventListener("resize", handleReposition, { passive: true });
    window.addEventListener("scroll", handleReposition, { passive: true, capture: true });
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("resize", handleReposition);
      window.removeEventListener("scroll", handleReposition, { capture: true });
    };
  }, [open, mode]);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e) => {
      const inTrigger = ref.current && ref.current.contains(e.target);
      const inPopup = popupRef.current && popupRef.current.contains(e.target);
      if (!inTrigger && !inPopup) {
        setOpen(false);
        setPopupStyle(null);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  const monthStart = new Date(viewDate.getFullYear(), viewDate.getMonth(), 1);
  const firstWeekDay = monthStart.getDay();
  const daysInMonth = new Date(
    viewDate.getFullYear(),
    viewDate.getMonth() + 1,
    0
  ).getDate();

  const cells = [];
  for (let i = 0; i < firstWeekDay; i += 1) cells.push(null);
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push(new Date(viewDate.getFullYear(), viewDate.getMonth(), day));
  }

  const yearBase = Math.floor(viewDate.getFullYear() / 16) * 16;

  const selectDate = (date) => {
    const nextValue = toYmd(date);
    if ((maxYmd && nextValue > maxYmd) || (minYmd && nextValue < minYmd)) {
      return;
    }
    isTypingRef.current = false;
    setTextValue(formatInputDisplay(nextValue));
    onChange?.(nextValue);
    onBlur?.({ target: { value: nextValue } });
    setOpen(false);
    setPopupStyle(null);
    setMode("days");
    inputRef.current?.focus();
  };

  const handleInputChange = (e) => {
    isTypingRef.current = true;
    const raw = e.target.value;
    setTextValue(raw);
    if (!raw.trim()) {
      onChange?.("");
      return;
    }
    const parsed = parseTypedDate(raw);
    if (parsed && isValidYmd(parsed)) {
      onChange?.(parsed);
      const d = parseYmd(parsed);
      if (d) setViewDate(d);
    }
  };

  const commitTypedDate = (e) => {
    isTypingRef.current = false;
    if (!textValue || !textValue.trim()) {
      setTextValue("");
      onChange?.("");
      onBlur?.(e);
      return;
    }

    const parsed = parseTypedDate(textValue);
    if (parsed && isValidYmd(parsed)) {
      let finalYmd = parsed;
      if (minYmd && finalYmd < minYmd) {
        finalYmd = minYmd;
      } else if (maxYmd && finalYmd > maxYmd) {
        finalYmd = maxYmd;
      }
      setTextValue(formatInputDisplay(finalYmd));
      onChange?.(finalYmd);
      const d = parseYmd(finalYmd);
      if (d) setViewDate(d);
      onBlur?.(e);
      return;
    }

    // Retain user's typed value so they can see and fix it, and emit to parent so validation messages display accurately
    onChange?.(textValue.trim());
    onBlur?.(e);
  };

  const currentClean = extractYmd(textValue || value);
  const isOutOfRange = Boolean(
    currentClean && (
      (minYmd && currentClean < minYmd) ||
      (maxYmd && currentClean > maxYmd)
    )
  );
  const effectiveInvalid = invalid || Boolean(error) || isOutOfRange;

  return (
    <div ref={ref} className={`relative ${className}`.trim()}>
      <div
        className={`${TRIGGER_CLS} ${
          isDisabled ? "cursor-not-allowed opacity-60" : "cursor-text"
        } ${effectiveInvalid ? "border-destructive focus-visible:border-destructive ring-1 ring-destructive/30" : ""}`}
        onClick={() => {
          if (!isDisabled) inputRef.current?.focus();
        }}
      >
        <Input
          ref={inputRef}
          type="text"
          value={textValue}
          onFocus={() => {
            isTypingRef.current = true;
          }}
          onChange={handleInputChange}
          onBlur={commitTypedDate}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commitTypedDate(e);
            }
          }}
          placeholder={placeholder}
          disabled={isDisabled}
          className="h-full flex-1 border-0 bg-transparent px-0 py-0 text-sm text-foreground shadow-none focus-visible:ring-0"
        />
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (isDisabled) return;
            if (!open) {
              const pos = calculatePopupPosition("days");
              if (pos) setPopupStyle(pos);
              setOpen(true);
            } else {
              setOpen(false);
              setPopupStyle(null);
            }
          }}
          disabled={isDisabled}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50 disabled:pointer-events-none"
          aria-label="Open calendar"
        >
          <CalendarBlank size={18} weight="bold" />
        </button>
      </div>

      {open && !isDisabled && popupStyle && popupStyle.top !== undefined ? createPortal(
        <div
          ref={popupRef}
          onMouseDown={(e) => e.stopPropagation()}
          className="fixed z-[9999] overflow-hidden rounded-xl border border-border bg-card shadow-2xl pointer-events-auto"
          style={{
            ...popupStyle,
            backgroundColor: "hsl(var(--card))",
          }}
        >
          <div className="flex items-center justify-between border-b border-border px-2 py-2">
            {mode === "days" ? (
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setViewDate((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
                }}
                className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <CaretLeft size={14} weight="bold" />
              </button>
            ) : (
              <div className="w-7" />
            )}

            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setMode((prev) => (prev === "months" ? "days" : "months"));
                }}
                className="h-7 rounded-md px-2 text-sm font-semibold text-foreground hover:bg-muted"
              >
                {MONTHS[viewDate.getMonth()].slice(0, 3)}
              </button>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setMode((prev) => (prev === "years" ? "days" : "years"));
                }}
                className="h-7 rounded-md px-2 text-sm font-semibold text-foreground hover:bg-muted"
              >
                {viewDate.getFullYear()}
              </button>
            </div>

            {mode === "days" ? (
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setViewDate((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
                }}
                className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <CaretRight size={14} weight="bold" />
              </button>
            ) : (
              <div className="w-7" />
            )}
          </div>

          {mode === "days" && (
            <div className="p-2">
              <div className="mb-1 grid grid-cols-7">
                {WEEK_DAYS.map((dayLabel) => (
                  <div
                    key={dayLabel}
                    className="flex h-7 items-center justify-center text-[10px] font-semibold uppercase tracking-[0.06em] text-muted-foreground"
                  >
                    {dayLabel}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-px">
                {cells.map((date, idx) => {
                  if (!date) return <div key={`blank-${idx}`} className="h-8" />;
                  const ymd = toYmd(date);
                  const isSelected = extractYmd(value) === ymd;
                  const isToday = ymd === todayYmd;
                  const isOutOfRange = Boolean((maxYmd && ymd > maxYmd) || (minYmd && ymd < minYmd));
                  return (
                    <button
                      key={ymd}
                      type="button"
                      disabled={isOutOfRange}
                      onClick={() => !isOutOfRange && selectDate(date)}
                      className={`h-8 w-full flex items-center justify-center rounded-md text-xs font-medium transition-colors ${
                        isOutOfRange
                          ? "opacity-25 cursor-not-allowed text-muted-foreground pointer-events-none"
                          : isSelected
                          ? "bg-primary text-primary-foreground"
                          : "text-foreground hover:bg-muted"
                      } ${isToday && !isSelected && !isOutOfRange ? "ring-1 ring-primary/40" : ""}`}
                    >
                      {date.getDate()}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {mode === "months" && (
            <div className="grid grid-cols-3 gap-1 p-3">
              {MONTHS.map((monthName, idx) => {
                const isSelected = idx === viewDate.getMonth();
                const mStart = toYmd(new Date(viewDate.getFullYear(), idx, 1));
                const mEnd = toYmd(new Date(viewDate.getFullYear(), idx + 1, 0));
                const isMonthOutOfRange = Boolean((maxYmd && mStart > maxYmd) || (minYmd && mEnd < minYmd));
                return (
                  <button
                    key={monthName}
                    type="button"
                    disabled={isMonthOutOfRange}
                    onMouseDown={(e) => {
                      if (isMonthOutOfRange) return;
                      e.preventDefault();
                      e.stopPropagation();
                      setViewDate((prev) => new Date(prev.getFullYear(), idx, 1));
                      setMode("days");
                    }}
                    className={`h-9 rounded-md text-sm font-medium transition-colors ${
                      isMonthOutOfRange
                        ? "opacity-25 cursor-not-allowed text-muted-foreground pointer-events-none"
                        : isSelected
                        ? "bg-primary text-primary-foreground"
                        : "text-foreground hover:bg-muted"
                    }`}
                  >
                    {monthName.slice(0, 3)}
                  </button>
                );
              })}
            </div>
          )}

          {mode === "years" && (
            <div className="p-2">
              <div className="mb-2 flex items-center justify-between px-1">
                <button
                  type="button"
                  onClick={() => setViewDate((prev) => new Date(prev.getFullYear() - 16, prev.getMonth(), 1))}
                  className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <CaretLeft size={14} weight="bold" />
                </button>
                <span className="text-xs text-muted-foreground">
                  {yearBase} - {yearBase + 15}
                </span>
                <button
                  type="button"
                  onClick={() => setViewDate((prev) => new Date(prev.getFullYear() + 16, prev.getMonth(), 1))}
                  className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <CaretRight size={14} weight="bold" />
                </button>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {Array.from({ length: 16 }, (_, idx) => yearBase + idx).map((year) => {
                  const isSelected = year === viewDate.getFullYear();
                  const yStart = `${year}-01-01`;
                  const yEnd = `${year}-12-31`;
                  const isYearOutOfRange = Boolean((maxYmd && yStart > maxYmd) || (minYmd && yEnd < minYmd));
                  return (
                    <button
                      key={year}
                      type="button"
                      disabled={isYearOutOfRange}
                      onMouseDown={(e) => {
                        if (isYearOutOfRange) return;
                        e.preventDefault();
                        e.stopPropagation();
                        setViewDate((prev) => new Date(year, prev.getMonth(), 1));
                        setMode("days");
                      }}
                      className={`h-9 rounded-md text-sm font-medium transition-colors ${
                        isYearOutOfRange
                          ? "opacity-25 cursor-not-allowed text-muted-foreground pointer-events-none"
                          : isSelected
                          ? "bg-primary text-primary-foreground"
                          : "text-foreground hover:bg-muted"
                      }`}
                    >
                      {year}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between border-t border-border px-3 py-1.5">
            <span className="text-[11px] text-muted-foreground">Click month/year to jump</span>
            {!((maxYmd && todayYmd > maxYmd) || (minYmd && todayYmd < minYmd)) && (
              <button
                type="button"
                onClick={() => {
                  const today = new Date();
                  setViewDate(today);
                  setMode("days");
                  selectDate(today);
                }}
                className="text-xs font-medium text-primary hover:text-primary/80"
              >
                Today
              </button>
            )}
          </div>
        </div>,
        document.body
      ) : null}
    </div>
  );
}
