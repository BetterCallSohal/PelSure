import React, { useState, useEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import {
  FileCsv,
  DownloadSimple,
  MagnifyingGlass,
  Check,
  CheckSquare,
  Square,
  ArrowCounterClockwise,
  X,
  Tag,
  Funnel,
  SlidersHorizontal,
  CircleNotch,
  DotsSixVertical,
  ArrowUp,
  ArrowDown,
  Trash,
  Plus,
  BookmarkSimple,
  PencilSimple,
  CaretDown,
  Eye,
  CheckCircle,
} from "@phosphor-icons/react";
import { escapeCsvCell } from "../../utils/exportCsv.js";
import { showToast } from "../../utils/showToast.js";

/**
 * PelSure Enterprise Apple-Inspired Universal Export Customizer Modal
 * 
 * Features:
 * 1. Custom Column Ordering (1st, 2nd, 3rd... left-to-right sequence).
 * 2. Visual Drag & Drop + One-Click Up/Down Reordering.
 * 3. Saved Named Export Templates scoped per entity (Clients, Policies, Commissions, Claims, etc.).
 * 4. Dual-pane studio layout on desktop, responsive segmented tabs on compact screens.
 * 5. Modern Apple macOS aesthetics: minimalist rows, crisp typography, no cluttered pill-boxes.
 * 6. Local SQLite persistence + localStorage fast cache.
 * 7. Live CSV column header preview.
 */
export default function ExportCustomizerModal({
  isOpen,
  onClose = () => {},
  title = "Export to CSV",
  entityKey = "records",
  recordCount = 0,
  isAllMatching = false,
  defaultFilename = "export.csv",
  columns = [],
  sampleRows = [],
  onExport,
}) {
  // Navigation & Filtering
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [mobileTab, setMobileTab] = useState("catalog"); // "catalog" | "sequence"
  const [filename, setFilename] = useState(defaultFilename);
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(null);

  // Column Ordering (Strict Array Sequence)
  const [orderedColIds, setOrderedColIds] = useState([]);
  const [activeDragId, setActiveDragId] = useState(null);
  const dragSourceIdRef = useRef(null);
  const sequenceListRef = useRef(null);

  // Templates Management
  const [customTemplates, setCustomTemplates] = useState([]);
  const [activeTemplateId, setActiveTemplateId] = useState("preset_default");
  const [isTemplateMenuOpen, setIsTemplateMenuOpen] = useState(false);
  const [isSavingTemplate, setIsSavingTemplate] = useState(false);
  const [newTemplateName, setNewTemplateName] = useState("");
  const [makeDefaultTemplate, setMakeDefaultTemplate] = useState(false);

  const templateMenuRef = useRef(null);
  const saveDialogRef = useRef(null);

  const storageKeyOrder = `pelsure_export_order_${entityKey}`;
  const storageKeyTemplates = `pelsure_export_templates_${entityKey}`;
  const storageKeyDefaultTpl = `pelsure_export_default_tpl_${entityKey}`;

  // 1. Detect dynamic custom fields from sample rows or data
  const dynamicCustomCols = useMemo(() => {
    if (!Array.isArray(sampleRows) || sampleRows.length === 0) return [];
    const seenCustomKeys = new Set();
    const dynamicCols = [];

    const sampleLimit = Math.min(sampleRows.length, 50);
    for (let i = 0; i < sampleLimit; i++) {
      const row = sampleRows[i];
      if (!row) continue;

      const cf = row.data?.customFields;
      if (cf && typeof cf === "object" && !Array.isArray(cf)) {
        for (const k of Object.keys(cf)) {
          if (!seenCustomKeys.has(k)) {
            seenCustomKeys.add(k);
            dynamicCols.push({
              id: `cf_${k}`,
              label: k,
              category: "Custom & Source",
              defaultSelected: false,
              get: (r) => r.data?.customFields?.[k] ?? "",
            });
          }
        }
      }

      const rsd = row.data?.rawSourceData;
      if (rsd && typeof rsd === "object" && !Array.isArray(rsd)) {
        for (const k of Object.keys(rsd)) {
          if (!seenCustomKeys.has(k)) {
            seenCustomKeys.add(k);
            dynamicCols.push({
              id: `rsd_${k}`,
              label: k,
              category: "Custom & Source",
              defaultSelected: false,
              get: (r) => r.data?.rawSourceData?.[k] ?? "",
            });
          }
        }
      }
    }

    return dynamicCols;
  }, [sampleRows]);

  // Combined available columns
  const allAvailableColumns = useMemo(() => {
    const std = (columns || []).map((col, idx) => ({
      id: col.id || col.key || `col_${idx}_${col.label || "field"}`,
      label: col.label || col.key || `Column ${idx + 1}`,
      category: col.category || "Standard Fields",
      defaultSelected: col.defaultSelected !== false,
      get: col.get,
      key: col.key,
    }));

    return [...std, ...dynamicCustomCols];
  }, [columns, dynamicCustomCols]);

  // O(1) Column Lookup Map
  const colMap = useMemo(() => {
    const map = new Map();
    allAvailableColumns.forEach((c) => map.set(c.id, c));
    return map;
  }, [allAvailableColumns]);

  // O(1) Set of currently selected column IDs
  const selectedColIdsSet = useMemo(() => new Set(orderedColIds), [orderedColIds]);

  // Categories list
  const categories = useMemo(() => {
    const cats = new Set(["All"]);
    allAvailableColumns.forEach((c) => {
      if (c.category) cats.add(c.category);
    });
    return Array.from(cats);
  }, [allAvailableColumns]);

  // Filtered columns based on search and category
  const filteredColumns = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allAvailableColumns.filter((c) => {
      const matchesCat = selectedCategory === "All" || c.category === selectedCategory;
      const matchesSearch = !q || c.label.toLowerCase().includes(q) || (c.category && c.category.toLowerCase().includes(q));
      return matchesCat && matchesSearch;
    });
  }, [allAvailableColumns, selectedCategory, search]);

  // Close menus on outside click
  useEffect(() => {
    function handleOutsideClick(e) {
      if (templateMenuRef.current && !templateMenuRef.current.contains(e.target)) {
        setIsTemplateMenuOpen(false);
      }
      if (saveDialogRef.current && !saveDialogRef.current.contains(e.target)) {
        setIsSavingTemplate(false);
      }
    }
    if (isTemplateMenuOpen || isSavingTemplate) {
      document.addEventListener("mousedown", handleOutsideClick);
      return () => document.removeEventListener("mousedown", handleOutsideClick);
    }
  }, [isTemplateMenuOpen, isSavingTemplate]);

  // ── Load Templates & Column Order on Open ──
  useEffect(() => {
    if (!isOpen) return;

    setFilename(defaultFilename);
    setIsExporting(false);
    setExportProgress(null);
    setSearch("");
    setIsTemplateMenuOpen(false);
    setIsSavingTemplate(false);

    let isMounted = true;

    async function initTemplatesAndOrder() {
      // 1. Fast Load from localStorage cache
      let localTemplates = [];
      let defaultTplId = null;
      let savedOrder = null;
      try {
        const rawTpl = localStorage.getItem(storageKeyTemplates);
        if (rawTpl) localTemplates = JSON.parse(rawTpl);
        defaultTplId = localStorage.getItem(storageKeyDefaultTpl);
        const rawOrder = localStorage.getItem(storageKeyOrder);
        if (rawOrder) savedOrder = JSON.parse(rawOrder);
      } catch {}

      // 2. Fetch Source-of-Truth from physical SQLite database (Permanent Storage)
      try {
        const { dbGetSettings } = await import("../../db/queries");
        const [allTpl, allDefs, allOrders] = await Promise.all([
          dbGetSettings("export_templates"),
          dbGetSettings("export_default_templates"),
          dbGetSettings("export_column_orders"),
        ]);

        if (allTpl && Array.isArray(allTpl[entityKey])) {
          localTemplates = allTpl[entityKey];
          try {
            localStorage.setItem(storageKeyTemplates, JSON.stringify(localTemplates));
          } catch {}
        }
        if (allDefs && allDefs[entityKey]) {
          defaultTplId = allDefs[entityKey];
          try {
            localStorage.setItem(storageKeyDefaultTpl, defaultTplId);
          } catch {}
        }
        if (allOrders && Array.isArray(allOrders[entityKey])) {
          savedOrder = allOrders[entityKey];
          try {
            localStorage.setItem(storageKeyOrder, JSON.stringify(savedOrder));
          } catch {}
        }
      } catch (err) {
        console.warn("[ExportCustomizer] SQLite template fetch error:", err);
      }

      if (!isMounted) return;
      setCustomTemplates(localTemplates);

      // Check default template
      const foundDefault = localTemplates.find((t) => t.id === defaultTplId || t.isDefault);
      if (foundDefault && Array.isArray(foundDefault.columnIds) && foundDefault.columnIds.length > 0) {
        setActiveTemplateId(foundDefault.id);
        const validIds = foundDefault.columnIds.filter((id) => colMap.has(id));
        setOrderedColIds(validIds);
        return;
      }

      // Check saved custom order
      if (Array.isArray(savedOrder) && savedOrder.length > 0) {
        const validSaved = savedOrder.filter((id) => colMap.has(id));
        if (validSaved.length > 0) {
          setOrderedColIds(validSaved);
          setActiveTemplateId("custom");
          return;
        }
      }

      // Fallback: Standard Default Columns in natural order
      const initial = [];
      allAvailableColumns.forEach((c) => {
        if (c.defaultSelected !== false && c.category !== "Custom & Source") {
          initial.push(c.id);
        }
      });
      setOrderedColIds(initial);
      setActiveTemplateId("preset_default");
    }

    initTemplatesAndOrder();

    return () => {
      isMounted = false;
    };
  }, [isOpen, allAvailableColumns, defaultFilename, entityKey, storageKeyOrder, storageKeyTemplates, storageKeyDefaultTpl, colMap]);

  // ── Centralized Order Persistence (localStorage cache + permanent SQLite database) ──
  const persistOrder = (newOrder) => {
    try {
      localStorage.setItem(storageKeyOrder, JSON.stringify(newOrder));
    } catch {}
    import("../../db/queries").then(async ({ dbGetSettings, dbSaveSettings }) => {
      try {
        const allOrders = (await dbGetSettings("export_column_orders")) || {};
        allOrders[entityKey] = newOrder;
        await dbSaveSettings(allOrders, "export_column_orders");
      } catch (err) {
        console.warn("[ExportCustomizer] SQLite order persist error:", err);
      }
    }).catch(() => {});
  };

  // ── Column Ordering Actions ──
  const toggleColumn = (id) => {
    setOrderedColIds((prev) => {
      let next;
      if (prev.includes(id)) {
        next = prev.filter((colId) => colId !== id);
      } else {
        next = [...prev, id]; // Appends cleanly to the sequence
      }
      persistOrder(next);
      setActiveTemplateId("custom");
      return next;
    });
  };

  const moveColumnUp = (idx) => {
    if (idx <= 0) return;
    setOrderedColIds((prev) => {
      const copy = [...prev];
      const temp = copy[idx - 1];
      copy[idx - 1] = copy[idx];
      copy[idx] = temp;
      persistOrder(copy);
      setActiveTemplateId("custom");
      return copy;
    });
  };

  const moveColumnDown = (idx) => {
    if (idx >= orderedColIds.length - 1) return;
    setOrderedColIds((prev) => {
      const copy = [...prev];
      const temp = copy[idx + 1];
      copy[idx + 1] = copy[idx];
      copy[idx] = temp;
      persistOrder(copy);
      setActiveTemplateId("custom");
      return copy;
    });
  };

  const moveColumnToTop = (idx) => {
    if (idx <= 0) return;
    setOrderedColIds((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.unshift(item);
      persistOrder(copy);
      setActiveTemplateId("custom");
      return copy;
    });
  };

  const moveColumnToBottom = (idx) => {
    if (idx >= orderedColIds.length - 1) return;
    setOrderedColIds((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.push(item);
      persistOrder(copy);
      setActiveTemplateId("custom");
      return copy;
    });
  };

  const removeColumn = (id) => {
    setOrderedColIds((prev) => {
      const next = prev.filter((colId) => colId !== id);
      persistOrder(next);
      setActiveTemplateId("custom");
      return next;
    });
  };

  const handleSelectAll = () => {
    const existing = new Set(orderedColIds);
    const toAdd = [];
    filteredColumns.forEach((c) => {
      if (!existing.has(c.id)) {
        toAdd.push(c.id);
      }
    });
    const next = [...orderedColIds, ...toAdd];
    setOrderedColIds(next);
    persistOrder(next);
    setActiveTemplateId("custom");
  };

  const handleDeselectAll = () => {
    const toRemove = new Set(filteredColumns.map((c) => c.id));
    const next = orderedColIds.filter((id) => !toRemove.has(id));
    setOrderedColIds(next);
    persistOrder(next);
    setActiveTemplateId("custom");
  };

  const handleResetDefaults = () => {
    applyPreset("preset_default");
  };

  // ── Ultra-Fluid Pointer Drag & Drop Engine (Immune to Tauri/WebView2 OS drag interception) ──
  const handlePointerDown = (e, colId) => {
    // Only drag with primary mouse button / touch
    if (e.button !== 0 && e.pointerType === "mouse") return;

    // Prevent default browser dragging & text selection
    e.preventDefault();
    dragSourceIdRef.current = colId;
    setActiveDragId(colId);

    const onPointerMove = (moveEvent) => {
      moveEvent.preventDefault();
      const currentDragId = dragSourceIdRef.current;
      if (!currentDragId || !sequenceListRef.current) return;

      const container = sequenceListRef.current;
      const rect = container.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = Math.min(Math.max(moveEvent.clientY, rect.top + 2), rect.bottom - 2);

      // Edge auto-scrolling
      if (moveEvent.clientY < rect.top + 45) {
        container.scrollTop -= 9;
      } else if (moveEvent.clientY > rect.bottom - 45) {
        container.scrollTop += 9;
      }

      // Find which card element the cursor is hovering over
      const element = document.elementFromPoint(x, y);
      const card = element?.closest("[data-drag-col-id]");
      if (!card) return;

      const targetColId = card.getAttribute("data-drag-col-id");
      if (!targetColId || targetColId === currentDragId) return;

      setOrderedColIds((prev) => {
        const fromIdx = prev.indexOf(currentDragId);
        const toIdx = prev.indexOf(targetColId);
        if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return prev;

        const next = [...prev];
        const [moved] = next.splice(fromIdx, 1);
        next.splice(toIdx, 0, moved);
        return next;
      });
    };

    const onPointerUp = () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);

      // Finalize and persist order to SQLite and localStorage
      setOrderedColIds((latest) => {
        persistOrder(latest);
        setActiveTemplateId("custom");
        return latest;
      });

      dragSourceIdRef.current = null;
      setActiveDragId(null);
    };

    window.addEventListener("pointermove", onPointerMove, { passive: false });
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
  };

  // ── Templates Logic ──
  const applyPreset = (presetKey) => {
    if (presetKey === "preset_default") {
      const defaults = [];
      allAvailableColumns.forEach((c) => {
        if (c.defaultSelected !== false && c.category !== "Custom & Source") {
          defaults.push(c.id);
        }
      });
      setOrderedColIds(defaults);
      setActiveTemplateId("preset_default");
      persistOrder(defaults);
    } else if (presetKey === "preset_all") {
      const all = allAvailableColumns.map((c) => c.id);
      setOrderedColIds(all);
      setActiveTemplateId("preset_all");
      persistOrder(all);
    } else {
      const tpl = customTemplates.find((t) => t.id === presetKey);
      if (tpl && Array.isArray(tpl.columnIds)) {
        const valid = tpl.columnIds.filter((id) => colMap.has(id));
        setOrderedColIds(valid);
        setActiveTemplateId(tpl.id);
        persistOrder(valid);
      }
    }
    setIsTemplateMenuOpen(false);
  };

  const handleSaveTemplate = async () => {
    const cleanName = newTemplateName.trim();
    if (!cleanName) return;

    const newTemplate = {
      id: `tpl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      columnIds: [...orderedColIds],
      isDefault: Boolean(makeDefaultTemplate),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    let updatedList = [...customTemplates];
    if (makeDefaultTemplate) {
      updatedList = updatedList.map((t) => ({ ...t, isDefault: false }));
    }
    updatedList.push(newTemplate);

    setCustomTemplates(updatedList);
    setActiveTemplateId(newTemplate.id);
    setIsSavingTemplate(false);
    setNewTemplateName("");
    setMakeDefaultTemplate(false);

    // 1. Cache to localStorage for instant load
    try {
      localStorage.setItem(storageKeyTemplates, JSON.stringify(updatedList));
      if (makeDefaultTemplate) {
        localStorage.setItem(storageKeyDefaultTpl, newTemplate.id);
      }
    } catch {}

    // 2. Persist permanently to SQLite database
    try {
      const { dbGetSettings, dbSaveSettings } = await import("../../db/queries");
      const all = (await dbGetSettings("export_templates")) || {};
      all[entityKey] = updatedList;
      await dbSaveSettings(all, "export_templates");
      if (makeDefaultTemplate) {
        const allDefs = (await dbGetSettings("export_default_templates")) || {};
        allDefs[entityKey] = newTemplate.id;
        await dbSaveSettings(allDefs, "export_default_templates");
      }
      showToast(`Export template "${cleanName}" saved permanently (${newTemplate.columnIds.length} columns)`, "success");
    } catch (e) {
      console.warn("[ExportCustomizer] SQLite template save error:", e);
      showToast(`Saved template "${cleanName}"`, "success");
    }
  };

  const handleDeleteTemplate = async (templateId, e) => {
    e?.stopPropagation();
    const toDelete = customTemplates.find((t) => t.id === templateId);
    const updatedList = customTemplates.filter((t) => t.id !== templateId);
    setCustomTemplates(updatedList);

    if (activeTemplateId === templateId) {
      applyPreset("preset_default");
    }

    // 1. Cache to localStorage
    try {
      localStorage.setItem(storageKeyTemplates, JSON.stringify(updatedList));
    } catch {}

    // 2. Persist permanently to SQLite database
    try {
      const { dbGetSettings, dbSaveSettings } = await import("../../db/queries");
      const all = (await dbGetSettings("export_templates")) || {};
      all[entityKey] = updatedList;
      await dbSaveSettings(all, "export_templates");
      showToast(`Template "${toDelete?.name || 'custom'}" removed`, "info");
    } catch (e) {
      console.warn("[ExportCustomizer] SQLite template delete error:", e);
    }
  };

  // ── Execute Export ──
  const handleExecuteExport = async () => {
    if (orderedColIds.length === 0) return;

    // Build chosen columns strictly in user's sequence!
    const chosenColumns = orderedColIds
      .map((id) => colMap.get(id))
      .filter(Boolean);

    const safeFilename = filename.trim().endsWith(".csv") ? filename.trim() : `${filename.trim()}.csv`;

    setIsExporting(true);
    try {
      await onExport(chosenColumns, safeFilename, (pct) => setExportProgress(pct));
      onClose();
    } catch (err) {
      console.error("[ExportCustomizerModal] Export failed:", err);
      setIsExporting(false);
    }
  };

  // Active template label (must be declared before any early return)
  const activeTemplateLabel = useMemo(() => {
    if (activeTemplateId === "preset_default") return "Standard Fields (Default)";
    if (activeTemplateId === "preset_all") return `All Fields (${allAvailableColumns.length} Columns)`;
    const custom = customTemplates.find((t) => t.id === activeTemplateId);
    if (custom) return custom.name;
    return "Custom Order";
  }, [activeTemplateId, customTemplates, allAvailableColumns]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const modalContent = (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-[100] flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-200">
      <div 
        className="w-full max-w-5xl h-[92vh] max-h-[860px] bg-[#0c1322] border border-border/80 rounded-2xl shadow-2xl overflow-hidden flex flex-col"
        style={{ backgroundColor: "hsl(var(--card))" }}
      >
        {/* ── Apple-Style Top Bar ── */}
        <div className="px-5 py-3.5 border-b border-border/70 flex items-center justify-between gap-3 bg-muted/20 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
              <FileCsv size={22} weight="bold" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm sm:text-base font-semibold text-foreground tracking-tight truncate">
                  {title}
                </h3>
                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 whitespace-nowrap">
                  {isAllMatching ? `All ${Number(recordCount).toLocaleString()} Records` : `${Number(recordCount).toLocaleString()} Selected`}
                </span>
              </div>
            </div>
          </div>

          {/* Right Header Controls: Template Selector & Tabs */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Template Selector Menu */}
            <div className="relative" ref={templateMenuRef}>
              <button
                type="button"
                onClick={() => setIsTemplateMenuOpen((prev) => !prev)}
                className="h-8 px-3 rounded-lg bg-background/80 hover:bg-background border border-border/70 text-xs font-medium text-foreground flex items-center gap-1.5 transition-all shadow-xs"
              >
                <BookmarkSimple size={14} className="text-primary" weight="duotone" />
                <span className="max-w-[130px] sm:max-w-[170px] truncate">{activeTemplateLabel}</span>
                <CaretDown size={12} className="text-muted-foreground ml-0.5" />
              </button>

              {/* Template Popover (Solid Opaque, High Elevation) */}
              {isTemplateMenuOpen && (
                <div 
                  className="absolute right-0 top-full mt-1.5 w-72 rounded-xl border border-border/80 shadow-2xl p-1.5 z-[120] animate-in fade-in zoom-in-95 duration-150"
                  style={{ backgroundColor: "hsl(var(--card))" }}
                >
                  <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground/80">
                    Built-in Presets
                  </div>
                  <button
                    type="button"
                    onClick={() => applyPreset("preset_default")}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between transition-colors ${
                      activeTemplateId === "preset_default" ? "bg-primary/15 text-primary font-medium" : "hover:bg-muted/50 text-foreground"
                    }`}
                  >
                    <span>Standard Fields (Default)</span>
                    {activeTemplateId === "preset_default" && <Check size={14} weight="bold" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPreset("preset_all")}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between transition-colors ${
                      activeTemplateId === "preset_all" ? "bg-primary/15 text-primary font-medium" : "hover:bg-muted/50 text-foreground"
                    }`}
                  >
                    <span>All Fields ({allAvailableColumns.length} Cols)</span>
                    {activeTemplateId === "preset_all" && <Check size={14} weight="bold" />}
                  </button>

                  {customTemplates.length > 0 && (
                    <>
                      <div className="h-px bg-border/60 my-1.5" />
                      <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground/80">
                        Saved Custom Templates
                      </div>
                      <div className="max-h-48 overflow-y-auto space-y-0.5">
                        {customTemplates.map((t) => (
                          <div
                            key={t.id}
                            onClick={() => applyPreset(t.id)}
                            className={`group w-full px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between cursor-pointer transition-colors ${
                              activeTemplateId === t.id ? "bg-primary/15 text-primary font-medium" : "hover:bg-muted/50 text-foreground"
                            }`}
                          >
                            <div className="flex items-center gap-1.5 min-w-0 pr-1">
                              <span className="truncate">{t.name}</span>
                              <span className="text-[10px] text-muted-foreground/70 bg-muted/40 px-1.5 py-0.2 rounded shrink-0">
                                {t.columnIds?.length || 0} cols
                              </span>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              {activeTemplateId === t.id && <Check size={14} weight="bold" />}
                              <button
                                type="button"
                                title="Delete Template"
                                onClick={(e) => handleDeleteTemplate(t.id, e)}
                                className="opacity-0 group-hover:opacity-100 p-1 hover:text-rose-400 rounded transition-opacity"
                              >
                                <Trash size={13} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </>
                  )}

                  <div className="h-px bg-border/60 my-1.5" />
                  <button
                    type="button"
                    onClick={() => {
                      setIsTemplateMenuOpen(false);
                      setIsSavingTemplate(true);
                      setNewTemplateName("");
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-medium text-primary hover:bg-primary/10 flex items-center gap-1.5 transition-colors"
                  >
                    <Plus size={14} weight="bold" />
                    <span>Save Current as New Template...</span>
                  </button>
                </div>
              )}
            </div>

            {/* Mobile / Compact Screen Segmented Switcher */}
            <div className="lg:hidden flex items-center bg-background/60 p-0.5 rounded-lg border border-border/60">
              <button
                type="button"
                onClick={() => setMobileTab("catalog")}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-all ${
                  mobileTab === "catalog"
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Choose Fields ({allAvailableColumns.length})
              </button>
              <button
                type="button"
                onClick={() => setMobileTab("sequence")}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-all ${
                  mobileTab === "sequence"
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Order ({orderedColIds.length})
              </button>
            </div>

            {/* Close Button */}
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-lg hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors ml-1"
            >
              <X size={16} weight="bold" />
            </button>
          </div>
        </div>

        {/* ── Save Template Dialog Modal (Inline Overlay) ── */}
        {isSavingTemplate && (
          <div className="absolute inset-0 bg-black/60 backdrop-blur-xs z-[130] flex items-center justify-center p-4 animate-in fade-in duration-150">
            <div
              ref={saveDialogRef}
              className="w-full max-w-md rounded-2xl border border-border/80 shadow-2xl p-5 space-y-4"
              style={{ backgroundColor: "hsl(var(--card))" }}
            >
              <div className="flex items-center justify-between border-b border-border/60 pb-3">
                <div className="flex items-center gap-2">
                  <BookmarkSimple size={18} className="text-primary" weight="bold" />
                  <h4 className="text-sm font-semibold text-foreground">Save Export Template</h4>
                </div>
                <button
                  type="button"
                  onClick={() => setIsSavingTemplate(false)}
                  className="text-muted-foreground hover:text-foreground p-1"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="text-xs font-medium text-muted-foreground mb-1 block">
                    Template Name
                  </label>
                  <input
                    type="text"
                    autoFocus
                    placeholder="e.g. MAS Underwriting Bordereau, Direct Outreach"
                    value={newTemplateName}
                    onChange={(e) => setNewTemplateName(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleSaveTemplate()}
                    className="w-full h-9 rounded-lg bg-background border border-border/80 px-3 text-xs text-foreground focus:outline-hidden focus:ring-1 focus:ring-primary"
                  />
                </div>

                <div className="p-2.5 rounded-lg bg-muted/20 border border-border/40 text-xs text-muted-foreground">
                  <span className="font-semibold text-foreground">{orderedColIds.length} columns</span> will be saved in their exact custom sequence for this table.
                </div>

                <label className="flex items-center gap-2 cursor-pointer text-xs text-foreground pt-1">
                  <input
                    type="checkbox"
                    checked={makeDefaultTemplate}
                    onChange={(e) => setMakeDefaultTemplate(e.target.checked)}
                    className="rounded border-border text-primary focus:ring-primary"
                  />
                  <span>Set as default template when opening export on this table</span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/60">
                <button
                  type="button"
                  onClick={() => setIsSavingTemplate(false)}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium text-muted-foreground hover:bg-muted"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!newTemplateName.trim()}
                  onClick={handleSaveTemplate}
                  className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50 transition-all shadow-xs"
                >
                  Save Template
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ── Main Body: Responsive Dual-Pane / Tab Studio ── */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          
          {/* ──── LEFT PANE: Field Catalog & Selector (58% on Desktop) ──── */}
          <div 
            className={`lg:col-span-7 flex flex-col h-full min-h-0 border-r border-border/50 ${
              mobileTab === "catalog" ? "flex" : "hidden lg:flex"
            }`}
          >
            {/* Search & Bulk Actions Bar */}
            <div className="p-3 border-b border-border/50 bg-muted/10 space-y-2 shrink-0">
              <div className="relative w-full">
                <MagnifyingGlass
                  size={15}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
                />
                <input
                  type="text"
                  placeholder={`Search ${allAvailableColumns.length} fields or attributes...`}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full h-8 pl-9 pr-8 bg-background/80 border border-border/70 rounded-lg text-xs text-foreground placeholder:text-muted-foreground/60 focus:outline-hidden focus:ring-1 focus:ring-primary transition-all"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>

              {/* Category Segmented Scrollable Filter */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 text-xs">
                {categories.map((cat) => {
                  const countInCat = cat === "All"
                    ? allAvailableColumns.length
                    : allAvailableColumns.filter((c) => c.category === cat).length;
                  const isCatActive = selectedCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`h-6 px-2.5 rounded-md text-[11px] font-medium whitespace-nowrap transition-all shrink-0 ${
                        isCatActive
                          ? "bg-primary text-primary-foreground shadow-xs font-semibold"
                          : "bg-background/60 hover:bg-background text-muted-foreground hover:text-foreground border border-border/50"
                      }`}
                    >
                      {cat} ({countInCat})
                    </button>
                  );
                })}
              </div>

              {/* Sub-bar: Bulk select actions & match count */}
              <div className="flex items-center justify-between pt-0.5 text-[11px] text-muted-foreground">
                <span>
                  Showing <strong className="text-foreground">{filteredColumns.length}</strong> fields
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSelectAll}
                    className="hover:text-primary transition-colors font-medium"
                  >
                    Select All
                  </button>
                  <span className="text-border">•</span>
                  <button
                    type="button"
                    onClick={handleDeselectAll}
                    className="hover:text-primary transition-colors font-medium"
                  >
                    Deselect All
                  </button>
                  <span className="text-border">•</span>
                  <button
                    type="button"
                    onClick={handleResetDefaults}
                    className="hover:text-primary transition-colors font-medium flex items-center gap-1"
                  >
                    <ArrowCounterClockwise size={11} /> Defaults
                  </button>
                </div>
              </div>
            </div>

            {/* Field Catalog List (Apple macOS List Style, not cluttered pills) */}
            <div className="flex-1 overflow-y-auto divide-y divide-border/30 p-2 sm:p-3 space-y-0.5">
              {filteredColumns.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-48 text-center text-muted-foreground p-6">
                  <MagnifyingGlass size={28} className="mb-2 opacity-40" />
                  <p className="text-xs font-medium">No fields match your search "{search}"</p>
                  <button
                    type="button"
                    onClick={() => { setSearch(""); setSelectedCategory("All"); }}
                    className="mt-2 text-xs text-primary hover:underline"
                  >
                    Clear filters
                  </button>
                </div>
              ) : (
                filteredColumns.map((col) => {
                  const isChecked = selectedColIdsSet.has(col.id);
                  const sequenceIndex = isChecked ? orderedColIds.indexOf(col.id) + 1 : null;

                  return (
                    <div
                      key={col.id}
                      onClick={() => toggleColumn(col.id)}
                      className={`group flex items-center justify-between px-3 py-2 rounded-lg cursor-pointer transition-all ${
                        isChecked
                          ? "bg-primary/8 hover:bg-primary/12 border border-primary/25 shadow-2xs"
                          : "hover:bg-muted/40 border border-transparent"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0 pr-2">
                        {/* Custom Apple Checkbox */}
                        <div
                          className={`w-4 h-4 rounded-md flex items-center justify-center transition-all shrink-0 ${
                            isChecked
                              ? "bg-primary text-primary-foreground shadow-xs"
                              : "border border-border/80 group-hover:border-foreground/40 bg-background"
                          }`}
                        >
                          {isChecked && <Check size={11} weight="bold" />}
                        </div>

                        {/* Label & Details */}
                        <div className="min-w-0">
                          <p className={`text-xs font-medium truncate ${isChecked ? "text-foreground font-semibold" : "text-foreground/90"}`}>
                            {col.label}
                          </p>
                          <p className="text-[10px] text-muted-foreground/80 truncate">
                            {col.category}
                          </p>
                        </div>
                      </div>

                      {/* Rank Indicator */}
                      <div className="flex items-center gap-2 shrink-0">
                        {isChecked && (
                          <span 
                            title={`Position #${sequenceIndex} in CSV output`}
                            className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-primary/20 text-primary border border-primary/30"
                          >
                            #{sequenceIndex}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* ──── RIGHT PANE: Column Order & Sequence Inspector (42% on Desktop) ──── */}
          <div 
            className={`lg:col-span-5 flex flex-col h-full min-h-0 bg-muted/5 ${
              mobileTab === "sequence" ? "flex" : "hidden lg:flex"
            }`}
          >
            {/* Inspector Header */}
            <div className="p-3 border-b border-border/50 bg-muted/15 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Export Sequence
                </span>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-primary/15 text-primary">
                  {orderedColIds.length} Columns
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  title="Reverse sequence"
                  onClick={() => setOrderedColIds((prev) => [...prev].reverse())}
                  className="text-[11px] text-muted-foreground hover:text-foreground font-medium"
                >
                  Reverse
                </button>
                <span className="text-border">•</span>
                <button
                  type="button"
                  onClick={() => setOrderedColIds([])}
                  className="text-[11px] text-rose-400 hover:text-rose-300 font-medium"
                >
                  Clear All
                </button>
              </div>
            </div>

            {/* Instruction Tip */}
            <div className="px-3.5 py-1.5 bg-muted/20 border-b border-border/40 text-[11px] text-muted-foreground/90 flex items-center justify-between">
              <span>Columns export in this exact left-to-right order:</span>
              <span className="text-[10px] text-primary font-medium">Drag or use ▲ ▼</span>
            </div>

            {/* Reorderable Column Cards */}
            <div 
              ref={sequenceListRef}
              className="flex-1 overflow-y-auto p-2 sm:p-3 space-y-1.5 touch-none"
            >
              {orderedColIds.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-48 text-center text-muted-foreground p-6">
                  <SlidersHorizontal size={28} className="mb-2 opacity-40" />
                  <p className="text-xs font-semibold text-foreground">No columns selected</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Click checkboxes in the field catalog on the left to add columns to your sequence.
                  </p>
                  <button
                    type="button"
                    onClick={handleResetDefaults}
                    className="mt-3 px-3 py-1 rounded-lg text-xs font-medium bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
                  >
                    Load Default Columns
                  </button>
                </div>
              ) : (
                orderedColIds.map((colId, index) => {
                  const col = colMap.get(colId);
                  if (!col) return null;

                  const isBeingDragged = activeDragId === colId;

                  return (
                    <div
                      key={colId}
                      data-drag-col-id={colId}
                      onPointerDown={(e) => {
                        if (e.target.closest("button")) return;
                        handlePointerDown(e, colId);
                      }}
                      className={`group select-none flex items-center justify-between px-2.5 py-1.5 rounded-xl border transition-all cursor-grab active:cursor-grabbing ${
                        isBeingDragged
                          ? "ring-2 ring-primary border-primary bg-primary/20 shadow-xl scale-[1.02] z-30 opacity-95 -translate-y-0.5"
                          : "bg-card/75 hover:bg-card border-border/70 hover:border-border shadow-2xs hover:shadow-xs"
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0 pr-2 pointer-events-none">
                        {/* Drag Handle */}
                        <div 
                          className="text-muted-foreground/60 group-hover:text-primary p-0.5 rounded transition-colors shrink-0"
                          title="Click & drag to reorder sequence"
                        >
                          <DotsSixVertical size={16} weight="bold" />
                        </div>

                        {/* Position Badge */}
                        <div className="w-5 h-5 rounded-md bg-primary/10 text-primary font-bold text-[10px] flex items-center justify-center shrink-0 border border-primary/20">
                          {index + 1}
                        </div>

                        {/* Title */}
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-foreground truncate">
                            {col.label}
                          </p>
                          <p className="text-[10px] text-muted-foreground/70 truncate">
                            {col.category}
                          </p>
                        </div>
                      </div>

                      {/* Reorder Buttons & Delete */}
                      <div 
                        className="flex items-center gap-0.5 shrink-0 opacity-80 group-hover:opacity-100 transition-opacity"
                        onClick={(e) => e.stopPropagation()}
                        onPointerDown={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          disabled={index === 0}
                          onClick={(e) => {
                            e.stopPropagation();
                            moveColumnUp(index);
                          }}
                          title="Move up"
                          className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-muted/80 disabled:opacity-20 disabled:hover:bg-transparent transition-colors"
                        >
                          <ArrowUp size={13} weight="bold" />
                        </button>
                        <button
                          type="button"
                          disabled={index === orderedColIds.length - 1}
                          onClick={(e) => {
                            e.stopPropagation();
                            moveColumnDown(index);
                          }}
                          title="Move down"
                          className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-muted/80 disabled:opacity-20 disabled:hover:bg-transparent transition-colors"
                        >
                          <ArrowDown size={13} weight="bold" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeColumn(colId);
                          }}
                          title="Remove from export"
                          className="p-1 rounded text-muted-foreground hover:text-rose-400 hover:bg-rose-500/10 ml-0.5 transition-colors"
                        >
                          <X size={13} weight="bold" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Live CSV Header Preview Strip */}
            {orderedColIds.length > 0 && (
              <div className="p-2.5 border-t border-border/50 bg-background/60 shrink-0">
                <div className="flex items-center justify-between text-[10px] text-muted-foreground font-semibold mb-1">
                  <span>LIVE CSV HEADER PREVIEW:</span>
                  <span>{orderedColIds.length} cols total</span>
                </div>
                <div className="overflow-x-auto text-[11px] font-mono whitespace-nowrap bg-muted/30 border border-border/50 rounded-lg p-2 text-foreground/80 flex items-center gap-2 no-scrollbar">
                  {orderedColIds.slice(0, 8).map((id, i) => (
                    <span key={id} className="inline-flex items-center gap-1 bg-card px-2 py-0.5 rounded border border-border/60">
                      <span className="text-[10px] font-bold text-primary">#{i + 1}</span>
                      <span>{colMap.get(id)?.label || id}</span>
                    </span>
                  ))}
                  {orderedColIds.length > 8 && (
                    <span className="text-muted-foreground text-[10px] px-1 italic">
                      + {orderedColIds.length - 8} more...
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ── Apple-Style Bottom Bar ── */}
        <div className="p-3.5 border-t border-border/70 bg-card/90 backdrop-blur-md flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          {/* Filename Input & Summary */}
          <div className="flex items-center gap-2 w-full sm:w-auto min-w-0">
            <span className="text-xs text-muted-foreground whitespace-nowrap">File:</span>
            <input
              type="text"
              value={filename}
              onChange={(e) => setFilename(e.target.value)}
              className="h-8 px-2.5 bg-background border border-border/70 rounded-lg text-xs font-mono text-foreground focus:outline-hidden focus:ring-1 focus:ring-primary w-full sm:w-64 transition-all"
            />
            <span className="text-[11px] text-muted-foreground hidden md:inline whitespace-nowrap">
              ({orderedColIds.length} of {allAvailableColumns.length} fields)
            </span>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
            <button
              type="button"
              disabled={isExporting}
              onClick={onClose}
              className="h-8 px-4 rounded-lg text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isExporting || orderedColIds.length === 0}
              onClick={handleExecuteExport}
              className="h-8 px-5 rounded-lg text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50 flex items-center gap-2 transition-all shadow-md shadow-primary/20 shrink-0"
            >
              {isExporting ? (
                <>
                  <CircleNotch size={14} className="animate-spin" />
                  <span>{exportProgress ? `Exporting (${exportProgress}%)...` : "Preparing..."}</span>
                </>
              ) : (
                <>
                  <DownloadSimple size={15} weight="bold" />
                  <span>Export CSV ({isAllMatching ? Number(recordCount).toLocaleString() : Number(recordCount).toLocaleString()})</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalContent, document.body) : modalContent;
}
