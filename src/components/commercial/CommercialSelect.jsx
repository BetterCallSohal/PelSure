import React, { useState, useRef, useEffect, useLayoutEffect } from "react";
import { createPortal } from "react-dom";
import { CaretDown, Check, LockSimple } from "@phosphor-icons/react";

/**
 * CommercialSelect - PelSure Design System Dropdown
 * 
 * Complies with strict Enterprise Design System rules:
 * - Floating popover portal with solid opaque background (hsl(var(--card)) / bg-card)
 * - High elevation (z-[99999]), drop-shadow, and subtle borders
 * - Outside click detection, keyboard escape navigation, and responsive viewport repositioning
 * - Phosphor icons (CaretDown, Check, LockSimple) with zero raw browser controls or emojis
 * - Supports both compact table inline modes and standard form field layouts
 */
export default function CommercialSelect({
  label,
  name,
  required = false,
  value,
  onChange,
  onBlur,
  options = [],
  placeholder = "Select...",
  className = "",
  size = "md", // "sm" for tables, "md" for standard cards
  disabled = false,
  readOnly = false,
  error,
  hint,
}) {
  const [open, setOpen] = useState(false);
  const [maxListHeight, setMaxListHeight] = useState(240);
  const [pos, setPos] = useState({ top: undefined, bottom: undefined, left: 0, width: 0 });
  const btnRef = useRef(null);
  const listRef = useRef(null);

  const isDisabled = disabled || readOnly;

  const updatePosition = () => {
    if (!btnRef.current) return;
    const r = btnRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - r.bottom;
    const spaceAbove = r.top;
    const preferredHeight = 220;
    const openAbove = spaceBelow < preferredHeight && spaceAbove > spaceBelow;
    const computedMaxHeight = Math.max(120, Math.floor((openAbove ? spaceAbove : spaceBelow) - 16));
    setMaxListHeight(computedMaxHeight);

    const minWidth = size === "sm" ? Math.max(r.width, 140) : Math.max(r.width, 180);
    let left = r.left;
    if (left + minWidth > window.innerWidth - 8) {
      left = Math.max(8, window.innerWidth - minWidth - 8);
    }
    left = Math.max(8, left);

    setPos({
      top: openAbove ? undefined : r.bottom + 4,
      bottom: openAbove ? window.innerHeight - r.top + 4 : undefined,
      left,
      width: Math.max(r.width, minWidth),
    });
  };

  useEffect(() => {
    if (!open) return;
    updatePosition();

    const handleClickOutside = (e) => {
      const inBtn = btnRef.current && btnRef.current.contains(e.target);
      const inList = listRef.current && listRef.current.contains(e.target);
      if (!inBtn && !inList) {
        setOpen(false);
        onBlur?.();
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        setOpen(false);
        onBlur?.();
      }
    };

    const handleScrollOrResize = () => updatePosition();

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("scroll", handleScrollOrResize, true);
    window.addEventListener("resize", handleScrollOrResize);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", handleScrollOrResize, true);
      window.removeEventListener("resize", handleScrollOrResize);
    };
  }, [open, onBlur]);

  const toggleOpen = () => {
    if (isDisabled) return;
    if (!open) updatePosition();
    setOpen((prev) => !prev);
  };

  const handleSelect = (val) => {
    onChange?.(val);
    setOpen(false);
    onBlur?.();
  };

  // Resolve current option label
  const normalizedOptions = options.map((opt) => {
    if (typeof opt === "string" || typeof opt === "number") {
      return { value: String(opt), label: String(opt) };
    }
    return { value: String(opt.value ?? opt.code ?? opt.id), label: String(opt.label ?? opt.name ?? opt.title ?? opt.value) };
  });

  const selectedOption = normalizedOptions.find((o) => String(o.value) === String(value));
  const displayLabel = selectedOption ? selectedOption.label : (value ? String(value) : null);

  const isSmall = size === "sm";
  const hasAsteriskInLabel = typeof label === "string" && label.trim().endsWith("*");
  const cleanLabel = hasAsteriskInLabel ? label.trim().replace(/\s*\*$/, "") : label;
  const isRequired = required || hasAsteriskInLabel;

  return (
    <div className={`relative ${isSmall ? "inline-block w-full min-w-0" : "space-y-1 w-full"}`}>
      {label && (
        <label className="text-xs font-semibold text-muted-foreground flex items-center justify-between gap-2">
          <span>
            {cleanLabel}
            {isRequired && <span className="ml-0.5 text-destructive font-bold">*</span>}
          </span>
        </label>
      )}

      <button
        ref={btnRef}
        type="button"
        name={name}
        onClick={toggleOpen}
        disabled={isDisabled}
        className={`w-full flex items-center justify-between gap-1.5 rounded-md border border-border bg-input transition-colors outline-none text-left ${
          isSmall ? "px-2 py-1 text-xs h-7" : "px-3 py-2 text-xs md:text-sm h-10"
        } ${
          isDisabled
            ? "cursor-not-allowed opacity-70 bg-muted/20"
            : "cursor-pointer hover:border-primary/50 focus:border-primary/70 focus:ring-1 focus:ring-primary/20"
        } ${
          open ? "border-primary/70 ring-1 ring-primary/20" : ""
        } ${
          error ? "border-destructive/80" : ""
        } ${className}`}
      >
        <span className={`truncate flex-1 ${displayLabel ? "text-foreground font-medium" : "text-muted-foreground font-normal"}`}>
          {displayLabel || placeholder}
        </span>
        {isDisabled ? (
          <LockSimple size={isSmall ? 10 : 12} className="shrink-0 text-muted-foreground" />
        ) : (
          <CaretDown
            size={isSmall ? 10 : 12}
            className={`shrink-0 text-muted-foreground transition-transform duration-200 ${open ? "rotate-180" : "rotate-0"}`}
          />
        )}
      </button>

      {error && (
        <span className="text-[11px] text-destructive flex items-center gap-1 font-medium mt-0.5">
          ✕ {error}
        </span>
      )}
      {!error && hint && (
        <span className="text-[11px] text-muted-foreground mt-0.5 block">{hint}</span>
      )}

      {open &&
        createPortal(
          <div
            ref={listRef}
            style={{
              position: "fixed",
              top: pos.top,
              bottom: pos.bottom,
              left: pos.left,
              width: pos.width,
              zIndex: 99999,
              backgroundColor: "hsl(var(--card))",
            }}
            className="rounded border border-border bg-card shadow-2xl animate-in fade-in-50 zoom-in-95 duration-100 overflow-hidden"
          >
            <div
              className="overflow-y-auto py-1 divide-y divide-border/20"
              style={{ maxHeight: maxListHeight }}
            >
              {normalizedOptions.map((opt) => {
                const isSelected = String(opt.value) === String(value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleSelect(opt.value);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-1.5 text-left text-xs md:text-sm cursor-pointer border-none transition-colors ${
                      isSelected
                        ? "font-semibold"
                        : "bg-transparent text-foreground hover:bg-muted/60"
                    }`}
                    style={
                      isSelected
                        ? {
                            background: "color-mix(in srgb, hsl(var(--primary)) 12%, transparent)",
                            color: "hsl(var(--primary))",
                          }
                        : {}
                    }
                  >
                    <span className="truncate flex-1 mr-2">{opt.label}</span>
                    {isSelected && (
                      <Check
                        size={12}
                        weight="bold"
                        style={{ color: "hsl(var(--primary))" }}
                        className="shrink-0"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
