import { useState, useRef, useEffect, useMemo } from "react";
import { CaretDown, Check, MagnifyingGlass } from "@phosphor-icons/react";

interface ImportSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: { label: string; value: string }[];
  placeholder?: string;
  disabled?: boolean;
}

export default function ImportSelect({ value, onChange, options, placeholder = "Select...", disabled = false }: ImportSelectProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      setSearch("");
      return;
    }
    // Auto-focus search input when opened
    setTimeout(() => {
      searchInputRef.current?.focus();
    }, 50);

    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const keyHandler = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    document.addEventListener("keydown", keyHandler);
    return () => {
      document.removeEventListener("mousedown", handler);
      document.removeEventListener("keydown", keyHandler);
    };
  }, [open]);

  // Safely normalize options and filter out any malformed items
  const safeOptions = useMemo(() => {
    if (!Array.isArray(options)) return [];
    return options
      .filter((o): o is { label: string; value: string } => o !== null && o !== undefined && typeof o === "object")
      .map((o) => ({
        label: String(o.label ?? o.value ?? ""),
        value: String(o.value ?? "")
      }));
  }, [options]);

  const filteredOptions = useMemo(() => {
    if (!search.trim()) return safeOptions;
    const q = search.toLowerCase().trim();
    return safeOptions.filter(
      (o) => o.label.toLowerCase().includes(q) || o.value.toLowerCase().includes(q)
    );
  }, [safeOptions, search]);

  const selectedOption = safeOptions.find((o) => o.value === String(value ?? ""));
  const selectedLabel = selectedOption?.label || (value != null && value !== "" ? String(value) : placeholder);
  const isIgnored = !value || value === "";

  return (
    <div ref={ref} className="relative w-full text-xs">
      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setOpen((p) => !p)}
        className={`w-full flex items-center justify-between gap-2 px-3 py-1.5 bg-card/80 border rounded-lg text-foreground transition-all outline-none focus-visible:ring-1 focus-visible:ring-primary ${
          disabled
            ? "opacity-50 cursor-not-allowed border-border"
            : isIgnored
            ? "border-border/70 text-muted-foreground hover:border-border hover:bg-card hover:text-foreground cursor-pointer"
            : "border-primary/40 bg-primary/10 text-foreground font-medium hover:border-primary cursor-pointer shadow-xs"
        }`}
      >
        <span className="truncate text-left">{selectedLabel}</span>
        <CaretDown
          size={12}
          className="text-muted-foreground shrink-0 transition-transform duration-200"
          style={{ transform: open ? "rotate(180deg)" : "rotate(0deg)" }}
        />
      </button>

      {open && (
        <div className="absolute left-0 right-0 z-[100] mt-1 bg-card border border-border/80 rounded-xl shadow-2xl overflow-hidden p-1 min-w-[220px] max-w-[340px]">
          {safeOptions.length > 6 && (
            <div className="px-1.5 pt-1 pb-1.5 border-b border-border/50 mb-1">
              <div className="flex items-center gap-1.5 px-2 py-1 bg-muted/40 rounded-md border border-border/60">
                <MagnifyingGlass size={12} className="text-muted-foreground shrink-0" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search column..."
                  className="w-full bg-transparent text-xs text-foreground placeholder:text-muted-foreground outline-none border-none py-0.5"
                />
              </div>
            </div>
          )}

          <div className="max-h-56 overflow-y-auto space-y-0.5">
            {filteredOptions.length === 0 ? (
              <div className="px-3 py-2 text-center text-xs text-muted-foreground italic">No matching columns</div>
            ) : (
              filteredOptions.map((opt, idx) => {
                const isActive = opt.value === String(value ?? "");
                const isIgnoreOpt = !opt.value || opt.value === "";
                return (
                  <button
                    key={`${opt.value}-${idx}`}
                    type="button"
                    onClick={() => {
                      onChange?.(opt.value);
                      setOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs cursor-pointer transition-colors text-left rounded-lg ${
                      isActive
                        ? "bg-primary text-primary-foreground font-semibold shadow-xs"
                        : isIgnoreOpt
                        ? "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                        : "text-foreground hover:bg-muted/80"
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                    {isActive && <Check size={12} weight="bold" className="shrink-0" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
