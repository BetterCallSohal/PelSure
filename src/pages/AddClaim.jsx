// src/pages/AddClaim.jsx — PelSure Dynamic Multi-Line Enterprise Claims & FNOL Engine
import { useEffect, useRef, useState, useMemo } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CaretDown,
  Check,
  Warning,
  ShieldCheck,
  Buildings,
  Car,
  FirstAid,
  FileText,
  User,
  Phone,
  CurrencyDollar,
  Wrench,
  CheckSquare,
  Square,
  Sparkle,
  Clock,
  UploadSimple,
  Trash,
  FilePdf,
  FileImage,
  Paperclip,
  Scales,
  House,
  Briefcase,
  Airplane,
  Heart,
  X,
  Eye,
  Tag,
  MagnifyingGlass,
  CircleNotch,
  UsersFour,
  Anchor,
  Hammer,
  ShieldWarning,
  Certificate,
  TrendUp,
} from "@phosphor-icons/react";
import useAppStore from "../store/useAppStore";
import { useCurrency } from "../hooks/useCurrency";
import { useSettings } from "../SettingsContext";
import DateField, { extractYmd } from "../components/ui/DateField";
import { searchNppesProviderRegistry } from "../lib/registryConnectors/index.js";
import { formatDisplayDate } from "../utils/formatDate.js";

function getDisplayName(c) {
  if (!c) return "Unknown";
  return (
    c.displayName ||
    c.fullName ||
    c.businessName ||
    `${c.firstName || ""} ${c.lastName || ""}`.trim() ||
    "Unknown"
  );
}

function isValidEmail(email) {
  if (!email || !String(email).trim()) return true;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim());
}

function isValidPhone(phone) {
  if (!phone || !String(phone).trim()) return true;
  const clean = String(phone).replace(/[^\d+]/g, "");
  return clean.length >= 7 && clean.length <= 16;
}

const UNIFORM_FIELD_CLS =
  "flex h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground outline-none transition-colors focus:border-primary focus:ring-1 focus:ring-primary/20 hover:border-primary/50";
const TEXTAREA_CLS =
  "w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground outline-none transition-colors focus:border-primary focus:ring-1 focus:ring-primary/20 hover:border-primary/50 resize-none";
const LABEL_CLS =
  "mb-1.5 block text-xs font-medium text-muted-foreground";
const SELECT_TRIGGER_CLS =
  "flex h-10 w-full items-center justify-between gap-2 rounded-lg border border-border bg-background px-3 text-sm text-foreground outline-none transition-colors hover:border-primary/50 focus-visible:border-primary focus-visible:ring-1 focus-visible:ring-primary/20";

const EVIDENCE_TAGS = [
  "Damage Photo",
  "Loss Scene Overview",
  "Machinery / Plant Breakdown",
  "Point of Ingress / Break-in",
  "Police / Fire Dept / Incident Report",
  "Repair Estimate / Quotation",
  "Purchase Invoice / Proof of Value",
  "Third-Party Damage",
  "Medical Report / Inpatient Slip",
  "Other Evidence",
];

// ─── Sleek Dark/Light Mode TimePicker ──────────────────────────────────────────
function TimePicker({ value, onChange, placeholder = "Select time..." }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    const keyHandler = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    document.addEventListener("keydown", keyHandler);
    return () => {
      document.removeEventListener("mousedown", handler);
      document.removeEventListener("keydown", keyHandler);
    };
  }, [open]);

  const parsed = useMemo(() => {
    if (!value) return { hour: "02", minute: "30", period: "PM" };
    const clean = String(value).trim();
    if (clean.includes(":")) {
      const [hStr, mRest] = clean.split(":");
      let h = parseInt(hStr, 10);
      let m = (mRest || "00").replace(/[^\d]/g, "").slice(0, 2) || "00";
      let p = clean.toUpperCase().includes("PM")
        ? "PM"
        : clean.toUpperCase().includes("AM")
        ? "AM"
        : h >= 12
        ? "PM"
        : "AM";
      if (h > 12) h = h - 12;
      if (h === 0) h = 12;
      return { hour: String(h).padStart(2, "0"), minute: m.padStart(2, "0"), period: p };
    }
    return { hour: "02", minute: "30", period: "PM" };
  }, [value]);

  const selectTime = (h, m, p) => {
    const formatted = `${h}:${m} ${p}`;
    onChange(formatted);
  };

  return (
    <div ref={ref} className="relative w-full">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex h-10 w-full items-center justify-between gap-2 rounded-lg border border-border bg-background px-3 text-sm text-foreground outline-none transition-colors hover:border-primary/50 focus-visible:border-primary focus-visible:ring-1 focus-visible:ring-primary/20 cursor-pointer"
      >
        <div className="flex items-center gap-2">
          <Clock size={15} className="text-muted-foreground shrink-0" />
          <span className={value ? "font-medium text-foreground" : "text-muted-foreground"}>
            {value || placeholder}
          </span>
        </div>
        <CaretDown
          size={14}
          className={`text-muted-foreground shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <div className="absolute z-[100] mt-1.5 w-60 rounded-xl border border-border bg-card p-3 shadow-2xl">
          <div className="grid grid-cols-3 gap-2 text-center text-[11px] font-bold uppercase tracking-wider text-muted-foreground border-b border-border pb-2 mb-2">
            <span>Hour</span>
            <span>Min</span>
            <span>AM/PM</span>
          </div>
          <div className="grid grid-cols-3 gap-2 h-44 overflow-hidden">
            {/* Hours */}
            <div className="overflow-y-auto pr-1 flex flex-col gap-1">
              {["01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12"].map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => selectTime(h, parsed.minute, parsed.period)}
                  className={`py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                    parsed.hour === h
                      ? "bg-primary text-primary-foreground font-bold"
                      : "hover:bg-muted text-foreground"
                  }`}
                >
                  {h}
                </button>
              ))}
            </div>

            {/* Minutes */}
            <div className="overflow-y-auto pr-1 flex flex-col gap-1">
              {["00", "05", "10", "15", "20", "25", "30", "35", "40", "45", "50", "55"].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => selectTime(parsed.hour, m, parsed.period)}
                  className={`py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                    parsed.minute === m
                      ? "bg-primary text-primary-foreground font-bold"
                      : "hover:bg-muted text-foreground"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>

            {/* Period AM/PM */}
            <div className="flex flex-col gap-1.5">
              {["AM", "PM"].map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => selectTime(parsed.hour, parsed.minute, p)}
                  className={`py-2 rounded-md text-xs font-bold cursor-pointer transition-colors ${
                    parsed.period === p
                      ? "bg-primary text-primary-foreground"
                      : "hover:bg-muted text-foreground"
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SelectField({ value, onChange, options, placeholder = "Select...", disabled = false, searchable = false }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const ref = useRef(null);
  const searchInputRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setSearch("");
    const onDocClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    const keyHandler = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", keyHandler);
    if (searchable || options.length > 8) {
      setTimeout(() => searchInputRef.current?.focus(), 50);
    }
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", keyHandler);
    };
  }, [open, searchable, options.length]);

  const normalized = useMemo(() => {
    return options.map((opt) =>
      typeof opt === "string" ? { value: opt, label: opt } : opt
    );
  }, [options]);

  const selected = normalized.find((opt) => String(opt.value) === String(value));

  const filtered = useMemo(() => {
    if (!search.trim()) return normalized;
    const q = search.toLowerCase();
    return normalized.filter((opt) => String(opt.label).toLowerCase().includes(q));
  }, [normalized, search]);

  const showSearch = searchable || normalized.length > 8;

  return (
    <div ref={ref} className="relative w-full">
      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        className={`${SELECT_TRIGGER_CLS} ${disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"}`}
      >
        <span className={`truncate ${selected ? "text-foreground font-medium" : "text-muted-foreground"}`}>
          {selected?.label || placeholder}
        </span>
        <CaretDown size={14} className={`shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && !disabled ? (
        <div className="absolute z-[100] mt-1.5 max-h-64 w-full overflow-hidden rounded-xl border border-border bg-card p-1.5 shadow-2xl flex flex-col gap-1">
          {showSearch && (
            <div className="relative flex items-center bg-background border border-border rounded-lg px-2 h-8 shrink-0 mb-1">
              <MagnifyingGlass size={13} className="text-muted-foreground shrink-0 mr-1.5" />
              <input
                ref={searchInputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search options..."
                className="w-full bg-transparent text-xs text-foreground placeholder:text-muted-foreground outline-none border-none"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="text-muted-foreground hover:text-foreground p-0.5 rounded cursor-pointer border-none bg-transparent"
                >
                  <X size={12} />
                </button>
              )}
            </div>
          )}

          <div className="overflow-y-auto max-h-52 space-y-0.5 custom-scrollbar">
            {filtered.length === 0 ? (
              <div className="py-4 text-center text-xs text-muted-foreground">No matches found</div>
            ) : (
              filtered.map((opt) => {
                const isActive = String(opt.value) === String(value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      onChange(opt.value);
                      setOpen(false);
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer border-none ${
                      isActive
                        ? "bg-primary/10 text-primary font-semibold"
                        : "text-foreground hover:bg-muted bg-transparent"
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                    {isActive ? <Check size={12} weight="bold" /> : null}
                  </button>
                );
              })
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

// ─── Fast Searchable Client Picker (500+ Clients with instant filter) ─────────
function SearchableClientPicker({ value, onChange, clients = [], placeholder = "— Search & select client account —", disabled = false }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState("All"); // All, Commercial, Personal
  const [highlightIdx, setHighlightIdx] = useState(0);
  const triggerRef = useRef(null);
  const popoverRef = useRef(null);
  const searchInputRef = useRef(null);

  const selectedClient = useMemo(() => {
    return clients.find((c) => String(c.id) === String(value));
  }, [clients, value]);

  // Filter clients by search query & quick type filter
  const filteredClients = useMemo(() => {
    let list = clients;
    if (filterType !== "All") {
      list = list.filter((c) => {
        const type = (c.clientType || c.type || "").toLowerCase();
        if (filterType === "Commercial") return type.includes("commercial") || type.includes("corporate") || type.includes("business");
        if (filterType === "Personal") return type.includes("personal") || type.includes("individual") || type.includes("retail");
        return true;
      });
    }

    if (!search.trim()) return list;

    const q = search.toLowerCase().trim();
    return list.filter((c) => {
      const name = (getDisplayName(c) || "").toLowerCase();
      const taxId = (c.registrationNumber || c.taxId || c.gstin || c.uen || c.tinNumber || "").toLowerCase();
      const phone = (c.phone || c.mobile || "").toLowerCase();
      const email = (c.email || "").toLowerCase();
      const city = (c.city || c.state || "").toLowerCase();
      return name.includes(q) || taxId.includes(q) || phone.includes(q) || email.includes(q) || city.includes(q);
    });
  }, [clients, search, filterType]);

  // Render cap of 50 prevents DOM freeze with 10,000+ clients
  const visibleClients = useMemo(() => filteredClients.slice(0, 50), [filteredClients]);

  // Auto-focus search input on open
  useEffect(() => {
    if (open) {
      setSearch("");
      setHighlightIdx(0);
      setTimeout(() => searchInputRef.current?.focus(), 50);
    }
  }, [open]);

  // Click outside and escape handler
  useEffect(() => {
    if (!open) return;
    const handleClick = (e) => {
      if (
        triggerRef.current && !triggerRef.current.contains(e.target) &&
        popoverRef.current && !popoverRef.current.contains(e.target)
      ) {
        setOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  // Keyboard navigation
  const handleKeyDown = (e) => {
    if (!open) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightIdx((prev) => Math.min(prev + 1, visibleClients.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightIdx((prev) => Math.max(prev - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (visibleClients[highlightIdx]) {
        onChange(visibleClients[highlightIdx].id);
        setOpen(false);
      }
    }
  };

  const handleSelect = (clientId) => {
    onChange(clientId);
    setOpen(false);
  };

  const handleClear = (e) => {
    e.stopPropagation();
    onChange("");
  };

  const commCount = useMemo(() => clients.filter((c) => (c.clientType || "").toLowerCase().includes("commercial")).length, [clients]);
  const persCount = useMemo(() => clients.length - commCount, [clients, commCount]);

  return (
    <div className="relative w-full">
      {/* Trigger Button */}
      <div
        ref={triggerRef}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        className={`flex h-10 w-full items-center justify-between gap-2 rounded-lg border border-border bg-background px-3 text-sm transition-colors ${
          disabled
            ? "cursor-not-allowed opacity-60"
            : "cursor-pointer hover:border-primary/60 focus-within:border-primary focus-within:ring-1 focus-within:ring-primary/20"
        } ${open ? "border-primary ring-1 ring-primary/20" : ""}`}
      >
        {selectedClient ? (
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <div className="w-6 h-6 rounded-full bg-primary/15 flex items-center justify-center font-bold text-xs text-primary shrink-0">
              {(getDisplayName(selectedClient) || "?").charAt(0).toUpperCase()}
            </div>
            <span className="font-semibold text-foreground truncate">
              {getDisplayName(selectedClient)}
            </span>
            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-muted text-muted-foreground border border-border/60 shrink-0 hidden sm:inline">
              {selectedClient.clientType || "Client"}
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-muted-foreground truncate flex-1">
            <User size={15} className="shrink-0 text-muted-foreground/70" />
            <span className="truncate">{placeholder}</span>
          </div>
        )}

        <div className="flex items-center gap-1 shrink-0">
          {selectedClient && !disabled && (
            <button
              type="button"
              onClick={handleClear}
              className="p-1 hover:bg-muted rounded text-muted-foreground hover:text-foreground transition-colors cursor-pointer border-none bg-transparent"
              title="Clear client selection"
            >
              <X size={13} />
            </button>
          )}
          <CaretDown size={14} className={`text-muted-foreground transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
        </div>
      </div>

      {/* Floating Searchable Popover Menu */}
      {open && !disabled && (
        <div
          ref={popoverRef}
          onKeyDown={handleKeyDown}
          className="absolute z-[150] mt-1.5 w-full min-w-[320px] rounded-xl border border-border bg-card shadow-2xl p-2.5 flex flex-col gap-2 animate-in fade-in zoom-in-95 duration-100"
          style={{
            backgroundColor: "hsl(var(--card, 222 47% 11%))",
            boxShadow: "0 12px 36px -4px rgba(0, 0, 0, 0.75), 0 0 0 1px hsl(var(--border))",
          }}
        >
          {/* Search Input Box */}
          <div className="relative flex items-center bg-background border border-border rounded-lg px-2.5 h-9 focus-within:border-primary focus-within:ring-1 focus-within:ring-primary/20">
            <MagnifyingGlass size={15} className="text-muted-foreground shrink-0 mr-2" />
            <input
              ref={searchInputRef}
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setHighlightIdx(0);
              }}
              placeholder={`Search ${clients.length} clients by name, tax ID, phone...`}
              className="w-full bg-transparent text-xs text-foreground placeholder:text-muted-foreground outline-none border-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="text-muted-foreground hover:text-foreground p-0.5 rounded cursor-pointer border-none bg-transparent"
              >
                <X size={13} />
              </button>
            )}
          </div>

          {/* Quick Filter Chips */}
          <div className="flex items-center gap-1.5 pb-1 border-b border-border/50 text-[11px]">
            <button
              type="button"
              onClick={() => setFilterType("All")}
              className={`px-2 py-0.5 rounded-md font-medium transition-colors cursor-pointer border ${
                filterType === "All"
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-muted/50 text-muted-foreground border-border hover:bg-muted"
              }`}
            >
              All ({clients.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterType("Commercial")}
              className={`px-2 py-0.5 rounded-md font-medium transition-colors cursor-pointer border ${
                filterType === "Commercial"
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-muted/50 text-muted-foreground border-border hover:bg-muted"
              }`}
            >
              Commercial ({commCount})
            </button>
            <button
              type="button"
              onClick={() => setFilterType("Personal")}
              className={`px-2 py-0.5 rounded-md font-medium transition-colors cursor-pointer border ${
                filterType === "Personal"
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-muted/50 text-muted-foreground border-border hover:bg-muted"
              }`}
            >
              Personal ({persCount})
            </button>
          </div>

          {/* Clients Scroll List */}
          <div className="max-h-64 overflow-y-auto space-y-1 pr-1 custom-scrollbar">
            {visibleClients.length === 0 ? (
              <div className="py-8 text-center text-xs text-muted-foreground">
                <User size={24} className="mx-auto mb-1.5 opacity-40" />
                <p className="font-medium text-foreground">No clients found</p>
                <p className="text-[11px] text-muted-foreground">Try typing another name or tax ID</p>
              </div>
            ) : (
              visibleClients.map((client, idx) => {
                const isSelected = String(client.id) === String(value);
                const isHighlighted = highlightIdx === idx;
                const clientName = getDisplayName(client);
                const taxId = client.registrationNumber || client.taxId || client.gstin || client.uen || client.tinNumber || "";
                const isComm = (client.clientType || "").toLowerCase().includes("commercial");

                return (
                  <div
                    key={client.id}
                    onMouseEnter={() => setHighlightIdx(idx)}
                    onClick={() => handleSelect(client.id)}
                    className={`flex items-center justify-between gap-3 p-2 rounded-lg cursor-pointer transition-colors text-xs ${
                      isSelected
                        ? "bg-primary/15 border border-primary/30"
                        : isHighlighted
                        ? "bg-muted/70"
                        : "hover:bg-muted/40"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <div className="w-7 h-7 rounded-full bg-primary/15 flex items-center justify-center font-bold text-xs text-primary shrink-0">
                        {clientName.charAt(0).toUpperCase()}
                      </div>
                      <div className="flex flex-col min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-foreground truncate">{clientName}</span>
                          <span
                            className={`text-[9.5px] px-1.5 py-0.2 rounded font-bold uppercase tracking-wider shrink-0 ${
                              isComm
                                ? "bg-sky-500/15 text-sky-400 border border-sky-500/30"
                                : "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                            }`}
                          >
                            {isComm ? "Commercial" : "Personal"}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-[10.5px] text-muted-foreground mt-0.5 truncate">
                          {taxId && <span className="font-mono">ID: {taxId}</span>}
                          {client.phone && <span>• {client.phone}</span>}
                          {client.city && <span>• {client.city}</span>}
                        </div>
                      </div>
                    </div>

                    {isSelected && (
                      <Check size={15} weight="bold" className="text-primary shrink-0 mr-1" />
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Footer Results Info */}
          <div className="pt-1.5 border-t border-border/50 flex items-center justify-between text-[10.5px] text-muted-foreground px-1">
            <span>
              Showing <strong className="text-foreground">{visibleClients.length}</strong> of {filteredClients.length} {filteredClients.length < clients.length ? `(filtered from ${clients.length})` : "clients"}
            </span>
            <span className="hidden sm:inline">Use ↑↓ keys to navigate</span>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Fast Searchable Bound Policy Picker ───────────────────────────────────────
function SearchablePolicyPicker({
  value,
  onChange,
  policies = [],
  clientId,
  placeholder = "— Select bound policy —",
  disabled = false,
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const triggerRef = useRef(null);
  const popoverRef = useRef(null);
  const searchInputRef = useRef(null);

  const selectedPolicy = useMemo(() => {
    return policies.find((p) => String(p.id) === String(value));
  }, [policies, value]);

  const filteredPolicies = useMemo(() => {
    if (!search.trim()) return policies;
    const q = search.toLowerCase().trim();
    return policies.filter((p) => {
      const polNo = (p.policyNumber || p.policyNo || p.id || "").toLowerCase();
      const carrier = (p.carrier || p.insurer || p.underwriter || "").toLowerCase();
      const type = (p.policyType || p.lineType || p.class || "").toLowerCase();
      return polNo.includes(q) || carrier.includes(q) || type.includes(q);
    });
  }, [policies, search]);

  useEffect(() => {
    if (open) {
      setSearch("");
      setTimeout(() => searchInputRef.current?.focus(), 50);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleClick = (e) => {
      if (
        triggerRef.current && !triggerRef.current.contains(e.target) &&
        popoverRef.current && !popoverRef.current.contains(e.target)
      ) {
        setOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  const handleSelect = (policyId) => {
    onChange(policyId);
    setOpen(false);
  };

  const handleClear = (e) => {
    e.stopPropagation();
    onChange("");
  };

  return (
    <div className="relative w-full">
      <div
        ref={triggerRef}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        className={`flex h-10 w-full items-center justify-between gap-2 rounded-lg border border-border bg-background px-3 text-sm transition-colors ${
          disabled
            ? "cursor-not-allowed opacity-60"
            : "cursor-pointer hover:border-primary/60 focus-within:border-primary focus-within:ring-1 focus-within:ring-primary/20"
        } ${open ? "border-primary ring-1 ring-primary/20" : ""}`}
      >
        {selectedPolicy ? (
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <FileText size={15} className="text-primary shrink-0" />
            <span className="font-mono font-bold text-foreground truncate">
              {selectedPolicy.policyNumber || selectedPolicy.policyNo || selectedPolicy.id}
            </span>
            <span className="text-xs text-muted-foreground truncate">
              — {selectedPolicy.carrier || selectedPolicy.insurer}
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-muted-foreground truncate flex-1">
            <FileText size={15} className="shrink-0 text-muted-foreground/70" />
            <span className="truncate">
              {clientId ? placeholder : "Select client account first"}
            </span>
          </div>
        )}

        <div className="flex items-center gap-1 shrink-0">
          {selectedPolicy && !disabled && (
            <button
              type="button"
              onClick={handleClear}
              className="p-1 hover:bg-muted rounded text-muted-foreground hover:text-foreground transition-colors cursor-pointer border-none bg-transparent"
              title="Clear policy selection"
            >
              <X size={13} />
            </button>
          )}
          <CaretDown size={14} className={`text-muted-foreground transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
        </div>
      </div>

      {open && !disabled && (
        <div
          ref={popoverRef}
          className="absolute z-[150] mt-1.5 w-full min-w-[320px] rounded-xl border border-border bg-card shadow-2xl p-2.5 flex flex-col gap-2 animate-in fade-in zoom-in-95 duration-100"
          style={{
            backgroundColor: "hsl(var(--card, 222 47% 11%))",
            boxShadow: "0 12px 36px -4px rgba(0, 0, 0, 0.75), 0 0 0 1px hsl(var(--border))",
          }}
        >
          {policies.length > 4 && (
            <div className="relative flex items-center bg-background border border-border rounded-lg px-2.5 h-8.5 focus-within:border-primary">
              <MagnifyingGlass size={14} className="text-muted-foreground shrink-0 mr-2" />
              <input
                ref={searchInputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search policy number, carrier..."
                className="w-full bg-transparent text-xs text-foreground placeholder:text-muted-foreground outline-none border-none"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="text-muted-foreground hover:text-foreground p-0.5 rounded cursor-pointer border-none bg-transparent"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          )}

          <div className="max-h-60 overflow-y-auto space-y-1 custom-scrollbar">
            {filteredPolicies.length === 0 ? (
              <div className="py-6 text-center text-xs text-muted-foreground">
                No active policies found for this client
              </div>
            ) : (
              filteredPolicies.map((pol) => {
                const isSelected = String(pol.id) === String(value);
                const polNo = pol.policyNumber || pol.policyNo || pol.id;
                const carrier = pol.carrier || pol.insurer || "Carrier";
                const type = pol.policyType || pol.lineType || "General Insurance";

                return (
                  <div
                    key={pol.id}
                    onClick={() => handleSelect(pol.id)}
                    className={`flex items-center justify-between gap-3 p-2 rounded-lg cursor-pointer transition-colors text-xs ${
                      isSelected
                        ? "bg-primary/15 border border-primary/30"
                        : "hover:bg-muted/60"
                    }`}
                  >
                    <div className="flex flex-col min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-foreground truncate">{polNo}</span>
                        <span className="px-1.5 py-0.2 rounded bg-secondary text-[10px] font-semibold text-foreground truncate">
                          {carrier}
                        </span>
                      </div>
                      <span className="text-[10.5px] text-muted-foreground mt-0.5 truncate">{type}</span>
                    </div>
                    {isSelected && <Check size={14} weight="bold" className="text-primary shrink-0" />}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Custom Floating Design System Tag Picker (Pops upward with high elevation) ───
function EvidenceTagSelect({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    const keyHandler = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", keyHandler);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", keyHandler);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative w-full">
      <button
        type="button"
        onClick={() => setOpen((p) => !p)}
        className="flex h-7 w-full items-center justify-between gap-1.5 rounded-md border border-border bg-card px-2 text-[11px] font-medium text-foreground outline-none transition-colors hover:border-primary/50 focus:border-primary cursor-pointer"
      >
        <span className="truncate">{value || "Damage Photo"}</span>
        <CaretDown size={11} className={`shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="absolute left-0 bottom-full mb-1.5 z-[200] max-h-56 w-56 overflow-y-auto rounded-xl border border-border bg-card p-1.5 shadow-2xl">
          <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground px-2 py-1 border-b border-border/50 mb-1">
            Select Evidence Type
          </div>
          {EVIDENCE_TAGS.map((tag) => {
            const isActive = tag === value;
            return (
              <button
                key={tag}
                type="button"
                onClick={() => {
                  onChange(tag);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                  isActive
                    ? "bg-primary/10 text-primary font-semibold"
                    : "text-foreground hover:bg-muted"
                }`}
              >
                <span className="truncate">{tag}</span>
                {isActive && <Check size={13} weight="bold" className="shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Modality Resolver: Maps policy type to clean claims modality ──────────────
function resolveClaimModality(policy, manualType) {
  const t = `${policy?.policyType || ""} ${policy?.lineType || ""} ${manualType || ""}`.toLowerCase();

  // 1. Workforce & Statutory Protection (Workmen's Comp, WICA, Foreign Workers, Employer's Liability)
  if (
    t.includes("workmen") ||
    t.includes("workman") ||
    t.includes("worker") ||
    t.includes("wica") ||
    t.includes("fwcs") ||
    t.includes("skhppa") ||
    t.includes("fwmi") ||
    t.includes("foreign worker") ||
    t.includes("employer's liability") ||
    t.includes("employers liability")
  ) {
    return "workforce";
  }

  // 2. Marine Cargo & Transit Logistics
  if (
    t.includes("marine") ||
    t.includes("cargo") ||
    t.includes("transit") ||
    t.includes("freight") ||
    t.includes("voyage") ||
    t.includes("ocean") ||
    t.includes("inland transit")
  ) {
    return "marine_cargo";
  }

  // 3. Construction & Engineering Risks / Machinery Breakdown
  if (
    t.includes("contractor") ||
    t.includes("erection") ||
    t.includes("builder's risk") ||
    t.includes("ear") ||
    t.includes("car ") ||
    t.includes("(car)") ||
    t.includes("engineering") ||
    t.includes("machinery breakdown") ||
    t.includes("electronic equipment")
  ) {
    return "engineering";
  }

  // 4. Cyber Risk & Data Breach
  if (
    t.includes("cyber") ||
    t.includes("data breach") ||
    t.includes("ransomware") ||
    t.includes("network security")
  ) {
    return "cyber";
  }

  // 5. Travel & Baggage
  if (t.includes("travel") || t.includes("trip") || t.includes("baggage") || t.includes("flight")) {
    return "travel";
  }

  // 6. Life & Term Insurance
  if (
    t.includes("life") ||
    t.includes("term") ||
    t.includes("endowment") ||
    t.includes("whole life") ||
    t.includes("takaful life")
  ) {
    return "life_term";
  }

  // 7. Bonds & Financial Guarantees
  if (
    t.includes("bond") ||
    t.includes("surety") ||
    t.includes("guarantee") ||
    t.includes("performance bond")
  ) {
    return "bond_surety";
  }

  // 8. Trade Credit Insurance & Receivables
  if (
    t.includes("trade credit") ||
    t.includes("credit insurance") ||
    t.includes("receivable")
  ) {
    return "trade_credit";
  }

  // 9. Commercial Property & Fire / IAR / Multi-Peril
  if (
    t.includes("commercial property") ||
    t.includes("commercial combined") ||
    t.includes("fire & peril") ||
    t.includes("fire & perils") ||
    t.includes("industrial all risk") ||
    t.includes("industrial all risks") ||
    t.includes("iar") ||
    t.includes("burglary & theft") ||
    t.includes("burglary & stock") ||
    t.includes("money & burglary") ||
    t.includes("money insurance") ||
    t.includes("cash in transit")
  ) {
    return "commercial_property";
  }

  // 10. Commercial Casualty & General Liability / Professional Lines
  if (
    t.includes("public liability") ||
    t.includes("product liability") ||
    t.includes("public & products") ||
    t.includes("professional indemnity") ||
    t.includes("directors & officers") ||
    t.includes("d&o") ||
    t.includes("e&o") ||
    t.includes("medical malpractice") ||
    t.includes("liability") ||
    t.includes("indemnity") ||
    t.includes("cgl")
  ) {
    return "commercial_liability";
  }

  // 11. Personal Dwelling / Homeowners
  if (t.includes("dwelling") || t.includes("home") || t.includes("householder") || t.includes("homeowners")) {
    return "personal_property";
  }

  // 12. Medical, Health & Personal Accident
  if (
    t.includes("accident") ||
    t.includes("health") ||
    t.includes("medical") ||
    t.includes("hospital") ||
    t.includes("pa ") ||
    t.includes("personal protection") ||
    t.includes("ghs") ||
    t.includes("gtl")
  ) {
    return "health_accident";
  }

  // Default to motor
  return "motor";
}

function getModalityInfo(modality) {
  switch (modality) {
    case "workforce":
      return { icon: UsersFour, label: "Workforce & Workmen's Comp (WICA)" };
    case "marine_cargo":
      return { icon: Anchor, label: "Marine Cargo & Logistics" };
    case "engineering":
      return { icon: Hammer, label: "Engineering, CAR & Machinery" };
    case "cyber":
      return { icon: ShieldWarning, label: "Cyber Risk & Data Breach" };
    case "bond_surety":
      return { icon: Certificate, label: "Bonds & Financial Guarantees" };
    case "trade_credit":
      return { icon: TrendUp, label: "Trade Credit & Receivables" };
    case "commercial_property":
      return { icon: Buildings, label: "Commercial Property & Fire" };
    case "commercial_liability":
      return { icon: Scales, label: "Commercial Liability & PI" };
    case "personal_property":
      return { icon: House, label: "Dwelling / Fire & Property" };
    case "health_accident":
      return { icon: FirstAid, label: "Medical, Health & Personal Accident" };
    case "travel":
      return { icon: Airplane, label: "Travel (Trip & Baggage)" };
    case "life_term":
      return { icon: Heart, label: "Life & Term Insurance" };
    default:
      return { icon: Car, label: "Motor Vehicle & Motorcycle" };
  }
}

// ─── Extractors for Policy Risk Schedules (Vehicles, Drivers, Premises) ────────
export function extractPolicyVehicles(pol) {
  if (!pol) return [];
  let raw = pol.vehicles;
  if (typeof raw === "string") {
    try {
      raw = JSON.parse(raw);
    } catch (e) {
      raw = [];
    }
  }
  if (raw && !Array.isArray(raw) && Array.isArray(raw.vehicles)) {
    raw = raw.vehicles;
  }
  if (!Array.isArray(raw) || raw.length === 0) {
    if (pol.data) {
      let d = pol.data;
      if (typeof d === "string") {
        try { d = JSON.parse(d); } catch (e) { d = {}; }
      }
      if (Array.isArray(d?.vehicles)) raw = d.vehicles;
      else if (Array.isArray(d?.policyData?.vehicles)) raw = d.policyData.vehicles;
      else if (Array.isArray(d?.quoteData?.vehicles)) raw = d.quoteData.vehicles;
    }
  }
  if (!Array.isArray(raw) || raw.length === 0) {
    const singlePlate = pol.vehicleRegNo || pol.vehiclePlate || pol.plateNumber || pol.regNo;
    if (singlePlate && singlePlate !== "—" && singlePlate !== pol.planName) {
      return [{
        vehicleRegNo: singlePlate,
        make: pol.make || pol.vehicleMake || "",
        model: pol.model || pol.vehicleModel || "",
        year: pol.year || pol.vehicleYear || "",
        engineNo: pol.engineNo || "",
        chassisNo: pol.chassisNo || pol.vin || "",
      }];
    }
    return [];
  }

  return raw
    .filter(Boolean)
    .map((v) => {
      const plate = v.vehicleRegNo || v.plateNo || v.plateNumber || v.regNo || v.registrationNumber || "";
      const cleanPlate = (plate && plate !== pol.planName) ? plate : "";
      return {
        vehicleRegNo: cleanPlate,
        make: v.make || v.vehicleMake || "",
        model: v.model || v.vehicleModel || "",
        year: v.year || v.vehicleYear || "",
        engineNo: v.engineNo || "",
        chassisNo: v.chassisNo || v.vin || "",
        marketValue: v.marketValue || v.sumInsured || "",
      };
    })
    .filter((v) => Boolean(v.vehicleRegNo || v.make || v.model));
}

export function extractPolicyDrivers(pol, client) {
  let raw = pol?.drivers;
  if (typeof raw === "string") {
    try {
      raw = JSON.parse(raw);
    } catch (e) {
      raw = [];
    }
  }
  if (raw && !Array.isArray(raw) && Array.isArray(raw.drivers)) {
    raw = raw.drivers;
  }
  if (!Array.isArray(raw) || raw.length === 0) {
    if (pol?.data) {
      let d = pol.data;
      if (typeof d === "string") {
        try { d = JSON.parse(d); } catch (e) { d = {}; }
      }
      if (Array.isArray(d?.drivers)) raw = d.drivers;
      else if (Array.isArray(d?.policyData?.drivers)) raw = d.policyData.drivers;
      else if (Array.isArray(d?.quoteData?.drivers)) raw = d.quoteData.drivers;
    }
  }

  const clientName = client?.displayName || client?.fullName || client?.name || [client?.firstName, client?.lastName].filter(Boolean).join(" ").trim() || "";
  const clientIc = client?.idNumber || client?.id_number || client?.nric || client?.myKad || client?.taxId || client?.registrationNumber || client?.registration_number || "";

  let list = [];
  if (Array.isArray(raw) && raw.length > 0) {
    list = raw
      .filter(Boolean)
      .map((d) => {
        const name = d.fullName || d.name || [d.firstName, d.lastName].filter(Boolean).join(" ").trim() || "";
        const ic = d.icNumber || d.driverIcNo || d.idNumber || d.nric || d.myKad || "";
        const license = d.licenseNumber || d.licenseNum || d.licenseNo || "";
        const rel = d.relationship || "Named Insured / Policyholder";
        return {
          name: name || clientName,
          icNo: ic || license || (name === clientName ? clientIc : ""),
          relationship: rel.includes("Named") || rel.includes("Self") || rel === "Self" ? "Named Insured / Policyholder" : rel,
          licenseNo: license,
        };
      })
      .filter((d) => Boolean(d.name || d.icNo));
  }

  if (list.length === 0 && (clientName || clientIc)) {
    list.push({
      name: clientName,
      icNo: clientIc,
      relationship: "Named Insured / Policyholder",
      licenseNo: "",
    });
  } else if (list.length > 0 && clientIc) {
    if (!list[0].icNo) {
      list[0].icNo = clientIc;
    }
  }

  return list;
}

// ─── Multi-Regional Compliance Labels (MY, SG, UAE, IN, US, UK, PH, GLOBAL) ────
function getRegionalLabels(regionCode = "MY") {
  const r = String(regionCode || "MY").toUpperCase();
  switch (r) {
    case "SG":
      return {
        police: "SPF Traffic Police Report",
        id: "NRIC / FIN",
        vehicleReg: "LTA Vehicle Log Card",
        fireDept: "SCDF Incident Report",
        taxId: "UEN",
      };
    case "UAE":
      return {
        police: "Dubai Police / Saaed Accident Report",
        id: "Emirates ID",
        vehicleReg: "Mulkiya (Vehicle Card)",
        fireDept: "Civil Defence Report",
        taxId: "TRN",
      };
    case "IN":
      return {
        police: "Police FIR (First Info Report)",
        id: "Aadhaar / PAN Card",
        vehicleReg: "Vahan RC (Registration Certificate)",
        fireDept: "State Fire & Emergency Report",
        taxId: "GSTIN",
      };
    case "US":
      return {
        police: "Police Accident Report",
        id: "Driver License / SSN",
        vehicleReg: "Vehicle Title / Registration",
        fireDept: "Fire Department Report",
        taxId: "EIN",
      };
    case "UK":
      return {
        police: "Police Incident Reference",
        id: "National Insurance / Driving License",
        vehicleReg: "DVLA V5C Logbook",
        fireDept: "Fire & Rescue Service Report",
        taxId: "Company No",
      };
    case "PH":
      return {
        police: "Police Blotter Report",
        id: "National ID / UMID",
        vehicleReg: "LTO OR / CR",
        fireDept: "BFP Fire Incident Report",
        taxId: "TIN",
      };
    default: // MY and Global
      return {
        police: "PDRM Police Report",
        id: "MyKad / NRIC",
        vehicleReg: "Geran / VOC (JPJ)",
        fireDept: "Jabatan Bomba dan Penyelamat (Bomba)",
        taxId: "SSM / BRN",
      };
  }
}

// ─── Incident Categories by Modality ──────────────────────────────────────────
const INCIDENT_CATEGORIES = {
  workforce: [
    "Workplace Accident & Bodily Injury",
    "Fall from Height / Scaffolding",
    "Machinery Entanglement / Crush Injury",
    "Occupational Disease & Chemical Exposure",
    "Temporary Total Disablement (TTD) Medical Leave",
    "Permanent Disablement (PTD / WICA Assessment)",
    "Workplace Fatal Accident / Death Claim",
    "Other Workplace Injury",
  ],
  marine_cargo: [
    "Seawater / Water Damage & Wetting",
    "Vessel Stranding, Grounding or Sinking",
    "Cargo Rough Handling, Dropped & Breakage",
    "Container Seal Broken & Theft / Shortage",
    "General Average & Salvage Contribution",
    "Temperature Fluctuation (Reefer Breakdown)",
    "Non-Delivery of Entire Consignment",
    "Other Marine Transit Loss",
  ],
  engineering: [
    "Plant & Machinery Mechanical Breakdown",
    "Electrical Short-Circuit / Arcing / Overvoltage",
    "Crane / Heavy Equipment Collapse",
    "Civil Excavation Collapse / Subsidence",
    "Contract Works Storm & Flood Ingress",
    "Testing & Commissioning Failure",
    "Third-Party Surrounding Property Impact",
    "Other Engineering Works Incident",
  ],
  cyber: [
    "Ransomware Encryption & Extortion Demand",
    "Unauthorized Network Intrusion & Exfiltration",
    "Business Email Compromise (BEC) Wire Fraud",
    "Distributed Denial of Service (DDoS) Outage",
    "Confidential Customer Data / Privacy Breach",
    "Cloud Account Takeover / Misconfiguration",
    "Other Cyber Incident",
  ],
  bond_surety: [
    "Contractor Default / Project Abandonment",
    "Failure to Complete / Liquidated Damages (LAD)",
    "Contractor Insolvency & Winding-Up",
    "Defective Works & Remediation Failure",
    "Tender Withdrawal / Bid Bond Forfeiture",
    "Advance Payment Bond Non-Repayment",
    "Other Principal Demand / Bond Call",
  ],
  trade_credit: [
    "Buyer Formal Liquidation / Bankruptcy",
    "Protracted Default (>90 Days Past Due)",
    "Buyer Receivership / Judicial Management",
    "Cross-Border Currency Transfer Moratorium",
    "Disputed Invoices / Refusal to Pay",
    "Other Commercial Bad Debt Default",
  ],
  commercial_property: [
    "Fire & Conflagration",
    "Explosion / Pressure Vessel Failure",
    "Storm, Flood & Water Ingress",
    "Burst Pipe & Water Apparatus Damage",
    "Burglary, Break-in & Stock Theft",
    "Armed Robbery / Snatch Theft (Money)",
    "Cash in Transit (CIT) Armed Hijack",
    "Safe Forced Entry / Safe Prying (Money)",
    "Machinery & Electrical Breakdown",
    "Business Interruption / Loss of Gross Profit",
    "Impact Damage by Vehicle / Aircraft",
    "Other Commercial Property Loss",
  ],
  commercial_liability: [
    "Public Slip & Fall / Premise Injury",
    "Defective Product Damage / Bodily Injury",
    "Professional Duty Negligence / E&O",
    "Directors & Officers Defense Expense",
    "Third-Party Property Damage",
    "Environmental / Contamination Event",
    "Other Commercial Liability Demand",
  ],
  motor: [
    "Road Collision / Vehicle Impact",
    "Own Damage / Scratch / Dent",
    "Windscreen / Window Glass Breakage",
    "Total Vehicle Theft / Stolen",
    "Fire & Smoke Damage",
    "Flood / Water Submersion",
    "Third-Party Property Damage",
    "Motorcycle Crash / Fall",
    "Other Road Incident",
  ],
  personal_property: [
    "Domestic Fire & Smoke Damage",
    "Domestic Water Pipe Leak / Burst",
    "House Break-in & Burglary / Theft",
    "Lightning & Electrical Surge Damage",
    "Storm, Wind & Rain Ingress",
    "Impact Damage by Vehicle / Falling Tree",
    "Other Home Incident",
  ],
  health_accident: [
    "Accidental Bodily Injury & Fracture",
    "Inpatient Illness & Hospitalization",
    "Outpatient Emergency Medical",
    "Surgical Operation & Daycare",
    "Temporary Total Disablement (TTD)",
    "Permanent Disablement (PTD)",
    "Critical Illness / Dread Disease Benefit",
    "Other Medical Incident",
  ],
  travel: [
    "Checked Baggage Delay (>6 Hours)",
    "Total Baggage Loss / Theft Abroad",
    "Flight Delay / Missed Connection (>6 Hours)",
    "Trip Cancellation / Curtailment",
    "Overseas Emergency Medical Treatment",
    "Loss of Travel Documents & Money",
    "Personal Liability Abroad",
    "Other Travel Disruption",
  ],
  life_term: [
    "Death Benefit (Natural / Illness)",
    "Accidental Death Benefit",
    "Total & Permanent Disability (TPD)",
    "Critical Illness / Living Benefit",
    "Terminal Illness Acceleration",
    "Hospital Cash Daily Income",
    "Other Life Policy Benefit",
  ],
};

const MODALITY_CHECKLIST_ITEMS = {
  workforce: [
    { key: "momReport", label: "MOM iReport / DOSH (JKKP) / Workplace Safety Incident Report" },
    { key: "mcSlips", label: "Certified Original Medical Leave (MC) Certificates" },
    { key: "hospitalInvoices", label: "Hospital Inpatient & Specialist Medical Invoices" },
    { key: "idWorkPermit", label: "Worker NRIC / Work Permit / FIN Copy" },
    { key: "payslips12m", label: "12-Month Pre-Accident Payroll / Wages Evidence" },
    { key: "internalInvestigation", label: "Employer Internal Safety Investigation Report" },
  ],
  marine_cargo: [
    { key: "billOfLading", label: "Original Bill of Lading (B/L) / Air Waybill (AWB)" },
    { key: "commercialInvoice", label: "Commercial Invoice & Itemized Packing List" },
    { key: "surveyReport", label: "Independent Marine Cargo Surveyor Joint Inspection Report" },
    { key: "carrierProtest", label: "Formal Letter of Protest / Carrier Claim Notification" },
    { key: "damagePhotos", label: "Photographs of Damaged Cargo, Container & Customs Seals" },
    { key: "outturnReceipt", label: "Port Outturn Report / Equipment Interchange Receipt (EIR)" },
  ],
  engineering: [
    { key: "incidentReport", label: "Principal Contractor Incident & Site Logbook Report" },
    { key: "oemEstimate", label: "Manufacturer (OEM) Repair / Reinstatement Quotation" },
    { key: "adjusterReport", label: "Engineering Loss Adjuster Preliminary Site Survey" },
    { key: "maintenanceLog", label: "Equipment Preventative Maintenance & Service Records" },
    { key: "contractCopy", label: "Contract Agreement & Bill of Quantities (BQ) Extract" },
    { key: "sitePhotos", label: "High-Resolution Site & Mechanical Component Damage Photos" },
  ],
  cyber: [
    { key: "dfirReport", label: "Digital Forensics & Incident Response (DFIR) Report" },
    { key: "extortionNote", label: "Ransom Demand / Extortion Communications (if applicable)" },
    { key: "privacyNotification", label: "Statutory Data Protection Authority (PDPC/CERT) Notification" },
    { key: "itRestorationInvoices", label: "IT Forensic, Remediation & Data Restoration Invoices" },
    { key: "legalAdvisory", label: "Breach Counsel Privacy Impact & Defense Advisory" },
  ],
  bond_surety: [
    { key: "bondDemandLetter", label: "Formal Demand Letter / Notice of Default from Principal" },
    { key: "bondOriginalDoc", label: "Original Guarantee / Performance Bond Instrument Copy" },
    { key: "contractAgreement", label: "Underlying Construction / Supply Contract Agreement" },
    { key: "architectCertificate", label: "Architect / Superintending Officer Default Certificate" },
    { key: "legalAdvisory", label: "Counsel Legal Opinion / Injunction Status Documents" },
  ],
  trade_credit: [
    { key: "unpaidInvoices", label: "Certified Copies of All Unpaid Invoices & Delivery Orders (DO)" },
    { key: "buyerCreditApproval", label: "Insurer Credit Limit Approval Endorsement" },
    { key: "insolvencyNotice", label: "Official Court / Gazette Notice of Buyer Insolvency" },
    { key: "ledgerStatement", label: "Complete Statement of Account / 12-Month Ledger History" },
    { key: "debtCollectionLog", label: "Formal Demand Letters & Debt Collection Agency Log" },
  ],
  commercial_property: [
    { key: "fireBombaReport", label: "Fire & Rescue (Bomba / SCDF) Official Report" },
    { key: "policeReport", label: "Police Report / FIR (if burglary or theft of stock / cash)" },
    { key: "inventoryLedger", label: "Stock Ledger, Audit Trail & Inventory Count Records" },
    { key: "repairEstimates", label: "Building & Machinery Replacement / Repair Quotations" },
    { key: "adjusterReport", label: "Preliminary Loss Adjuster / Surveyor Site Report" },
    { key: "damagePhotos", label: "Clear Photographic Evidence of Property Damage" },
  ],
  commercial_liability: [
    { key: "demandLetter", label: "Third-Party Formal Letter of Demand / Writ of Summons" },
    { key: "incidentLog", label: "Incident Logbook, Risk Assessment & CCTV Footage" },
    { key: "injuryReport", label: "Medical / Injury Assessment of Third-Party Claimant" },
    { key: "propertyDamageProof", label: "Photographic Evidence of Third-Party Property Damage" },
    { key: "legalOpinion", label: "Insurer Legal Counsel Preliminary Defense Advice" },
  ],
  motor: [
    { key: "policeReport", label: "Official Police Report & Investigation Findings" },
    { key: "licenseCopy", label: "Driver's Valid Driving License & NRIC / ID Copy" },
    { key: "vehicleRegCard", label: "Vehicle Registration Card (Geran / VOC / RC)" },
    { key: "damagePhotos", label: "Accident Scene & Vehicle Damage Photographs" },
    { key: "repairEstimate", label: "Authorized Workshop Detailed Repair Estimate" },
    { key: "thirdPartyClaim", label: "Third-Party Details & Knock-for-Knock Form" },
  ],
  personal_property: [
    { key: "bombaReport", label: "Fire Authority (Bomba / SCDF / Fire Dept) Incident Report" },
    { key: "policeReport", label: "Police Report (if burglary, theft, or vandalism)" },
    { key: "repairEstimates", label: "Contractor Repair Quotations & Invoices" },
    { key: "damagePhotos", label: "Photographs of Damaged Domestic Contents & Fixtures" },
    { key: "purchaseInvoices", label: "Original Invoices / Proof of Purchase for Lost Items" },
  ],
  health_accident: [
    { key: "originalBills", label: "Original Itemized Hospital Bills & Payment Receipts" },
    { key: "doctorReport", label: "Attending Physician / Specialist Medical Report" },
    { key: "dischargeSummary", label: "Hospital Inpatient Discharge Summary" },
    { key: "mcCertificates", label: "Medical Leave (MC) Certificates" },
    { key: "policeReport", label: "Police Report (if road / violent accident)" },
  ],
  travel: [
    { key: "eTicket", label: "Boarding Pass & E-Ticket Itinerary" },
    { key: "pirReport", label: "Airline Property Irregularity Report (PIR)" },
    { key: "delayLetter", label: "Airline Official Flight Delay Confirmation Letter" },
    { key: "medicalReceipts", label: "Overseas Medical Invoices & Pharmacy Receipts" },
    { key: "policeReport", label: "Overseas Police Report (for loss of passport / cash)" },
  ],
  life_term: [
    { key: "deathCert", label: "Certified True Copy of Death Certificate" },
    { key: "nomineeId", label: "Identity Card (NRIC / Passport) of Nominee / Beneficiary" },
    { key: "medicalAttendantReport", label: "Attending Physician / Clinical Cause of Death Report" },
    { key: "probate", label: "Grant of Probate / Letter of Administration (if estate)" },
    { key: "burialPermit", label: "Burial / Cremation Permit" },
    { key: "originalPolicy", label: "Original Policy Contract Document" },
  ],
};

function resolveNextClaimNumber(settings, existingClaims = []) {
  const series = settings?.documentNumbering?.claim || {
    prefix: "CLM",
    startingNumber: 1,
    paddingLength: 4,
    includeYear: true,
    includeRegionCode: true,
  };
  const regionCode = String(settings?.regionCode || settings?.countryCode || "MY").toUpperCase();
  const year = new Date().getFullYear();
  const nextNum = Math.max(1, (series.nextNumber || series.startingNumber || 1), existingClaims.length + 1);
  const pad = String(nextNum).padStart(series.paddingLength || 4, "0");

  const tokens = [];
  if (series.prefix) tokens.push(series.prefix);
  if (series.includeRegionCode && regionCode) tokens.push(regionCode);
  if (series.includeYear) tokens.push(String(year));
  tokens.push(pad);
  if (series.suffix) tokens.push(series.suffix);
  return tokens.join("-");
}

const STATUS_OPTIONS = [
  "Submitted",
  "Under Review",
  "Approved",
  "Rejected",
  "Settled",
  "Closed",
];

const PERSONAL_CLAIM_TYPES = [
  "Motor Vehicle (Car, SUV & Auto)",
  "Motorcycle (Bike Coverage)",
  "Dwelling / Fire (Home & Property)",
  "Medical / Health (Health Coverage)",
  "Personal Accident (Personal Protection)",
  "Travel (Trip & Baggage)",
  "Life / Term (Life Insurance)",
  "Other Personal Loss",
];

// Aligned with PelSure Commercial Lines Quotes & Policy Classifications
const COMMERCIAL_CLAIM_TYPES = [
  "Commercial Combined Package",
  "Commercial Property & Fire",
  "Industrial All Risk (IAR)",
  "Burglary & Stock Theft",
  "Public & Products Liability",
  "Public Liability",
  "Product Liability",
  "Professional Indemnity (PI)",
  "Directors & Officers (D&O)",
  "Medical Malpractice Liability",
  "Workmen's Compensation",
  "Work Injury Compensation (WICA)",
  "Foreign Workers (FWCS / SKHPPA / FWMI)",
  "Employer's Liability",
  "Contractor's All Risk (CAR)",
  "Erection All Risks (EAR)",
  "Machinery Breakdown",
  "Marine Cargo & Logistics",
  "Trade Credit Insurance",
  "Money & Burglary Insurance",
  "Cyber Risk & Data Breach",
  "Performance Bond",
  "Commercial Fleet Motor",
  "Other Commercial Demand",
];

const CLAIM_TYPES = [
  ...PERSONAL_CLAIM_TYPES,
  ...COMMERCIAL_CLAIM_TYPES.filter((t) => !PERSONAL_CLAIM_TYPES.includes(t)),
];

const DRIVER_RELATIONSHIPS = [
  "Named Insured / Policyholder",
  "Authorized Company Driver / Employee",
  "Spouse / Family Member",
  "Valet / Workshop Staff",
  "Other",
];

const BENEFICIARY_RELATIONSHIPS = [
  "Spouse / Legal Dependent",
  "Child / Offspring",
  "Parent / Mother / Father",
  "Sibling / Brother / Sister",
  "Legal Executor / Estate Administrator",
  "Business Partner / Keyman Trust",
  "Other Nominee",
];

const PATIENT_RELATIONSHIPS = [
  "Self / Named Insured",
  "Spouse / Husband / Wife",
  "Child / Son / Daughter",
  "Parent / Father / Mother",
  "Employee / Staff Member",
  "Other Dependent",
];

const PROPERTY_OCCUPANCY_TYPES = [
  "Owner-Occupied Residence",
  "Tenant-Occupied (Rented Out)",
  "Vacant / Unoccupied Residence",
  "Commercial Shop-house Residence",
];

const INJURY_SEVERITIES = [
  "None / Nil",
  "Minor Outpatient First-Aid",
  "Hospitalized / Major Injury",
  "Critical / ICU",
  "Fatal",
];

const PAYMENT_METHODS = [
  "Direct Bank Transfer / NEFT / IBAN / DuitNow",
  "Cashless Workshop / Hospital Direct",
  "Cheque / Bank Draft",
  "Credit to Broker Trust Account",
];

const STEPS = [
  { key: "incident", label: "1. Incident & FNOL" },
  { key: "details", label: "2. Financials & Assessment" },
  { key: "notes", label: "3. Checklist, Files & Review" },
];

export default function AddClaim({ onBack, setActivePage: setActivePageProp }) {
  const { fmt, symbol } = useCurrency();
  const { settings } = useSettings();
  const clients = useAppStore((s) => s.clients);
  const policies = useAppStore((s) => s.policies);
  const claims = useAppStore((s) => s.claims) || [];
  const addClaim = useAppStore((s) => s.addClaim);
  const updateClaim = useAppStore((s) => s.updateClaim);
  const updateClient = useAppStore((s) => s.updateClient);
  const setActivePageStore = useAppStore((s) => s.setActivePage);
  const setActivePage = setActivePageProp ?? setActivePageStore;

  const policyDraft = useAppStore((s) => s.policyDraft) ?? {};
  const prefill = policyDraft.prefillClientId ?? "";
  const editingClaim = policyDraft.editingClaim || null;

  const regionalLabels = useMemo(
    () => getRegionalLabels(settings?.regionCode || settings?.countryCode || "MY"),
    [settings]
  );
  const isUs = (settings?.regionCode || settings?.countryCode) === "US";
  const todayStr = useMemo(() => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }, []);

  const fileInputRef = useRef(null);
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState([]);
  const [saved, setSaved] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [previewImage, setPreviewImage] = useState(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleBackNavigation = () => {
    const isFromClient = policyDraft?.returnPage === "ClientView" || Boolean(prefill);
    if (isFromClient) {
      const targetId = prefill || policyDraft?.prefillClientId || data.incident?.clientId;
      if (targetId) {
        useAppStore.setState({ viewingClientId: targetId, activeClientId: targetId });
      }
      const updater = useAppStore.getState().setPolicyDraft;
      if (typeof updater === "function") {
        updater({
          ...policyDraft,
          openTab: policyDraft?.returnTab || "claims",
        });
      }
      setActivePage("ClientView");
    } else if (onBack) {
      onBack();
    } else {
      setActivePage("ClaimTransactions");
    }
  };

  // CMS NPPES NPI Registry Lookup State
  const [npiLookupLoading, setNpiLookupLoading] = useState(false);
  const [npiResults, setNpiResults] = useState(null);
  const [npiSearchOpen, setNpiSearchOpen] = useState(false);

  const handleNpiLookup = async () => {
    const query = (data.incident?.attendingDoctor || data.incident?.hospitalName || "John Smith").trim();
    setNpiLookupLoading(true);
    try {
      const results = await searchNppesProviderRegistry(query);
      setNpiResults(results || []);
      setNpiSearchOpen(true);
    } catch (err) {
      console.warn("[AddClaim] NPPES NPI Lookup:", err);
    } finally {
      setNpiLookupLoading(false);
    }
  };

  const selectNpiProvider = (prov) => {
    if (!prov) return;
    update("incident", {
      attendingDoctor: prov.providerName,
      hospitalName: data.incident?.hospitalName || (prov.entityType?.includes("Hospital") ? prov.rawName : `${prov.city || "Medical"} Practice / Facility`),
      notes: data.incident?.notes
        ? `${data.incident.notes} | NPI: ${prov.npi} (${prov.taxonomy})`
        : `NPI: ${prov.npi} (${prov.taxonomy}, ${prov.city}, ${prov.state})`,
    });
    setNpiSearchOpen(false);
    setNpiResults(null);
  };

  // Tauri Desktop Native Drag & Drop listener
  useEffect(() => {
    let unlisten = null;
    let isMounted = true;

    const initTauriDragDrop = async () => {
      try {
        if (typeof window !== "undefined" && window.__TAURI_INTERNALS__) {
          const { getCurrentWebview } = await import("@tauri-apps/api/webview");
          unlisten = await getCurrentWebview().onDragDropEvent(async (event) => {
            if (!isMounted) return;
            if (event.payload.type === "over") {
              setIsDragging(true);
            } else if (event.payload.type === "leave") {
              setIsDragging(false);
            } else if (event.payload.type === "drop") {
              setIsDragging(false);
              const paths = event.payload.paths;
              if (paths && paths.length > 0) {
                const fs = await import("@tauri-apps/plugin-fs");
                for (const filePath of paths) {
                  try {
                    const fileName = filePath.split(/[\\/]/).pop() || "attached_document";
                    const isImg = /\.(jpg|jpeg|png|webp|gif|bmp)$/i.test(fileName);
                    const bytes = await fs.readFile(filePath);
                    let mimeType = isImg ? "image/jpeg" : "application/pdf";
                    if (fileName.endsWith(".png")) mimeType = "image/png";
                    if (fileName.endsWith(".webp")) mimeType = "image/webp";

                    let binary = "";
                    const len = bytes.byteLength;
                    for (let i = 0; i < len; i++) {
                      binary += String.fromCharCode(bytes[i]);
                    }
                    const base64 = btoa(binary);
                    const dataUrl = `data:${mimeType};base64,${base64}`;

                    const newAtt = {
                      id: "att_" + Date.now() + "_" + Math.random().toString(36).substr(2, 5),
                      name: fileName,
                      size: bytes && typeof bytes.length === "number" ? (bytes.length / 1024).toFixed(1) + " KB" : "Unknown size",
                      type: mimeType,
                      data: dataUrl,
                      dataUrl,
                      tag: isImg ? "Damage Photo" : "Official Report",
                      uploadedAt: new Date().toISOString(),
                    };

                    setData((prev) => ({
                      ...prev,
                      notes: {
                        ...prev.notes,
                        attachments: [...(prev.notes.attachments || []), newAtt],
                      },
                    }));
                  } catch (err) {
                    console.error("Failed reading desktop file:", filePath, err);
                  }
                }
              }
            }
          });
        }
      } catch (e) {}
    };

    initTauriDragDrop();

    return () => {
      isMounted = false;
      if (typeof unlisten === "function") unlisten();
    };
  }, []);

  // Initial State Builder
  const initialData = useMemo(() => {
    if (editingClaim) {
      const extra =
        editingClaim.remarks &&
        typeof editingClaim.remarks === "string" &&
        editingClaim.remarks.startsWith("{")
          ? (() => {
              try {
                return JSON.parse(editingClaim.remarks);
              } catch {
                return {};
              }
            })()
          : {};

      return {
        incident: {
          clientId: editingClaim.clientId || prefill || "",
          policyId: editingClaim.policyId || "",
          insurer: editingClaim.insurer || "",
          lossDate: editingClaim.lossDate || editingClaim.claimDate || "",
          lossTime: editingClaim.lossTime || extra.lossTime || "02:30 PM",
          reportDate: editingClaim.reportDate || new Date().toISOString().split("T")[0],
          lossLocation: editingClaim.lossLocation || "",
          incidentType: editingClaim.incidentType || extra.incidentType || "Road Collision / Vehicle Impact",
          description: editingClaim.description || "",
          // Commercial Property Fields
          premiseAddress: extra.premiseAddress || editingClaim.lossLocation || "",
          buildingLoss: extra.buildingLoss || "",
          machineryLoss: extra.machineryLoss || "",
          stockLoss: extra.stockLoss || "",
          businessInterruptionLoss: extra.businessInterruptionLoss || "",
          fireBombaNo: extra.fireBombaNo || "",
          fireStation: extra.fireStation || "",
          // Commercial Liability Fields
          claimantName: extra.claimantName || "",
          claimantContact: extra.claimantContact || "",
          claimantSolicitor: extra.claimantSolicitor || "",
          demandDate: extra.demandDate || "",
          demandAmount: extra.demandAmount || "",
          allegationSummary: extra.allegationSummary || "",
          defenseCounsel: extra.defenseCounsel || "",
          // Motor Fields
          hasPoliceReport: Boolean(editingClaim.policeReport?.hasReport ?? extra.policeReport?.hasReport),
          policeStation: editingClaim.policeReport?.policeStation || extra.policeReport?.policeStation || "",
          policeReportNo: editingClaim.policeReport?.reportNo || extra.policeReport?.reportNo || "",
          policeReportDate: editingClaim.policeReport?.reportDate || extra.policeReport?.reportDate || "",
          vehicleRegNo: extra.vehicleRegNo || "",
          driverName: editingClaim.driver?.name || extra.driver?.name || "",
          driverIcNo: editingClaim.driver?.icNo || extra.driver?.icNo || "",
          driverRelationship: editingClaim.driver?.relationship || extra.driver?.relationship || "Named Insured / Policyholder",
          hasThirdParty: Boolean(editingClaim.thirdParty?.hasTp ?? extra.thirdParty?.hasTp),
          tpPlateNo: editingClaim.thirdParty?.plateNo || extra.thirdParty?.plateNo || "",
          tpInsurer: editingClaim.thirdParty?.insurer || extra.thirdParty?.insurer || "",
          tpContactName: editingClaim.thirdParty?.contactName || extra.thirdParty?.contactName || "",
          tpContactPhone: editingClaim.thirdParty?.contactPhone || extra.thirdParty?.contactPhone || "",
          injurySeverity: editingClaim.thirdParty?.injurySeverity || extra.thirdParty?.injurySeverity || "None / Nil",
          // Personal Property / Dwelling Fields
          propertyOccupancy: extra.propertyOccupancy || "Owner-Occupied Residence",
          contentsLoss: extra.contentsLoss || "",
          alternativeLivingExpense: extra.alternativeLivingExpense || "",
          // Health & PA Fields
          patientName: extra.patientName || "",
          patientIc: extra.patientIc || "",
          patientRelationship: extra.patientRelationship || "Self / Named Insured",
          hospitalName: editingClaim.hospital?.name || extra.hospital?.name || "",
          attendingDoctor: editingClaim.hospital?.doctor || extra.hospital?.doctor || "",
          admissionDate: editingClaim.hospital?.admissionDate || extra.hospital?.admissionDate || "",
          dischargeDate: editingClaim.hospital?.dischargeDate || extra.hospital?.dischargeDate || "",
          mcDays: extra.mcDays || "",
          diagnosisSummary: extra.diagnosisSummary || "",
          roomBoardCharges: extra.roomBoardCharges || "",
          dailyHospitalCash: extra.dailyHospitalCash || "",
          // Travel Fields
          travelDestination: extra.travelDestination || "",
          flightNo: extra.flightNo || "",
          departureDate: extra.departureDate || "",
          returnDate: extra.returnDate || "",
          airlineName: extra.airlineName || "",
          bookingPnr: extra.bookingPnr || "",
          baggageClaimAmount: extra.baggageClaimAmount || "",
          flightDelayHours: extra.flightDelayHours || "",
          // Life / Term Fields
          lifeAssuredName: extra.lifeAssuredName || "",
          lifeAssuredIc: extra.lifeAssuredIc || "",
          beneficiaryName: extra.beneficiaryName || "",
          beneficiaryIc: extra.beneficiaryIc || "",
          beneficiaryPhone: extra.beneficiaryPhone || "",
          beneficiaryEmail: extra.beneficiaryEmail || "",
          beneficiaryRelationship: extra.beneficiaryRelationship || "Spouse / Legal Dependent",
          sumAssuredPayout: extra.sumAssuredPayout || "",
          bonusAccumulated: extra.bonusAccumulated || "",
          loanDeductions: extra.loanDeductions || "",
          // Workforce / WICA Fields
          workerName: extra.workerName || "",
          workerIdNumber: extra.workerIdNumber || "",
          workerDesignation: extra.workerDesignation || "",
          workerMonthlyWages: extra.workerMonthlyWages || "",
          workerInjuryNature: extra.workerInjuryNature || "",
          workerHospital: extra.workerHospital || "",
          workerMcDays: extra.workerMcDays || "",
          workerStatutoryReportNo: extra.workerStatutoryReportNo || "",
          // Marine Cargo Fields
          blAwbNo: extra.blAwbNo || "",
          vesselFlightName: extra.vesselFlightName || "",
          voyageRoute: extra.voyageRoute || "",
          containerSealNo: extra.containerSealNo || "",
          consignmentValue: extra.consignmentValue || "",
          cargoDamageNature: extra.cargoDamageNature || "",
          cargoSurveyLocation: extra.cargoSurveyLocation || "",
          // Engineering & Machinery Fields
          projectTitle: extra.projectTitle || "",
          contractMachineRef: extra.contractMachineRef || "",
          mainContractor: extra.mainContractor || "",
          breakdownCause: extra.breakdownCause || "",
          damagedComponent: extra.damagedComponent || "",
          estimatedRepairCost: extra.estimatedRepairCost || "",
          // Cyber Risk & Data Breach Fields
          cyberIncidentType: extra.cyberIncidentType || "Ransomware & Extortion",
          discoveryDateTime: extra.discoveryDateTime || "",
          affectedInfrastructure: extra.affectedInfrastructure || "",
          recordsBreachedCount: extra.recordsBreachedCount || "",
          ransomDemanded: extra.ransomDemanded || "",
          forensicsFirm: extra.forensicsFirm || "",
          pdpcReportRef: extra.pdpcReportRef || "",
          // Bonds & Financial Guarantees Fields
          bondCallingPrincipal: extra.bondCallingPrincipal || "",
          bondPrincipalSolicitor: extra.bondPrincipalSolicitor || "",
          bondProjectTitle: extra.bondProjectTitle || "",
          bondGuaranteedSum: extra.bondGuaranteedSum || "",
          bondAmountCalled: extra.bondAmountCalled || "",
          bondCallGround: extra.bondCallGround || "Contractor Default / Project Abandonment",
          bondDemandDate: extra.bondDemandDate || "",
          bondLegalStatus: extra.bondLegalStatus || "Unconditional Demand Under Review",
          // Trade Credit & Receivables Fields
          debtorName: extra.debtorName || "",
          debtorCountry: extra.debtorCountry || "",
          debtorTaxId: extra.debtorTaxId || "",
          insuredCreditLimit: extra.insuredCreditLimit || "",
          defaultedInvoicesAmount: extra.defaultedInvoicesAmount || "",
          creditDefaultCause: extra.creditDefaultCause || "Protracted Default (>90 Days Past Due)",
          firstDefaultDate: extra.firstDefaultDate || "",
          debtRecoveryStatus: extra.debtRecoveryStatus || "",
        },
        details: {
          claimNo: editingClaim.claimNo || editingClaim.claimNumber || editingClaim.id || "",
          carrierClaimRef: editingClaim.carrierClaimRef || "",
          claimType: editingClaim.claimType || editingClaim.policyType || "Motor Vehicle (Car, SUV & Auto)",
          status: editingClaim.status || "Submitted",
          claimAmount: editingClaim.claimAmount != null ? String(editingClaim.claimAmount) : "",
          excessDeductible: editingClaim.excessDeductible != null ? String(editingClaim.excessDeductible) : extra.excessDeductible ? String(extra.excessDeductible) : "",
          adjusterRecommended: extra.adjusterRecommended || "",
          settledAmount: editingClaim.settledAmount != null ? String(editingClaim.settledAmount) : "",
          workerPiPoints: extra.workerPiPoints || "",
          workerMedicalExpenseIncurred: extra.workerMedicalExpenseIncurred || "",
          workerWageReimbursement: extra.workerWageReimbursement || "",
          // Adjuster
          adjusterName: editingClaim.adjusterName || "",
          adjusterFirm: editingClaim.adjusterFirm || extra.adjusterFirm || "",
          adjusterPhone: editingClaim.adjusterPhone || extra.adjusterPhone || "",
          adjusterEmail: editingClaim.adjusterEmail || extra.adjusterEmail || "",
          surveyDate: editingClaim.surveyDate || extra.surveyDate || "",
          // Workshop
          workshopName: editingClaim.workshop?.name || extra.workshop?.name || "",
          workshopPhone: editingClaim.workshop?.phone || extra.workshop?.phone || "",
          repairEstimateNo: editingClaim.workshop?.estimateNo || extra.workshop?.estimateNo || "",
          // Payout Bank
          paymentMethod: editingClaim.settlementBank?.paymentMethod || extra.settlementBank?.paymentMethod || "Direct Bank Transfer / NEFT / IBAN / DuitNow",
          bankBeneficiary: editingClaim.settlementBank?.beneficiary || extra.settlementBank?.beneficiary || "",
          bankName: editingClaim.settlementBank?.bankName || extra.settlementBank?.bankName || "",
          bankAccountNo: editingClaim.settlementBank?.accountNo || extra.settlementBank?.accountNo || "",
          settlementDate: editingClaim.settlementBank?.settlementDate || extra.settlementBank?.settlementDate || "",
          transactionRef: editingClaim.settlementBank?.transactionRef || extra.settlementBank?.transactionRef || "",
        },
        notes: {
          brokerNotes: editingClaim.brokerNotes || "",
          nextAction: editingClaim.nextAction || "",
          followUpDate: editingClaim.followUpDate || "",
          checklist: editingClaim.checklist || extra.checklist || {},
          attachments: editingClaim.attachments || extra.attachments || [],
        },
      };
    }

    const nextClaimNo = resolveNextClaimNumber(settings, claims);
    return {
      incident: {
        clientId: prefill || "",
        policyId: "",
        insurer: "",
        lossDate: new Date().toISOString().split("T")[0],
        lossTime: "02:30 PM",
        reportDate: new Date().toISOString().split("T")[0],
        lossLocation: "",
        incidentType: "Road Collision / Vehicle Impact",
        description: "",
        premiseAddress: "",
        buildingLoss: "",
        machineryLoss: "",
        stockLoss: "",
        businessInterruptionLoss: "",
        fireBombaNo: "",
        fireStation: "",
        claimantName: "",
        claimantContact: "",
        claimantSolicitor: "",
        demandDate: "",
        demandAmount: "",
        allegationSummary: "",
        defenseCounsel: "",
        hasPoliceReport: false,
        policeStation: "",
        policeReportNo: "",
        policeReportDate: "",
        vehicleRegNo: "",
        driverName: "",
        driverIcNo: "",
        driverRelationship: "Named Insured / Policyholder",
        hasThirdParty: false,
        tpPlateNo: "",
        tpInsurer: "",
        tpContactName: "",
        tpContactPhone: "",
        injurySeverity: "None / Nil",
        propertyOccupancy: "Owner-Occupied Residence",
        contentsLoss: "",
        alternativeLivingExpense: "",
        patientName: "",
        patientIc: "",
        patientRelationship: "Self / Named Insured",
        hospitalName: "",
        attendingDoctor: "",
        admissionDate: "",
        dischargeDate: "",
        mcDays: "",
        diagnosisSummary: "",
        roomBoardCharges: "",
        dailyHospitalCash: "",
        travelDestination: "",
        flightNo: "",
        departureDate: "",
        returnDate: "",
        airlineName: "",
        bookingPnr: "",
        baggageClaimAmount: "",
        flightDelayHours: "",
        lifeAssuredName: "",
        lifeAssuredIc: "",
        beneficiaryName: "",
        beneficiaryIc: "",
        beneficiaryPhone: "",
        beneficiaryEmail: "",
        beneficiaryRelationship: "Spouse / Legal Dependent",
        sumAssuredPayout: "",
        bonusAccumulated: "",
        loanDeductions: "",
        // Workforce / WICA Fields
        workerName: "",
        workerIdNumber: "",
        workerDesignation: "",
        workerMonthlyWages: "",
        workerInjuryNature: "",
        workerHospital: "",
        workerMcDays: "",
        workerStatutoryReportNo: "",
        // Marine Cargo Fields
        blAwbNo: "",
        vesselFlightName: "",
        voyageRoute: "",
        containerSealNo: "",
        consignmentValue: "",
        cargoDamageNature: "",
        cargoSurveyLocation: "",
        // Engineering & Machinery Fields
        projectTitle: "",
        contractMachineRef: "",
        mainContractor: "",
        breakdownCause: "",
        damagedComponent: "",
        estimatedRepairCost: "",
        // Cyber Risk & Data Breach Fields
        cyberIncidentType: "Ransomware Encryption & Extortion Demand",
        discoveryDateTime: "",
        affectedInfrastructure: "",
        recordsBreachedCount: "",
        ransomDemanded: "",
        forensicsFirm: "",
        pdpcReportRef: "",
        // Bonds & Financial Guarantees Fields
        bondCallingPrincipal: "",
        bondPrincipalSolicitor: "",
        bondProjectTitle: "",
        bondGuaranteedSum: "",
        bondAmountCalled: "",
        bondCallGround: "Contractor Default / Project Abandonment",
        bondDemandDate: "",
        bondLegalStatus: "Unconditional Demand Under Review",
        // Trade Credit & Receivables Fields
        debtorName: "",
        debtorCountry: "",
        debtorTaxId: "",
        insuredCreditLimit: "",
        defaultedInvoicesAmount: "",
        creditDefaultCause: "Protracted Default (>90 Days Past Due)",
        firstDefaultDate: "",
        debtRecoveryStatus: "",
      },
      details: {
        claimNo: nextClaimNo,
        carrierClaimRef: "",
        claimType: "Motor Vehicle (Car, SUV & Auto)",
        status: "Submitted",
        claimAmount: "",
        excessDeductible: "",
        adjusterRecommended: "",
        settledAmount: "",
        workerPiPoints: "",
        workerMedicalExpenseIncurred: "",
        workerWageReimbursement: "",
        adjusterName: "",
        adjusterFirm: "",
        adjusterPhone: "",
        adjusterEmail: "",
        surveyDate: "",
        workshopName: "",
        workshopPhone: "",
        repairEstimateNo: "",
        paymentMethod: "Direct Bank Transfer / NEFT / IBAN / DuitNow",
        bankBeneficiary: "",
        bankName: "",
        bankAccountNo: "",
        settlementDate: "",
        transactionRef: "",
      },
      notes: {
        brokerNotes: "",
        nextAction: "",
        followUpDate: "",
        checklist: {},
        attachments: [],
      },
    };
  }, [editingClaim, prefill, settings, claims]);

  const [data, setData] = useState(initialData);

  const [claimCategory, setClaimCategory] = useState(
    editingClaim
      ? (() => {
          const mod = resolveClaimModality(null, editingClaim.claimType);
          return [
            "commercial_property",
            "commercial_liability",
            "workforce",
            "marine_cargo",
            "engineering",
            "cyber",
            "bond_surety",
            "trade_credit",
          ].includes(mod)
            ? "commercial"
            : "personal";
        })()
      : null
  );
  const [pickedCategory, setPickedCategory] = useState(null);

  const handlePickCategory = (cat) => {
    setPickedCategory(cat);
    if (cat === "personal") {
      setData((prev) => ({
        ...prev,
        incident: {
          ...prev.incident,
          incidentType: "Road Collision / Vehicle Impact",
        },
        details: {
          ...prev.details,
          claimType: "Motor Vehicle (Car, SUV & Auto)",
        },
      }));
    } else {
      setData((prev) => ({
        ...prev,
        incident: {
          ...prev.incident,
          incidentType: "Fire & Conflagration",
        },
        details: {
          ...prev.details,
          claimType: "Commercial Property & Fire",
        },
      }));
    }
    setTimeout(() => {
      setClaimCategory(cat);
      setPickedCategory(null);
    }, 180);
  };

  // Active Policy & Client memoization
  const selectedClient = useMemo(
    () => clients.find((c) => String(c.id) === String(data.incident.clientId)),
    [clients, data.incident.clientId]
  );

  const selectedPolicy = useMemo(
    () => policies.find((p) => String(p.id) === String(data.incident.policyId)),
    [policies, data.incident.policyId]
  );

  const modality = useMemo(
    () => resolveClaimModality(selectedPolicy, data.details.claimType),
    [selectedPolicy, data.details.claimType]
  );

  const modalityInfo = useMemo(() => getModalityInfo(modality), [modality]);
  const ModalityIcon = modalityInfo.icon;

  // Available Policies for the selected client
  const clientPolicies = useMemo(() => {
    if (!data.incident.clientId) return [];
    return policies.filter((p) => String(p.clientId || p.client_id) === String(data.incident.clientId));
  }, [policies, data.incident.clientId]);

  // Extract policy vehicles and drivers
  const policyVehicles = useMemo(
    () => extractPolicyVehicles(selectedPolicy),
    [selectedPolicy]
  );

  const policyDrivers = useMemo(
    () => extractPolicyDrivers(selectedPolicy, selectedClient),
    [selectedPolicy, selectedClient]
  );

  // When policy changes, auto-fill insurer, claim type, vehicle reg, driver IC, deductibles & location
  const handlePolicyChange = (nextPolicyId, explicitClientId) => {
    const pol = policies.find((p) => String(p.id) === String(nextPolicyId));
    if (pol) {
      const targetClientId = explicitClientId || pol.clientId || pol.client_id || data.incident.clientId;
      const client = clients.find((c) => String(c.id) === String(targetClientId));
      const nextMod = resolveClaimModality(pol, pol.policyType);
      const defaultCategory = (INCIDENT_CATEGORIES[nextMod] || INCIDENT_CATEGORIES.motor)[0];
      const isComm = [
        "commercial_property",
        "commercial_liability",
        "workforce",
        "marine_cargo",
        "engineering",
        "cyber",
        "bond_surety",
        "trade_credit",
      ].includes(nextMod) || pol.policyType?.toLowerCase().includes("commercial") || pol.policyType?.toLowerCase().includes("business");
      setClaimCategory(isComm ? "commercial" : "personal");

      // 1. Vehicle extraction
      const extractedVehicles = extractPolicyVehicles(pol);
      const primaryVeh = extractedVehicles[0];
      const vehiclePlate = primaryVeh?.vehicleRegNo || (pol.vehicleRegNo && pol.vehicleRegNo !== pol.planName ? pol.vehicleRegNo : "") || (pol.vehiclePlate && pol.vehiclePlate !== pol.planName ? pol.vehiclePlate : "") || "";

      // 2. Driver extraction
      const extractedDrivers = extractPolicyDrivers(pol, client);
      const primaryDriver = extractedDrivers[0];
      const driverName = primaryDriver?.name || client?.displayName || client?.fullName || client?.name || (client?.firstName ? `${client.firstName} ${client.lastName || ""}`.trim() : "") || "";
      const driverIc = primaryDriver?.icNo || client?.idNumber || client?.id_number || "";
      const driverRel = primaryDriver?.relationship || "Named Insured / Policyholder";

      // 3. Location & Risk premises
      const riskLoc = pol.riskLocation || pol.risk_location || pol.riskAddress || pol.risk_address || client?.address || "";

      // 4. Coverage & Deductibles
      let cov = pol.coverage;
      if (typeof cov === "string") {
        try { cov = JSON.parse(cov); } catch (e) { cov = {}; }
      }
      const excessDeductible = pol.excessDeductible || pol.excess_deductible || cov?.comprehensive || cov?.collision || cov?.motorAdditionalExcess || cov?.deductible || "";
      const workshopName = pol.workshopType || pol.workshop_type || cov?.quoteWorkshop || cov?.workshopType || (nextMod === "motor" ? "Authorized Insurer Panel Workshop" : "");

      // 5. Patient (Medical / PA)
      const patientName = client?.displayName || client?.fullName || client?.name || "";
      const patientIc = client?.idNumber || client?.id_number || "";

      // 6. Life / Term
      const lifeAssuredName = pol.lifeAssuredName || pol.life_assured_name || client?.name || "";
      const lifeAssuredIc = pol.lifeAssuredIc || pol.life_assured_ic || client?.idNumber || client?.id_number || "";
      const sumPayout = pol.sumAssured || pol.sum_assured || "";

      // 7. Travel
      const travelDest = pol.destination || "";
      const depDate = pol.departureDate || pol.departure_date || "";
      const retDate = pol.returnDate || pol.return_date || "";

      // 8. Commercial data extraction
      let polData = pol.data;
      if (typeof polData === "string") {
        try { polData = JSON.parse(polData); } catch (e) { polData = {}; }
      }
      polData = polData || {};

      setData((prev) => ({
        ...prev,
        incident: {
          ...prev.incident,
          clientId: targetClientId || prev.incident.clientId,
          policyId: pol.id,
          insurer: pol.carrier || pol.insurer || pol.insurer_name || pol.underwriter || prev.incident.insurer,
          incidentType: defaultCategory,
          // Motor details (clean vehicle plate and driver particulars)
          vehicleRegNo: nextMod === "motor" ? (vehiclePlate || (prev.incident.vehicleRegNo !== pol.planName ? prev.incident.vehicleRegNo : "")) : prev.incident.vehicleRegNo,
          driverName: nextMod === "motor" ? (driverName || prev.incident.driverName) : prev.incident.driverName,
          driverIcNo: nextMod === "motor" ? (driverIc || prev.incident.driverIcNo) : prev.incident.driverIcNo,
          driverRelationship: nextMod === "motor" ? (driverRel || prev.incident.driverRelationship) : prev.incident.driverRelationship,
          // Location details
          lossLocation: prev.incident.lossLocation || riskLoc,
          premiseAddress: prev.incident.premiseAddress || riskLoc,
          propertyOccupancy: pol.occupiedAs || pol.occupied_as || pol.propertyType || prev.incident.propertyOccupancy,
          // Health / Medical
          patientName: prev.incident.patientName || patientName,
          patientIc: prev.incident.patientIc || patientIc,
          // Life / Term
          lifeAssuredName: prev.incident.lifeAssuredName || lifeAssuredName,
          lifeAssuredIc: prev.incident.lifeAssuredIc || lifeAssuredIc,
          sumAssuredPayout: prev.incident.sumAssuredPayout || (sumPayout ? String(sumPayout) : ""),
          // Travel
          travelDestination: prev.incident.travelDestination || travelDest,
          departureDate: prev.incident.departureDate || depDate,
          returnDate: prev.incident.returnDate || retDate,
          // Commercial Liability / Property
          claimantName: isComm && !prev.incident.claimantName ? (client?.businessName || client?.name || "") : prev.incident.claimantName,
          claimantContact: isComm && !prev.incident.claimantContact ? (client?.phone || client?.email || "") : prev.incident.claimantContact,
          // Commercial Workforce / WICA
          workerName: prev.incident.workerName || polData.workerName || polData.injuredWorker || "",
          workerDesignation: prev.incident.workerDesignation || polData.designation || polData.occupation || polData.trade || "",
          // Commercial Marine Cargo
          blAwbNo: prev.incident.blAwbNo || polData.blAwbNo || polData.blNumber || "",
          vesselFlightName: prev.incident.vesselFlightName || polData.vesselName || polData.conveyance || "",
          voyageRoute: prev.incident.voyageRoute || polData.voyageRoute || (polData.portOfLoading ? `${polData.portOfLoading} → ${polData.portOfDischarge || ""}` : ""),
          // Commercial Engineering & Machinery
          projectTitle: prev.incident.projectTitle || polData.projectTitle || polData.projectName || pol.planName || "",
          contractMachineRef: prev.incident.contractMachineRef || polData.machineSerial || polData.contractNo || polData.assetTag || "",
          mainContractor: prev.incident.mainContractor || polData.mainContractor || client?.displayName || client?.name || "",
          // Commercial Bonds & Guarantees
          bondCallingPrincipal: prev.incident.bondCallingPrincipal || polData.obligee || polData.principal || "",
          bondProjectTitle: prev.incident.bondProjectTitle || polData.projectTitle || polData.contractName || pol.planName || "",
          bondGuaranteedSum: prev.incident.bondGuaranteedSum || (pol.sumInsured ? String(pol.sumInsured) : "") || polData.bondAmount || "",
          // Commercial Trade Credit
          debtorName: prev.incident.debtorName || polData.buyerName || "",
          debtorCountry: prev.incident.debtorCountry || polData.buyerCountry || "",
          insuredCreditLimit: prev.incident.insuredCreditLimit || polData.creditLimit || "",
        },
        details: {
          ...prev.details,
          claimType: pol.policyType || prev.details.claimType,
          excessDeductible: prev.details.excessDeductible || (excessDeductible ? String(excessDeductible) : ""),
          workshopName: prev.details.workshopName || workshopName,
          bankBeneficiary: prev.details.bankBeneficiary || client?.displayName || client?.fullName || client?.name || "",
          bankName: prev.details.bankName || client?.bankName || "",
          bankAccountNo: prev.details.bankAccountNo || client?.bankAccountNo || client?.bank_account_no || "",
        },
      }));
    } else {
      setData((prev) => ({
        ...prev,
        incident: {
          ...prev.incident,
          policyId: "",
        },
      }));
    }
  };

  // When client changes, auto-link single policy or prefill client-level specifics
  const handleClientChange = (nextClientId) => {
    if (!nextClientId) {
      setData((prev) => ({
        ...prev,
        incident: {
          ...prev.incident,
          clientId: "",
          policyId: "",
          insurer: "",
          vehicleRegNo: "",
          driverName: "",
          driverIcNo: "",
          driverRelationship: "Named Insured / Policyholder",
          lossLocation: "",
          premiseAddress: "",
          claimantName: "",
          claimantContact: "",
        },
      }));
      return;
    }

    const client = clients.find((c) => String(c.id) === String(nextClientId));
    const clientPols = policies.filter((p) => String(p.clientId || p.client_id) === String(nextClientId));

    const clientName = client?.displayName || client?.fullName || client?.name || "";
    const clientIc = client?.idNumber || client?.id_number || "";
    const clientPhone = client?.phone || client?.mobile || client?.altPhone || "";
    const clientAddress = client?.address || client?.addressLine1 || "";
    const isComm = client?.clientType === "Commercial" || Boolean(client?.businessName || client?.registeredName);

    if (isComm) {
      setClaimCategory("commercial");
    }

    // If client has exactly 1 policy, auto-select it and cascade all details immediately!
    if (clientPols.length === 1) {
      handlePolicyChange(clientPols[0].id, nextClientId);
      return;
    }

    // If multiple or 0, prefill client defaults
    setData((prev) => ({
      ...prev,
      incident: {
        ...prev.incident,
        clientId: nextClientId,
        policyId: "",
        insurer: client?.preferredInsurer || "",
        driverName: prev.incident.driverName || clientName,
        driverIcNo: prev.incident.driverIcNo || clientIc,
        driverRelationship: "Named Insured / Policyholder",
        lossLocation: prev.incident.lossLocation || clientAddress,
        premiseAddress: prev.incident.premiseAddress || clientAddress,
        patientName: prev.incident.patientName || clientName,
        patientIc: prev.incident.patientIc || clientIc,
        lifeAssuredName: prev.incident.lifeAssuredName || clientName,
        lifeAssuredIc: prev.incident.lifeAssuredIc || clientIc,
        claimantName: isComm && !prev.incident.claimantName ? (client?.businessName || clientName) : prev.incident.claimantName,
        claimantContact: isComm && !prev.incident.claimantContact ? (clientPhone || client?.email || "") : prev.incident.claimantContact,
      },
      details: {
        ...prev.details,
        bankBeneficiary: prev.details.bankBeneficiary || clientName,
        bankName: prev.details.bankName || client?.bankName || "",
        bankAccountNo: prev.details.bankAccountNo || client?.bankAccountNo || client?.bank_account_no || "",
      },
    }));
  };

  // Self-heal & Auto-populate policy details on mount or if fields were blank
  useEffect(() => {
    if (data.incident.clientId && !data.incident.policyId && policies.length > 0) {
      const clientPols = policies.filter((p) => String(p.clientId || p.client_id) === String(data.incident.clientId));
      if (clientPols.length === 1) {
        handlePolicyChange(clientPols[0].id, data.incident.clientId);
      }
    }
  }, [policies, data.incident.clientId]);

  useEffect(() => {
    if (data.incident.policyId && selectedPolicy && (!data.incident.driverIcNo || !data.incident.vehicleRegNo || data.incident.vehicleRegNo === selectedPolicy.planName)) {
      handlePolicyChange(data.incident.policyId, data.incident.clientId);
    }
  }, [selectedPolicy]);

  const update = (section, patch) => {
    setData((prev) => ({
      ...prev,
      [section]: {
        ...prev[section],
        ...patch,
      },
    }));
  };

  const processFiles = (files) => {
    if (!files || !files.length) return;
    Array.from(files).forEach((file) => {
      const reader = new FileReader();
      reader.onload = (event) => {
        const isImg = file.type?.startsWith("image/") || /\.(jpg|jpeg|png|webp|gif|bmp)$/i.test(file.name);
        const newAtt = {
          id: "att_" + Date.now() + "_" + Math.random().toString(36).substr(2, 5),
          name: file.name,
          size: file && typeof file.size === "number" ? (file.size / 1024).toFixed(1) + " KB" : "Unknown size",
          type: file.type || (isImg ? "image/jpeg" : "application/octet-stream"),
          data: event.target.result,
          dataUrl: event.target.result,
          tag: isImg ? "Damage Photo" : "Official Report",
          uploadedAt: new Date().toISOString(),
        };
        setData((prev) => ({
          ...prev,
          notes: {
            ...prev.notes,
            attachments: [...(prev.notes.attachments || []), newAtt],
          },
        }));
      };
      reader.readAsDataURL(file);
    });
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleFileUpload = (e) => {
    processFiles(e.target.files);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragEnter = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget.contains(e.relatedTarget)) return;
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    const dt = e.dataTransfer;
    let filesToProcess = [];

    if (dt.files && dt.files.length > 0) {
      filesToProcess = Array.from(dt.files);
    } else if (dt.items && dt.items.length > 0) {
      for (let i = 0; i < dt.items.length; i++) {
        if (dt.items[i].kind === "file") {
          const file = dt.items[i].getAsFile();
          if (file) filesToProcess.push(file);
        }
      }
    }

    if (filesToProcess.length > 0) {
      processFiles(filesToProcess);
    }
  };

  const removeAttachment = (id) => {
    setData((prev) => ({
      ...prev,
      notes: {
        ...prev.notes,
        attachments: (prev.notes.attachments || []).filter((a) => a.id !== id),
      },
    }));
  };

  const updateAttachmentTag = (id, newTag) => {
    setData((prev) => ({
      ...prev,
      notes: {
        ...prev.notes,
        attachments: (prev.notes.attachments || []).map((a) =>
          a.id === id ? { ...a, tag: newTag } : a
        ),
      },
    }));
  };

  const validate = () => {
    const errs = [];
    if (!data.incident.clientId) errs.push("Policyholder client account is required.");
    if (!data.incident.lossDate) {
      errs.push("Date of loss is required.");
    } else {
      const cleanLoss = extractYmd(data.incident.lossDate);
      if (cleanLoss && cleanLoss > todayStr) {
        errs.push(`Date of Loss / Occurrence cannot be in the future (today is ${formatDisplayDate(todayStr)}).`);
      }
    }

    if (data.incident.reportDate) {
      const cleanReport = extractYmd(data.incident.reportDate);
      if (cleanReport && cleanReport > todayStr) {
        errs.push(`Broker intimation date cannot be in the future (today is ${formatDisplayDate(todayStr)}).`);
      }
      const cleanLoss = extractYmd(data.incident.lossDate);
      if (cleanLoss && cleanReport && cleanReport < cleanLoss) {
        errs.push("Broker intimation date cannot be earlier than Date of Loss.");
      }
    }

    if (data.incident.policeReportDate) {
      const cleanPolice = extractYmd(data.incident.policeReportDate);
      if (cleanPolice && cleanPolice > todayStr) {
        errs.push(`Police report date cannot be in the future (today is ${formatDisplayDate(todayStr)}).`);
      }
    }

    if (!data.incident.description?.trim()) errs.push("Incident & damage description is required.");
    if (!data.details.claimNo) errs.push("Broker Claim Reference # is required.");

    // Financial validation
    const claimAmt = parseFloat(data.details.claimAmount || 0);
    const excess = parseFloat(data.details.excessDeductible || 0);
    const settled = parseFloat(data.details.settledAmount || 0);

    if (data.details.claimAmount && (isNaN(claimAmt) || claimAmt < 0)) {
      errs.push("Gross Claimed Amount must be a valid positive number.");
    }
    if (data.details.excessDeductible && (isNaN(excess) || excess < 0)) {
      errs.push("Policy Excess / Deductible must be a valid positive number.");
    }
    if (data.details.settledAmount && (isNaN(settled) || settled < 0)) {
      errs.push("Settled Amount must be a valid positive number.");
    }
    if (settled > 0 && claimAmt > 0 && settled > claimAmt) {
      errs.push(`Approved / Settled Amount (${fmt(settled)}) cannot exceed Gross Claimed Amount (${fmt(claimAmt)}).`);
    }

    // Email validation
    if (data.details.adjusterEmail && !isValidEmail(data.details.adjusterEmail)) {
      errs.push("Adjuster Official Email format is invalid (e.g. name@adjusterfirm.com).");
    }

    // Phone validation
    if (data.details.adjusterPhone && !isValidPhone(data.details.adjusterPhone)) {
      errs.push("Adjuster Contact Phone is invalid (must be between 7 and 16 digits).");
    }
    if (data.incident.tpContactPhone && !isValidPhone(data.incident.tpContactPhone)) {
      errs.push("Third-Party Phone number is invalid (must be between 7 and 16 digits).");
    }
    if (data.details.workshopPhone && !isValidPhone(data.details.workshopPhone)) {
      errs.push("Workshop Phone number is invalid (must be between 7 and 16 digits).");
    }

    // Follow-up Date validation
    if (data.notes.followUpDate) {
      const followUpClean = extractYmd(data.notes.followUpDate);
      if (followUpClean && followUpClean < todayStr) {
        errs.push(`Next follow-up date cannot be earlier than today (${formatDisplayDate(todayStr)}).`);
      }
    }

    return errs;
  };

  const handleSave = async () => {
    if (isSaving) return;
    const errs = validate();
    if (errs.length > 0) {
      setErrors(errs);
      return;
    }
    setErrors([]);
    setIsSaving(true);

    const client = clients.find((c) => c.id === data.incident.clientId);
    const policy = policies.find((p) => p.id === data.incident.policyId);

    const cleanNum = (val) => {
      if (val === null || val === undefined || val === "") return 0;
      const parsed = parseFloat(String(val).replace(/[^0-9.-]+/g, ""));
      return Number.isFinite(parsed) ? parsed : 0;
    };

    const extraPayload = {
      modality,
      lossTime: data.incident.lossTime,
      incidentType: data.incident.incidentType,
      premiseAddress: data.incident.premiseAddress,
      buildingLoss: cleanNum(data.incident.buildingLoss),
      machineryLoss: cleanNum(data.incident.machineryLoss),
      stockLoss: cleanNum(data.incident.stockLoss),
      businessInterruptionLoss: cleanNum(data.incident.businessInterruptionLoss),
      fireBombaNo: data.incident.fireBombaNo,
      fireStation: data.incident.fireStation,
      claimantName: data.incident.claimantName,
      claimantContact: data.incident.claimantContact,
      claimantSolicitor: data.incident.claimantSolicitor,
      demandDate: data.incident.demandDate,
      demandAmount: cleanNum(data.incident.demandAmount),
      allegationSummary: data.incident.allegationSummary,
      defenseCounsel: data.incident.defenseCounsel,
      vehicleRegNo: data.incident.vehicleRegNo,
      policeReport: {
        hasReport: data.incident.hasPoliceReport,
        policeStation: data.incident.policeStation,
        reportNo: data.incident.policeReportNo,
        reportDate: data.incident.policeReportDate,
      },
      driver: {
        name: data.incident.driverName,
        icNo: data.incident.driverIcNo,
        relationship: data.incident.driverRelationship,
      },
      thirdParty: {
        hasTp: data.incident.hasThirdParty,
        plateNo: data.incident.tpPlateNo,
        insurer: data.incident.tpInsurer,
        contactName: data.incident.tpContactName,
        contactPhone: data.incident.tpContactPhone,
        injurySeverity: data.incident.injurySeverity,
      },
      // Personal Property
      propertyOccupancy: data.incident.propertyOccupancy,
      contentsLoss: cleanNum(data.incident.contentsLoss),
      alternativeLivingExpense: cleanNum(data.incident.alternativeLivingExpense),
      // Medical / Health & PA
      patientName: data.incident.patientName,
      patientIc: data.incident.patientIc,
      patientRelationship: data.incident.patientRelationship,
      hospital: {
        name: data.incident.hospitalName,
        doctor: data.incident.attendingDoctor,
        admissionDate: data.incident.admissionDate,
        dischargeDate: data.incident.dischargeDate,
      },
      mcDays: data.incident.mcDays,
      diagnosisSummary: data.incident.diagnosisSummary,
      roomBoardCharges: cleanNum(data.incident.roomBoardCharges),
      dailyHospitalCash: cleanNum(data.incident.dailyHospitalCash),
      // Travel
      travelDestination: data.incident.travelDestination,
      flightNo: data.incident.flightNo,
      departureDate: data.incident.departureDate,
      returnDate: data.incident.returnDate,
      airlineName: data.incident.airlineName,
      bookingPnr: data.incident.bookingPnr,
      baggageClaimAmount: cleanNum(data.incident.baggageClaimAmount),
      flightDelayHours: data.incident.flightDelayHours,
      // Life / Term
      lifeAssuredName: data.incident.lifeAssuredName,
      lifeAssuredIc: data.incident.lifeAssuredIc,
      beneficiaryName: data.incident.beneficiaryName,
      beneficiaryIc: data.incident.beneficiaryIc,
      beneficiaryPhone: data.incident.beneficiaryPhone,
      beneficiaryEmail: data.incident.beneficiaryEmail,
      beneficiaryRelationship: data.incident.beneficiaryRelationship,
      sumAssuredPayout: cleanNum(data.incident.sumAssuredPayout),
      bonusAccumulated: cleanNum(data.incident.bonusAccumulated),
      loanDeductions: cleanNum(data.incident.loanDeductions),
      // Workforce / WICA Fields
      workerName: data.incident.workerName,
      workerIdNumber: data.incident.workerIdNumber,
      workerDesignation: data.incident.workerDesignation,
      workerMonthlyWages: cleanNum(data.incident.workerMonthlyWages),
      workerInjuryNature: data.incident.workerInjuryNature,
      workerHospital: data.incident.workerHospital,
      workerMcDays: data.incident.workerMcDays,
      workerStatutoryReportNo: data.incident.workerStatutoryReportNo,
      workerPiPoints: cleanNum(data.details.workerPiPoints),
      workerMedicalExpenseIncurred: cleanNum(data.details.workerMedicalExpenseIncurred),
      workerWageReimbursement: cleanNum(data.details.workerWageReimbursement),
      // Marine Cargo Fields
      blAwbNo: data.incident.blAwbNo,
      vesselFlightName: data.incident.vesselFlightName,
      voyageRoute: data.incident.voyageRoute,
      containerSealNo: data.incident.containerSealNo,
      consignmentValue: cleanNum(data.incident.consignmentValue),
      cargoDamageNature: data.incident.cargoDamageNature,
      cargoSurveyLocation: data.incident.cargoSurveyLocation,
      // Engineering & Machinery Fields
      projectTitle: data.incident.projectTitle,
      contractMachineRef: data.incident.contractMachineRef,
      mainContractor: data.incident.mainContractor,
      breakdownCause: data.incident.breakdownCause,
      damagedComponent: data.incident.damagedComponent,
      estimatedRepairCost: cleanNum(data.incident.estimatedRepairCost),
      // Cyber Risk Fields
      cyberIncidentType: data.incident.cyberIncidentType,
      discoveryDateTime: data.incident.discoveryDateTime,
      affectedInfrastructure: data.incident.affectedInfrastructure,
      recordsBreachedCount: cleanNum(data.incident.recordsBreachedCount),
      ransomDemanded: cleanNum(data.incident.ransomDemanded),
      forensicsFirm: data.incident.forensicsFirm,
      pdpcReportRef: data.incident.pdpcReportRef,
      // Bonds & Financial Guarantees Fields
      bondCallingPrincipal: data.incident.bondCallingPrincipal,
      bondPrincipalSolicitor: data.incident.bondPrincipalSolicitor,
      bondProjectTitle: data.incident.bondProjectTitle,
      bondGuaranteedSum: cleanNum(data.incident.bondGuaranteedSum),
      bondAmountCalled: cleanNum(data.incident.bondAmountCalled),
      bondCallGround: data.incident.bondCallGround,
      bondDemandDate: data.incident.bondDemandDate,
      bondLegalStatus: data.incident.bondLegalStatus,
      // Trade Credit & Receivables Fields
      debtorName: data.incident.debtorName,
      debtorCountry: data.incident.debtorCountry,
      debtorTaxId: data.incident.debtorTaxId,
      insuredCreditLimit: cleanNum(data.incident.insuredCreditLimit),
      defaultedInvoicesAmount: cleanNum(data.incident.defaultedInvoicesAmount),
      creditDefaultCause: data.incident.creditDefaultCause,
      firstDefaultDate: data.incident.firstDefaultDate,
      debtRecoveryStatus: data.incident.debtRecoveryStatus,
      // Workshop & Adjuster
      workshop: {
        name: data.details.workshopName,
        phone: data.details.workshopPhone,
        estimateNo: data.details.repairEstimateNo,
      },
      adjusterFirm: data.details.adjusterFirm,
      adjusterPhone: data.details.adjusterPhone,
      adjusterEmail: data.details.adjusterEmail,
      surveyDate: data.details.surveyDate,
      excessDeductible: cleanNum(data.details.excessDeductible),
      adjusterRecommended: cleanNum(data.details.adjusterRecommended),
      settlementBank: {
        paymentMethod: data.details.paymentMethod,
        beneficiary: data.details.bankBeneficiary,
        bankName: data.details.bankName,
        accountNo: data.details.bankAccountNo,
        settlementDate: data.details.settlementDate,
        transactionRef: data.details.transactionRef,
      },
      checklist: data.notes.checklist,
      attachments: data.notes.attachments || [],
    };

    const payload = {
      clientId: data.incident.clientId,
      clientName: getDisplayName(client),
      policyId: data.incident.policyId || "",
      policyNo: policy?.policyNumber || policy?.policyNo || "",
      policyType: data.details.claimType,
      insurer: data.incident.insurer,
      claimNo: data.details.claimNo,
      claimNumber: data.details.claimNo,
      claimType: data.details.claimType,
      claimDate: data.incident.lossDate,
      lossDate: data.incident.lossDate,
      reportDate: data.incident.reportDate,
      lossLocation: data.incident.lossLocation || data.incident.premiseAddress,
      description: data.incident.description,
      claimAmount: cleanNum(data.details.claimAmount),
      amount: cleanNum(data.details.claimAmount),
      settledAmount: cleanNum(data.details.settledAmount),
      filedDate: data.incident.lossDate,
      status: data.details.status,
      adjusterName: data.details.adjusterName,
      carrierClaimRef: data.details.carrierClaimRef,
      brokerNotes: data.notes.brokerNotes,
      nextAction: data.notes.nextAction,
      followUpDate: data.notes.followUpDate,
      remarks: JSON.stringify(extraPayload),
      ...extraPayload,
      createdAt: editingClaim?.createdAt || new Date().toISOString(),
    };

    try {
      if (editingClaim) {
        const updated = { ...editingClaim, ...payload };
        await updateClaim(updated);
      } else {
        const newClaim = { ...payload, id: "claim_" + Date.now() };
        await addClaim(newClaim);
      }

      // Automatically sync uploaded claim documents to client's permanent document archive
      if (data.notes.attachments && data.notes.attachments.length > 0 && data.incident.clientId && typeof updateClient === "function") {
        try {
          const targetClient = clients.find(c => String(c.id) === String(data.incident.clientId));
          if (targetClient) {
            const existingClientDocs = Array.isArray(targetClient.documents) ? targetClient.documents : [];
            const newDocsToSync = data.notes.attachments.map(att => ({
              name: att.name,
              type: att.tag || att.type || "Official Report",
              size: typeof att.size === "number" ? `${(att.size / 1024).toFixed(1)} KB` : (att.size || "Claim File"),
              data: att.data || att.dataUrl || "",
              dataUrl: att.dataUrl || att.data || "",
              source: `Claim (${data.details.claimNo || "FNOL"})`,
              claimNo: data.details.claimNo,
              uploadedAt: att.uploadedAt || new Date().toISOString(),
            })).filter(newDoc => !existingClientDocs.some(ed => ed.name === newDoc.name));

            if (newDocsToSync.length > 0) {
              await updateClient(targetClient.id, {
                documents: [...newDocsToSync, ...existingClientDocs],
              });
            }
          }
        } catch (syncErr) {
          console.warn("[AddClaim] Failed to sync attachments to client.documents", syncErr);
        }
      }

      setSaved(true);
      const isFromClient = policyDraft?.returnPage === "ClientView" || Boolean(prefill);
      setTimeout(() => {
        if (isFromClient) {
          const targetId = prefill || policyDraft?.prefillClientId || data.incident?.clientId;
          if (targetId) {
            useAppStore.setState({ viewingClientId: targetId, activeClientId: targetId });
          }
          const updater = useAppStore.getState().setPolicyDraft;
          if (typeof updater === "function") {
            updater({
              ...policyDraft,
              openTab: policyDraft?.returnTab || "claims",
            });
          }
          setActivePage("ClientView");
        } else {
          setActivePage("ClaimTransactions");
        }
      }, 1200);
    } catch (err) {
      setIsSaving(false);
      console.error("Failed to save claim", err);
      const errMsg = err?.message || (typeof err === "string" ? err : "");
      setErrors([
        errMsg
          ? `Failed to save claim: ${errMsg}`
          : "Failed to save claim to database. Please check all fields and try again.",
      ]);
      try {
        window.scrollTo({ top: 0, behavior: "smooth" });
      } catch {}
    }
  };

  const handleNextStep = () => {
    if (step === 0) {
      if (!data.incident.clientId || !data.incident.lossDate || !data.incident.description?.trim()) {
        setErrors(["Client Account, Date of Loss, and Incident Description are required to proceed."]);
        return;
      }
      const cleanLoss = extractYmd(data.incident.lossDate);
      if (cleanLoss && cleanLoss > todayStr) {
        setErrors([`Date of Loss / Occurrence cannot be in the future (today is ${formatDisplayDate(todayStr)}).`]);
        return;
      }
      if (data.incident.reportDate) {
        const cleanReport = extractYmd(data.incident.reportDate);
        if (cleanReport && cleanReport > todayStr) {
          setErrors([`Broker intimation date cannot be in the future (today is ${formatDisplayDate(todayStr)}).`]);
          return;
        }
        if (cleanLoss && cleanReport && cleanReport < cleanLoss) {
          setErrors(["Broker intimation date cannot be earlier than Date of Loss."]);
          return;
        }
      }
    }
    setErrors([]);
    setStep((s) => s + 1);
  };

  if (saved) {
    const isFromClient = policyDraft?.returnPage === "ClientView" || Boolean(prefill);
    return (
      <div className="flex h-full items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/10 border border-emerald-500/20">
            <Check size={28} className="text-emerald-500" weight="bold" />
          </div>
          <p className="text-base font-semibold text-foreground">
            Claim Notice Saved &amp; Recorded
          </p>
          <p className="text-sm text-muted-foreground">
            {isFromClient
              ? "Redirecting back to client profile claims ledger…"
              : "Redirecting to Claim Transactions register…"}
          </p>
        </div>
      </div>
    );
  }

  const activeCategories = INCIDENT_CATEGORIES[modality] || INCIDENT_CATEGORIES.commercial_property;
  const activeChecklistDefs = MODALITY_CHECKLIST_ITEMS[modality] || MODALITY_CHECKLIST_ITEMS.commercial_property;

  const grossNum = parseFloat(data.details.claimAmount || 0);
  const excessNum = parseFloat(data.details.excessDeductible || 0);
  const netEstimated = Math.max(0, grossNum - excessNum);

  // If no category selected yet for a new claim, show the selection screen
  if (!claimCategory) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-background px-4 py-8">
        <div
          className="flex flex-col items-center gap-6 rounded-2xl border border-border bg-card px-10 py-10 shadow-xl"
          style={{ minWidth: 340, maxWidth: 540 }}
        >
          {/* Icon */}
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <ShieldCheck size={26} weight="duotone" />
          </div>

          {/* Heading */}
          <div className="flex flex-col items-center gap-1.5 text-center">
            <h2 className="text-lg font-semibold text-foreground">What type of claim?</h2>
            <p className="text-xs text-muted-foreground">
              Select the line of business before starting the First Notice of Loss (FNOL)
            </p>
          </div>

          {/* Selection Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full">
            {/* Personal Lines Card */}
            <button
              type="button"
              onClick={() => handlePickCategory("personal")}
              className={`group flex flex-col items-start text-left p-4 rounded-xl border transition-all duration-200 cursor-pointer outline-none ${
                pickedCategory === "personal"
                  ? "bg-primary text-primary-foreground border-primary shadow-md scale-[1.02]"
                  : "bg-background border-border hover:border-primary/50 hover:bg-muted/40 hover:shadow-xs"
              }`}
            >
              <div
                className={`flex h-10 w-10 items-center justify-center rounded-lg mb-3 transition-colors ${
                  pickedCategory === "personal"
                    ? "bg-primary-foreground/20 text-primary-foreground"
                    : "bg-sky-500/15 text-sky-400 group-hover:bg-sky-500 group-hover:text-white"
                }`}
              >
                <User size={20} weight="bold" />
              </div>
              <span
                className={`text-sm font-semibold mb-1 ${
                  pickedCategory === "personal" ? "text-primary-foreground" : "text-foreground"
                }`}
              >
                Personal Lines
              </span>
              <span
                className={`text-xs leading-relaxed ${
                  pickedCategory === "personal" ? "text-primary-foreground/80" : "text-muted-foreground"
                }`}
              >
                Private Motor, Homeowners &amp; Fire, Medical Health &amp; Travel
              </span>
            </button>

            {/* Commercial Lines Card */}
            <button
              type="button"
              onClick={() => handlePickCategory("commercial")}
              className={`group flex flex-col items-start text-left p-4 rounded-xl border transition-all duration-200 cursor-pointer outline-none ${
                pickedCategory === "commercial"
                  ? "bg-primary text-primary-foreground border-primary shadow-md scale-[1.02]"
                  : "bg-background border-border hover:border-primary/50 hover:bg-muted/40 hover:shadow-xs"
              }`}
            >
              <div
                className={`flex h-10 w-10 items-center justify-center rounded-lg mb-3 transition-colors ${
                  pickedCategory === "commercial"
                    ? "bg-primary-foreground/20 text-primary-foreground"
                    : "bg-amber-500/15 text-amber-400 group-hover:bg-amber-500 group-hover:text-white"
                }`}
              >
                <Buildings size={20} weight="bold" />
              </div>
              <span
                className={`text-sm font-semibold mb-1 ${
                  pickedCategory === "commercial" ? "text-primary-foreground" : "text-foreground"
                }`}
              >
                Commercial Lines
              </span>
              <span
                className={`text-xs leading-relaxed ${
                  pickedCategory === "commercial" ? "text-primary-foreground/80" : "text-muted-foreground"
                }`}
              >
                Commercial Property &amp; Fire, Public Liabilities, Machinery &amp; Fleets
              </span>
            </button>
          </div>

          {/* Cancel button */}
          <button
            type="button"
            onClick={handleBackNavigation}
            className="text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors cursor-pointer bg-transparent border-none"
          >
            {policyDraft?.returnPage === "ClientView" || prefill ? "Cancel and return to Client Profile" : "Cancel and return to Claims"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col bg-background overflow-hidden w-full">
      {/* ── Top Header ── */}
      <div className="flex items-center justify-between border-b border-border px-6 py-4 shrink-0 bg-card/40">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleBackNavigation}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground hover:bg-muted cursor-pointer transition-colors"
          >
            <ArrowLeft size={16} />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <p className="text-sm font-semibold text-foreground">
                {editingClaim ? "Edit Insurance Claim" : "New First Notice of Loss (FNOL)"}
              </p>
              <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold ${
                claimCategory === "personal"
                  ? "bg-sky-500/15 text-sky-400 border-sky-500/30"
                  : "bg-amber-500/15 text-amber-400 border-amber-500/30"
              }`}>
                <ModalityIcon size={13} weight="bold" />
                <span>{claimCategory === "personal" ? "Personal Lines" : "Commercial Lines"} · {modalityInfo.label}</span>
              </span>
              {!editingClaim && (
                <button
                  type="button"
                  onClick={() => setClaimCategory(null)}
                  className="text-[11px] font-medium text-muted-foreground hover:text-foreground underline ml-1 cursor-pointer bg-transparent border-none p-0"
                  title="Switch between Personal and Commercial wizard"
                >
                  Change Type
                </button>
              )}
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Intelligent multi-line loss intake, adjuster assessment &amp; cashless claim settlement
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {step > 0 && (
            <button
              type="button"
              onClick={() => setStep((s) => s - 1)}
              className="flex h-9 items-center gap-1.5 rounded-lg border border-border bg-background px-3.5 text-xs font-medium text-foreground hover:bg-muted cursor-pointer"
            >
              <ArrowLeft size={14} /> Back
            </button>
          )}
          {step < STEPS.length - 1 ? (
            <button
              type="button"
              onClick={handleNextStep}
              className="flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary/90 cursor-pointer shadow-sm"
            >
              Next Step <ArrowRight size={14} />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSave}
              className="flex h-9 items-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-600 px-5 text-xs font-semibold text-white cursor-pointer shadow-sm transition-colors"
            >
              <Check size={14} weight="bold" /> Save &amp; Record Claim
            </button>
          )}
        </div>
      </div>

      {/* ── Wizard Step Navigation Bar ── */}
      <div className="flex items-center justify-between border-b border-border/80 px-6 py-2.5 bg-card/20 shrink-0">
        <div className="flex items-center gap-2">
          {STEPS.map((s, idx) => {
            const isActive = step === idx;
            const isCompleted = step > idx;
            return (
              <button
                key={s.key}
                type="button"
                onClick={() => setStep(idx)}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer border ${
                  isActive
                    ? "bg-primary text-primary-foreground border-transparent shadow-xs"
                    : isCompleted
                    ? "bg-muted/60 text-foreground border-border"
                    : "bg-background text-muted-foreground border-border/60 hover:text-foreground"
                }`}
              >
                <span className="w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-bold bg-black/15">
                  {idx + 1}
                </span>
                <span>{s.label.split(". ")[1]}</span>
              </button>
            );
          })}
        </div>
        <div className="text-xs font-mono text-muted-foreground">
          Step {step + 1} of {STEPS.length}
        </div>
      </div>

      {/* ── Body: 100% Full Width Scrollable ── */}
      <div className="flex-1 overflow-y-auto px-6 py-5">
        <div className="w-full flex flex-col gap-5">
          {/* Errors banner */}
          {errors.length > 0 && (
            <div className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 p-4">
              <Warning size={18} className="text-destructive mt-0.5 shrink-0" />
              <div className="text-xs text-destructive">
                <p className="font-semibold mb-1">
                  {errors.some((e) => e.startsWith("Failed to save") || e.startsWith("Database error"))
                    ? "Submission Error"
                    : "Please correct the following fields:"}
                </p>
                <ul className="space-y-0.5 list-disc list-inside">
                  {errors.map((e, i) => (
                    <li key={i}>{e}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {/* ════════════════ STEP 1: INCIDENT & FNOL ════════════════ */}
          {step === 0 && (
            <div className="flex flex-col gap-5">
              {/* Primary Policy & Client Selection Card */}
              <div className="rounded-xl border border-border bg-card p-5 flex flex-col gap-4 shadow-xs">
                <div className="flex items-center gap-2 border-b border-border pb-3">
                  <User size={18} className="text-primary" />
                  <div>
                    <h2 className="text-sm font-semibold text-foreground">
                      Client &amp; Policy Linkage
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      Select the policyholder account and underwritten insurance contract
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Client */}
                  <div>
                    <label className={LABEL_CLS}>
                      Client Account <span className="text-destructive">*</span>
                    </label>
                    <SearchableClientPicker
                      clients={clients}
                      value={data.incident.clientId}
                      onChange={handleClientChange}
                      placeholder="— Search & select client account —"
                    />
                  </div>

                  {/* Policy */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className={LABEL_CLS}>
                        Bound Policy <span className="text-muted-foreground">(Optional / Linkable)</span>
                      </label>
                      {data.incident.policyId && (
                        <span className="text-[10px] font-medium text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 rounded flex items-center gap-1">
                          <Check size={11} weight="bold" /> Linked
                        </span>
                      )}
                    </div>
                    <SearchablePolicyPicker
                      policies={clientPolicies}
                      clientId={data.incident.clientId}
                      value={data.incident.policyId}
                      onChange={handlePolicyChange}
                      placeholder={
                        data.incident.clientId
                          ? "— Select bound policy —"
                          : "Select client account first"
                      }
                      disabled={!data.incident.clientId}
                    />
                  </div>

                  {/* Underwriting Carrier */}
                  <div>
                    <label className={LABEL_CLS}>Underwriting Insurer / Carrier</label>
                    <input
                      className={UNIFORM_FIELD_CLS}
                      placeholder="e.g. Etiqa, Takaful Malaysia, Allianz"
                      value={data.incident.insurer}
                      onChange={(e) => update("incident", { insurer: e.target.value })}
                    />
                  </div>

                  {/* Claim Type / Line of Business Selector */}
                  <div>
                    <label className={LABEL_CLS}>Line of Business / Claim Type</label>
                    <SelectField
                      value={data.details.claimType}
                      onChange={(nextType) => {
                        update("details", { claimType: nextType });
                        const nextMod = resolveClaimModality(null, nextType);
                        const defCat = (INCIDENT_CATEGORIES[nextMod] || INCIDENT_CATEGORIES.commercial_property)[0];
                        update("incident", { incidentType: defCat });
                      }}
                      options={claimCategory === "personal" ? PERSONAL_CLAIM_TYPES : COMMERCIAL_CLAIM_TYPES}
                    />
                  </div>

                  {/* Incident Category */}
                  <div className="md:col-span-2">
                    <label className={LABEL_CLS}>Incident Category / Peril Involved</label>
                    <SelectField
                      value={data.incident.incidentType}
                      onChange={(nextCat) => update("incident", { incidentType: nextCat })}
                      options={activeCategories}
                    />
                  </div>
                </div>
              </div>

              {/* Loss Timing & Location */}
              <div className="rounded-xl border border-border bg-card p-5 flex flex-col gap-4 shadow-xs">
                <div className="flex items-center gap-2 border-b border-border pb-3">
                  <Buildings size={18} className="text-primary" />
                  <div>
                    <h2 className="text-sm font-semibold text-foreground">
                      Loss Event Timing &amp; Incident Narrative
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      When and where the loss occurred and details of the event
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Loss Date */}
                  <div>
                    <label className={LABEL_CLS}>
                      Date of Loss / Occurrence <span className="text-destructive">*</span>
                    </label>
                    <DateField
                      value={data.incident.lossDate}
                      max={todayStr}
                      onChange={(nextDate) => update("incident", { lossDate: nextDate })}
                      invalid={Boolean(!data.incident.lossDate || (extractYmd(data.incident.lossDate) && extractYmd(data.incident.lossDate) > todayStr))}
                    />
                    {data.incident.lossDate && extractYmd(data.incident.lossDate) > todayStr && (
                      <p className="text-[11px] text-destructive font-medium mt-1">
                        Date of Loss cannot be in the future (today is {formatDisplayDate(todayStr)}).
                      </p>
                    )}
                  </div>

                  {/* Loss Time */}
                  <div>
                    <label className={LABEL_CLS}>Approximate Time of Loss</label>
                    <TimePicker
                      value={data.incident.lossTime}
                      onChange={(nextTime) => update("incident", { lossTime: nextTime })}
                    />
                  </div>

                  {/* Report Date */}
                  <div>
                    <label className={LABEL_CLS}>Broker Intimation Date</label>
                    <DateField
                      value={data.incident.reportDate}
                      max={todayStr}
                      min={data.incident.lossDate || ""}
                      onChange={(nextDate) => update("incident", { reportDate: nextDate })}
                      invalid={Boolean(extractYmd(data.incident.reportDate) && (extractYmd(data.incident.reportDate) > todayStr || (extractYmd(data.incident.lossDate) && extractYmd(data.incident.reportDate) < extractYmd(data.incident.lossDate))))}
                    />
                    {data.incident.reportDate && extractYmd(data.incident.reportDate) > todayStr && (
                      <p className="text-[11px] text-destructive font-medium mt-1">
                        Intimation date cannot be in the future (today is {formatDisplayDate(todayStr)}).
                      </p>
                    )}
                    {data.incident.reportDate && data.incident.lossDate && extractYmd(data.incident.reportDate) < extractYmd(data.incident.lossDate) && (
                      <p className="text-[11px] text-amber-500 font-medium mt-1">
                        Intimation date cannot be earlier than Date of Loss.
                      </p>
                    )}
                  </div>

                  {/* Loss Location */}
                  <div className="md:col-span-3">
                    <div className="flex items-center justify-between mb-1">
                      <label className={LABEL_CLS}>
                        {modality === "commercial_property"
                          ? "Insured Facility / Premise Address"
                          : modality === "personal_property"
                          ? "Residential Residence Location"
                          : "Location of Loss / Incident Scene"}
                      </label>
                      {selectedPolicy && (selectedPolicy.riskLocation || selectedPolicy.risk_location || selectedPolicy.riskAddress || selectedPolicy.risk_address) && (
                        <button
                          type="button"
                          onClick={() => {
                            const rLoc = selectedPolicy.riskLocation || selectedPolicy.risk_location || selectedPolicy.riskAddress || selectedPolicy.risk_address || "";
                            update("incident", { lossLocation: rLoc, premiseAddress: rLoc });
                          }}
                          className="text-[10.5px] text-primary hover:underline cursor-pointer bg-transparent border-none p-0 flex items-center gap-1 font-medium"
                        >
                          <Buildings size={12} /> Use Policy Risk Location
                        </button>
                      )}
                    </div>
                    <input
                      className={UNIFORM_FIELD_CLS}
                      placeholder="Exact address, plant floor, warehouse unit, highway km marker, or premises description"
                      value={data.incident.lossLocation}
                      onChange={(e) => update("incident", { lossLocation: e.target.value })}
                    />
                  </div>

                  {/* Incident Description */}
                  <div className="md:col-span-3">
                    <label className={LABEL_CLS}>
                      Incident &amp; Loss Description <span className="text-destructive">*</span>
                    </label>
                    <textarea
                      rows={3}
                      className={TEXTAREA_CLS}
                      placeholder="Provide a clear, detailed narrative of how the loss occurred, root cause, damages sustained, and immediate mitigation actions taken..."
                      value={data.incident.description}
                      onChange={(e) => update("incident", { description: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              {/* ── MODALITY SPECIFIC SECTION: Commercial Property ── */}
              {modality === "commercial_property" && (
                <div className="rounded-xl border border-border bg-card p-5 flex flex-col gap-4 shadow-xs">
                  <div className="flex items-center gap-2 border-b border-border pb-3">
                    <Briefcase size={18} className="text-primary" />
                    <div>
                      <h2 className="text-sm font-semibold text-foreground">
                        Commercial Property &amp; Asset Loss Particulars
                      </h2>
                      <p className="text-xs text-muted-foreground">
                        Breakdown of building, plant machinery, stock in trade, and business interruption
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                    <div>
                      <label className={LABEL_CLS}>Building Structure Loss ({symbol})</label>
                      <input
                        type="number"
                        min="0"
                        className={UNIFORM_FIELD_CLS}
                        placeholder="0.00"
                        value={data.incident.buildingLoss}
                        onChange={(e) => update("incident", { buildingLoss: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Plant &amp; Machinery Loss ({symbol})</label>
                      <input
                        type="number"
                        min="0"
                        className={UNIFORM_FIELD_CLS}
                        placeholder="0.00"
                        value={data.incident.machineryLoss}
                        onChange={(e) => update("incident", { machineryLoss: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Stock &amp; Inventory Loss ({symbol})</label>
                      <input
                        type="number"
                        min="0"
                        className={UNIFORM_FIELD_CLS}
                        placeholder="0.00"
                        value={data.incident.stockLoss}
                        onChange={(e) => update("incident", { stockLoss: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Business Interruption / BI ({symbol})</label>
                      <input
                        type="number"
                        min="0"
                        className={UNIFORM_FIELD_CLS}
                        placeholder="0.00"
                        value={data.incident.businessInterruptionLoss}
                        onChange={(e) => update("incident", { businessInterruptionLoss: e.target.value })}
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className={LABEL_CLS}>{regionalLabels.fireDept} / Police Report Reference</label>
                      <input
                        className={UNIFORM_FIELD_CLS}
                        placeholder={isUs ? "e.g. FD Incident Report # 2026-0889" : "e.g. JBPM/BOMBA-SEL-2026-0889"}
                        value={data.incident.fireBombaNo}
                        onChange={(e) => update("incident", { fireBombaNo: e.target.value })}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className={LABEL_CLS}>Fire Brigade Station / Jurisdiction</label>
                      <input
                        className={UNIFORM_FIELD_CLS}
                        placeholder={isUs ? "e.g. Station 14 / Engine Co. 5" : "e.g. Balai Bomba Subang Jaya"}
                        value={data.incident.fireStation}
                        onChange={(e) => update("incident", { fireStation: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* ── MODALITY SPECIFIC SECTION: Commercial Liability ── */}
              {modality === "commercial_liability" && (
                <div className="rounded-xl border border-border bg-card p-5 flex flex-col gap-4 shadow-xs">
                  <div className="flex items-center gap-2 border-b border-border pb-3">
                    <Scales size={18} className="text-primary" />
                    <div>
                      <h2 className="text-sm font-semibold text-foreground">
                        Third-Party Claimant &amp; Liability Demand
                      </h2>
                      <p className="text-xs text-muted-foreground">
                        Details of aggrieved third-party, demand notice, and legal representation
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className={LABEL_CLS}>Claimant Full Name / Entity</label>
                      <input
                        className={UNIFORM_FIELD_CLS}
                        placeholder="e.g. John Doe / Apex Corp"
                        value={data.incident.claimantName}
                        onChange={(e) => update("incident", { claimantName: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Claimant Contact / Email</label>
                      <input
                        className={UNIFORM_FIELD_CLS}
                        placeholder="+6012... / contact@apex.com"
                        value={data.incident.claimantContact}
                        onChange={(e) => update("incident", { claimantContact: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Claimant Legal Counsel / Solicitor</label>
                      <input
                        className={UNIFORM_FIELD_CLS}
                        placeholder="e.g. Messrs Lee &amp; Partners"
                        value={data.incident.claimantSolicitor}
                        onChange={(e) => update("incident", { claimantSolicitor: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Date First Demand Letter Received</label>
                      <DateField
                        value={data.incident.demandDate}
                        max={todayStr}
                        min={data.incident.lossDate || ""}
                        onChange={(nextDate) => update("incident", { demandDate: nextDate })}
                        invalid={Boolean(extractYmd(data.incident.demandDate) && extractYmd(data.incident.demandDate) > todayStr)}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Formal Demand Amount ({symbol})</label>
                      <input
                        type="number"
                        min="0"
                        className={UNIFORM_FIELD_CLS}
                        placeholder="0.00"
                        value={data.incident.demandAmount}
                        onChange={(e) => update("incident", { demandAmount: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Insurer Assigned Defense Counsel</label>
                      <input
                        className={UNIFORM_FIELD_CLS}
                        placeholder="e.g. Shook Lin &amp; Bok"
                        value={data.incident.defenseCounsel}
                        onChange={(e) => update("incident", { defenseCounsel: e.target.value })}
                      />
                    </div>
                    <div className="md:col-span-3">
                      <label className={LABEL_CLS}>Allegations &amp; Legal Grounds</label>
                      <textarea
                        rows={2}
                        className={TEXTAREA_CLS}
                        placeholder="Summary of claimant's allegations (e.g. slip and fall on premise, defective batch release, breach of professional duty)..."
                        value={data.incident.allegationSummary}
                        onChange={(e) => update("incident", { allegationSummary: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* ── MODALITY SPECIFIC SECTION: Workforce & Workmen's Comp (WICA) ── */}
              {modality === "workforce" && (
                <div className="rounded-xl border border-border bg-card p-5 flex flex-col gap-4 shadow-xs">
                  <div className="flex items-center gap-2 border-b border-border pb-3">
                    <UsersFour size={18} className="text-primary" />
                    <div>
                      <h2 className="text-sm font-semibold text-foreground">
                        Injured Worker &amp; Statutory Compensation Particulars
                      </h2>
                      <p className="text-xs text-muted-foreground">
                        Work Injury Compensation (WICA / Workmen's Comp / Foreign Worker FWCS / SKHPPA)
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                    <div>
                      <label className={LABEL_CLS}>
                        Injured Worker Full Name <span className="text-destructive">*</span>
                      </label>
                      <input
                        className={UNIFORM_FIELD_CLS}
                        placeholder="Worker legal name"
                        value={data.incident.workerName}
                        onChange={(e) => update("incident", { workerName: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>
                        Worker NRIC / FIN / Work Permit #
                      </label>
                      <input
                        className={`${UNIFORM_FIELD_CLS} font-mono`}
                        placeholder="e.g. G1234567X / WP-88992"
                        value={data.incident.workerIdNumber}
                        onChange={(e) => update("incident", { workerIdNumber: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Designation / Trade</label>
                      <input
                        className={UNIFORM_FIELD_CLS}
                        placeholder="e.g. Scaffolder / Welder / Operator"
                        value={data.incident.workerDesignation}
                        onChange={(e) => update("incident", { workerDesignation: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Basic Monthly Wages ({symbol})</label>
                      <input
                        type="number"
                        min="0"
                        className={UNIFORM_FIELD_CLS}
                        placeholder="0.00"
                        value={data.incident.workerMonthlyWages}
                        onChange={(e) => update("incident", { workerMonthlyWages: e.target.value })}
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className={LABEL_CLS}>Nature of Bodily Injury / Diagnosis</label>
                      <input
                        className={UNIFORM_FIELD_CLS}
                        placeholder="e.g. Fracture of right radius / 2nd degree burn / lumbar strain"
                        value={data.incident.workerInjuryNature}
                        onChange={(e) => update("incident", { workerInjuryNature: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Admitting Clinic / Hospital</label>
                      <input
                        className={UNIFORM_FIELD_CLS}
                        placeholder="e.g. General Hospital / Polyclinic"
                        value={data.incident.workerHospital}
                        onChange={(e) => update("incident", { workerHospital: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Certified Medical Leave (MC Days)</label>
                      <input
                        className={UNIFORM_FIELD_CLS}
                        placeholder="e.g. 14 Days"
                        value={data.incident.workerMcDays}
                        onChange={(e) => update("incident", { workerMcDays: e.target.value })}
                      />
                    </div>

                    <div className="sm:col-span-2 md:col-span-4">
                      <label className={LABEL_CLS}>
                        Statutory Safety Notification Ref (MOM iReport / DOSH JKKP 6 / SOCSO)
                      </label>
                      <input
                        className={UNIFORM_FIELD_CLS}
                        placeholder="e.g. MOM-iReport-2026-9902 or DOSH/JKKP6/123"
                        value={data.incident.workerStatutoryReportNo}
                        onChange={(e) => update("incident", { workerStatutoryReportNo: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* ── MODALITY SPECIFIC SECTION: Marine Cargo & Logistics ── */}
              {modality === "marine_cargo" && (
                <div className="rounded-xl border border-border bg-card p-5 flex flex-col gap-4 shadow-xs">
                  <div className="flex items-center gap-2 border-b border-border pb-3">
                    <Anchor size={18} className="text-primary" />
                    <div>
                      <h2 className="text-sm font-semibold text-foreground">
                        Marine Cargo, Consignment &amp; Transit Particulars
                      </h2>
                      <p className="text-xs text-muted-foreground">
                        Carriage documentation, voyage route, container seals, and invoice values
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                    <div>
                      <label className={LABEL_CLS}>
                        Bill of Lading (B/L) / Air Waybill (AWB) #
                      </label>
                      <input
                        className={`${UNIFORM_FIELD_CLS} font-mono`}
                        placeholder="e.g. MAEU982103841 / AWB-081-1234"
                        value={data.incident.blAwbNo}
                        onChange={(e) => update("incident", { blAwbNo: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Carrying Vessel / Flight / Truck Reg</label>
                      <input
                        className={UNIFORM_FIELD_CLS}
                        placeholder="e.g. MV Ever Given V.045E / SQ012"
                        value={data.incident.vesselFlightName}
                        onChange={(e) => update("incident", { vesselFlightName: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Voyage Route (Port of Loading → Discharge)</label>
                      <input
                        className={UNIFORM_FIELD_CLS}
                        placeholder="e.g. Port Klang → Rotterdam"
                        value={data.incident.voyageRoute}
                        onChange={(e) => update("incident", { voyageRoute: e.target.value })}
                      />
                    </div>

                    <div>
                      <label className={LABEL_CLS}>Container # &amp; Seal #</label>
                      <input
                        className={`${UNIFORM_FIELD_CLS} font-mono`}
                        placeholder="e.g. MSKU1234567 / Seal: ML-99120"
                        value={data.incident.containerSealNo}
                        onChange={(e) => update("incident", { containerSealNo: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Commercial Invoice Consignment Value ({symbol})</label>
                      <input
                        type="number"
                        min="0"
                        className={UNIFORM_FIELD_CLS}
                        placeholder="0.00"
                        value={data.incident.consignmentValue}
                        onChange={(e) => update("incident", { consignmentValue: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Survey / Cargo Inspection Location</label>
                      <input
                        className={UNIFORM_FIELD_CLS}
                        placeholder="e.g. Port Klang CFS Warehouse / Consignee Depot"
                        value={data.incident.cargoSurveyLocation}
                        onChange={(e) => update("incident", { cargoSurveyLocation: e.target.value })}
                      />
                    </div>

                    <div className="md:col-span-3">
                      <label className={LABEL_CLS}>Nature of Cargo Damage / Transit Peril</label>
                      <textarea
                        rows={2}
                        className={TEXTAREA_CLS}
                        placeholder="e.g. Seawater ingress causing rust to machinery, container seal breached with short shipment, rough handling puncture..."
                        value={data.incident.cargoDamageNature}
                        onChange={(e) => update("incident", { cargoDamageNature: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* ── MODALITY SPECIFIC SECTION: Engineering, CAR & Machinery ── */}
              {modality === "engineering" && (
                <div className="rounded-xl border border-border bg-card p-5 flex flex-col gap-4 shadow-xs">
                  <div className="flex items-center gap-2 border-b border-border pb-3">
                    <Hammer size={18} className="text-primary" />
                    <div>
                      <h2 className="text-sm font-semibold text-foreground">
                        Engineering Works &amp; Machinery Breakdown Particulars
                      </h2>
                      <p className="text-xs text-muted-foreground">
                        Contractors' All Risks (CAR), Erection All Risks (EAR), and plant machinery breakdown
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                    <div className="sm:col-span-2">
                      <label className={LABEL_CLS}>Project Title / Contract Name</label>
                      <input
                        className={UNIFORM_FIELD_CLS}
                        placeholder="e.g. Construction of 4-Storey Commercial Complex Lot 42"
                        value={data.incident.projectTitle}
                        onChange={(e) => update("incident", { projectTitle: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Machine Serial # / Plant Asset Tag</label>
                      <input
                        className={`${UNIFORM_FIELD_CLS} font-mono`}
                        placeholder="e.g. CAT-320D-SN882910 / Boiler #2"
                        value={data.incident.contractMachineRef}
                        onChange={(e) => update("incident", { contractMachineRef: e.target.value })}
                      />
                    </div>

                    <div>
                      <label className={LABEL_CLS}>Principal / Main Contractor</label>
                      <input
                        className={UNIFORM_FIELD_CLS}
                        placeholder="e.g. Gamuda Berhad / IJM Corp"
                        value={data.incident.mainContractor}
                        onChange={(e) => update("incident", { mainContractor: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Damaged Component / Assembly</label>
                      <input
                        className={UNIFORM_FIELD_CLS}
                        placeholder="e.g. Hydraulic pump cylinder / Main rotor bearing"
                        value={data.incident.damagedComponent}
                        onChange={(e) => update("incident", { damagedComponent: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Estimated OEM Repair / Reinstatement ({symbol})</label>
                      <input
                        type="number"
                        min="0"
                        className={UNIFORM_FIELD_CLS}
                        placeholder="0.00"
                        value={data.incident.estimatedRepairCost}
                        onChange={(e) => update("incident", { estimatedRepairCost: e.target.value })}
                      />
                    </div>

                    <div className="md:col-span-3">
                      <label className={LABEL_CLS}>Root Cause of Breakdown / Structural Failure</label>
                      <textarea
                        rows={2}
                        className={TEXTAREA_CLS}
                        placeholder="e.g. Sudden electrical short circuit causing stator burnout, crane wire rope snap during 20-ton lift, trench collapse post torrential rain..."
                        value={data.incident.breakdownCause}
                        onChange={(e) => update("incident", { breakdownCause: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* ── MODALITY SPECIFIC SECTION: Cyber Risk & Data Breach ── */}
              {modality === "cyber" && (
                <div className="rounded-xl border border-border bg-card p-5 flex flex-col gap-4 shadow-xs">
                  <div className="flex items-center gap-2 border-b border-border pb-3">
                    <ShieldWarning size={18} className="text-primary" />
                    <div>
                      <h2 className="text-sm font-semibold text-foreground">
                        Cyber Incident, Ransomware &amp; Data Breach Particulars
                      </h2>
                      <p className="text-xs text-muted-foreground">
                        Threat taxonomy, compromised infrastructure, extortion, and forensic investigation
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                    <div>
                      <label className={LABEL_CLS}>Cyber Threat Category</label>
                      <input
                        className={UNIFORM_FIELD_CLS}
                        placeholder="e.g. Ransomware / BEC Wire Fraud / SQL Injection"
                        value={data.incident.cyberIncidentType}
                        onChange={(e) => update("incident", { cyberIncidentType: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Incident Discovery Date &amp; Time</label>
                      <input
                        className={UNIFORM_FIELD_CLS}
                        placeholder="e.g. 2026-10-14 03:15 AM UTC"
                        value={data.incident.discoveryDateTime}
                        onChange={(e) => update("incident", { discoveryDateTime: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Appointed DFIR Forensics Team</label>
                      <input
                        className={UNIFORM_FIELD_CLS}
                        placeholder="e.g. Mandiant / CrowdStrike / Kroll"
                        value={data.incident.forensicsFirm}
                        onChange={(e) => update("incident", { forensicsFirm: e.target.value })}
                      />
                    </div>

                    <div>
                      <label className={LABEL_CLS}>Estimated PII / Records Breached</label>
                      <input
                        type="number"
                        min="0"
                        className={UNIFORM_FIELD_CLS}
                        placeholder="e.g. 15000"
                        value={data.incident.recordsBreachedCount}
                        onChange={(e) => update("incident", { recordsBreachedCount: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Ransom Extortion Demanded ({symbol})</label>
                      <input
                        type="number"
                        min="0"
                        className={UNIFORM_FIELD_CLS}
                        placeholder="0.00"
                        value={data.incident.ransomDemanded}
                        onChange={(e) => update("incident", { ransomDemanded: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Privacy Regulator Ref (PDPC / CERT / CSM)</label>
                      <input
                        className={UNIFORM_FIELD_CLS}
                        placeholder="e.g. PDPC-INC-2026-0492"
                        value={data.incident.pdpcReportRef}
                        onChange={(e) => update("incident", { pdpcReportRef: e.target.value })}
                      />
                    </div>

                    <div className="md:col-span-3">
                      <label className={LABEL_CLS}>Affected IT Systems &amp; Cloud Infrastructure</label>
                      <textarea
                        rows={2}
                        className={TEXTAREA_CLS}
                        placeholder="e.g. Primary Active Directory domain controller encrypted, AWS S3 customer bucket exfiltrated, ERP production server offline..."
                        value={data.incident.affectedInfrastructure}
                        onChange={(e) => update("incident", { affectedInfrastructure: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* ── MODALITY SPECIFIC SECTION: Bonds & Financial Guarantees ── */}
              {modality === "bond_surety" && (
                <div className="rounded-xl border border-border bg-card p-5 flex flex-col gap-4 shadow-xs">
                  <div className="flex items-center gap-2 border-b border-border pb-3">
                    <Certificate size={18} className="text-primary" />
                    <div>
                      <h2 className="text-sm font-semibold text-foreground">
                        Performance Bond Call &amp; Guarantee Particulars
                      </h2>
                      <p className="text-xs text-muted-foreground">
                        Principal call on bond, contractor default allegations, and legal notice details
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                    <div>
                      <label className={LABEL_CLS}>
                        Calling Principal / Obligee (Beneficiary) <span className="text-destructive">*</span>
                      </label>
                      <input
                        className={UNIFORM_FIELD_CLS}
                        placeholder="e.g. Government Agency / Project Employer"
                        value={data.incident.bondCallingPrincipal}
                        onChange={(e) => update("incident", { bondCallingPrincipal: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Principal Legal Counsel / Solicitor</label>
                      <input
                        className={UNIFORM_FIELD_CLS}
                        placeholder="e.g. Messrs Allen &amp; Gledhill"
                        value={data.incident.bondPrincipalSolicitor}
                        onChange={(e) => update("incident", { bondPrincipalSolicitor: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Date Demand Notice Received</label>
                      <DateField
                        value={data.incident.bondDemandDate}
                        max={todayStr}
                        min={data.incident.lossDate || ""}
                        onChange={(nextDate) => update("incident", { bondDemandDate: nextDate })}
                        invalid={Boolean(extractYmd(data.incident.bondDemandDate) && extractYmd(data.incident.bondDemandDate) > todayStr)}
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className={LABEL_CLS}>Guaranteed Project Title / Contract Ref</label>
                      <input
                        className={UNIFORM_FIELD_CLS}
                        placeholder="e.g. MRT Line 3 Civil Works Package 2B (Ref: MRT/2026/049)"
                        value={data.incident.bondProjectTitle}
                        onChange={(e) => update("incident", { bondProjectTitle: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Total Bond Guaranteed Sum ({symbol})</label>
                      <input
                        type="number"
                        min="0"
                        className={UNIFORM_FIELD_CLS}
                        placeholder="0.00"
                        value={data.incident.bondGuaranteedSum}
                        onChange={(e) => update("incident", { bondGuaranteedSum: e.target.value })}
                      />
                    </div>

                    <div>
                      <label className={LABEL_CLS}>
                        Demanded Sum Called by Principal ({symbol}) <span className="text-destructive">*</span>
                      </label>
                      <input
                        type="number"
                        min="0"
                        className={`${UNIFORM_FIELD_CLS} font-mono font-bold text-destructive`}
                        placeholder="0.00"
                        value={data.incident.bondAmountCalled}
                        onChange={(e) => update("incident", { bondAmountCalled: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Legal &amp; Injunction Defense Status</label>
                      <input
                        className={UNIFORM_FIELD_CLS}
                        placeholder="e.g. Unconditional Call / Ex-Parte Injunction Restraint"
                        value={data.incident.bondLegalStatus}
                        onChange={(e) => update("incident", { bondLegalStatus: e.target.value })}
                      />
                    </div>
                    <div className="sm:col-span-2 md:col-span-3">
                      <label className={LABEL_CLS}>Ground of Call &amp; Alleged Breach</label>
                      <textarea
                        rows={2}
                        className={TEXTAREA_CLS}
                        placeholder="Details of alleged contractor default (e.g. site abandonment, delay beyond contractual completion date, insolvency, failure to rectify latent defects)..."
                        value={data.incident.bondCallGround}
                        onChange={(e) => update("incident", { bondCallGround: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* ── MODALITY SPECIFIC SECTION: Trade Credit & Receivables ── */}
              {modality === "trade_credit" && (
                <div className="rounded-xl border border-border bg-card p-5 flex flex-col gap-4 shadow-xs">
                  <div className="flex items-center gap-2 border-b border-border pb-3">
                    <TrendUp size={18} className="text-primary" />
                    <div>
                      <h2 className="text-sm font-semibold text-foreground">
                        Trade Credit Default &amp; Bad Debt Particulars
                      </h2>
                      <p className="text-xs text-muted-foreground">
                        Buyer insolvency, overdue trade invoices, credit limits, and debt collection recovery
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                    <div>
                      <label className={LABEL_CLS}>
                        Defaulting Buyer / Corporate Debtor <span className="text-destructive">*</span>
                      </label>
                      <input
                        className={UNIFORM_FIELD_CLS}
                        placeholder="Buyer legal company name"
                        value={data.incident.debtorName}
                        onChange={(e) => update("incident", { debtorName: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Buyer Country / Jurisdiction</label>
                      <input
                        className={UNIFORM_FIELD_CLS}
                        placeholder="e.g. Singapore / United Kingdom / Malaysia"
                        value={data.incident.debtorCountry}
                        onChange={(e) => update("incident", { debtorCountry: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Buyer Tax ID / Registration #</label>
                      <input
                        className={`${UNIFORM_FIELD_CLS} font-mono`}
                        placeholder="e.g. 201829102K / VAT-GB8899"
                        value={data.incident.debtorTaxId}
                        onChange={(e) => update("incident", { debtorTaxId: e.target.value })}
                      />
                    </div>

                    <div>
                      <label className={LABEL_CLS}>Approved Insured Credit Limit ({symbol})</label>
                      <input
                        type="number"
                        min="0"
                        className={UNIFORM_FIELD_CLS}
                        placeholder="0.00"
                        value={data.incident.insuredCreditLimit}
                        onChange={(e) => update("incident", { insuredCreditLimit: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>
                        Total Overdue Invoices Claimed ({symbol}) <span className="text-destructive">*</span>
                      </label>
                      <input
                        type="number"
                        min="0"
                        className={`${UNIFORM_FIELD_CLS} font-mono font-bold text-destructive`}
                        placeholder="0.00"
                        value={data.incident.defaultedInvoicesAmount}
                        onChange={(e) => update("incident", { defaultedInvoicesAmount: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Date of Oldest Unpaid Invoice</label>
                      <DateField
                        value={data.incident.firstDefaultDate}
                        max={todayStr}
                        onChange={(nextDate) => update("incident", { firstDefaultDate: nextDate })}
                      />
                    </div>

                    <div className="sm:col-span-2 md:col-span-3">
                      <label className={LABEL_CLS}>Recovery Action &amp; Debt Collection Status</label>
                      <textarea
                        rows={2}
                        className={TEXTAREA_CLS}
                        placeholder="Steps taken to recover debt (e.g. formal demand letter sent, appointed debt collection agency, legal winding-up petition filed)..."
                        value={data.incident.debtRecoveryStatus}
                        onChange={(e) => update("incident", { debtRecoveryStatus: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* ── MODALITY SPECIFIC SECTION: Motor / Fleet ── */}
              {modality === "motor" && (
                <>
                  {/* Police FIR */}
                  <div className="rounded-xl border border-border bg-card p-5 flex flex-col gap-4 shadow-xs">
                    <div className="flex items-center justify-between border-b border-border pb-3">
                      <div className="flex items-center gap-2">
                        <ShieldCheck size={18} className="text-primary" />
                        <div>
                          <h2 className="text-sm font-semibold text-foreground">
                            {regionalLabels.police} / Official Traffic FIR
                          </h2>
                          <p className="text-xs text-muted-foreground">
                            Statutory authority report verification
                          </p>
                        </div>
                      </div>
                      <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-foreground select-none">
                        <input
                          type="checkbox"
                          checked={data.incident.hasPoliceReport}
                          onChange={(e) => update("incident", { hasPoliceReport: e.target.checked })}
                          className="rounded border-border accent-primary h-4 w-4"
                        />
                        Police Report Lodged
                      </label>
                    </div>

                    {data.incident.hasPoliceReport && (
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
                        <div>
                          <label className={LABEL_CLS}>Police Station / Traffic IPD</label>
                          <input
                            className={UNIFORM_FIELD_CLS}
                            placeholder="e.g. Balai Polis Subang Jaya"
                            value={data.incident.policeStation}
                            onChange={(e) => update("incident", { policeStation: e.target.value })}
                          />
                        </div>
                        <div>
                          <label className={LABEL_CLS}>FIR / Police Report No</label>
                          <input
                            className={UNIFORM_FIELD_CLS}
                            placeholder="e.g. SUBANG/004892/26"
                            value={data.incident.policeReportNo}
                            onChange={(e) => update("incident", { policeReportNo: e.target.value })}
                          />
                        </div>
                        <div>
                          <label className={LABEL_CLS}>Date Lodged</label>
                          <DateField
                            value={data.incident.policeReportDate}
                            max={todayStr}
                            min={data.incident.lossDate || ""}
                            onChange={(nextDate) => update("incident", { policeReportDate: nextDate })}
                            invalid={Boolean(extractYmd(data.incident.policeReportDate) && extractYmd(data.incident.policeReportDate) > todayStr)}
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Driver at Loss */}
                  <div className="rounded-xl border border-border bg-card p-5 flex flex-col gap-4 shadow-xs">
                    <div className="flex items-center gap-2 border-b border-border pb-3">
                      <Car size={18} className="text-primary" />
                      <div>
                        <h2 className="text-sm font-semibold text-foreground">
                          Driver &amp; Insured Vehicle Details
                        </h2>
                        <p className="text-xs text-muted-foreground">
                          Person operating the vehicle at the time of the loss event
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {/* Vehicle Registration No */}
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className={LABEL_CLS}>Vehicle Registration No ({regionalLabels.vehicleReg})</label>
                          {data.incident.vehicleRegNo && (
                            <span className="text-[10px] font-medium text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 rounded flex items-center gap-1">
                              <Check size={11} weight="bold" /> Auto-filled
                            </span>
                          )}
                        </div>
                        <input
                          className={`${UNIFORM_FIELD_CLS} font-mono uppercase font-semibold`}
                          placeholder="e.g. WXY 1234"
                          value={data.incident.vehicleRegNo}
                          onChange={(e) => update("incident", { vehicleRegNo: e.target.value })}
                        />
                        {policyVehicles.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                            <span className="text-[10px] text-muted-foreground">Policy vehicles:</span>
                            {policyVehicles.map((v, i) => {
                              const isSel = (data.incident.vehicleRegNo || "").trim().toUpperCase() === (v.vehicleRegNo || "").trim().toUpperCase();
                              return (
                                <button
                                  key={i}
                                  type="button"
                                  onClick={() => update("incident", { vehicleRegNo: v.vehicleRegNo })}
                                  className={`px-2 py-0.5 rounded text-[11px] font-mono transition-all cursor-pointer border ${
                                    isSel
                                      ? "bg-primary text-primary-foreground border-primary font-bold shadow-xs"
                                      : "bg-muted/40 text-muted-foreground border-border hover:bg-muted hover:text-foreground"
                                  }`}
                                >
                                  {v.vehicleRegNo} {v.makeModel ? `(${v.makeModel})` : ""}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* Driver Full Name */}
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className={LABEL_CLS}>Driver Full Name</label>
                          {data.incident.driverName && (
                            <span className="text-[10px] font-medium text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 rounded flex items-center gap-1">
                              <Check size={11} weight="bold" /> Auto-filled
                            </span>
                          )}
                        </div>
                        <input
                          className={UNIFORM_FIELD_CLS}
                          placeholder="Enter driver's name"
                          value={data.incident.driverName}
                          onChange={(e) => update("incident", { driverName: e.target.value })}
                        />
                      </div>

                      {/* Driver MyKad / NRIC / License No */}
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className={LABEL_CLS}>Driver {regionalLabels.id} / License No</label>
                          {data.incident.driverIcNo && (
                            <span className="text-[10px] font-medium text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 rounded flex items-center gap-1">
                              <Check size={11} weight="bold" /> Verified ID
                            </span>
                          )}
                        </div>
                        <input
                          className={`${UNIFORM_FIELD_CLS} font-mono`}
                          placeholder={`Driver ${regionalLabels.id} or License #`}
                          value={data.incident.driverIcNo}
                          onChange={(e) => update("incident", { driverIcNo: e.target.value })}
                        />
                      </div>

                      {/* Named Driver Schedule Quick-Picker */}
                      {policyDrivers.length > 0 && (
                        <div className="md:col-span-3 -mt-1 p-2.5 rounded-lg bg-muted/20 border border-border/60 flex flex-col gap-1.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1.5">
                              <User size={13} className="text-primary" />
                              Named Driver Schedule ({policyDrivers.length}):
                            </span>
                            <span className="text-[10px] text-muted-foreground">Click a driver to auto-assign all fields</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            {policyDrivers.map((d, i) => {
                              const isSel = (data.incident.driverName || "").trim().toLowerCase() === (d.name || "").trim().toLowerCase();
                              return (
                                <button
                                  key={i}
                                  type="button"
                                  onClick={() => {
                                    update("incident", {
                                      driverName: d.name,
                                      driverIcNo: d.icNo,
                                      driverRelationship: d.relationship || "Named Insured / Policyholder",
                                    });
                                  }}
                                  className={`px-2.5 py-1 rounded-lg text-xs transition-all cursor-pointer border flex items-center gap-2 ${
                                    isSel
                                      ? "bg-primary text-primary-foreground border-primary font-semibold shadow-xs"
                                      : "bg-card text-muted-foreground border-border hover:border-primary/40 hover:text-foreground hover:bg-muted/40"
                                  }`}
                                >
                                  <span className="font-medium">{d.name}</span>
                                  {d.icNo && <span className="opacity-80 font-mono text-[11px]">({d.icNo})</span>}
                                  {d.relationship && (
                                    <span className={`text-[10px] px-1.5 py-0.2 rounded font-medium ${
                                      isSel ? "bg-white/20 text-white" : "bg-muted text-muted-foreground"
                                    }`}>
                                      {d.relationship}
                                    </span>
                                  )}
                                  {isSel && <Check size={12} weight="bold" />}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      <div className="md:col-span-3">
                        <label className={LABEL_CLS}>Relationship to Insured</label>
                        <SelectField
                          value={data.incident.driverRelationship}
                          onChange={(nextRel) => update("incident", { driverRelationship: nextRel })}
                          options={DRIVER_RELATIONSHIPS}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Third Party */}
                  <div className="rounded-xl border border-border bg-card p-5 flex flex-col gap-4 shadow-xs">
                    <div className="flex items-center justify-between border-b border-border pb-3">
                      <div className="flex items-center gap-2">
                        <User size={18} className="text-primary" />
                        <div>
                          <h2 className="text-sm font-semibold text-foreground">
                            Third-Party Vehicles &amp; Injuries
                          </h2>
                          <p className="text-xs text-muted-foreground">
                            Involvement of other vehicles, property, or casualties
                          </p>
                        </div>
                      </div>
                      <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-foreground select-none">
                        <input
                          type="checkbox"
                          checked={data.incident.hasThirdParty}
                          onChange={(e) => update("incident", { hasThirdParty: e.target.checked })}
                          className="rounded border-border accent-primary h-4 w-4"
                        />
                        Third-Party Involved
                      </label>
                    </div>

                    {data.incident.hasThirdParty ? (
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
                        <div>
                          <label className={LABEL_CLS}>Third-Party Vehicle Reg / Plate</label>
                          <input
                            className={UNIFORM_FIELD_CLS}
                            placeholder="e.g. VAA 1234"
                            value={data.incident.tpPlateNo}
                            onChange={(e) => update("incident", { tpPlateNo: e.target.value })}
                          />
                        </div>
                        <div>
                          <label className={LABEL_CLS}>Third-Party Insurer</label>
                          <input
                            className={UNIFORM_FIELD_CLS}
                            placeholder="e.g. Allianz / Zurich"
                            value={data.incident.tpInsurer}
                            onChange={(e) => update("incident", { tpInsurer: e.target.value })}
                          />
                        </div>
                        <div>
                          <label className={LABEL_CLS}>Bodily Injury Severity</label>
                          <SelectField
                            value={data.incident.injurySeverity}
                            onChange={(nextSev) => update("incident", { injurySeverity: nextSev })}
                            options={INJURY_SEVERITIES}
                          />
                        </div>
                        <div>
                          <label className={LABEL_CLS}>Third-Party Contact Person</label>
                          <input
                            className={UNIFORM_FIELD_CLS}
                            placeholder="Third party driver name"
                            value={data.incident.tpContactName}
                            onChange={(e) => update("incident", { tpContactName: e.target.value })}
                          />
                        </div>
                        <div>
                          <label className={LABEL_CLS}>Third-Party Phone Number</label>
                          <input
                            className={UNIFORM_FIELD_CLS}
                            placeholder="e.g. +6012 345 6789"
                            value={data.incident.tpContactPhone}
                            onChange={(e) => update("incident", { tpContactPhone: e.target.value })}
                          />
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground italic">
                        No third-party damage or third-party vehicle involved in this incident.
                      </p>
                    )}
                  </div>
                </>
              )}

              {/* ── MODALITY SPECIFIC SECTION: Personal Property / Dwelling ── */}
              {modality === "personal_property" && (
                <div className="rounded-xl border border-border bg-card p-5 flex flex-col gap-4 shadow-xs">
                  <div className="flex items-center gap-2 border-b border-border pb-3">
                    <House size={18} className="text-primary" />
                    <div>
                      <h2 className="text-sm font-semibold text-foreground">
                        Residential Residence &amp; Property Loss Particulars
                      </h2>
                      <p className="text-xs text-muted-foreground">
                        Breakdown of dwelling structure, furniture, domestic contents, and alternative living costs
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                    <div className="sm:col-span-2">
                      <label className={LABEL_CLS}>Property Occupancy Status</label>
                      <SelectField
                        value={data.incident.propertyOccupancy}
                        onChange={(nextOcc) => update("incident", { propertyOccupancy: nextOcc })}
                        options={PROPERTY_OCCUPANCY_TYPES}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Building Structure Loss ({symbol})</label>
                      <input
                        type="number"
                        min="0"
                        className={UNIFORM_FIELD_CLS}
                        placeholder="0.00"
                        value={data.incident.buildingLoss}
                        onChange={(e) => update("incident", { buildingLoss: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Household Contents Loss ({symbol})</label>
                      <input
                        type="number"
                        min="0"
                        className={UNIFORM_FIELD_CLS}
                        placeholder="0.00"
                        value={data.incident.contentsLoss}
                        onChange={(e) => update("incident", { contentsLoss: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Alternative Living Costs ({symbol})</label>
                      <input
                        type="number"
                        min="0"
                        className={UNIFORM_FIELD_CLS}
                        placeholder="0.00"
                        value={data.incident.alternativeLivingExpense}
                        onChange={(e) => update("incident", { alternativeLivingExpense: e.target.value })}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className={LABEL_CLS}>{regionalLabels.fireDept} / Police Incident Ref</label>
                      <input
                        className={UNIFORM_FIELD_CLS}
                        placeholder={isUs ? "e.g. FD Incident Report # or Police Case #" : "e.g. JBPM/BOMBA-SEL-2026-0889 or Police FIR #"}
                        value={data.incident.fireBombaNo}
                        onChange={(e) => update("incident", { fireBombaNo: e.target.value })}
                      />
                    </div>
                    <div className="sm:col-span-1">
                      <label className={LABEL_CLS}>Fire Brigade / Police Station</label>
                      <input
                        className={UNIFORM_FIELD_CLS}
                        placeholder="Station jurisdiction name"
                        value={data.incident.fireStation}
                        onChange={(e) => update("incident", { fireStation: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* ── MODALITY SPECIFIC SECTION: Health / Medical & PA ── */}
              {modality === "health_accident" && (
                <div className="rounded-xl border border-border bg-card p-5 flex flex-col gap-4 shadow-xs">
                  <div className="flex items-center gap-2 border-b border-border pb-3">
                    <FirstAid size={18} className="text-primary" />
                    <div>
                      <h2 className="text-sm font-semibold text-foreground">
                        Patient &amp; Hospitalization Particulars
                      </h2>
                      <p className="text-xs text-muted-foreground">
                        Inpatient admission, attending medical specialist, and recovery details
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className={LABEL_CLS}>Patient Full Name</label>
                      <input
                        className={UNIFORM_FIELD_CLS}
                        placeholder="Enter patient name"
                        value={data.incident.patientName}
                        onChange={(e) => update("incident", { patientName: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Patient {regionalLabels.id}</label>
                      <input
                        className={UNIFORM_FIELD_CLS}
                        placeholder={`Patient ${regionalLabels.id}`}
                        value={data.incident.patientIc}
                        onChange={(e) => update("incident", { patientIc: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Relationship to Insured</label>
                      <SelectField
                        value={data.incident.patientRelationship}
                        onChange={(nextRel) => update("incident", { patientRelationship: nextRel })}
                        options={PATIENT_RELATIONSHIPS}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Hospital / Medical Center</label>
                      <input
                        className={UNIFORM_FIELD_CLS}
                        placeholder="e.g. Sunway Medical Centre, Gleneagles"
                        value={data.incident.hospitalName}
                        onChange={(e) => update("incident", { hospitalName: e.target.value })}
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className={LABEL_CLS}>Attending Physician / Surgeon</label>
                        {isUs && (
                          <button
                            type="button"
                            onClick={handleNpiLookup}
                            disabled={npiLookupLoading}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-primary hover:underline cursor-pointer"
                            title="Query CMS NPPES National Provider Identifier Registry"
                          >
                            <ShieldCheck size={12} weight="bold" />
                            <span>{npiLookupLoading ? "Searching NPI..." : "CMS NPI Lookup"}</span>
                          </button>
                        )}
                      </div>
                      <input
                        className={UNIFORM_FIELD_CLS}
                        placeholder={isUs ? "Dr. Name or 10-digit NPI" : "Dr. Name & Specialty"}
                        value={data.incident.attendingDoctor}
                        onChange={(e) => update("incident", { attendingDoctor: e.target.value })}
                      />
                      {npiSearchOpen && npiResults && (
                        <div className="mt-1.5 p-2 rounded-md bg-card border border-border shadow-lg z-50 flex flex-col gap-1 max-h-48 overflow-y-auto">
                          <div className="flex items-center justify-between text-[11px] text-muted-foreground pb-1 border-b border-border">
                            <span>CMS Verified Providers ({npiResults.length})</span>
                            <button type="button" onClick={() => setNpiSearchOpen(false)} className="text-muted-foreground hover:text-foreground">✕</button>
                          </div>
                          {npiResults.length === 0 ? (
                            <span className="text-xs text-muted-foreground py-2 text-center">No matching licensed NPI provider found.</span>
                          ) : (
                            npiResults.map((p) => (
                              <button
                                key={p.npi}
                                type="button"
                                onClick={() => selectNpiProvider(p)}
                                className="text-left p-1.5 rounded hover:bg-primary/10 transition-colors text-xs flex flex-col gap-0.5 cursor-pointer"
                              >
                                <span className="font-semibold text-foreground">{p.providerName}</span>
                                <span className="text-[10px] text-muted-foreground">NPI: {p.npi} • {p.taxonomy} ({p.city}, {p.state})</span>
                              </button>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Medical Leave (MC) Duration</label>
                      <input
                        className={UNIFORM_FIELD_CLS}
                        placeholder="e.g. 14 Days"
                        value={data.incident.mcDays}
                        onChange={(e) => update("incident", { mcDays: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Admission Date</label>
                      <DateField
                        value={data.incident.admissionDate}
                        max={todayStr}
                        min={data.incident.lossDate || ""}
                        onChange={(nextDate) => update("incident", { admissionDate: nextDate })}
                        invalid={Boolean(extractYmd(data.incident.admissionDate) && extractYmd(data.incident.admissionDate) > todayStr)}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Discharge Date</label>
                      <DateField
                        value={data.incident.dischargeDate}
                        min={data.incident.admissionDate || data.incident.lossDate || ""}
                        onChange={(nextDate) => update("incident", { dischargeDate: nextDate })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Clinical Diagnosis / Procedure</label>
                      <input
                        className={UNIFORM_FIELD_CLS}
                        placeholder="e.g. Acute Appendectomy / Fracture"
                        value={data.incident.diagnosisSummary}
                        onChange={(e) => update("incident", { diagnosisSummary: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* ── MODALITY SPECIFIC SECTION: Travel & Baggage ── */}
              {modality === "travel" && (
                <div className="rounded-xl border border-border bg-card p-5 flex flex-col gap-4 shadow-xs">
                  <div className="flex items-center gap-2 border-b border-border pb-3">
                    <Airplane size={18} className="text-primary" />
                    <div>
                      <h2 className="text-sm font-semibold text-foreground">
                        Travel Flight &amp; Itinerary Particulars
                      </h2>
                      <p className="text-xs text-muted-foreground">
                        Destination, airline carrier, flight delay, and baggage disruption details
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                    <div>
                      <label className={LABEL_CLS}>Travel Destination (Country / City)</label>
                      <input
                        className={UNIFORM_FIELD_CLS}
                        placeholder="e.g. Tokyo, Japan / London, UK"
                        value={data.incident.travelDestination}
                        onChange={(e) => update("incident", { travelDestination: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Airline / Transport Carrier</label>
                      <input
                        className={UNIFORM_FIELD_CLS}
                        placeholder="e.g. Malaysia Airlines, Singapore Airlines"
                        value={data.incident.airlineName}
                        onChange={(e) => update("incident", { airlineName: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Flight # / Booking PNR</label>
                      <input
                        className={`${UNIFORM_FIELD_CLS} font-mono`}
                        placeholder="e.g. MH078 / 6XYZ89"
                        value={data.incident.flightNo || data.incident.bookingPnr}
                        onChange={(e) => update("incident", { flightNo: e.target.value, bookingPnr: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Departure Date</label>
                      <DateField
                        value={data.incident.departureDate}
                        onChange={(nextDate) => update("incident", { departureDate: nextDate })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Scheduled Return Date</label>
                      <DateField
                        value={data.incident.returnDate}
                        onChange={(nextDate) => update("incident", { returnDate: nextDate })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Flight Delay Duration (Hours)</label>
                      <input
                        className={UNIFORM_FIELD_CLS}
                        placeholder="e.g. 8 Hours"
                        value={data.incident.flightDelayHours}
                        onChange={(e) => update("incident", { flightDelayHours: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* ── MODALITY SPECIFIC SECTION: Life & Term Insurance ── */}
              {modality === "life_term" && (
                <div className="rounded-xl border border-border bg-card p-5 flex flex-col gap-4 shadow-xs">
                  <div className="flex items-center gap-2 border-b border-border pb-3">
                    <Heart size={18} className="text-primary" />
                    <div>
                      <h2 className="text-sm font-semibold text-foreground">
                        Life Assured &amp; Beneficiary Nominee Particulars
                      </h2>
                      <p className="text-xs text-muted-foreground">
                        Details of life assured, legal beneficiaries, and claim nomination particulars
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                    <div>
                      <label className={LABEL_CLS}>Life Assured Full Name</label>
                      <input
                        className={UNIFORM_FIELD_CLS}
                        placeholder="Enter life assured name"
                        value={data.incident.lifeAssuredName}
                        onChange={(e) => update("incident", { lifeAssuredName: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Life Assured {regionalLabels.id}</label>
                      <input
                        className={UNIFORM_FIELD_CLS}
                        placeholder={`${regionalLabels.id} number`}
                        value={data.incident.lifeAssuredIc}
                        onChange={(e) => update("incident", { lifeAssuredIc: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Beneficiary / Nominee Legal Name</label>
                      <input
                        className={UNIFORM_FIELD_CLS}
                        placeholder="Legal claimant full name"
                        value={data.incident.beneficiaryName}
                        onChange={(e) => update("incident", { beneficiaryName: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Beneficiary {regionalLabels.id}</label>
                      <input
                        className={UNIFORM_FIELD_CLS}
                        placeholder={`Beneficiary ${regionalLabels.id}`}
                        value={data.incident.beneficiaryIc}
                        onChange={(e) => update("incident", { beneficiaryIc: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Beneficiary Relationship</label>
                      <SelectField
                        value={data.incident.beneficiaryRelationship}
                        onChange={(nextRel) => update("incident", { beneficiaryRelationship: nextRel })}
                        options={BENEFICIARY_RELATIONSHIPS}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Beneficiary Contact Phone</label>
                      <input
                        className={UNIFORM_FIELD_CLS}
                        placeholder="+6012... / contact phone"
                        value={data.incident.beneficiaryPhone}
                        onChange={(e) => update("incident", { beneficiaryPhone: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ════════════════ STEP 2: FINANCIALS & SETTLEMENT ════════════════ */}
          {step === 1 && (
            <div className="flex flex-col gap-5">
              {/* Financial Claim Breakdown */}
              <div className="rounded-xl border border-border bg-card p-5 flex flex-col gap-4 shadow-xs">
                <div className="flex items-center gap-2 border-b border-border pb-3">
                  <CurrencyDollar size={18} className="text-primary" />
                  <div>
                    <h2 className="text-sm font-semibold text-foreground">
                      Financial Reserve &amp; Claim Schedule
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      Claim reference, loss amount, deductible excess, and settlement figures
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Claim No */}
                  <div>
                    <label className={LABEL_CLS}>
                      Broker Claim Reference # <span className="text-destructive">*</span>
                    </label>
                    <input
                      className={`${UNIFORM_FIELD_CLS} font-mono font-bold text-primary`}
                      value={data.details.claimNo}
                      onChange={(e) => update("details", { claimNo: e.target.value })}
                    />
                  </div>

                  {/* Carrier Claim Ref */}
                  <div>
                    <label className={LABEL_CLS}>Insurer Claim Reference #</label>
                    <input
                      className={UNIFORM_FIELD_CLS}
                      placeholder="Carrier reference number"
                      value={data.details.carrierClaimRef}
                      onChange={(e) => update("details", { carrierClaimRef: e.target.value })}
                    />
                  </div>

                  {/* Status */}
                  <div>
                    <label className={LABEL_CLS}>Claim Status</label>
                    <SelectField
                      value={data.details.status}
                      onChange={(nextStatus) => update("details", { status: nextStatus })}
                      options={STATUS_OPTIONS}
                    />
                  </div>

                  {/* Gross Claim Amount */}
                  <div>
                    <label className={LABEL_CLS}>Gross Claimed Amount ({symbol})</label>
                    <input
                      type="number"
                      min="0"
                      className={`${UNIFORM_FIELD_CLS} font-mono font-bold`}
                      placeholder="0.00"
                      value={data.details.claimAmount}
                      onChange={(e) => update("details", { claimAmount: e.target.value })}
                    />
                  </div>

                  {/* Deductible */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className={LABEL_CLS}>Policy Excess / Deductible ({symbol})</label>
                      {data.details.excessDeductible && (
                        <span className="text-[10px] font-medium text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 rounded flex items-center gap-1">
                          <Check size={11} weight="bold" /> Policy Terms
                        </span>
                      )}
                    </div>
                    <input
                      type="number"
                      min="0"
                      className={`${UNIFORM_FIELD_CLS} font-mono`}
                      placeholder="0.00"
                      value={data.details.excessDeductible}
                      onChange={(e) => update("details", { excessDeductible: e.target.value })}
                    />
                  </div>

                  {/* Final Settled Amount */}
                  <div>
                    <label className={LABEL_CLS}>Approved / Settled Amount ({symbol})</label>
                    <input
                      type="number"
                      min="0"
                      className={`${UNIFORM_FIELD_CLS} font-mono font-bold text-emerald-400`}
                      placeholder="0.00"
                      value={data.details.settledAmount}
                      onChange={(e) => update("details", { settledAmount: e.target.value })}
                    />
                  </div>
                </div>

                {/* Mathematical Clarity Callout */}
                {grossNum > 0 && (
                  <div className="flex items-center justify-between p-3 rounded-lg bg-primary/10 border border-primary/20 text-xs mt-1">
                    <span className="text-muted-foreground">
                      Estimated Net Payout (Gross Claimed − Deductible):
                    </span>
                    <span className="font-mono font-bold text-primary text-sm">
                      {fmt(netEstimated)}
                    </span>
                  </div>
                )}
              </div>

              {/* ── MODALITY SPECIFIC ASSESSMENT CARDS ── */}

              {/* Motor: Workshop Assessment */}
              {modality === "motor" && (
                <div className="rounded-xl border border-border bg-card p-5 flex flex-col gap-4 shadow-xs">
                  <div className="flex items-center gap-2 border-b border-border pb-3">
                    <Wrench size={18} className="text-primary" />
                    <div>
                      <h2 className="text-sm font-semibold text-foreground">
                        Authorized Workshop &amp; Repair Assessment
                      </h2>
                      <p className="text-xs text-muted-foreground">
                        Panel workshop quotation, estimate reference, and repair survey
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className={LABEL_CLS}>Authorized Repair Workshop</label>
                        {data.details.workshopName && (
                          <span className="text-[10px] font-medium text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 rounded flex items-center gap-1">
                            <Check size={11} weight="bold" /> Insurer Endorsed
                          </span>
                        )}
                      </div>
                      <input
                        className={UNIFORM_FIELD_CLS}
                        placeholder="e.g. Federal Auto / Cycle &amp; Carriage"
                        value={data.details.workshopName}
                        onChange={(e) => update("details", { workshopName: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Workshop Phone Number</label>
                      <input
                        className={UNIFORM_FIELD_CLS}
                        placeholder="e.g. +603 7956 8899"
                        value={data.details.workshopPhone}
                        onChange={(e) => update("details", { workshopPhone: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Repair Estimate / Quotation #</label>
                      <input
                        className={`${UNIFORM_FIELD_CLS} font-mono`}
                        placeholder="e.g. EST-2026-0988"
                        value={data.details.repairEstimateNo}
                        onChange={(e) => update("details", { repairEstimateNo: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Workshop Inspection Date</label>
                      <DateField
                        value={data.details.surveyDate}
                        onChange={(nextDate) => update("details", { surveyDate: nextDate })}
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className={LABEL_CLS}>Adjuster / Workshop Approved Net Repair ({symbol})</label>
                      <input
                        type="number"
                        min="0"
                        className={`${UNIFORM_FIELD_CLS} font-mono font-bold text-emerald-400`}
                        placeholder="0.00"
                        value={data.details.adjusterRecommended}
                        onChange={(e) => update("details", { adjusterRecommended: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Commercial, Marine, Engineering, Bond & Credit: Adjuster Survey */}
              {(modality === "commercial_property" ||
                modality === "commercial_liability" ||
                modality === "personal_property" ||
                modality === "engineering" ||
                modality === "marine_cargo" ||
                modality === "bond_surety" ||
                modality === "trade_credit") && (
                <div className="rounded-xl border border-border bg-card p-5 flex flex-col gap-4 shadow-xs">
                  <div className="flex items-center gap-2 border-b border-border pb-3">
                    <Wrench size={18} className="text-primary" />
                    <div>
                      <h2 className="text-sm font-semibold text-foreground">
                        Loss Adjuster &amp; Professional Survey Assessment
                      </h2>
                      <p className="text-xs text-muted-foreground">
                        Independent loss assessment, site inspection survey, and contact particulars
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className={LABEL_CLS}>Adjusting Firm / Survey Agency</label>
                      <input
                        className={UNIFORM_FIELD_CLS}
                        placeholder="e.g. Crawford &amp; Company / McLarens"
                        value={data.details.adjusterFirm}
                        onChange={(e) => update("details", { adjusterFirm: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Lead Adjuster / Surveyor Name</label>
                      <input
                        className={UNIFORM_FIELD_CLS}
                        placeholder="Name of loss adjuster"
                        value={data.details.adjusterName}
                        onChange={(e) => update("details", { adjusterName: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Adjuster Contact Phone</label>
                      <input
                        className={UNIFORM_FIELD_CLS}
                        placeholder="e.g. +6012 889 9900"
                        value={data.details.adjusterPhone}
                        onChange={(e) => update("details", { adjusterPhone: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Adjuster Official Email</label>
                      <input
                        type="email"
                        className={UNIFORM_FIELD_CLS}
                        placeholder="adjuster@crawco.com"
                        value={data.details.adjusterEmail}
                        onChange={(e) => update("details", { adjusterEmail: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Site Inspection / Survey Date</label>
                      <DateField
                        value={data.details.surveyDate}
                        onChange={(nextDate) => update("details", { surveyDate: nextDate })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Adjuster Recommended Sum ({symbol})</label>
                      <input
                        type="number"
                        min="0"
                        className={`${UNIFORM_FIELD_CLS} font-mono`}
                        placeholder="0.00"
                        value={data.details.adjusterRecommended}
                        onChange={(e) => update("details", { adjusterRecommended: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Workforce / WICA: Statutory Disability Assessment & Wages */}
              {modality === "workforce" && (
                <div className="rounded-xl border border-border bg-card p-5 flex flex-col gap-4 shadow-xs">
                  <div className="flex items-center gap-2 border-b border-border pb-3">
                    <UsersFour size={18} className="text-primary" />
                    <div>
                      <h2 className="text-sm font-semibold text-foreground">
                        Statutory Disability Assessment &amp; Wage Compensation (WICA / WC)
                      </h2>
                      <p className="text-xs text-muted-foreground">
                        Permanent Incapacity (PI) points, medical expenses reimbursement, and MC wages
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className={LABEL_CLS}>Permanent Incapacity (PI) % Points</label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        className={UNIFORM_FIELD_CLS}
                        placeholder="e.g. 15%"
                        value={data.details.workerPiPoints}
                        onChange={(e) => update("details", { workerPiPoints: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Medical Treatment Incurred ({symbol})</label>
                      <input
                        type="number"
                        min="0"
                        className={UNIFORM_FIELD_CLS}
                        placeholder="0.00"
                        value={data.details.workerMedicalExpenseIncurred}
                        onChange={(e) => update("details", { workerMedicalExpenseIncurred: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Temporary Incapacity MC Wages ({symbol})</label>
                      <input
                        type="number"
                        min="0"
                        className={UNIFORM_FIELD_CLS}
                        placeholder="0.00"
                        value={data.details.workerWageReimbursement}
                        onChange={(e) => update("details", { workerWageReimbursement: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Health & PA: Hospital Schedule */}
              {modality === "health_accident" && (
                <div className="rounded-xl border border-border bg-card p-5 flex flex-col gap-4 shadow-xs">
                  <div className="flex items-center gap-2 border-b border-border pb-3">
                    <FirstAid size={18} className="text-primary" />
                    <div>
                      <h2 className="text-sm font-semibold text-foreground">
                        Hospital Treatment &amp; Cashless Settlement Schedule
                      </h2>
                      <p className="text-xs text-muted-foreground">
                        Inpatient charges, daily hospital cash income, and deductible co-takaful
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className={LABEL_CLS}>Inpatient Room &amp; Board Charges ({symbol})</label>
                      <input
                        type="number"
                        min="0"
                        className={UNIFORM_FIELD_CLS}
                        placeholder="0.00"
                        value={data.incident.roomBoardCharges}
                        onChange={(e) => update("incident", { roomBoardCharges: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Daily Hospital Cash Income Benefit ({symbol})</label>
                      <input
                        type="number"
                        min="0"
                        className={UNIFORM_FIELD_CLS}
                        placeholder="0.00"
                        value={data.incident.dailyHospitalCash}
                        onChange={(e) => update("incident", { dailyHospitalCash: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Recommended Hospital Payout ({symbol})</label>
                      <input
                        type="number"
                        min="0"
                        className={`${UNIFORM_FIELD_CLS} font-mono font-bold text-emerald-400`}
                        placeholder="0.00"
                        value={data.details.adjusterRecommended}
                        onChange={(e) => update("details", { adjusterRecommended: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Travel: Disruption Breakdown */}
              {modality === "travel" && (
                <div className="rounded-xl border border-border bg-card p-5 flex flex-col gap-4 shadow-xs">
                  <div className="flex items-center gap-2 border-b border-border pb-3">
                    <Airplane size={18} className="text-primary" />
                    <div>
                      <h2 className="text-sm font-semibold text-foreground">
                        Travel Delay &amp; Baggage Reimbursement Schedule
                      </h2>
                      <p className="text-xs text-muted-foreground">
                        Baggage loss, flight delay compensation, and overseas medical fees
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className={LABEL_CLS}>Baggage Loss / Damage Value ({symbol})</label>
                      <input
                        type="number"
                        min="0"
                        className={UNIFORM_FIELD_CLS}
                        placeholder="0.00"
                        value={data.incident.baggageClaimAmount}
                        onChange={(e) => update("incident", { baggageClaimAmount: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Flight Delay Compensation ({symbol})</label>
                      <input
                        type="number"
                        min="0"
                        className={UNIFORM_FIELD_CLS}
                        placeholder="0.00"
                        value={data.details.adjusterRecommended}
                        onChange={(e) => update("details", { adjusterRecommended: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Net Approved Travel Reimbursement ({symbol})</label>
                      <input
                        type="number"
                        min="0"
                        className={`${UNIFORM_FIELD_CLS} font-mono font-bold text-emerald-400`}
                        placeholder="0.00"
                        value={data.details.settledAmount}
                        onChange={(e) => update("details", { settledAmount: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Life / Term: Sum Assured Payout */}
              {modality === "life_term" && (
                <div className="rounded-xl border border-border bg-card p-5 flex flex-col gap-4 shadow-xs">
                  <div className="flex items-center gap-2 border-b border-border pb-3">
                    <Heart size={18} className="text-primary" />
                    <div>
                      <h2 className="text-sm font-semibold text-foreground">
                        Life Policy Sum Assured &amp; Payout Breakdown
                      </h2>
                      <p className="text-xs text-muted-foreground">
                        Basic sum assured benefit, accumulated bonuses, and policy loan deductions
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className={LABEL_CLS}>Basic Sum Assured Payout ({symbol})</label>
                      <input
                        type="number"
                        min="0"
                        className={`${UNIFORM_FIELD_CLS} font-mono`}
                        placeholder="0.00"
                        value={data.incident.sumAssuredPayout}
                        onChange={(e) => update("incident", { sumAssuredPayout: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Accumulated Reversionary Bonuses ({symbol})</label>
                      <input
                        type="number"
                        min="0"
                        className={`${UNIFORM_FIELD_CLS} font-mono`}
                        placeholder="0.00"
                        value={data.incident.bonusAccumulated}
                        onChange={(e) => update("incident", { bonusAccumulated: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLS}>Outstanding Policy Loan Deductions ({symbol})</label>
                      <input
                        type="number"
                        min="0"
                        className={`${UNIFORM_FIELD_CLS} font-mono`}
                        placeholder="0.00"
                        value={data.incident.loanDeductions}
                        onChange={(e) => update("incident", { loanDeductions: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Settlement Payout Routing */}
              <div className="rounded-xl border border-border bg-card p-5 flex flex-col gap-4 shadow-xs">
                <div className="flex items-center gap-2 border-b border-border pb-3">
                  <CurrencyDollar size={18} className="text-emerald-500" />
                  <div>
                    <h2 className="text-sm font-semibold text-foreground">
                      Direct Payout &amp; Settlement Routing
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      Banking remittance particulars for claim disbursement
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="md:col-span-3">
                    <label className={LABEL_CLS}>Disbursement Payout Method</label>
                    <SelectField
                      value={data.details.paymentMethod}
                      onChange={(nextMethod) => update("details", { paymentMethod: nextMethod })}
                      options={PAYMENT_METHODS}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLS}>Beneficiary Name</label>
                    <input
                      className={UNIFORM_FIELD_CLS}
                      placeholder="Account holder name"
                      value={data.details.bankBeneficiary}
                      onChange={(e) => update("details", { bankBeneficiary: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLS}>Bank Name</label>
                    <input
                      className={UNIFORM_FIELD_CLS}
                      placeholder="e.g. Maybank, CIMB, DBS"
                      value={data.details.bankName}
                      onChange={(e) => update("details", { bankName: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLS}>Bank Account / IBAN #</label>
                    <input
                      className={`${UNIFORM_FIELD_CLS} font-mono`}
                      placeholder="Account or IBAN number"
                      value={data.details.bankAccountNo}
                      onChange={(e) => update("details", { bankAccountNo: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLS}>Settlement Payout Date</label>
                    <DateField
                      value={data.details.settlementDate}
                      max={todayStr}
                      min={data.incident.lossDate || ""}
                      onChange={(nextDate) => update("details", { settlementDate: nextDate })}
                      invalid={Boolean(extractYmd(data.details.settlementDate) && extractYmd(data.details.settlementDate) > todayStr)}
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className={LABEL_CLS}>Payment Voucher / Transaction Reference</label>
                    <input
                      className={`${UNIFORM_FIELD_CLS} font-mono`}
                      placeholder="e.g. TXN-2026-08994"
                      value={data.details.transactionRef}
                      onChange={(e) => update("details", { transactionRef: e.target.value })}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ════════════════ STEP 3: CHECKLIST, FILES & REVIEW ════════════════ */}
          {step === 2 && (
            <div className="flex flex-col gap-5">
              {/* Statutory Checklist Card */}
              <div className="rounded-xl border border-border bg-card p-5 flex flex-col gap-4 shadow-xs">
                <div className="flex items-center gap-2 border-b border-border pb-3">
                  <CheckSquare size={18} className="text-primary" />
                  <div>
                    <h2 className="text-sm font-semibold text-foreground">
                      Statutory Document Checklist
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      Required compliance documents for {modalityInfo.label} claim submission
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {activeChecklistDefs.map((item) => {
                    const isChecked = Boolean(data.notes.checklist[item.key]);
                    return (
                      <label
                        key={item.key}
                        onClick={() => {
                          update("notes", {
                            checklist: {
                              ...data.notes.checklist,
                              [item.key]: !isChecked,
                            },
                          });
                        }}
                        className={`flex items-center gap-3 p-3 rounded-lg border transition-colors cursor-pointer select-none ${
                          isChecked
                            ? "bg-primary/10 border-primary/40 text-foreground"
                            : "bg-background border-border text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <div
                          className={`w-5 h-5 rounded flex items-center justify-center border shrink-0 transition-colors ${
                            isChecked
                              ? "bg-primary text-primary-foreground border-transparent"
                              : "border-border bg-muted/40"
                          }`}
                        >
                          {isChecked && <Check size={13} weight="bold" />}
                        </div>
                        <span className="text-xs font-medium">{item.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* ── File Attachments & Loss Photo Evidence Gallery with Native + Desktop Drag & Drop ── */}
              <div
                onDragOver={handleDragOver}
                onDragEnter={handleDragEnter}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={`rounded-xl border bg-card p-5 flex flex-col gap-4 shadow-xs transition-colors ${
                  isDragging ? "border-primary ring-2 ring-primary/20 bg-primary/5" : "border-border"
                }`}
              >
                <div className="flex items-center justify-between border-b border-border pb-3">
                  <div className="flex items-center gap-2">
                    <Paperclip size={18} className="text-primary" />
                    <div>
                      <h2 className="text-sm font-semibold text-foreground">
                        Loss Photos, Scene Evidence &amp; Attached Documents
                      </h2>
                      <p className="text-xs text-muted-foreground">
                        Attach photographs of damage, site inspection pictures, police/fire department reports, and invoices
                      </p>
                    </div>
                  </div>

                  <label className="flex items-center gap-1.5 rounded-lg bg-primary/10 hover:bg-primary/20 border border-primary/30 px-3 py-1.5 text-xs font-semibold text-primary transition-colors cursor-pointer">
                    <UploadSimple size={14} weight="bold" /> Upload Photo / Document
                    <input
                      type="file"
                      multiple
                      accept="image/*,.pdf,.doc,.docx,.xlsx,.xls"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                  </label>
                </div>

                {/* Upload Dropzone */}
                {(!data.notes.attachments || data.notes.attachments.length === 0) ? (
                  <div
                    className={`relative flex flex-col items-center justify-center p-8 rounded-xl border-2 border-dashed transition-all text-center group ${
                      isDragging
                        ? "border-primary bg-primary/10 scale-[0.99]"
                        : "border-border hover:border-primary/60 bg-background/50 hover:bg-muted/30"
                    }`}
                  >
                    {/* Native invisible file input for 100% reliable OS drop & click across all platforms */}
                    <input
                      type="file"
                      multiple
                      accept="image/*,.pdf,.doc,.docx,.xlsx,.xls"
                      onChange={handleFileUpload}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                    />
                    <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center text-primary mb-3 group-hover:scale-110 transition-transform pointer-events-none">
                      <UploadSimple size={24} weight="bold" />
                    </div>
                    <p className="text-sm font-semibold text-foreground mb-1 pointer-events-none">
                      {isDragging ? "Drop files to upload now" : "Click to upload or drag & drop loss photos & files"}
                    </p>
                    <p className="text-xs text-muted-foreground max-w-sm pointer-events-none">
                      Supports JPG, PNG, WebP loss photos, PDF official reports, contractor repair quotations, and invoices
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                    {data.notes.attachments.map((att) => {
                      const isImg = att.type?.startsWith("image/") || att.dataUrl?.startsWith("data:image/");
                      return (
                        <div
                          key={att.id}
                          className="group relative rounded-xl border border-border bg-background flex flex-col transition-all hover:border-primary/50 hover:shadow-md"
                        >
                          {/* Top Thumbnail Preview with its own overflow-hidden */}
                          <div className="relative w-full h-36 bg-muted/40 flex items-center justify-center overflow-hidden rounded-t-xl border-b border-border">
                            {isImg ? (
                              <img
                                src={att.dataUrl}
                                alt={att.name}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 cursor-pointer"
                                onClick={() => setPreviewImage(att)}
                              />
                            ) : (
                              <div className="flex flex-col items-center gap-1.5 text-muted-foreground p-3 text-center">
                                <FilePdf size={36} className="text-primary" />
                                <span className="text-[11px] font-mono line-clamp-1">{att.name}</span>
                              </div>
                            )}

                            {/* Hover Quick Actions */}
                            <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                              {isImg && (
                                <button
                                  type="button"
                                  onClick={() => setPreviewImage(att)}
                                  className="w-8 h-8 rounded-lg bg-white/20 hover:bg-white/40 text-white flex items-center justify-center backdrop-blur-sm transition-colors cursor-pointer"
                                  title="View Full Size"
                                >
                                  <Eye size={16} weight="bold" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => removeAttachment(att.id)}
                                className="w-8 h-8 rounded-lg bg-red-500/80 hover:bg-red-500 text-white flex items-center justify-center backdrop-blur-sm transition-colors cursor-pointer"
                                title="Delete Attachment"
                              >
                                <Trash size={16} weight="bold" />
                              </button>
                            </div>
                          </div>

                          {/* Card Meta & Custom Unclipped Popover Tag Select */}
                          <div className="p-3 flex flex-col gap-2">
                            <div className="flex items-center justify-between gap-1">
                              <p className="text-xs font-semibold text-foreground truncate" title={att.name}>
                                {att.name}
                              </p>
                              <span className="text-[10px] font-mono text-muted-foreground shrink-0">
                                {att.size}
                              </span>
                            </div>

                            {/* Custom Design System Tag Popover */}
                            <div className="flex items-center gap-1">
                              <Tag size={12} className="text-muted-foreground shrink-0" />
                              <EvidenceTagSelect
                                value={att.tag || "Damage Photo"}
                                onChange={(nextTag) => updateAttachmentTag(att.id, nextTag)}
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}

                    {/* Add More Drop Tile with transparent native input overlay */}
                    <div
                      className={`relative h-full min-h-[180px] rounded-xl border-2 border-dashed transition-all flex flex-col items-center justify-center gap-2 text-muted-foreground hover:text-foreground cursor-pointer p-4 ${
                        isDragging
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border hover:border-primary/60 bg-background/40 hover:bg-muted/30"
                      }`}
                    >
                      <input
                        type="file"
                        multiple
                        accept="image/*,.pdf,.doc,.docx,.xlsx,.xls"
                        onChange={handleFileUpload}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                      />
                      <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary pointer-events-none">
                        <UploadSimple size={20} weight="bold" />
                      </div>
                      <span className="text-xs font-semibold pointer-events-none">
                        {isDragging ? "Drop files to add" : "Upload More Files"}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Internal Broker Notes & Follow-up */}
              <div className="rounded-xl border border-border bg-card p-5 flex flex-col gap-4 shadow-xs">
                <div className="flex items-center gap-2 border-b border-border pb-3">
                  <FileText size={18} className="text-primary" />
                  <div>
                    <h2 className="text-sm font-semibold text-foreground">
                      Internal Broker Notes &amp; Next Action
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      Action items, follow-up dates, and adjuster diary entries
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className={LABEL_CLS}>Next Follow-up Date</label>
                    <DateField
                      value={data.notes.followUpDate}
                      min={todayStr}
                      onChange={(nextDate) => update("notes", { followUpDate: nextDate })}
                      invalid={Boolean(data.notes.followUpDate && extractYmd(data.notes.followUpDate) < todayStr)}
                    />
                    {data.notes.followUpDate && extractYmd(data.notes.followUpDate) < todayStr && (
                      <p className="text-[11px] text-amber-500 font-medium mt-1">
                        Next follow-up date cannot be earlier than today ({formatDisplayDate(todayStr)}).
                      </p>
                    )}
                  </div>
                  <div>
                    <label className={LABEL_CLS}>Pending Next Action</label>
                    <input
                      className={UNIFORM_FIELD_CLS}
                      placeholder={isUs ? "e.g. Awaiting Fire Dept report / Chasing adjuster preliminary" : "e.g. Awaiting Bomba report / Chasing adjuster preliminary"}
                      value={data.notes.nextAction}
                      onChange={(e) => update("notes", { nextAction: e.target.value })}
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className={LABEL_CLS}>Internal Broker Claim Notes</label>
                    <textarea
                      rows={3}
                      className={TEXTAREA_CLS}
                      placeholder="Internal chronological notes for this claim..."
                      value={data.notes.brokerNotes}
                      onChange={(e) => update("notes", { brokerNotes: e.target.value })}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── Sticky Bottom Footer Navigation Bar ── */}
      <div className="flex items-center justify-between border-t border-border px-6 py-3 shrink-0 bg-card/70 backdrop-blur-md">
        <button
          type="button"
          onClick={handleBackNavigation}
          className="flex h-9 items-center gap-1.5 rounded-lg border border-border bg-background px-3.5 text-xs font-semibold text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer transition-colors"
        >
          <X size={14} /> Cancel
        </button>

        <div className="text-xs text-muted-foreground font-medium hidden sm:block">
          Step {step + 1} of {STEPS.length} ·{" "}
          <span className="text-foreground font-semibold">
            {STEPS[step].label.split(". ")[1]}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {step > 0 && (
            <button
              type="button"
              onClick={() => setStep((s) => s - 1)}
              className="flex h-9 items-center gap-1.5 rounded-lg border border-border bg-background px-3.5 text-xs font-semibold text-foreground hover:bg-muted cursor-pointer transition-colors"
            >
              <ArrowLeft size={14} /> Back
            </button>
          )}
          {step < STEPS.length - 1 ? (
            <button
              type="button"
              onClick={handleNextStep}
              className="flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary/90 cursor-pointer shadow-sm transition-all"
            >
              Next Step <ArrowRight size={14} />
            </button>
          ) : (
            <button
              type="button"
              disabled={isSaving}
              onClick={handleSave}
              className={`flex h-9 items-center gap-1.5 rounded-lg px-5 text-xs font-semibold text-white shadow-sm transition-colors whitespace-nowrap ${
                isSaving
                  ? "bg-emerald-600/60 cursor-not-allowed opacity-80"
                  : "bg-emerald-500 hover:bg-emerald-600 cursor-pointer"
              }`}
            >
              {isSaving ? (
                <>
                  <CircleNotch size={14} className="animate-spin" /> Saving Claim...
                </>
              ) : (
                <>
                  <Check size={14} weight="bold" /> Save &amp; Record Claim
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* ── Image Lightbox Preview Modal ── */}
      {previewImage && (
        <div
          onClick={() => setPreviewImage(null)}
          className="fixed inset-0 z-[300] flex items-center justify-center bg-black/80 backdrop-blur-md p-6 animate-in fade-in duration-200"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-4xl max-h-[90vh] flex flex-col bg-card border border-border rounded-2xl overflow-hidden shadow-2xl"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-border bg-card shrink-0">
              <div className="flex items-center gap-2">
                <FileImage size={18} className="text-primary" />
                <span className="text-sm font-semibold text-foreground truncate max-w-md">
                  {previewImage.name}
                </span>
                <span className="rounded bg-primary/10 border border-primary/20 px-2 py-0.5 text-[10px] font-semibold text-primary">
                  {previewImage.tag || "Damage Photo"}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                className="w-8 h-8 rounded-lg hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
              >
                <X size={16} />
              </button>
            </div>
            <div className="flex-1 overflow-auto p-4 flex items-center justify-center bg-black/40">
              <img
                src={previewImage.dataUrl}
                alt={previewImage.name}
                className="max-h-[75vh] max-w-full object-contain rounded-lg shadow-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}