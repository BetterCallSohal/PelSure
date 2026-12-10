import { useState, useMemo, useRef, useEffect } from "react";
import ImportSelect from "./ImportSelect";
import { WarningCircle, CheckCircle, MagicWand, Info, Trash, CheckSquareOffset, Warning, MagnifyingGlass, X, FunnelSimple, CaretDown, Check } from "@phosphor-icons/react";
import { LaneMappingProfile } from "../../../lib/import/profiles/types";
import { formatPhoneNumber } from "../../../utils/phoneFormatter";

interface MappingTableProps {
  headers: string[];
  sampleRows: any[];
  fieldMappings: Record<string, any>;
  laneProfile: LaneMappingProfile;
  onMappingChange: (targetField: string, sourceCol: string) => void;
  onAutoMapStrict: () => void;
  onAutoMapBalanced: () => void;
  onClearLowConfidence: () => void;
  onClearAll: () => void;
}

export default function MappingTable({ 
  headers, 
  sampleRows, 
  fieldMappings, 
  laneProfile,
  onMappingChange,
  onAutoMapStrict,
  onAutoMapBalanced,
  _onClearLowConfidence,
  onClearAll
}: MappingTableProps) {
  const [filter, setFilter] = useState<'all' | 'mapped' | 'unmapped' | 'required' | 'conflicts'>('all');
  const [filterOpen, setFilterOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const filterDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!filterOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (filterDropdownRef.current && !filterDropdownRef.current.contains(e.target as Node)) {
        setFilterOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFilterOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [filterOpen]);

  const getMappingInfo = (targetField: string) => {
    if (!fieldMappings || typeof fieldMappings !== "object") {
      return { sourceCol: "", confidence: "none", reason: "" };
    }
    const val = fieldMappings[targetField];
    if (!val) return { sourceCol: "", confidence: "none", reason: "" };
    if (typeof val === "string") return { sourceCol: val, confidence: "manual", reason: "Manually mapped" };
    if (typeof val === "object") {
      return {
        sourceCol: String(val.sourceCol ?? ""),
        confidence: val.confidence || "manual",
        reason: val.reason || "Manually mapped",
      };
    }
    return { sourceCol: "", confidence: "none", reason: "" };
  };

  const sourceToTargets = useMemo(() => {
    const map: Record<string, string[]> = {};
    if (!laneProfile) return map;
    for (const f of laneProfile.fields) {
      const info = getMappingInfo(f.targetField);
      if (info.sourceCol) {
        if (!map[info.sourceCol]) map[info.sourceCol] = [];
        map[info.sourceCol].push(f.targetField);
      }
    }
    return map;
  }, [fieldMappings, laneProfile]);

  const totalFields = laneProfile?.fields?.length || 0;
  const mappedCount = useMemo(() => {
    if (!laneProfile) return 0;
    return laneProfile.fields.filter(f => Boolean(getMappingInfo(f.targetField).sourceCol)).length;
  }, [fieldMappings, laneProfile]);

  const conflictCount = Object.values(sourceToTargets).filter(arr => arr.length > 1).length;

  const requiredUnmappedCount = useMemo(() => {
    if (!laneProfile) return 0;
    return laneProfile.fields.filter(f => f.required && !Boolean(getMappingInfo(f.targetField).sourceCol)).length;
  }, [fieldMappings, laneProfile]);

  const filterOptions = [
    { id: 'all' as const, label: 'All Fields', count: totalFields },
    { id: 'mapped' as const, label: 'Mapped', count: mappedCount },
    { id: 'unmapped' as const, label: 'Unmapped', count: totalFields - mappedCount },
    { id: 'required' as const, label: 'Required Unmapped', count: requiredUnmappedCount },
    { id: 'conflicts' as const, label: 'Conflicts', count: conflictCount },
  ];

  const getFilterButtonLabel = () => {
    if (filter === 'all') return 'All Fields';
    if (filter === 'mapped') return `Mapped (${mappedCount})`;
    if (filter === 'unmapped') return `Unmapped (${totalFields - mappedCount})`;
    if (filter === 'required') return `Required (${requiredUnmappedCount})`;
    if (filter === 'conflicts') return `Conflicts (${conflictCount})`;
    return 'Filter';
  };

  const filteredFields = useMemo(() => {
    if (!laneProfile) return [];
    return laneProfile.fields.filter(field => {
      const info = getMappingInfo(field.targetField);
      
      // Text search match
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase().trim();
        const matchesTarget = field.targetField.toLowerCase().includes(q) || field.label.toLowerCase().includes(q);
        const matchesSource = info.sourceCol && info.sourceCol.toLowerCase().includes(q);
        if (!matchesTarget && !matchesSource) return false;
      }

      // Filter tabs
      if (filter === 'mapped') return Boolean(info.sourceCol);
      if (filter === 'unmapped') return !info.sourceCol;
      if (filter === 'required') return field.required && !info.sourceCol;
      if (filter === 'conflicts') {
        return info.sourceCol && sourceToTargets[info.sourceCol]?.length > 1;
      }
      return true;
    });
  }, [laneProfile, fieldMappings, filter, searchTerm, sourceToTargets]);

  if (!laneProfile) return null;

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-transparent">
      {/* Top Controls & Toolbar - Consolidated 1-Line Row */}
      <div className="flex items-center justify-between gap-2 mb-2.5 flex-none flex-nowrap">
        {/* Left Actions & Progress */}
        <div className="flex items-center gap-1.5 sm:gap-2 flex-nowrap shrink-0">
          <button
            type="button"
            onClick={onAutoMapBalanced}
            className="flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg border border-primary/30 bg-primary/10 hover:bg-primary/20 text-primary transition-colors font-semibold cursor-pointer shadow-2xs whitespace-nowrap"
            title="Automatically match source columns to PelSure fields"
          >
            <MagicWand size={14} className="text-primary" weight="fill" />
            <span className="hidden sm:inline">Smart Auto-Map</span>
            <span className="sm:hidden">Auto-Map</span>
          </button>
          <button
            type="button"
            onClick={onAutoMapStrict}
            className="flex items-center gap-1.5 text-xs px-2 py-1.5 rounded-lg border border-border bg-card hover:bg-muted text-foreground transition-colors font-medium cursor-pointer shadow-2xs whitespace-nowrap"
            title="Only map exact verbatim name matches"
          >
            <span>Strict Only</span>
          </button>
          <button
            type="button"
            onClick={onClearAll}
            className="flex items-center gap-1 text-xs px-2 py-1.5 rounded-lg border border-border bg-card hover:bg-destructive/10 hover:text-destructive hover:border-destructive/30 text-muted-foreground transition-colors cursor-pointer whitespace-nowrap"
            title="Clear all field mappings"
          >
            <Trash size={12} />
            <span>Clear All</span>
          </button>

          {/* Quick Mapping Stats Badge */}
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs bg-muted/60 border border-border/80 text-muted-foreground whitespace-nowrap">
            <span className="font-semibold text-emerald-400">{mappedCount}</span>
            <span>of</span>
            <span className="font-semibold text-foreground">{totalFields}</span>
            <span className="hidden md:inline">mapped</span>
            <span className="text-[11px] opacity-70">({Math.round((mappedCount / (totalFields || 1)) * 100)}%)</span>
          </div>
        </div>

        {/* Right Search & Filter Dropdown in ONE Single Line */}
        <div className="flex items-center gap-2 flex-nowrap shrink-0">
          {/* Quick Search */}
          <div className="relative flex items-center w-32 sm:w-44 shrink-0">
            <MagnifyingGlass size={13} className="absolute left-2.5 text-muted-foreground pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search fields..."
              className="w-full pl-8 pr-7 py-1 text-xs bg-card/80 border border-border rounded-lg text-foreground placeholder:text-muted-foreground outline-none focus:border-primary transition-colors"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm("")}
                className="absolute right-2 text-muted-foreground hover:text-foreground cursor-pointer"
                title="Clear search"
              >
                <X size={12} />
              </button>
            )}
          </div>

          {/* Custom PelSure Filter Dropdown */}
          <div className="relative shrink-0" ref={filterDropdownRef}>
            <button
              type="button"
              onClick={() => setFilterOpen((p) => !p)}
              className={`flex items-center gap-1.5 px-2.5 py-1 text-xs border rounded-lg transition-all cursor-pointer shadow-2xs whitespace-nowrap ${
                filter !== 'all'
                  ? 'bg-primary/10 border-primary/40 text-primary font-semibold'
                  : 'bg-card border-border hover:bg-muted text-foreground font-medium'
              }`}
            >
              <FunnelSimple size={13} className={filter !== 'all' ? 'text-primary' : 'text-muted-foreground'} />
              <span>{getFilterButtonLabel()}</span>
              {conflictCount > 0 && filter !== 'conflicts' && (
                <span className="bg-amber-500 text-black font-bold rounded-full px-1.5 py-0.2 text-[9px] leading-tight" title={`${conflictCount} conflicting column mapping(s)`}>
                  {conflictCount}
                </span>
              )}
              <CaretDown size={11} className={`text-muted-foreground transition-transform duration-150 ${filterOpen ? 'rotate-180' : ''}`} />
            </button>

            {/* Custom Dropdown Popover */}
            {filterOpen && (
              <div 
                className="absolute right-0 top-full mt-1.5 w-52 bg-card border border-border rounded-xl shadow-xl p-1 z-[100] animate-in fade-in zoom-in-95 duration-100"
                style={{ backgroundColor: "hsl(var(--card))" }}
              >
                <div className="px-2.5 py-1 text-[10px] font-semibold tracking-wider text-muted-foreground uppercase border-b border-border/50 mb-1">
                  Filter Mapping Fields
                </div>
                <div className="space-y-0.5">
                  {filterOptions.map((opt) => {
                    const isSelected = filter === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setFilter(opt.id);
                          setFilterOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-primary/15 text-primary font-semibold'
                            : 'text-foreground hover:bg-muted/80 font-normal'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          {opt.id === 'all' && <FunnelSimple size={13} className={isSelected ? 'text-primary' : 'text-muted-foreground'} />}
                          {opt.id === 'mapped' && <CheckCircle size={13} className="text-emerald-400" />}
                          {opt.id === 'unmapped' && <X size={13} className="text-muted-foreground" />}
                          {opt.id === 'required' && <WarningCircle size={13} className={opt.count > 0 ? "text-rose-400" : "text-muted-foreground"} />}
                          {opt.id === 'conflicts' && <Warning size={13} className={opt.count > 0 ? "text-amber-400" : "text-muted-foreground"} />}
                          <span>{opt.label}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                            opt.id === 'conflicts' && opt.count > 0
                              ? 'bg-amber-500 text-black font-bold'
                              : opt.id === 'required' && opt.count > 0
                              ? 'bg-destructive/20 text-destructive font-semibold'
                              : isSelected
                              ? 'bg-primary/25 text-primary font-semibold'
                              : 'bg-muted text-muted-foreground font-medium'
                          }`}>
                            {opt.count}
                          </span>
                          {isSelected && <Check size={12} weight="bold" className="text-primary shrink-0" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Enterprise Streamlined 3-Column Mapping Table */}
      <div className="flex-1 min-h-0 rounded-xl border border-border bg-card shadow-xs overflow-hidden flex flex-col mb-3">
        <div className="flex-1 min-h-0 overflow-auto">
          <table className="w-full text-left border-collapse min-w-[560px]">
            <thead className="border-b border-border bg-card sticky top-0 z-20 shadow-2xs">
              <tr>
                <th className="px-3.5 py-2.5 text-xs font-semibold text-foreground w-[34%] whitespace-nowrap bg-card">
                  PelSure Field
                </th>
                <th className="px-3.5 py-2.5 text-xs font-semibold text-foreground w-[52%] bg-card">
                  Source Column & Sample Preview
                </th>
                <th className="px-3.5 py-2.5 text-xs font-semibold text-foreground w-[14%] text-center whitespace-nowrap bg-card">
                  Match Status
                </th>
              </tr>
            </thead>
          <tbody className="divide-y divide-border/60">
            {filteredFields.map(field => {
              const info = getMappingInfo(field.targetField);
              const sourceCol = info.sourceCol;
              
              // Compute sample values preview
              let samplePreview = "—";
              if (sourceCol && Array.isArray(sampleRows) && sampleRows.length > 0) {
                let samples = sampleRows
                  .slice(0, 3)
                  .map(r => (r && typeof r === "object" ? r[sourceCol] : undefined))
                  .filter(v => v !== null && v !== undefined && String(v).trim() !== "");
                if (field.targetField === "phone" || field.targetField === "alternatePhone") {
                  samples = samples.map(s => {
                    try {
                      return formatPhoneNumber(s);
                    } catch {
                      return String(s);
                    }
                  });
                }
                if (samples.length > 0) {
                  samplePreview = samples.join(", ");
                  if (samplePreview.length > 60) samplePreview = samplePreview.substring(0, 60) + "...";
                }
              }

              const isConflict = sourceCol && sourceToTargets[sourceCol]?.length > 1;

              return (
                <tr key={field.targetField} className={`hover:bg-muted/30 transition-colors ${isConflict ? 'bg-amber-500/10' : ''}`}>
                  {/* Column 1: PelSure Field (Single clean line, no category pills or code keys) */}
                  <td className="px-3.5 py-2.5 text-xs font-medium text-foreground align-top">
                    <div className="flex items-center gap-1.5 pt-1">
                      <span className="font-semibold text-foreground text-xs whitespace-nowrap">{field.label}</span>
                      {field.required && <span className="text-destructive font-bold text-xs" title="Required Field">*</span>}
                    </div>
                  </td>
                  
                  {/* Column 2: Source Column Dropdown & Integrated Sample Preview */}
                  <td className="px-3.5 py-2.5 align-top">
                    <div className="flex flex-col gap-1 max-w-lg">
                      <ImportSelect 
                        value={sourceCol || ""} 
                        onChange={(val) => onMappingChange(field.targetField, val)} 
                        options={[
                          { label: "-- Ignore (Skip Field) --", value: "" },
                          ...(Array.isArray(headers) ? headers : [])
                            .filter(h => h != null && String(h).trim() !== "")
                            .map(h => ({ label: String(h), value: String(h) }))
                        ]} 
                      />
                      
                      {/* Integrated Sample Preview Line */}
                      {sourceCol && samplePreview !== "—" && (
                        <div className="text-[11px] text-muted-foreground font-mono truncate px-1 flex items-center gap-1.5" title={samplePreview}>
                          <span className="text-muted-foreground/50 shrink-0 font-sans text-[10px] uppercase tracking-wide">Sample:</span>
                          <span className="truncate">{samplePreview}</span>
                        </div>
                      )}

                      {/* Conflict Notification */}
                      {isConflict && (
                        <div className="flex items-center gap-1 text-[11px] text-amber-500 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
                          <Warning size={12} weight="fill" className="shrink-0" />
                          <span>Multiple fields mapped to this column</span>
                        </div>
                      )}

                      {/* Required Unmapped Alert */}
                      {!sourceCol && field.required && (
                        <div className="flex items-center gap-1 text-[11px] text-destructive font-medium bg-destructive/10 px-2 py-0.5 rounded border border-destructive/20">
                          <WarningCircle size={12} weight="fill" />
                          <span>Required field unmapped</span>
                        </div>
                      )}
                    </div>
                  </td>

                  {/* Column 3: Match Confidence Badge */}
                  <td className="px-3.5 py-2.5 text-center align-top pt-2">
                    <div className="flex justify-center group relative cursor-help">
                      {info.confidence === 'high' ? (
                        <div className="inline-flex items-center gap-1 text-emerald-400 bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap">
                          <CheckCircle size={13} weight="fill" />
                          <span>High</span>
                        </div>
                      ) : info.confidence === 'medium' ? (
                        <div className="inline-flex items-center gap-1 text-blue-400 bg-blue-500/15 border border-blue-500/30 px-2 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap">
                          <CheckSquareOffset size={13} weight="fill" />
                          <span>Med</span>
                        </div>
                      ) : info.confidence === 'low' ? (
                        <div className="inline-flex items-center gap-1 text-amber-400 bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap">
                          <WarningCircle size={13} weight="fill" />
                          <span>Low</span>
                        </div>
                      ) : info.confidence === 'manual' ? (
                        <div className="inline-flex items-center gap-1 text-primary bg-primary/15 border border-primary/30 px-2 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap">
                          <CheckCircle size={13} />
                          <span>Custom</span>
                        </div>
                      ) : field.required ? (
                        <div className="inline-flex items-center gap-1 text-destructive bg-destructive/15 border border-destructive/30 px-2 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap">
                          <WarningCircle size={13} weight="fill" />
                          <span>Required</span>
                        </div>
                      ) : (
                        <div className="text-muted-foreground/40 text-xs">
                          —
                        </div>
                      )}
                      
                      {info.reason && (
                        <div className="absolute right-full mr-2 top-1/2 -translate-y-1/2 w-48 p-2 bg-popover border border-border rounded-lg shadow-xl opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all text-[11px] text-popover-foreground z-50 text-left">
                          <div className="flex items-start gap-1.5 mb-1 font-semibold text-primary">
                            <Info size={13} className="mt-0.5 shrink-0" />
                            <span>Mapping Engine</span>
                          </div>
                          <p className="opacity-90 leading-tight">{info.reason}</p>
                        </div>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
            {filteredFields.length === 0 && (
              <tr>
                <td colSpan={3} className="px-4 py-8 text-center text-muted-foreground text-xs italic">
                  No matching fields found for &quot;{searchTerm || filter}&quot;.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  </div>
);
}
