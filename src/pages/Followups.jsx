import { useState, useMemo, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import {
  Phone,
  EnvelopeSimple,
  Handshake,
  ArrowsClockwise,
  FileText,
  FolderSimple,
  PushPin,
  MagnifyingGlass,
  PencilSimple,
  Trash,
  Plus,
  CalendarBlank,
  WarningCircle,
  CheckCircle,
  CaretDown,
  Check,
  WhatsappLogo,
  Clock,
  ClipboardText,
  X,
  User,
  Sparkle,
  Calendar,
  Tag,
  DotsThreeVertical,
} from "@phosphor-icons/react";
import useAppStore from "../store/useAppStore";
import { cleanProspectName } from "../utils/leadParser.js";
import {
  selectOverdueFollowups,
  selectPendingFollowups,
} from "../lib/kpiSelectors";
import { useDebounce } from "../hooks/useDebounce";
import {
  KPICard,
  Pagination,
  RowsSelect,
  SearchBar,
  FilterTabs,
  ClientAvatar,
  CustomSelect,
  TableShell,
  TableCheckbox,
  EmptyState,
  ColumnPicker,
} from "../components/ui/TableUI";
import DateField, { extractYmd } from "../components/ui/DateField";
import { openExternalUrl } from "../utils/openExternalUrl.js";
import { formatDateHuman } from "../utils/formatDate.js";
import { exportCsv } from "../utils/exportCsv.js";

// ─── Column Definitions ───────────────────────────────────────────────────────
export const FOLLOWUP_COLUMNS = [
  { id: "rownum", label: "#" },
  { id: "client", label: "Client / Prospect" },
  { id: "type", label: "Type" },
  { id: "policy", label: "Related Policy" },
  { id: "agenda", label: "Agenda / Note" },
  { id: "priority", label: "Priority" },
  { id: "dueDate", label: "Due Date" },
  { id: "status", label: "Status" },
  { id: "actions", label: "Actions" },
];

export const COMPACT_FOLLOWUP_COLUMNS = [
  "rownum",
  "client",
  "type",
  "agenda",
  "priority",
  "dueDate",
  "status",
  "actions",
];

export const WIDE_FOLLOWUP_COLUMNS = [
  "rownum",
  "client",
  "type",
  "policy",
  "agenda",
  "priority",
  "dueDate",
  "status",
  "actions",
];

export const DEFAULT_FOLLOWUP_COLUMNS = COMPACT_FOLLOWUP_COLUMNS;

// ─── Constants ────────────────────────────────────────────────────────────────
const TYPES = [
  "Call",
  "Email",
  "Meeting",
  "Renewal Reminder",
  "Claim Follow-up",
  "Document Collection",
  "Other",
];

const PRIORITIES = ["High", "Medium", "Low"];
const FILTERS = ["All", "Today", "Pending", "Overdue", "Done"];

const TYPE_ICON = {
  Call: Phone,
  Email: EnvelopeSimple,
  Meeting: Handshake,
  "Renewal Reminder": ArrowsClockwise,
  "Claim Follow-up": FileText,
  "Document Collection": FolderSimple,
  Other: PushPin,
};

// Priority tokens (CSS-var safe)
const PRIORITY_STYLE = {
  High: { color: "var(--color-error,#ef4444)", bg: "rgba(239,68,68,.1)" },
  Medium: { color: "var(--color-gold,#f59e0b)", bg: "rgba(245,158,11,.1)" },
  Low: { color: "var(--color-success,#22c55e)", bg: "rgba(34,197,94,.1)" },
};

// ─── Shared Dropdown (Sel) ───────────────────────────────────────────────────
function Sel({ value, onChange, options, placeholder = "Select..." }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const ref = useRef(null);
  const searchInputRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setSearch("");
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const keyHandler = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    document.addEventListener("keydown", keyHandler);
    if (options.length > 7) {
      setTimeout(() => searchInputRef.current?.focus(), 50);
    }
    return () => {
      document.removeEventListener("mousedown", handler);
    };
  }, [open, options?.length]);

  const safeOptions = useMemo(() => {
    if (!Array.isArray(options)) return [];
    return options.filter((o) => o !== null && o !== undefined);
  }, [options]);

  const currentLabel = (() => {
    if (!value) return "";
    const found =
      safeOptions.find((opt) =>
        typeof opt === "string" ? opt === value : opt?.value === value
      ) || null;
    if (!found) return "";
    return typeof found === "string" ? found : (found?.label ?? "");
  })();

  const filteredOptions = useMemo(() => {
    if (!search.trim()) return safeOptions;
    const q = search.toLowerCase();
    return safeOptions.filter((opt) => {
      const label = typeof opt === "string" ? opt : opt?.label;
      return String(label ?? "").toLowerCase().includes(q);
    });
  }, [safeOptions, search]);

  const showSearch = safeOptions.length > 7;

  return (
    <div ref={ref} className="relative" style={{ minWidth: 160 }}>
      <button
        type="button"
        onClick={() => setOpen((p) => !p)}
        className="w-full flex items-center justify-between gap-2 px-3 py-2 bg-background border border-border rounded-lg text-sm text-foreground cursor-pointer hover:border-primary transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <span
          className={`truncate ${
            !currentLabel ? "text-muted-foreground" : ""
          }`}
        >
          {currentLabel || placeholder}
        </span>
        <CaretDown
          size={12}
          className="text-muted-foreground shrink-0 transition-transform duration-200"
          style={{ transform: open ? "rotate(180deg)" : "rotate(0deg)" }}
        />
      </button>

      {open && (
        <div className="absolute z-50 mt-1.5 w-full bg-card border border-border rounded-xl shadow-lg overflow-hidden py-1 flex flex-col gap-1 max-h-64">
          {showSearch && (
            <div className="p-1.5 border-b border-border/60">
              <div className="flex items-center bg-background border border-border rounded-md px-2 h-7.5">
                <MagnifyingGlass size={13} className="text-muted-foreground shrink-0 mr-1.5" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search..."
                  className="w-full bg-transparent text-xs text-foreground placeholder:text-muted-foreground outline-none border-none"
                />
              </div>
            </div>
          )}
          <div className="overflow-y-auto max-h-48">
            {filteredOptions.length === 0 ? (
              <div className="py-3 text-center text-xs text-muted-foreground">No matches found</div>
            ) : (
              filteredOptions.map((opt, idx) => {
                const label = typeof opt === "string" ? opt : opt?.label;
                const val = typeof opt === "string" ? opt : opt?.value;
                const isActive = val === value;
                return (
                  <button
                    key={`${val}-${idx}`}
                    type="button"
                    onClick={() => {
                      onChange(val);
                      setOpen(false);
                    }}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 text-sm cursor-pointer transition-colors text-left hover:bg-secondary border-none bg-transparent"
                    style={{
                      background: isActive
                        ? "color-mix(in srgb, hsl(var(--primary)) 12%, transparent)"
                        : "transparent",
                      color: isActive ? "hsl(var(--primary))" : "var(--foreground)",
                      fontWeight: isActive ? 600 : 400,
                    }}
                  >
                    <span className="truncate">{label}</span>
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

function isOverdue(dateStr, done) {
  if (done || !dateStr) return false;
  return new Date(dateStr) < new Date(new Date().toDateString());
}

// ─── Quick Timing & Note Helpers ─────────────────────────────────────────────
const DATE_PRESETS = [
  { label: "Today", days: 0 },
  { label: "Tomorrow", days: 1 },
  { label: "In 3 Days", days: 3 },
  { label: "Next Week", days: 7 },
  { label: "In 2 Weeks", days: 14 },
];

function applyDateOffset(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

const NOTE_TEMPLATES = [
  "Discuss policy renewal & coverage terms",
  "Collect vehicle grant & IC copy",
  "Follow up on quotation proposal",
  "Check claim status & documents",
];

// ─── Custom Follow-up Type Selector with Phosphor Icons ─────────────────────
function TypeSelect({ value, onChange }) {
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

  const CurrentIcon = TYPE_ICON[value] || PushPin;

  return (
    <div ref={ref} className="relative w-full">
      <button
        type="button"
        onClick={() => setOpen((p) => !p)}
        className="w-full flex items-center justify-between gap-2 px-3 py-2 bg-background border border-border rounded-lg text-sm text-foreground cursor-pointer hover:border-primary transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <div className="flex items-center gap-2 truncate">
          <CurrentIcon size={15} className="text-primary shrink-0" weight="bold" />
          <span className="truncate font-medium">{value || "Select type"}</span>
        </div>
        <CaretDown size={12} className={`text-muted-foreground transition-transform ${open ? "rotate-180 text-primary" : ""}`} />
      </button>

      {open && (
        <div
          className="absolute left-0 right-0 top-full mt-1.5 bg-card border border-border/80 rounded-xl shadow-xl z-[120] py-1 max-h-56 overflow-y-auto"
          style={{ backgroundColor: "hsl(var(--card))" }}
        >
          {TYPES.map((type) => {
            const Icon = TYPE_ICON[type] || PushPin;
            const isActive = type === value;
            return (
              <button
                key={type}
                type="button"
                onClick={() => {
                  onChange(type);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-xs cursor-pointer transition-colors text-left border-none ${
                  isActive ? "bg-primary/10 text-primary font-semibold" : "text-foreground hover:bg-muted bg-transparent"
                }`}
              >
                <div className="flex items-center gap-2 truncate">
                  <Icon size={14} className={isActive ? "text-primary" : "text-muted-foreground"} />
                  <span>{type}</span>
                </div>
                {isActive && <Check size={12} weight="bold" className="shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── High-Performance Searchable Client Picker (1,000+ Accounts) ─────────────
function ClientSearchSelect({
  value,
  onChange,
  clients = [],
  leads = [],
  placeholder = "Search & select client by name, phone, or ID (1,000+ accounts)...",
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [categoryTab, setCategoryTab] = useState("all");
  const containerRef = useRef(null);
  const searchInputRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    setTimeout(() => searchInputRef.current?.focus(), 40);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  // Normalized client & lead accounts
  const normalizedData = useMemo(() => {
    const clientItems = clients.map((c) => {
      const name =
        c.fullName ||
        c.displayName ||
        c.businessName ||
        c.clientName ||
        c.name ||
        `${c.firstName || ""} ${c.lastName || ""}`.trim() ||
        "Unknown Client";
      const clientNumber = c.clientNumber || c.clientNo || "";
      const phone = c.phone || c.mobile || c.contactPhone || "";
      const email = c.email || c.contactEmail || "";
      const type = c.clientType || (c.businessName ? "Commercial Lines" : "Personal Lines");
      return {
        id: c.id,
        value: c.id,
        name,
        clientNumber,
        phone,
        email,
        type,
        isLead: false,
        raw: c,
      };
    });

    const leadItems = leads.map((l) => {
      const name = cleanProspectName(l.name) || l.name || "Prospect";
      const clientNumber = l.leadNumber || "Lead";
      const phone = l.phone || "";
      const email = l.email || "";
      const type = l.lineOfBusiness ? `${l.lineOfBusiness} Lead` : "Inbound Lead";
      return {
        id: l.id,
        value: l.id,
        name,
        clientNumber,
        phone,
        email,
        type,
        isLead: true,
        raw: l,
      };
    });

    return {
      all: [...clientItems, ...leadItems],
      clients: clientItems,
      leads: leadItems,
    };
  }, [clients, leads]);

  // Selected item lookup
  const selectedItem = useMemo(() => {
    if (!value) return null;
    return normalizedData.all.find((item) => String(item.id) === String(value)) || null;
  }, [value, normalizedData.all]);

  // High performance filtered items (sub-millisecond search across 10,000 clients)
  const filteredItems = useMemo(() => {
    const list =
      categoryTab === "clients"
        ? normalizedData.clients
        : categoryTab === "leads"
        ? normalizedData.leads
        : normalizedData.all;

    if (!search.trim()) return list;
    const q = search.trim().toLowerCase();
    return list.filter((item) => {
      return (
        item.name.toLowerCase().includes(q) ||
        (item.clientNumber && item.clientNumber.toLowerCase().includes(q)) ||
        (item.phone && item.phone.toLowerCase().includes(q)) ||
        (item.email && item.email.toLowerCase().includes(q)) ||
        (item.type && item.type.toLowerCase().includes(q))
      );
    });
  }, [normalizedData, categoryTab, search]);

  // Render cap of 50 prevents DOM lag with 1,000+ or 10,000 clients
  const visibleItems = useMemo(() => filteredItems.slice(0, 50), [filteredItems]);

  return (
    <div ref={containerRef} className="relative w-full">
      {/* Trigger Button */}
      <button
        type="button"
        onClick={() => {
          setOpen((prev) => !prev);
          setSearch("");
        }}
        className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 bg-background border rounded-xl text-left transition-all cursor-pointer ${
          open
            ? "border-primary ring-2 ring-primary/20"
            : "border-border hover:border-border/80 hover:bg-muted/30"
        }`}
      >
        {selectedItem ? (
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <ClientAvatar name={selectedItem.name} size="sm" />
            <div className="flex flex-col min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-foreground truncate">
                  {selectedItem.name}
                </span>
                {selectedItem.clientNumber && (
                  <span className="text-[10px] font-mono font-medium px-1.5 py-0.2 rounded bg-muted text-muted-foreground border border-border shrink-0">
                    {selectedItem.clientNumber}
                  </span>
                )}
                {selectedItem.isLead && (
                  <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded bg-sky-500/10 text-sky-400 border border-sky-500/20 shrink-0">
                    Prospect
                  </span>
                )}
              </div>
              {(selectedItem.phone || selectedItem.email) && (
                <span className="text-xs text-muted-foreground truncate">
                  {selectedItem.phone || selectedItem.email}
                </span>
              )}
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-muted-foreground text-sm flex-1 truncate">
            <User size={16} className="text-muted-foreground/70 shrink-0" />
            <span className="truncate">{placeholder}</span>
          </div>
        )}

        <div className="flex items-center gap-1.5 shrink-0">
          {selectedItem && (
            <span
              onClick={(e) => {
                e.stopPropagation();
                onChange("");
              }}
              className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
              title="Clear selection"
            >
              <X size={14} />
            </span>
          )}
          <CaretDown
            size={14}
            className={`text-muted-foreground transition-transform duration-200 ${
              open ? "rotate-180 text-primary" : ""
            }`}
          />
        </div>
      </button>

      {/* Popover Dropdown */}
      {open && (
        <div
          className="absolute left-0 right-0 top-full mt-2 bg-card border border-border/80 rounded-xl shadow-2xl z-[120] overflow-hidden flex flex-col max-h-[380px]"
          style={{ backgroundColor: "hsl(var(--card))" }}
        >
          {/* Top Search Bar */}
          <div className="p-2.5 border-b border-border/60 bg-muted/20 space-y-2">
            <div className="flex items-center gap-2 bg-background border border-border/80 rounded-lg px-2.5 h-9 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 transition-all">
              <MagnifyingGlass size={15} className="text-muted-foreground shrink-0" />
              <input
                ref={searchInputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by client name, client #, phone, or email..."
                className="w-full bg-transparent text-xs text-foreground placeholder:text-muted-foreground outline-none border-none"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="text-muted-foreground hover:text-foreground p-0.5 cursor-pointer"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            {/* Quick Segment Filter Tabs */}
            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-1 bg-background/80 p-0.5 rounded-lg border border-border/60">
                <button
                  type="button"
                  onClick={() => setCategoryTab("all")}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                    categoryTab === "all"
                      ? "bg-primary text-primary-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  All ({normalizedData.all.length})
                </button>
                <button
                  type="button"
                  onClick={() => setCategoryTab("clients")}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                    categoryTab === "clients"
                      ? "bg-primary text-primary-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Clients ({normalizedData.clients.length})
                </button>
                <button
                  type="button"
                  onClick={() => setCategoryTab("leads")}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                    categoryTab === "leads"
                      ? "bg-primary text-primary-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Prospects ({normalizedData.leads.length})
                </button>
              </div>

              <span className="text-[11px] text-muted-foreground font-medium">
                {filteredItems.length} match{filteredItems.length === 1 ? "" : "es"}
              </span>
            </div>
          </div>

          {/* Accounts List */}
          <div className="overflow-y-auto flex-1 divide-y divide-border/30">
            {visibleItems.length === 0 ? (
              <div className="py-8 px-4 text-center">
                <p className="text-xs font-medium text-foreground">No accounts found</p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  No clients or prospects matched &ldquo;{search}&rdquo;
                </p>
                {search.trim().length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      onChange(search.trim());
                      setOpen(false);
                    }}
                    className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-background hover:bg-muted text-xs font-semibold text-primary transition-colors cursor-pointer"
                  >
                    <Plus size={13} weight="bold" />
                    <span>Use &ldquo;{search.trim()}&rdquo; as Prospect Name</span>
                  </button>
                )}
              </div>
            ) : (
              visibleItems.map((item) => {
                const isSelected = String(item.id) === String(value);
                return (
                  <button
                    key={`${item.isLead ? "lead" : "client"}-${item.id}`}
                    type="button"
                    onClick={() => {
                      onChange(item.id, item);
                      setOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors cursor-pointer border-none ${
                      isSelected
                        ? "bg-primary/10 hover:bg-primary/15"
                        : "hover:bg-muted/60 bg-transparent"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <ClientAvatar name={item.name} size="sm" />
                      <div className="flex flex-col min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-xs font-semibold truncate ${
                              isSelected ? "text-primary" : "text-foreground"
                            }`}
                          >
                            {item.name}
                          </span>
                          {item.clientNumber && (
                            <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-muted/80 text-muted-foreground border border-border/70 shrink-0">
                              {item.clientNumber}
                            </span>
                          )}
                          {item.isLead ? (
                            <span className="text-[9px] font-semibold px-1.5 py-0.2 rounded bg-sky-500/10 text-sky-400 border border-sky-500/20 shrink-0">
                              Prospect
                            </span>
                          ) : item.type ? (
                            <span className="text-[9px] font-medium px-1.5 py-0.2 rounded bg-muted text-muted-foreground shrink-0">
                              {item.type}
                            </span>
                          ) : null}
                        </div>

                        {(item.phone || item.email) && (
                          <div className="flex items-center gap-2 text-[11px] text-muted-foreground truncate mt-0.5">
                            {item.phone && <span>{item.phone}</span>}
                            {item.phone && item.email && <span>•</span>}
                            {item.email && <span className="truncate">{item.email}</span>}
                          </div>
                        )}
                      </div>
                    </div>

                    {isSelected && (
                      <Check size={14} weight="bold" className="text-primary shrink-0" />
                    )}
                  </button>
                );
              })
            )}

            {filteredItems.length > 50 && (
              <div className="p-2 text-center text-[10px] text-muted-foreground bg-muted/20 font-mono">
                Showing top 50 of {filteredItems.length} matching accounts. Type more to refine.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Smart Client Details Resolver ────────────────────────────────────────────
function resolveClientDetails(item, clients = [], leads = []) {
  // 1. Direct ID match in clients
  let c = clients.find(
    (x) =>
      String(x.id) === String(item.clientId) ||
      (x.clientNo && String(x.clientNo) === String(item.clientId)) ||
      (x.clientNumber && String(x.clientNumber) === String(item.clientId))
  );

  // 2. Direct ID match in leads
  let l = !c && item.clientId ? leads.find((x) => String(x.id) === String(item.clientId)) : null;

  // 3. Direct name match if clientName provided
  if (!c && !l && item.clientName) {
    const targetName = String(item.clientName).trim().toLowerCase();
    c = clients.find(
      (x) =>
        (x.fullName && x.fullName.toLowerCase() === targetName) ||
        (x.displayName && x.displayName.toLowerCase() === targetName) ||
        (x.name && x.name.toLowerCase() === targetName)
    );
    if (!c) {
      l = leads.find((x) => x.name && x.name.toLowerCase() === targetName);
    }
  }

  // 4. Extract from title / notes if still not found
  const noteText = String(item.note || item.notes || item.title || "");
  if (!c && !l && noteText) {
    // Check if client name mentioned in note
    c = clients.find(
      (x) =>
        (x.fullName && noteText.toLowerCase().includes(x.fullName.toLowerCase())) ||
        (x.displayName && noteText.toLowerCase().includes(x.displayName.toLowerCase())) ||
        (x.businessName && noteText.toLowerCase().includes(x.businessName.toLowerCase())) ||
        (x.name && noteText.toLowerCase().includes(x.name.toLowerCase()))
    );

    // Check if lead name mentioned in note
    if (!c) {
      l = leads.find((x) => x.name && x.name.length > 2 && noteText.toLowerCase().includes(x.name.toLowerCase()));
    }
  }

  // 5. If matched a client object:
  if (c) {
    const name =
      c.fullName ||
      c.displayName ||
      c.businessName ||
      c.clientName ||
      c.name ||
      `${c.firstName || ""} ${c.lastName || ""}`.trim() ||
      "Client";

    const phone =
      c.phone ||
      c.mobile ||
      c.contactPhone ||
      (Array.isArray(c.phones) ? c.phones[0] : "") ||
      item.phone ||
      "";

    const email =
      c.email ||
      c.contactEmail ||
      (Array.isArray(c.emails) ? c.emails[0] : "") ||
      item.email ||
      "";

    return {
      name,
      phone,
      email,
      rawClient: c,
      rawLead: null,
      isMatched: true,
      isLead: false,
      clientNumber: c.clientNumber || c.clientNo || "",
    };
  }

  // 6. If matched a lead object:
  if (l) {
    const name = cleanProspectName(l.name) || l.name || "Prospect";
    return {
      name,
      phone: l.phone || item.phone || "",
      email: l.email || item.email || "",
      rawClient: null,
      rawLead: l,
      isMatched: true,
      isLead: true,
      clientNumber: l.leadNumber || "Lead",
    };
  }

  // 7. Fallback: Parse contact name, phone, email from note text patterns
  let extractedName = "";
  const leadMatch = noteText.match(/(?:Lead Follow-up|Callback|Follow-up|Call|Reminder|Review)[:\s]+(?:for|with|regarding\s+)?([A-Za-z0-9\s.&'-]+?)(?:\s+(?:\(|Line:|Risk|Phone|Email|regarding|for|due)|\n|\.|$)/i);
  if (leadMatch && leadMatch[1] && leadMatch[1].trim().length > 2) {
    extractedName = cleanProspectName(leadMatch[1].trim());
  }

  const phoneMatch = noteText.match(/Phone:\s*([+0-9\s\-()]+)/i);
  const emailMatch = noteText.match(/Email:\s*([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/i);

  const finalName =
    extractedName ||
    item.clientName ||
    item.client ||
    item.contactName ||
    "Prospective Client";

  return {
    name: finalName,
    phone: (phoneMatch ? phoneMatch[1].trim() : item.phone) || "",
    email: (emailMatch ? emailMatch[1].trim() : item.email) || "",
    rawClient: null,
    rawLead: null,
    isMatched: Boolean(extractedName || item.clientName),
    isLead: true,
    clientNumber: "",
  };
}

// ─── Due Status Calculator ───────────────────────────────────────────────────
function getDueStatus(dueDateStr, done) {
  if (done) return { label: "Completed", tone: "done", textClass: "text-emerald-400", bgClass: "bg-emerald-500/10 border-emerald-500/20 text-emerald-400" };
  if (!dueDateStr) return { label: "No Due Date", tone: "none", textClass: "text-muted-foreground", bgClass: "bg-muted/50 border-border text-muted-foreground" };

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const due = new Date(dueDateStr);
  due.setHours(0, 0, 0, 0);

  const diffTime = due.getTime() - today.getTime();
  const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    const daysOver = Math.abs(diffDays);
    return {
      label: `Overdue ${daysOver}d`,
      tone: "overdue",
      textClass: "text-rose-400 font-bold",
      bgClass: "bg-rose-500/10 border-rose-500/30 text-rose-400",
    };
  }
  if (diffDays === 0) {
    return {
      label: "Due Today",
      tone: "today",
      textClass: "text-amber-400 font-bold",
      bgClass: "bg-amber-500/15 border-amber-500/40 text-amber-300",
    };
  }
  if (diffDays === 1) {
    return {
      label: "Due Tomorrow",
      tone: "tomorrow",
      textClass: "text-primary font-semibold",
      bgClass: "bg-primary/10 border-primary/20 text-primary",
    };
  }
  if (diffDays <= 7) {
    return {
      label: `In ${diffDays} days`,
      tone: "upcoming",
      textClass: "text-foreground font-medium",
      bgClass: "bg-muted/80 border-border text-foreground",
    };
  }

  return {
    label: formatDateHuman(due),
    tone: "future",
    textClass: "text-muted-foreground",
    bgClass: "bg-muted/40 border-border/70 text-muted-foreground",
  };
}

// ─── Small Reusable Badge ─────────────────────────────────────────────────────
function Badge({ color, bg, children }) {
  return (
    <span
      style={{
        fontSize: 11,
        padding: "2px 8px",
        borderRadius: 6,
        background: bg || "color-mix(in srgb, var(--primary) 12%, transparent)",
        color: color || "var(--primary)",
        fontWeight: 600,
        whiteSpace: "nowrap",
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
      }}
    >
      {children}
    </span>
  );
}

// ─── Followup Action Menu (Floating Portal Kebab) ───────────────────────────
function FollowupActionMenu({
  item,
  info,
  cleanPhone,
  waMsg,
  onEdit,
  onSnooze,
  onDelete,
  onViewClient,
}) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0 });
  const btnRef = useRef(null);
  const menuRef = useRef(null);

  const toggle = (e) => {
    e.stopPropagation();
    if (!open && btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      const menuHeight = item?.done ? 150 : 250;
      const spaceBelow = window.innerHeight - rect.bottom;
      if (spaceBelow < menuHeight) {
        setCoords({
          top: Math.max(10, rect.top - menuHeight - 4),
          left: Math.max(10, rect.right - 215),
        });
      } else {
        setCoords({
          top: rect.bottom + 4,
          left: Math.max(10, rect.right - 215),
        });
      }
    }
    setOpen((prev) => !prev);
  };

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e) => {
      if (
        btnRef.current && !btnRef.current.contains(e.target) &&
        menuRef.current && !menuRef.current.contains(e.target)
      ) {
        setOpen(false);
      }
    };
    const onScroll = () => setOpen(false);
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", onDocClick);
    window.addEventListener("scroll", onScroll, true);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      window.removeEventListener("scroll", onScroll, true);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="relative inline-block" onClick={(e) => e.stopPropagation()}>
      <button
        ref={btnRef}
        type="button"
        onClick={toggle}
        aria-label="More actions"
        title="More actions"
        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer focus:outline-none focus:ring-1 focus:ring-primary/40 shrink-0"
      >
        <DotsThreeVertical size={16} weight="bold" />
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              position: "fixed",
              top: coords.top,
              left: coords.left,
              width: 215,
              zIndex: 99999,
              backgroundColor: "hsl(var(--card))",
              boxShadow: "0 12px 36px -4px rgba(0, 0, 0, 0.75), 0 0 0 1px hsl(var(--border))",
            }}
            onClick={(e) => e.stopPropagation()}
            className="rounded-xl border border-border bg-card p-1.5 shadow-2xl text-xs text-left animate-in fade-in zoom-in-95 duration-100"
          >
            {/* Quick Edit */}
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onEdit?.();
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-foreground hover:bg-primary/10 hover:text-primary transition-colors cursor-pointer font-medium"
            >
              <PencilSimple size={15} className="text-primary shrink-0" />
              <span>Edit Follow-up</span>
            </button>

            {/* WhatsApp Contact */}
            {cleanPhone ? (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  openExternalUrl(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(waMsg)}`);
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-foreground hover:bg-emerald-500/10 hover:text-emerald-400 transition-colors cursor-pointer font-medium"
              >
                <WhatsappLogo size={15} className="text-emerald-400 shrink-0" weight="fill" />
                <span className="truncate">Chat on WhatsApp</span>
              </button>
            ) : null}

            {/* View Client Profile (if linked) */}
            {onViewClient ? (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onViewClient();
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-foreground hover:bg-muted transition-colors cursor-pointer"
              >
                <User size={15} className="text-muted-foreground shrink-0" />
                <span className="truncate">View Client Account</span>
              </button>
            ) : null}

            {/* Snooze Presets (if not done) */}
            {!item.done && (
              <>
                <div className="my-1 border-t border-border/60" />
                <div className="px-2 py-1 text-[10px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                  <Clock size={12} className="text-amber-400 shrink-0" weight="bold" />
                  <span>Snooze Follow-up</span>
                </div>
                <div className="grid grid-cols-2 gap-1 px-0.5 py-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onSnooze?.(1);
                    }}
                    className="flex items-center justify-between px-2 py-1.5 text-[11px] rounded-md bg-muted/40 hover:bg-amber-500/10 hover:text-amber-300 text-foreground transition-colors cursor-pointer border border-border/40"
                  >
                    <span>Tomorrow</span>
                    <span className="text-[9px] text-muted-foreground font-mono">+1d</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onSnooze?.(3);
                    }}
                    className="flex items-center justify-between px-2 py-1.5 text-[11px] rounded-md bg-muted/40 hover:bg-amber-500/10 hover:text-amber-300 text-foreground transition-colors cursor-pointer border border-border/40"
                  >
                    <span>In 3 Days</span>
                    <span className="text-[9px] text-muted-foreground font-mono">+3d</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onSnooze?.(7);
                    }}
                    className="flex items-center justify-between px-2 py-1.5 text-[11px] rounded-md bg-muted/40 hover:bg-amber-500/10 hover:text-amber-300 text-foreground transition-colors cursor-pointer border border-border/40"
                  >
                    <span>Next Week</span>
                    <span className="text-[9px] text-muted-foreground font-mono">+7d</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onSnooze?.(14);
                    }}
                    className="flex items-center justify-between px-2 py-1.5 text-[11px] rounded-md bg-muted/40 hover:bg-amber-500/10 hover:text-amber-300 text-foreground transition-colors cursor-pointer border border-border/40"
                  >
                    <span>In 2 Wks</span>
                    <span className="text-[9px] text-muted-foreground font-mono">+14d</span>
                  </button>
                </div>
              </>
            )}

            <div className="my-1 border-t border-border/60" />

            {/* Delete Followup */}
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onDelete?.();
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-destructive hover:bg-destructive/10 transition-colors cursor-pointer"
            >
              <Trash size={15} className="shrink-0" />
              <span>Delete Follow-up</span>
            </button>
          </div>,
          document.body
        )}
    </div>
  );
}

// ─── Modal Field Wrapper ──────────────────────────────────────────────────────
function Field({ label, required, children }) {
  return (
    <div className="space-y-1.5">
      <label className="block text-[10px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
        {label}
        {required && <span className="ml-0.5 text-primary">*</span>}
      </label>
      {children}
    </div>
  );
}

const inputStyle = (invalid = false) => ({
  width: "100%",
  padding: "8px 10px",
  boxSizing: "border-box",
  background: "var(--muted)",
  border: `1px solid ${
    invalid ? "var(--destructive,#ef4444)" : "var(--border)"
  }`,
  borderRadius: 7,
  color: "var(--foreground)",
  fontSize: 13,
  outline: "none",
  fontFamily: "inherit",
});

const fieldBaseClass =
  "w-full bg-background border border-border rounded-lg text-sm text-foreground " +
  "outline-none transition-colors placeholder:text-muted-foreground " +
  "focus:border-primary";

const textAreaClass =
  `${fieldBaseClass} min-h-[108px] px-3 py-2.5 resize-none leading-5`;

// ─── Main Component ───────────────────────────────────────────────────────────
export default function Followups({ view, initialSearch, isActive = true }) {
  const clients = useAppStore((s) => s.clients) || [];
  const leads = useAppStore((s) => s.leads) || [];
  const policies = useAppStore((s) => s.policies) || [];
  const followups = useAppStore((s) => s.followups) || [];
  const pagedFollowups = useAppStore((s) => s.pagedFollowups);
  const loadFollowupsPaged = useAppStore((s) => s.loadFollowupsPaged);
  const addFollowup = useAppStore((s) => s.addFollowup);
  const updateFollowup = useAppStore((s) => s.updateFollowup);
  const deleteFollowup = useAppStore((s) => s.deleteFollowup);
  const showNotification = useAppStore((s) => s.showNotification);
  const setEditingClient = useAppStore((s) => s.setEditingClient);
  const setActivePage = useAppStore((s) => s.setActivePage);
  const loadFollowups = useAppStore((s) => s.loadFollowups);
  const loadClients = useAppStore((s) => s.loadClients);
  const loadPolicies = useAppStore((s) => s.loadPolicies);

  useEffect(() => {
    if (!isActive) return;
    loadFollowups?.();
  }, [isActive, loadFollowups]);

  // Map any incoming view string from sidebar → filter label
  const normalizeView = (v) => {
    if (!v) return "All";
    if (v === "today") return "Today";
    if (v === "overdue" || v === "upcoming") return "Overdue";
    if (v === "done" || v === "completed") return "Done";
    return "All";
  };

  const initFilter = normalizeView(view);

  const [filter, setFilter] = useState(initFilter);
  const [search, setSearch] = useState(initialSearch || "");
  const debouncedSearch = useDebounce(search, 250);
  const comparisonDate = useMemo(() => {
    const date = new Date();
    date.setDate(date.getDate() - 30);
    return date;
  }, []);

  useEffect(() => {
    setFilter(normalizeView(view));
  }, [view]);

  useEffect(() => {
    if (initialSearch !== undefined) setSearch(initialSearch);
  }, [initialSearch]);

  const todayYmd = useMemo(() => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }, []);

  // ── Column Visibility State (Persisted) ──
  const storedCols = useAppStore((s) => s.tableColumns?.followups);
  const [visibleColumns, setVisibleColumnsState] = useState(() => {
    if (Array.isArray(storedCols) && storedCols.length > 0) return storedCols;
    try {
      const saved = localStorage.getItem("pelsure_followups_visible_cols");
      if (saved) return JSON.parse(saved);
    } catch {}
    const isWide = typeof window !== "undefined" && window.innerWidth >= 1600;
    return isWide ? WIDE_FOLLOWUP_COLUMNS : COMPACT_FOLLOWUP_COLUMNS;
  });

  const setVisibleColumns = (cols) => {
    const nextCols = typeof cols === "function" ? cols(visibleColumns) : cols;
    setVisibleColumnsState(nextCols);
    try {
      localStorage.setItem("pelsure_followups_visible_cols", JSON.stringify(nextCols));
      useAppStore.getState().setTableColumns?.("followups", nextCols);
    } catch {}
  };

  const [selectedIds, setSelectedIds] = useState(new Set());
  const [selectAllMatching, setSelectAllMatching] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [deleteId, setDeleteId] = useState(null);
  const [form, setForm] = useState({
    clientId: "",
    policyId: "",
    type: "Call",
    priority: "Medium",
    dueDate: "",
    note: "",
    done: false,
  });

  const clientPolicies = useMemo(() => {
    if (!form.clientId) return [];
    return policies.filter(
      (p) =>
        String(p.clientId || p.client_id || "") === String(form.clientId) ||
        String(p.clientNo || "") === String(form.clientId) ||
        String(p.clientNumber || "") === String(form.clientId)
    );
  }, [form.clientId, policies]);

  const openAdd = () => {
    if (clients.length === 0) loadClients?.();
    if (policies.length === 0) loadPolicies?.();
    setForm({
      clientId: "",
      policyId: "",
      type: "Call",
      priority: "Medium",
      dueDate: applyDateOffset(1),
      note: "",
      done: false,
    });
    setEditItem(null);
    setShowModal(true);
  };

  const openEdit = (item) => {
    if (clients.length === 0) loadClients?.();
    if (policies.length === 0) loadPolicies?.();
    setForm({
      clientId: item.clientId || item.client_id || "",
      policyId: item.policyId || item.policy_id || "",
      type: item.type || item.title || "Call",
      priority: item.priority || "Medium",
      dueDate: item.dueDate || item.due_date || "",
      note: item.note || item.notes || "",
      done: Boolean(item.done || item.status === "Done"),
    });
    setEditItem(item.id);
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!form.dueDate) {
      showNotification?.("Please specify a due date", "error");
      return;
    }
    const cleanDue = extractYmd(form.dueDate);
    if (!cleanDue) {
      showNotification?.("Please enter a valid due date", "error");
      return;
    }
    if (cleanDue < todayYmd && !form.done) {
      showNotification?.("Next follow-up date cannot be earlier than today", "error");
      return;
    }
    try {
      if (editItem) {
        const existing = followups.find((f) => f.id === editItem) || {};
        const updated = {
          ...existing,
          ...form,
          id: editItem,
          clientId: form.clientId || existing.clientId || existing.client_id || "",
          policyId: form.policyId || null,
          title: form.type || existing.title || "Follow-up",
          type: form.type || existing.type || "Call",
          note: form.note || "",
          notes: form.note || "",
          dueDate: form.dueDate,
          priority: form.priority || "Medium",
          status: form.done ? "Done" : "Pending",
          updatedAt: new Date().toISOString(),
        };
        await updateFollowup(updated);
        showNotification?.("Follow-up updated successfully");
      } else {
        const newFollowup = {
          id: `FOL-${Date.now()}`,
          clientId: form.clientId || "",
          policyId: form.policyId || null,
          type: form.type || "Call",
          priority: form.priority || "Medium",
          dueDate: form.dueDate,
          title: form.type || "Follow-up",
          note: form.note || "",
          notes: form.note || "",
          status: form.done ? "Done" : "Pending",
          createdAt: new Date().toISOString(),
          done: Boolean(form.done),
        };
        await addFollowup(newFollowup);
        showNotification?.("Follow-up added successfully");
      }
      setShowModal(false);
    } catch (error) {
      console.error("[Followups] Failed to save follow-up", error);
      showNotification?.("Failed to save follow-up", "error");
    }
  };

  const toggleDone = async (id) => {
    const target =
      followups.find((f) => f.id === id) ||
      (pagedFollowups?.items || []).find((f) => f.id === id);
    if (!target) return;
    try {
      const nextDone = !Boolean(target.done || String(target.status || "").toLowerCase() === "done");
      const updated = {
        ...target,
        done: nextDone,
        status: nextDone ? "Done" : "Pending",
        doneAt: nextDone ? new Date().toISOString() : null,
      };
      await updateFollowup(updated);
    } catch (error) {
      console.error("[Followups] Failed to toggle follow-up", error);
      showNotification?.("Failed to update follow-up", "error");
    }
  };

  const handleSnooze = async (item, days) => {
    try {
      const baseDate = item.dueDate ? new Date(item.dueDate) : new Date();
      const today = new Date();
      const startFrom = baseDate < today ? today : baseDate;
      startFrom.setDate(startFrom.getDate() + days);
      const sy = startFrom.getFullYear();
      const sm = String(startFrom.getMonth() + 1).padStart(2, "0");
      const sd = String(startFrom.getDate()).padStart(2, "0");
      const newDueDate = `${sy}-${sm}-${sd}`;

      const updated = {
        ...item,
        dueDate: newDueDate,
        done: false,
        status: "Pending",
      };
      await updateFollowup(updated);
      showNotification?.(`Snoozed +${days}d until ${newDueDate}`);
    } catch (err) {
      console.error("[Followups] Failed to snooze", err);
      showNotification?.("Failed to snooze follow-up", "error");
    }
  };

  const confirmDelete = async () => {
    if (!deleteId) return;
    try {
      await deleteFollowup(deleteId);
      setDeleteId(null);
      showNotification?.("Follow-up deleted");
      loadFollowupsPaged?.({
        page,
        pageSize: rowsPerPage,
        search: debouncedSearch,
        status: filter,
        sortBy,
      });
      refreshFollowupKPIs?.();
    } catch (error) {
      console.error("[Followups] Failed to delete follow-up", error);
      showNotification?.("Failed to delete follow-up", "error");
    }
  };

  const toggleSelect = (id) => {
    setSelectAllMatching(false);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    setSelectedIds((prev) => {
      const pageIds = paginated.map((f) => f.id);
      const allOnPage = pageIds.length > 0 && pageIds.every((id) => prev.has(id));
      if (allOnPage) {
        setSelectAllMatching(false);
        const next = new Set(prev);
        pageIds.forEach((id) => next.delete(id));
        return next;
      } else {
        const next = new Set(prev);
        pageIds.forEach((id) => next.add(id));
        return next;
      }
    });
  };

  const handleDoneSelected = async () => {
    const ids = selectAllMatching ? filtered.map((f) => f.id) : Array.from(selectedIds);
    if (!ids.length) return;
    try {
      for (const id of ids) {
        const target =
          followups.find((f) => f.id === id) ||
          (pagedFollowups?.items || []).find((f) => f.id === id);
        if (target) {
          const updated = {
            ...target,
            done: true,
            status: "Done",
            doneAt: new Date().toISOString(),
          };
          await updateFollowup(updated);
        }
      }
      setSelectedIds(new Set());
      setSelectAllMatching(false);
      showNotification?.(`Marked ${ids.length} follow-up(s) as completed`);
    } catch (err) {
      console.error("Failed to mark selected as done", err);
    }
  };

  const handleDeleteSelected = async () => {
    const ids = selectAllMatching ? filtered.map((f) => f.id) : Array.from(selectedIds);
    if (!ids.length) return;
    try {
      for (const id of ids) {
        await deleteFollowup(id);
      }
      setSelectedIds(new Set());
      setSelectAllMatching(false);
      showNotification?.(`Deleted ${ids.length} follow-up(s)`);
      loadFollowupsPaged?.({
        page,
        pageSize: rowsPerPage,
        search: debouncedSearch,
        status: filter,
        sortBy,
      });
      refreshFollowupKPIs?.();
    } catch (err) {
      console.error("Failed to delete selected", err);
    }
  };

  const getClientInfo = (item) => resolveClientDetails(item, clients);

  const followupKPIs = useAppStore((s) => s.followupKPIs);
  const refreshFollowupKPIs = useAppStore((s) => s.refreshFollowupKPIs);

  useEffect(() => {
    if (!isActive) return;
    refreshFollowupKPIs?.();
  }, [isActive, refreshFollowupKPIs]);

  const isVirtualActive = Boolean(pagedFollowups && Array.isArray(pagedFollowups.items) && pagedFollowups.items.length > 0);

  // ── Counts (Total Database Values) ──
  const counts = useMemo(() => {
    if (followupKPIs) {
      return {
        all: followupKPIs.total || 0,
        today: followupKPIs.today || 0,
        pending: followupKPIs.pending || 0,
        overdue: followupKPIs.overdue || 0,
        done: followupKPIs.done || 0,
      };
    }
    if (isVirtualActive) {
      return {
        all: pagedFollowups?.totalCount || 0,
        today: 0,
        pending: 0,
        overdue: 0,
        done: 0,
      };
    }
    return {
      all: followups.length,
      today: followups.filter((f) => !f.done && f.dueDate === todayYmd).length,
      pending: selectPendingFollowups(followups),
      overdue: selectOverdueFollowups(followups),
      done: followups.filter((f) => f.done).length,
    };
  }, [followupKPIs, isVirtualActive, pagedFollowups, followups, todayYmd]);

  const trendStats = useMemo(() => {
    if (isVirtualActive) {
      return {
        all: { label: "0%", tone: "neutral" },
        today: { label: "0%", tone: "neutral" },
        pending: { label: "0%", tone: "neutral" },
        overdue: { label: "0%", tone: "neutral" },
        done: { label: "0%", tone: "neutral" },
      };
    }

    const toValidDate = (value) => {
      const date = value ? new Date(value) : null;
      return date && !Number.isNaN(date.getTime()) ? date : null;
    };

    const toDayString = (date) => date.toISOString().split("T")[0];
    const isOverdueAt = (dateStr, doneAtDate, asOfDate) => {
      if (doneAtDate || !dateStr) return false;
      const due = new Date(dateStr);
      if (Number.isNaN(due.getTime())) return false;
      const asOfDay = new Date(asOfDate.toDateString());
      return due < asOfDay;
    };

    const snapshotAsOf = (asOfDate) => {
      const asOfDay = toDayString(asOfDate);
      return followups.reduce(
        (snapshot, item) => {
          const createdAt = toValidDate(item.createdAt);
          if (createdAt && createdAt > asOfDate) return snapshot;

          const doneAt = toValidDate(item.doneAt);
          const doneAsOf = Boolean(item.done && (!doneAt || doneAt <= asOfDate));

          snapshot.all += 1;
          if (!doneAsOf && item.dueDate === asOfDay) snapshot.today += 1;
          if (!doneAsOf && !isOverdueAt(item.dueDate, doneAt, asOfDate)) snapshot.pending += 1;
          if (isOverdueAt(item.dueDate, doneAt, asOfDate)) snapshot.overdue += 1;
          if (doneAsOf) snapshot.done += 1;
          return snapshot;
        },
        { all: 0, today: 0, pending: 0, overdue: 0, done: 0 }
      );
    };

    const toTrend = (currentValue, previousValue) => {
      if (previousValue === 0) {
        if (currentValue === 0) return { label: "0%", tone: "neutral" };
        return { label: "+100%", tone: "positive" };
      }
      const change = ((currentValue - previousValue) / previousValue) * 100;
      return {
        label: `${change >= 0 ? "+" : ""}${Math.abs(change).toFixed(Math.abs(change) >= 10 ? 0 : 1)}%`,
        tone: change >= 0 ? "positive" : "negative",
      };
    };

    const current = snapshotAsOf(new Date());
    const previous = snapshotAsOf(comparisonDate);

    return {
      all: toTrend(current.all, previous.all),
      today: toTrend(current.today, previous.today),
      pending: toTrend(selectPendingFollowups(followups, new Date()), selectPendingFollowups(followups, comparisonDate)),
      overdue: toTrend(selectOverdueFollowups(followups, new Date()), selectOverdueFollowups(followups, comparisonDate)),
      done: toTrend(current.done, previous.done),
    };
  }, [isVirtualActive, followups, comparisonDate]);

  const SORT_OPTIONS = [
    "Earliest Due",
    "Latest Due",
    "Client Name (A-Z)",
    "Priority (High-Low)",
  ];
  const [sortBy, setSortBy] = useState("Earliest Due");

  // ── Filtered list ──
  const filtered = useMemo(() => {
    if (isVirtualActive) return [];
    let list = [...followups];

    const q = (debouncedSearch || "").trim().toLowerCase();
    if (q) {
      list = list.filter((f) => {
        const info = resolveClientDetails(f, clients);
        return (
          info.name.toLowerCase().includes(q) ||
          (f.type && f.type.toLowerCase().includes(q)) ||
          (f.note && f.note.toLowerCase().includes(q)) ||
          (info.phone && info.phone.includes(q))
        );
      });
    }

    if (filter === "Today") {
      list = list.filter((f) => !f.done && f.dueDate === todayYmd);
    }
    if (filter === "Pending") {
      list = list.filter((f) => !f.done && !isOverdue(f.dueDate, f.done));
    }
    if (filter === "Overdue") {
      list = list.filter((f) => isOverdue(f.dueDate, f.done));
    }
    if (filter === "Done") {
      list = list.filter((f) => f.done);
    }

    if (sortBy === "Earliest Due" || sortBy === "Due Date (Earliest)") {
      list.sort((a, b) => {
        if (a.done !== b.done) return a.done ? 1 : -1;
        return new Date(a.dueDate || 0) - new Date(b.dueDate || 0);
      });
    } else if (sortBy === "Latest Due" || sortBy === "Due Date (Latest)") {
      list.sort((a, b) => {
        if (a.done !== b.done) return a.done ? 1 : -1;
        return new Date(b.dueDate || 0) - new Date(a.dueDate || 0);
      });
    } else if (sortBy === "Client Name (A-Z)") {
      list.sort((a, b) => {
        const nameA = resolveClientDetails(a, clients).name;
        const nameB = resolveClientDetails(b, clients).name;
        return nameA.localeCompare(nameB);
      });
    } else if (sortBy === "Priority (High-Low)") {
      const pRank = { High: 1, Medium: 2, Low: 3 };
      list.sort((a, b) => (pRank[a.priority] || 2) - (pRank[b.priority] || 2));
    }

    return list;
  }, [isVirtualActive, followups, filter, debouncedSearch, clients, sortBy, todayYmd]);

  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(50);

  useEffect(() => {
    if (!isActive) return;
    loadFollowupsPaged?.({
      page,
      pageSize: rowsPerPage,
      search: debouncedSearch,
      status: filter,
      sortBy,
    });
  }, [isActive, page, rowsPerPage, debouncedSearch, filter, sortBy, followups.length, loadFollowupsPaged]);

  // Live real-time reactivity listener across followup mutations (coalesced & debounced)
  useEffect(() => {
    if (!isActive) return;
    let timer = null;
    const handleMutation = () => {
      if (!isActive) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        loadFollowupsPaged?.({
          page,
          pageSize: rowsPerPage,
          search: debouncedSearch,
          status: filter,
          sortBy,
        });
        refreshFollowupKPIs?.();
      }, 150);
    };
    window.addEventListener("pelsure:followup_mutated", handleMutation);
    window.addEventListener("pelsure:entity_mutation", handleMutation);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener("pelsure:followup_mutated", handleMutation);
      window.removeEventListener("pelsure:entity_mutation", handleMutation);
    };
  }, [isActive, page, rowsPerPage, debouncedSearch, filter, sortBy, loadFollowupsPaged, refreshFollowupKPIs]);

  const totalPages = isVirtualActive
    ? Math.max(1, pagedFollowups?.totalPages || 1)
    : Math.max(1, Math.ceil(filtered.length / rowsPerPage));

  useEffect(() => {
    if (page > totalPages && totalPages > 0) {
      setPage(totalPages);
    }
  }, [page, totalPages]);
  const paginated = useMemo(() => {
    if (isVirtualActive) {
      return pagedFollowups.items;
    }
    const start = (page - 1) * rowsPerPage;
    return filtered.slice(start, start + rowsPerPage);
  }, [isVirtualActive, pagedFollowups, filtered, page, rowsPerPage]);
  const totalFollowupCount = isVirtualActive ? (pagedFollowups?.totalCount ?? filtered.length) : filtered.length;

  const handleExportCsv = async () => {
    let rowsToExport = [];
    if (selectedIds.size > 0 && !selectAllMatching) {
      rowsToExport = filtered.filter((f) => selectedIds.has(f.id));
    } else {
      if (isVirtualActive && loadFollowupsPaged) {
        const fullPaged = await loadFollowupsPaged({
          page: 1,
          pageSize: 100000,
          search: debouncedSearch,
          status: filter,
          sortBy,
          skipStateUpdate: true,
        });
        rowsToExport = fullPaged?.items && fullPaged.items.length > 0 ? fullPaged.items : filtered;
      } else {
        rowsToExport = filtered.length > 0 ? filtered : followups;
      }
    }

    const columns = [
      { label: "Client / Prospect", get: (f) => resolveClientDetails(f, clients, leads).name || "Unknown" },
      { label: "Contact Phone", get: (f) => resolveClientDetails(f, clients, leads).phone || "" },
      { label: "Contact Email", get: (f) => resolveClientDetails(f, clients, leads).email || "" },
      { label: "Follow-up Type", get: (f) => f.type || "Follow-up" },
      { label: "Agenda / Note", get: (f) => f.note || f.notes || "" },
      { label: "Priority", get: (f) => f.priority || "Medium" },
      { label: "Due Date", get: (f) => f.dueDate || "" },
      { label: "Status", get: (f) => f.done ? "Done" : isOverdue(f.dueDate, f.done) ? "Overdue" : "Pending" },
      { label: "Created Date", get: (f) => f.createdAt || "" },
    ];

    const dateStr = new Date().toISOString().split("T")[0];
    const filename = `followups_${String(filter || "all").toLowerCase()}_${dateStr}.csv`;
    exportCsv(filename, rowsToExport, columns);
  };

  const FOLLOWUP_HEADERS = [
    { id: "rownum", label: "#", style: { width: "45px" } },
    { id: "client", label: "Client / Prospect", style: { width: "220px" } },
    { id: "type", label: "Type", style: { width: "115px" } },
    { id: "policy", label: "Related Policy", style: { width: "160px" } },
    { id: "agenda", label: "Agenda / Note", style: { width: "200px" } },
    { id: "priority", label: "Priority", style: { width: "95px" } },
    { id: "dueDate", label: "Due Date", style: { width: "125px" } },
    { id: "status", label: "Status", style: { width: "125px" } },
    { id: "actions", label: "Actions", align: "right", style: { width: "150px" } },
  ];

  // ────────────────────────────────────────────────────────────────────────────
  return (
    <div className="@container h-full flex flex-col overflow-hidden px-4 sm:px-6 py-4 sm:py-5 gap-4">
      {/* 4 Balanced KPI Cards (Symmetrical 2x2 on medium/small, 4-in-a-row on desktop) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 w-full shrink-0">
        <div
          onClick={() => { setFilter("All"); setPage(1); }}
          className={`cursor-pointer transition-all rounded-xl ${
            filter === "All" ? "ring-2 ring-primary/40 shadow-xs" : "hover:opacity-90"
          }`}
          title="Filter by All follow-ups"
        >
          <KPICard
            label="Total Follow-ups"
            value={counts.all}
            sub="All active & scheduled"
            trend={trendStats.all.label}
            trendTone={trendStats.all.tone}
            trendNote="vs last 30d"
            valueColor="text-foreground"
          />
        </div>
        <div
          onClick={() => { setFilter("Today"); setPage(1); }}
          className={`cursor-pointer transition-all rounded-xl ${
            filter === "Today" ? "ring-2 ring-primary/40 shadow-xs" : "hover:opacity-90"
          }`}
          title="Filter by Due Today"
        >
          <KPICard
            label="Due Today"
            value={counts.today}
            sub="Immediate action radar"
            trend={trendStats.today.label}
            trendTone={trendStats.today.tone}
            trendNote="vs last 30d"
            valueColor="text-primary"
          />
        </div>
        <div
          onClick={() => { setFilter("Overdue"); setPage(1); }}
          className={`cursor-pointer transition-all rounded-xl ${
            filter === "Overdue" ? "ring-2 ring-rose-500/40 shadow-xs" : "hover:opacity-90"
          }`}
          title="Filter by Overdue"
        >
          <KPICard
            label="Overdue"
            value={counts.overdue}
            sub="Past due date"
            trend={trendStats.overdue.label}
            trendTone={trendStats.overdue.tone}
            trendNote="vs last 30d"
            valueColor={counts.overdue > 0 ? "text-rose-400" : "text-muted-foreground"}
          />
        </div>
        <div
          onClick={() => { setFilter("Done"); setPage(1); }}
          className={`cursor-pointer transition-all rounded-xl ${
            filter === "Done" ? "ring-2 ring-emerald-500/40 shadow-xs" : "hover:opacity-90"
          }`}
          title="Filter by Completed"
        >
          <KPICard
            label="Completed"
            value={counts.done}
            sub="Resolved actions"
            trend={trendStats.done.label}
            trendTone={trendStats.done.tone}
            trendNote="vs last 30d"
            valueColor="text-emerald-400"
          />
        </div>
      </div>

      {/* ── Table Shell Data Grid ── */}
      <TableShell
        search={search}
        onSearch={(v) => { setSearch(v); setPage(1); setSelectAllMatching(false); }}
        searchPlaceholder="Search client, note, phone..."
        tabs={["All", "Today"]}
        moreTabs={["Pending", "Overdue", "Done"]}
        activeTab={filter}
        onTabChange={(f) => { setFilter(f); setPage(1); setSelectAllMatching(false); }}
        getCount={(f) => counts[f.toLowerCase()] ?? counts.all ?? 0}
        sortOptions={SORT_OPTIONS}
        sortBy={sortBy}
        onSortChange={(v) => { setSortBy(v); setPage(1); }}
        resultCount={totalFollowupCount}
        entityLabel="follow-up(s)"
        headers={FOLLOWUP_HEADERS.filter((h) => visibleColumns.includes(h.id))}
        onExportCsv={handleExportCsv}
        primaryAction={
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center justify-center gap-1.5 h-8 px-3.5 bg-primary text-primary-foreground border border-primary rounded-md text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer shadow-xs box-border leading-none shrink-0 whitespace-nowrap ml-0.5"
          >
            <Plus size={14} weight="bold" />
            Add Follow-up
          </button>
        }
        extraActions={
          <div className="flex items-center gap-1.5 shrink-0">
            {selectedIds.size > 0 && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleDoneSelected}
                  className="inline-flex items-center justify-center gap-1.5 h-8 px-2.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 text-xs font-semibold text-emerald-400 hover:bg-emerald-500 hover:text-white transition-colors cursor-pointer box-border leading-none whitespace-nowrap shrink-0"
                >
                  <Check size={13} weight="bold" /> Mark Done ({selectAllMatching ? totalFollowupCount.toLocaleString() : selectedIds.size})
                </button>
                <button
                  type="button"
                  onClick={handleDeleteSelected}
                  className="inline-flex items-center justify-center gap-1.5 h-8 px-2.5 rounded-md border border-destructive/30 bg-destructive/10 text-xs font-semibold text-destructive hover:bg-destructive/15 transition-colors cursor-pointer box-border leading-none whitespace-nowrap shrink-0"
                >
                  <Trash size={13} /> Delete ({selectAllMatching ? totalFollowupCount.toLocaleString() : selectedIds.size})
                </button>
              </div>
            )}
            <ColumnPicker
              columns={FOLLOWUP_COLUMNS}
              visibleColumns={visibleColumns}
              onChange={setVisibleColumns}
              onReset={() => setVisibleColumns(typeof window !== "undefined" && window.innerWidth >= 1600 ? WIDE_FOLLOWUP_COLUMNS : COMPACT_FOLLOWUP_COLUMNS)}
            />
          </div>
        }
        selectedCount={selectedIds.size}
        totalCount={totalFollowupCount}
        allChecked={paginated.length > 0 && paginated.every((item) => selectedIds.has(item.id))}
        someChecked={paginated.some((item) => selectedIds.has(item.id))}
        onSelectAll={toggleAll}
        selectAllMatching={selectAllMatching}
        onSelectAllMatching={(v) => {
          setSelectAllMatching(v);
          if (!v) setSelectedIds(new Set());
        }}
        rowsPerPage={rowsPerPage}
        onRowsChange={(n) => { setRowsPerPage(n); setPage(1); setSelectAllMatching(false); }}
        page={page}
        totalPages={totalPages}
        onPageChange={(p) => { setPage(p); setSelectAllMatching(false); }}
      >
        {paginated.length === 0 ? (
          <EmptyState
            icon={<ClipboardText size={24} weight="duotone" />}
            title={filter === "All" && !search ? "No follow-ups scheduled" : `No ${filter.toLowerCase()} follow-ups found`}
            subtitle={search ? "Try adjusting your search query" : "Stay on top of renewals, policy reviews, and client outreach."}
          />
        ) : (
          paginated.map((item, idx) => {
            const info = resolveClientDetails(item, clients, leads);
            const dueStatus = getDueStatus(item.dueDate, item.done);
            const TypeIcon = TYPE_ICON[item.type] || PushPin;
            const isSelected = selectedIds.has(item.id);

            const matchedPolicy = (item.policyId || item.policy_id)
              ? policies.find((p) => String(p.id) === String(item.policyId || item.policy_id))
              : null;

            const cleanPhone = String(info.phone || "").replace(/[^\d]/g, "");
            const waMsg = `Hello ${info.name}, this is regarding your ${item.type || "insurance follow-up"} with PelSure.`;

            return (
              <tr
                key={item.id}
                onClick={() => openEdit(item)}
                className={`border-b border-border/50 hover:bg-muted/40 transition-colors group cursor-pointer ${
                  item.done ? "opacity-60 bg-muted/10" : ""
                } ${isSelected ? "bg-primary/5" : ""}`}
              >
                {/* Checkbox */}
                <td className="w-10 px-4 py-3 text-center align-middle" onClick={(e) => e.stopPropagation()}>
                  <TableCheckbox
                    checked={isSelected}
                    onChange={() => toggleSelect(item.id)}
                  />
                </td>

                {/* # */}
                {visibleColumns.includes("rownum") && (
                  <td className="w-12 px-4 py-3 text-xs text-muted-foreground font-mono align-middle">
                    {(page - 1) * rowsPerPage + idx + 1}
                  </td>
                )}

                {/* Client / Prospect */}
                {visibleColumns.includes("client") && (
                  <td className="px-4 py-3 align-middle min-w-[180px]">
                    <div className="flex items-center gap-2.5">
                      <ClientAvatar name={info.name} size="sm" />
                      <div className="flex flex-col min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (info.rawClient && setEditingClient && setActivePage) {
                                setEditingClient(info.rawClient);
                                setActivePage("ClientView");
                              }
                            }}
                            className={`text-xs font-semibold text-left truncate transition-colors ${
                              info.rawClient
                                ? "text-foreground hover:text-primary hover:underline cursor-pointer"
                                : "text-foreground cursor-default"
                            } ${item.done ? "line-through text-muted-foreground" : ""}`}
                          >
                            {info.name}
                          </button>
                          {info.isLead && (
                            <span className="inline-flex items-center px-1.5 py-0.2 rounded text-[9px] font-semibold bg-sky-500/10 text-sky-400 border border-sky-500/20 shrink-0">
                              Prospect
                            </span>
                          )}
                        </div>
                        {(info.phone || info.email) && (
                          <span className="text-[11px] text-muted-foreground truncate">
                            {info.phone || info.email}
                          </span>
                        )}
                      </div>
                    </div>
                  </td>
                )}

                {/* Type */}
                {visibleColumns.includes("type") && (
                  <td className="px-4 py-3 align-middle whitespace-nowrap">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-primary/10 text-primary border border-primary/20">
                      <TypeIcon size={11} weight="bold" />
                      {item.type || "Follow-up"}
                    </span>
                  </td>
                )}

                {/* Related Policy */}
                {visibleColumns.includes("policy") && (
                  <td className="px-4 py-3 align-middle whitespace-nowrap">
                    {matchedPolicy ? (
                      <span
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-mono bg-muted/60 text-foreground border border-border/80"
                        title={`${matchedPolicy.policyNumber || "Policy"} - ${matchedPolicy.policyType || ""}`}
                      >
                        <FileText size={11} className="text-primary shrink-0" />
                        <span className="truncate max-w-[120px]">{matchedPolicy.policyNumber || matchedPolicy.policyNo || "Policy"}</span>
                      </span>
                    ) : (
                      <span className="text-muted-foreground text-xs">—</span>
                    )}
                  </td>
                )}

                {/* Agenda / Note */}
                {visibleColumns.includes("agenda") && (
                  <td className="px-4 py-3 align-middle max-w-xs md:max-w-md">
                    <span
                      className={`text-xs block truncate ${
                        item.done ? "line-through text-muted-foreground/60" : "text-foreground/90"
                      }`}
                      title={item.note || item.notes || (item.title && item.title !== item.type ? item.title : "No details provided")}
                    >
                      {item.note || item.notes || (item.title && item.title !== item.type ? item.title : "") || "—"}
                    </span>
                  </td>
                )}

                {/* Priority */}
                {visibleColumns.includes("priority") && (
                  <td className="px-4 py-3 align-middle whitespace-nowrap">
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                        item.priority === "High"
                          ? "bg-rose-500/10 text-rose-400 border border-rose-500/20"
                          : item.priority === "Medium"
                          ? "bg-amber-500/10 text-amber-400 border border-amber-500/20"
                          : "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                      }`}
                    >
                      {item.priority || "Medium"}
                    </span>
                  </td>
                )}

                {/* Due Date */}
                {visibleColumns.includes("dueDate") && (
                  <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap align-middle font-medium">
                    {item.dueDate ? formatDateHuman(item.dueDate) : "—"}
                  </td>
                )}

                {/* Status */}
                {visibleColumns.includes("status") && (
                  <td className="px-4 py-3 align-middle whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold border ${dueStatus.bgClass}`}
                    >
                      <CalendarBlank size={11} weight="bold" />
                      {dueStatus.label}
                    </span>
                  </td>
                )}

                {/* Actions */}
                {visibleColumns.includes("actions") && (
                  <td className="px-4 py-3 text-right whitespace-nowrap align-middle" onClick={(e) => e.stopPropagation()}>
                    <div className="inline-flex items-center justify-end gap-1.5 whitespace-nowrap">
                      {/* WhatsApp Quick Action (only if phone exists) */}
                      {cleanPhone ? (
                        <button
                          type="button"
                          onClick={() => openExternalUrl(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(waMsg)}`)}
                          className="inline-flex items-center justify-center h-8 w-8 rounded-lg border border-emerald-500/30 text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500 hover:text-white transition-all text-xs font-semibold cursor-pointer shrink-0"
                          title={`Chat on WhatsApp (${info.phone})`}
                        >
                          <WhatsappLogo size={15} weight="fill" />
                        </button>
                      ) : null}

                      {/* Done / Reopen Toggle Primary Action */}
                      <button
                        type="button"
                        data-primary="true"
                        onClick={() => toggleDone(item.id)}
                        className={`inline-flex items-center justify-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-semibold transition-all cursor-pointer shrink-0 whitespace-nowrap ${
                          item.done
                            ? "border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted"
                            : "border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500 hover:text-white shadow-2xs"
                        }`}
                        title={item.done ? "Reopen task as pending" : "Mark task as completed"}
                      >
                        {item.done ? (
                          <ArrowsClockwise size={13} weight="bold" className="shrink-0" />
                        ) : (
                          <Check size={13} weight="bold" className="shrink-0" />
                        )}
                        <span>{item.done ? "Reopen" : "Done"}</span>
                      </button>

                      {/* Tier-1 Enterprise Overflow Kebab Menu */}
                      <FollowupActionMenu
                        item={item}
                        info={info}
                        cleanPhone={cleanPhone}
                        waMsg={waMsg}
                        onEdit={() => openEdit(item)}
                        onSnooze={(days) => handleSnooze(item, days)}
                        onDelete={() => setDeleteId(item.id)}
                        onViewClient={
                          info.rawClient && setEditingClient && setActivePage
                            ? () => {
                                setEditingClient(info.rawClient);
                                setActivePage("ClientView");
                              }
                            : null
                        }
                      />
                    </div>
                  </td>
                )}
              </tr>
            );
          })
        )}
      </TableShell>

      {/* ── Modernized Add / Edit Follow-up Dialog Box ── */}
      {showModal && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto p-4"
          style={{
            background: "rgba(0,0,0,.65)",
            backdropFilter: "blur(6px)",
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowModal(false);
          }}
        >
          <div
            className="w-full max-w-xl rounded-2xl border border-border/80 bg-card shadow-2xl overflow-visible flex flex-col animate-in fade-in zoom-in-95 duration-150"
            style={{ backgroundColor: "hsl(var(--card))" }}
          >
            {/* Header */}
            <div className="px-6 py-4.5 border-b border-border/70 flex items-center justify-between bg-muted/20 rounded-t-2xl">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0 shadow-2xs">
                  <Clock size={20} weight="bold" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-foreground">
                      {editItem ? "Edit Follow-up Task" : "Schedule New Follow-up"}
                    </h3>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-primary/10 text-primary border border-primary/20">
                      {editItem ? "Editing" : "Reminder"}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Keep your prospects, clients, renewals, and claims on radar
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                title="Close dialog (Esc)"
              >
                <X size={16} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="px-6 py-5 space-y-4">
              {/* 1. Client / Prospect (Searchable 1,000+ records) */}
              <Field label="Client or Inbound Prospect" required>
                <ClientSearchSelect
                  value={form.clientId}
                  onChange={(selectedId) =>
                    setForm((p) => ({ ...p, clientId: selectedId, policyId: "" }))
                  }
                  clients={clients}
                  leads={leads}
                  placeholder="Search 1,000+ accounts by name, client #, phone, or email..."
                />
              </Field>

              {/* Related Policy (Optional) */}
              {clientPolicies.length > 0 && (
                <Field label="Related Policy (Optional)">
                  <Sel
                    value={form.policyId}
                    onChange={(val) => setForm((p) => ({ ...p, policyId: val }))}
                    placeholder="None (General Account Follow-up)"
                    options={[
                      { value: "", label: "None (General Account Follow-up)" },
                      ...clientPolicies.map((p) => ({
                        value: p.id,
                        label: `${p.policyNumber || p.policyNo || "Policy"} — ${p.policyType || p.lineOfBusiness || "General"}${p.insurer || p.carrier ? ` (${p.insurer || p.carrier})` : ""}`,
                      })),
                    ]}
                  />
                </Field>
              )}

              {/* 2. Type + Priority Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field label="Follow-up Type">
                  <TypeSelect
                    value={form.type}
                    onChange={(val) => setForm((p) => ({ ...p, type: val }))}
                  />
                </Field>

                <Field label="Priority Level">
                  <div className="grid grid-cols-3 gap-1.5 h-9 items-center">
                    {PRIORITIES.map((prio) => {
                      const isActive = form.priority === prio;
                      const badgeConfig = {
                        Low: {
                          active: "bg-emerald-500/15 text-emerald-400 border-emerald-500/40 ring-1 ring-emerald-500/20",
                          inactive: "border-border text-muted-foreground hover:bg-muted/40",
                          dot: "bg-emerald-400",
                        },
                        Medium: {
                          active: "bg-amber-500/15 text-amber-400 border-amber-500/40 ring-1 ring-amber-500/20",
                          inactive: "border-border text-muted-foreground hover:bg-muted/40",
                          dot: "bg-amber-400",
                        },
                        High: {
                          active: "bg-rose-500/15 text-rose-400 border-rose-500/40 ring-1 ring-rose-500/20",
                          inactive: "border-border text-muted-foreground hover:bg-muted/40",
                          dot: "bg-rose-400",
                        },
                      }[prio];

                      return (
                        <button
                          key={prio}
                          type="button"
                          onClick={() => setForm((p) => ({ ...p, priority: prio }))}
                          className={`flex items-center justify-center gap-1.5 h-full px-2 rounded-lg border text-xs font-semibold transition-all cursor-pointer ${
                            isActive ? badgeConfig.active : badgeConfig.inactive
                          }`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${badgeConfig.dot}`} />
                          <span>{prio}</span>
                        </button>
                      );
                    })}
                  </div>
                </Field>
              </div>

              {/* 3. Due Date & Quick Presets */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-[10px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
                    Due Date <span className="ml-0.5 text-primary">*</span>
                  </label>
                  {form.dueDate && (
                    <span className="text-[11px] font-medium text-primary">
                      {(() => {
                        const status = getDueStatus(form.dueDate, false);
                        return status.label;
                      })()}
                    </span>
                  )}
                </div>

                {/* Quick Timing Preset Chips */}
                <div className="flex items-center flex-wrap gap-1.5 pb-1">
                  {DATE_PRESETS.map((pst) => {
                    const targetDate = applyDateOffset(pst.days);
                    const isActive = form.dueDate === targetDate;
                    return (
                      <button
                        key={pst.label}
                        type="button"
                        onClick={() => setForm((p) => ({ ...p, dueDate: targetDate }))}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                          isActive
                            ? "bg-primary text-primary-foreground border-primary shadow-2xs font-semibold"
                            : "bg-background border-border text-muted-foreground hover:text-foreground hover:bg-muted/60"
                        }`}
                      >
                        {pst.label}
                      </button>
                    );
                  })}
                </div>

                <DateField
                  value={form.dueDate}
                  min={todayYmd}
                  onChange={(nextDate) =>
                    setForm((p) => ({
                      ...p,
                      dueDate: nextDate,
                    }))
                  }
                  invalid={!form.dueDate || (!form.done && form.dueDate < todayYmd)}
                />
                {form.dueDate && form.dueDate < todayYmd && !form.done && (
                  <p className="text-[11px] text-amber-500 font-medium mt-1 flex items-center gap-1">
                    <WarningCircle size={13} weight="bold" />
                    Next follow-up date cannot be earlier than today ({todayYmd}).
                  </p>
                )}
              </div>

              {/* 4. Agenda & Notes + Template Chips */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-[10px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
                    Agenda / Discussion Notes
                  </label>
                  <span className="text-[10px] text-muted-foreground font-mono">
                    Quick Templates Below
                  </span>
                </div>

                {/* Note Starter Chips */}
                <div className="flex items-center flex-wrap gap-1.5 pb-1">
                  {NOTE_TEMPLATES.map((tmpl) => (
                    <button
                      key={tmpl}
                      type="button"
                      onClick={() =>
                        setForm((p) => ({
                          ...p,
                          note: p.note ? `${p.note}\n${tmpl}` : tmpl,
                        }))
                      }
                      className="px-2 py-0.5 rounded-md text-[11px] border border-border/80 bg-background text-muted-foreground hover:text-primary hover:border-primary/40 hover:bg-primary/5 transition-colors cursor-pointer"
                      title="Click to insert note starter"
                    >
                      + {tmpl}
                    </button>
                  ))}
                </div>

                <textarea
                  value={form.note}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      note: e.target.value,
                    }))
                  }
                  placeholder="e.g. Call to discuss comprehensive motor renewal terms and NCD transfer options..."
                  rows={3}
                  className={textAreaClass}
                />
              </div>

              {/* 5. Complete Toggle (when editing) */}
              {editItem && (
                <div className="flex items-center justify-between p-3 rounded-xl border border-border/70 bg-muted/20">
                  <div className="flex items-center gap-2">
                    <CheckCircle
                      size={18}
                      className={form.done ? "text-emerald-400" : "text-muted-foreground"}
                      weight={form.done ? "fill" : "regular"}
                    />
                    <div>
                      <div className="text-xs font-semibold text-foreground">
                        Task Status
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {form.done ? "Marked as completed" : "Mark task as resolved"}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, done: !p.done }))}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                      form.done
                        ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                        : "bg-background border-border text-foreground hover:bg-muted"
                    }`}
                  >
                    {form.done ? "Completed ✓" : "Mark Completed"}
                  </button>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between px-6 py-4 border-t border-border/70 bg-muted/20 rounded-b-2xl">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="h-9 px-4 text-xs font-semibold rounded-lg border border-border bg-background text-foreground hover:bg-muted transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={!form.dueDate || (!form.done && form.dueDate < todayYmd)}
                className="h-9 px-5 text-xs font-semibold rounded-lg border border-primary bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity cursor-pointer shadow-xs flex items-center gap-2"
              >
                <CheckCircle size={15} weight="bold" />
                <span>{editItem ? "Save Changes" : "Create Follow-up"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirm */}
      {deleteId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center"
          style={{
            background: "rgba(0,0,0,.6)",
            backdropFilter: "blur(4px)",
          }}
        >
          <div
            className="w-full max-w-sm rounded-2xl border p-6"
            style={{
              background: "var(--card)",
              borderColor: "rgba(239,68,68,.3)",
            }}
          >
            <div className="flex items-center gap-2 mb-2">
              <Trash size={18} className="text-red-500" weight="bold" />
              <div className="text-base font-bold text-foreground">
                Delete Follow-up?
              </div>
            </div>
            <div className="text-sm text-muted-foreground mb-6">
              This action cannot be undone.
            </div>
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setDeleteId(null)}
                className="h-8 px-3 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:bg-muted transition-colors cursor-pointer box-border"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                className="h-8 px-3.5 text-xs font-semibold rounded-md border border-destructive/30 bg-destructive text-destructive-foreground hover:opacity-90 transition-opacity cursor-pointer shadow-xs box-border flex items-center gap-1.5"
              >
                <Trash size={13} weight="bold" />
                Delete Task
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}