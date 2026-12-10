// src/components/ui/SearchModal.jsx — PelSure Enterprise Omni-Command Palette
import { useState, useEffect, useRef, useMemo } from "react";
import {
  MagnifyingGlass,
  X,
  Lightning,
  Compass,
  SlidersHorizontal,
  User,
  ShieldCheck,
  WarningCircle,
  FileText,
  ClockCounterClockwise,
  CurrencyDollar,
  CheckSquareOffset,
  Lightbulb,
  Trash,
  Receipt,
  Bank,
  CheckCircle,
  UserPlus,
  Export,
  Database,
  Lock,
  EyeSlash,
} from "@phosphor-icons/react";
import {
  searchOmniSync,
  searchOmniDeepDb,
  getRecentSearches,
  addRecentSearch,
  clearRecentSearches,
  getSuggestedQuickActions,
} from "../../lib/search/omniSearchEngine";
import { deepNavigate } from "../../lib/search/deepNavigator";
import { OMNI_CATEGORIES } from "../../lib/search/omniControlRegistry";

const FILTER_TABS = [
  { label: "All", type: "All" },
  { label: "Actions", type: "Actions", icon: Lightning },
  { label: "Pages", type: "Pages", icon: Compass },
  { label: "Controls", type: "Controls", icon: SlidersHorizontal },
  { label: "Clients", type: "Clients", icon: User },
  { label: "Policies", type: "Policies", icon: ShieldCheck },
  { label: "Accounting", type: "Accounting", icon: Bank },
  { label: "Guides", type: "Guides", icon: Lightbulb },
];

function getActionIcon(actionId) {
  switch (actionId) {
    case "action:new-client":
      return <UserPlus size={13} weight="bold" />;
    case "action:new-quote":
      return <FileText size={13} weight="bold" />;
    case "action:record-payment":
      return <Receipt size={13} weight="bold" />;
    case "action:reconcile-statement":
      return <Bank size={13} weight="bold" />;
    case "action:export-xero":
    case "action:export-gl":
      return <Export size={13} weight="bold" />;
    case "action:backup-db":
      return <Database size={13} weight="bold" />;
    case "action:lock-app":
      return <Lock size={13} weight="bold" />;
    case "action:toggle-privacy":
      return <EyeSlash size={13} weight="bold" />;
    default:
      return <Lightning size={13} weight="bold" />;
  }
}

function getBadgeDetails(item) {
  if (item.badge && item.badgeColor) {
    return {
      label: item.badge,
      color: item.badgeColor,
    };
  }

  switch (item.category) {
    case OMNI_CATEGORIES.ACTIONS:
      return {
        label: "Action",
        color: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
      };
    case OMNI_CATEGORIES.PAGES:
      return {
        label: item.tab ? "Tab" : "Page",
        color: "bg-blue-500/10 text-blue-400 border-blue-500/20",
      };
    case OMNI_CATEGORIES.CONTROLS:
      return {
        label: item.badge || "Control",
        color: "bg-violet-500/10 text-violet-400 border-violet-500/20",
      };
    case OMNI_CATEGORIES.HELP:
      return {
        label: "Guide",
        color: "bg-amber-500/10 text-amber-400 border-amber-500/20",
      };
    default:
      if (item.type === "Client") {
        return {
          label: "Client",
          color: "bg-primary/10 text-primary border-primary/20",
        };
      }
      if (item.type === "Policy") {
        return {
          label: "Policy",
          color: "bg-sky-500/10 text-sky-400 border-sky-500/20",
        };
      }
      if (item.type === "Claim") {
        return {
          label: "Claim",
          color: "bg-amber-500/10 text-amber-400 border-amber-500/20",
        };
      }
      if (item.type === "Quote") {
        return {
          label: "Quote",
          color: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
        };
      }
      if (item.type === "Transaction" || item.badge === "Receipt" || item.badge === "Payment") {
        return {
          label: item.badge || "Receipt",
          color: "bg-violet-500/10 text-violet-400 border-violet-500/20",
        };
      }
      if (item.type === "Commission") {
        return {
          label: "Commission",
          color: "bg-amber-500/10 text-amber-400 border-amber-500/20",
        };
      }
      if (item.type === "Tax Invoice") {
        return {
          label: "Tax Invoice",
          color: "bg-violet-500/10 text-violet-400 border-violet-500/20",
        };
      }
      return {
        label: item.type || "Item",
        color: "bg-muted text-muted-foreground border-border",
      };
  }
}

export default function SearchModal({
  onClose = () => {},
  onSelect,
  setActivePage,
  setViewingClient,
  setSelectedClient,
  setViewingPolicy,
  setClientBreadcrumbSource,
  setClientViewTab,
  setContextData,
}) {
  const [query, setQuery] = useState("");
  const [filterType, setFilterType] = useState("All");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [recentSearches, setRecentSearches] = useState([]);
  const [deepDbResults, setDeepDbResults] = useState([]);
  const [isDbSearching, setIsDbSearching] = useState(false);

  const resultsContainerRef = useRef(null);
  const inputRef = useRef(null);

  // Load recent searches on mount
  useEffect(() => {
    setRecentSearches(getRecentSearches());
  }, []);

  // Synchronous In-Memory Search (Instant < 0.3ms reaction on every single keystroke)
  const syncResults = useMemo(() => {
    if (!query.trim()) return [];
    return searchOmniSync(query, filterType);
  }, [query, filterType]);

  // Combine Synchronous with background deep SQLite results
  const allResults = useMemo(() => {
    if (!query.trim()) return [];
    const combined = [...syncResults];
    const seen = new Set(syncResults.map((r) => `${r.category}_${r.id}`));

    for (const r of deepDbResults) {
      const key = `${r.category}_${r.id}`;
      if (!seen.has(key)) {
        seen.add(key);
        combined.push(r);
      }
    }
    return combined;
  }, [syncResults, deepDbResults, query]);

  // Background SQLite FTS5 Query (Zero UI freeze, debounced 180ms)
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setDeepDbResults([]);
      setIsDbSearching(false);
      return;
    }

    setIsDbSearching(true);
    const timer = setTimeout(async () => {
      try {
        const rows = await searchOmniDeepDb(q, filterType);
        setDeepDbResults(rows);
      } catch (err) {
        console.warn("DB search err:", err);
      } finally {
        setIsDbSearching(false);
      }
    }, 180);

    return () => clearTimeout(timer);
  }, [query, filterType]);

  // Reset selected index when results change
  useEffect(() => {
    setSelectedIndex(0);
  }, [query, filterType]);

  // Handle Selection & Deep Navigation
  const handleItemSelect = (item) => {
    if (!item) return;

    if (query.trim()) {
      addRecentSearch(query.trim());
      setRecentSearches(getRecentSearches());
    }

    if (onSelect) {
      onSelect(item);
    }

    deepNavigate(item, {
      setActivePage,
      onClose,
      setViewingClient,
      setSelectedClient,
      setViewingPolicy,
      setClientBreadcrumbSource,
      setClientViewTab,
      setContextData,
    });
  };

  // Keyboard Navigation: ArrowDown, ArrowUp, Enter, Escape
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }

      const activeList = query.trim() ? allResults : getSuggestedQuickActions();
      if (activeList.length === 0) return;

      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((prev) => (prev + 1) % activeList.length);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((prev) => (prev - 1 + activeList.length) % activeList.length);
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (activeList[selectedIndex]) {
          handleItemSelect(activeList[selectedIndex]);
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [allResults, selectedIndex, query, onClose]);

  // Scroll active item into view
  useEffect(() => {
    if (resultsContainerRef.current) {
      const activeEl = resultsContainerRef.current.querySelector(
        `[data-index="${selectedIndex}"]`
      );
      if (activeEl) {
        activeEl.scrollIntoView({ block: "nearest" });
      }
    }
  }, [selectedIndex]);

  // Suggested actions for empty search state
  const suggestedActions = useMemo(() => getSuggestedQuickActions(), []);

  return (
    <div className="fixed inset-0 z-[100000] flex items-start justify-center pt-14 sm:pt-20 px-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/65 backdrop-blur-xs transition-opacity animate-in fade-in duration-150"
        onClick={onClose}
      />

      {/* Spotlight Command Modal */}
      <div
        className="relative w-full max-w-3xl bg-card border border-border rounded-xl shadow-2xl overflow-hidden flex flex-col z-10 animate-in fade-in zoom-in-95 duration-150"
        style={{
          backgroundColor: "hsl(var(--card, 222 47% 11%))",
          boxShadow: "0 25px 60px -12px rgba(0, 0, 0, 0.8), 0 0 0 1px hsl(var(--border))",
        }}
      >
        {/* Search Input Bar */}
        <div className="flex items-center gap-3.5 px-5 py-4 border-b border-border/80 bg-muted/10">
          <MagnifyingGlass size={20} className="text-primary shrink-0" weight="bold" />

          <input
            ref={inputRef}
            autoFocus
            placeholder="Type anything: paper format, swift, bnm license, sst, reconcile, clients..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="flex-1 bg-transparent outline-none border-none text-base text-foreground placeholder:text-muted-foreground/70 font-medium"
          />

          <div className="flex items-center gap-2 shrink-0">
            {isDbSearching && (
              <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-primary animate-ping" />
                syncing
              </span>
            )}
            <kbd className="text-[10.5px] font-mono px-2 py-0.5 bg-muted text-muted-foreground rounded-md border border-border/70 font-semibold">
              ESC
            </kbd>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors bg-transparent border-none cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Filter Tabs Bar (Only when query is present) */}
        {query.trim().length > 0 && (
          <div
            role="tablist"
            className="flex items-center gap-1 px-4 py-2 border-b border-border/70 bg-muted/5 overflow-x-auto no-scrollbar shrink-0"
          >
            {FILTER_TABS.map((tab) => {
              const isActive = filterType === tab.type;
              const Icon = tab.icon;
              return (
                <button
                  key={tab.type}
                  type="button"
                  onClick={() => {
                    setFilterType(tab.type);
                    setSelectedIndex(0);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs rounded-lg font-semibold transition-all whitespace-nowrap cursor-pointer border-none outline-none ${
                    isActive
                      ? "bg-primary text-primary-foreground font-bold shadow-xs"
                      : "bg-muted/40 text-muted-foreground hover:bg-muted/80 hover:text-foreground"
                  }`}
                >
                  {Icon && <Icon size={12} weight="bold" />}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Results Body */}
        <div
          ref={resultsContainerRef}
          className="max-h-[460px] overflow-y-auto divide-y divide-border/50"
        >
          {query.trim().length > 0 ? (
            allResults.length > 0 ? (
              allResults.map((item, idx) => {
                const isSelected = idx === selectedIndex;
                const badge = getBadgeDetails(item);

                return (
                  <div
                    key={`${item.category}_${item.id}_${idx}`}
                    data-index={idx}
                    onClick={() => handleItemSelect(item)}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    className={`flex items-center justify-between px-5 py-3 cursor-pointer transition-colors ${
                      isSelected ? "bg-primary/10" : "hover:bg-muted/30"
                    }`}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span
                        className={`inline-flex items-center gap-1 text-[10px] uppercase tracking-wider px-2 py-0.5 rounded font-bold border shrink-0 ${badge.color}`}
                      >
                        {badge.label}
                      </span>

                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-foreground truncate">
                          {item.label}
                        </div>
                        <div className="text-xs text-muted-foreground truncate mt-0.5">
                          {item.sub}
                        </div>
                      </div>
                    </div>

                    {isSelected && (
                      <div className="flex items-center gap-1.5 text-[11px] text-primary font-semibold shrink-0 pl-3">
                        <span>Open</span>
                        <kbd className="font-mono bg-primary/15 text-primary px-1.5 py-0.5 rounded border border-primary/30 text-[10px] leading-none">↵</kbd>
                      </div>
                    )}
                  </div>
                );
              })
            ) : (
              <div className="px-5 py-12 text-center text-sm text-muted-foreground">
                No matching controls, pages, or records found for &quot;
                <strong className="text-foreground">{query}</strong>&quot;
              </div>
            )
          ) : (
            // Zero-State Launcher: Recent Searches + Suggested Quick Actions
            <div className="p-5 flex flex-col gap-6">
              {/* Recent Searches */}
              {recentSearches.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      Recent Searches
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        clearRecentSearches();
                        setRecentSearches([]);
                      }}
                      className="text-[11px] text-muted-foreground hover:text-foreground flex items-center gap-1 cursor-pointer bg-transparent border-none"
                    >
                      <Trash size={12} />
                      Clear
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {recentSearches.map((term) => (
                      <button
                        key={term}
                        type="button"
                        onClick={() => setQuery(term)}
                        className="px-3 py-1 text-xs rounded-lg border border-border bg-muted/40 text-foreground hover:bg-muted hover:border-primary/50 transition-colors cursor-pointer"
                      >
                        {term}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Suggested Quick Actions */}
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-2.5">
                  Suggested Quick Actions &amp; Triggers
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {suggestedActions.map((action, idx) => {
                    const isSelected = idx === selectedIndex;
                    return (
                      <button
                        key={action.id}
                        type="button"
                        data-index={idx}
                        onClick={() => handleItemSelect(action)}
                        onMouseEnter={() => setSelectedIndex(idx)}
                        className={`flex items-start gap-3 p-3 rounded-lg border text-left transition-all cursor-pointer ${
                          isSelected
                            ? "bg-primary/10 border-primary/40 shadow-xs"
                            : "bg-muted/20 border-border hover:bg-muted/50 hover:border-border"
                        }`}
                      >
                        <span
                          className={`inline-flex items-center justify-center w-6 h-6 rounded-md shrink-0 text-xs font-bold border ${action.badgeColor || "bg-primary/10 text-primary border-primary/20"}`}
                        >
                          {getActionIcon(action.id)}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-foreground truncate">
                            {action.label}
                          </div>
                          <div className="text-[11px] text-muted-foreground truncate mt-0.5">
                            {action.sub}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Shortcut Bar */}
        <div className="flex items-center justify-between px-5 py-2.5 border-t border-border/80 bg-muted/20 text-[11px] text-muted-foreground shrink-0">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1">
              <kbd className="font-mono bg-muted px-1.5 py-0.5 rounded border border-border/60">↑</kbd>
              <kbd className="font-mono bg-muted px-1.5 py-0.5 rounded border border-border/60">↓</kbd>
              Navigate
            </span>
            <span className="flex items-center gap-1">
              <kbd className="font-mono bg-muted px-1.5 py-0.5 rounded border border-border/60">↵</kbd>
              Select
            </span>
            <span className="flex items-center gap-1">
              <kbd className="font-mono bg-muted px-1.5 py-0.5 rounded border border-border/60">esc</kbd>
              Close
            </span>
          </div>
          <span className="text-[10px] text-muted-foreground/80 font-mono">
            PelSure Omni-Search • 0ms in-memory
          </span>
        </div>
      </div>
    </div>
  );
}