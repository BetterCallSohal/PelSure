// src/components/ui/NumberStepper.jsx — PelSure Design System
import React, { useCallback } from "react";
import { CaretUp, CaretDown } from "@phosphor-icons/react";

export default function NumberStepper({
  value,
  onChange,
  min = 0,
  max,
  step = 1,
  placeholder,
  className = "",
  disabled = false,
  size = "md", // "sm" | "md" | "lg"
}) {
  const numValue = Number(value !== "" && value !== null && value !== undefined ? value : min);

  const handleIncrement = useCallback((e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (disabled) return;
    const current = Number(value !== "" && value !== null && value !== undefined ? value : min);
    const next = max !== undefined ? Math.min(max, current + step) : current + step;
    onChange(next);
  }, [value, min, max, step, disabled, onChange]);

  const handleDecrement = useCallback((e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (disabled) return;
    const current = Number(value !== "" && value !== null && value !== undefined ? value : min);
    const next = min !== undefined ? Math.max(min, current - step) : current - step;
    onChange(next);
  }, [value, min, step, disabled, onChange]);

  const handleInputChange = (e) => {
    if (disabled) return;
    const raw = e.target.value;
    if (raw === "") {
      onChange("");
      return;
    }
    const parsed = parseInt(raw, 10);
    if (!isNaN(parsed)) {
      let val = parsed;
      if (min !== undefined && val < min) val = min;
      if (max !== undefined && val > max) val = max;
      onChange(val);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "ArrowUp") {
      handleIncrement(e);
    } else if (e.key === "ArrowDown") {
      handleDecrement(e);
    }
  };

  const heightClass = size === "sm" ? "h-7" : size === "lg" ? "h-9.5" : "h-8";
  const btnHeightClass = size === "sm" ? "h-3" : size === "lg" ? "h-4" : "h-3.5";
  const iconSize = size === "sm" ? 9 : size === "lg" ? 12 : 10;

  return (
    <div
      className={`group relative flex items-center w-full ${heightClass} rounded-lg border border-border bg-background hover:border-border/80 focus-within:border-primary focus-within:ring-1 focus-within:ring-primary/20 transition-all overflow-hidden ${
        disabled ? "opacity-50 cursor-not-allowed" : ""
      } ${className}`}
    >
      <input
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        value={value ?? ""}
        onChange={handleInputChange}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        disabled={disabled}
        className="w-full h-full bg-transparent pl-2.5 pr-7 text-xs font-mono font-bold text-foreground text-left outline-none placeholder:text-muted-foreground/50 select-text"
      />

      {/* Stacked Vertical Design System Caret Arrows */}
      <div className="absolute right-0.5 inset-y-0.5 flex flex-col justify-center gap-[1px] w-5 border-l border-border/40 bg-muted/20 pl-0.5">
        <button
          type="button"
          tabIndex={-1}
          onClick={handleIncrement}
          disabled={disabled || (max !== undefined && numValue >= max)}
          className={`w-4 ${btnHeightClass} flex items-center justify-center rounded-[3px] text-muted-foreground hover:text-foreground hover:bg-muted active:bg-primary/20 active:text-primary disabled:opacity-20 disabled:hover:bg-transparent disabled:hover:text-muted-foreground disabled:cursor-not-allowed transition-colors cursor-pointer select-none`}
          title="Increment"
        >
          <CaretUp size={iconSize} weight="bold" />
        </button>
        <button
          type="button"
          tabIndex={-1}
          onClick={handleDecrement}
          disabled={disabled || (min !== undefined && numValue <= min)}
          className={`w-4 ${btnHeightClass} flex items-center justify-center rounded-[3px] text-muted-foreground hover:text-foreground hover:bg-muted active:bg-primary/20 active:text-primary disabled:opacity-20 disabled:hover:bg-transparent disabled:hover:text-muted-foreground disabled:cursor-not-allowed transition-colors cursor-pointer select-none`}
          title="Decrement"
        >
          <CaretDown size={iconSize} weight="bold" />
        </button>
      </div>
    </div>
  );
}
