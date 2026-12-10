import React, { useMemo, useState } from "react";
import { useSettings } from "../../context/SettingsContext";
import useAppStore from "../../store/useAppStore";
import FormField from "./FormField";
import {
  Layers,
  Ship,
  Plane,
  Truck,
  HeartPulse,
  HardHat,
  ShieldAlert,
  Package,
  FileText,
  SlidersHorizontal,
  Plus,
  Trash2,
  X,
  Eye,
  EyeOff,
  ExternalLink,
} from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";

const ICON_MAP = {
  Ship,
  Plane,
  Truck,
  HeartPulse,
  HardHat,
  ShieldAlert,
  Package,
  FileText,
  Layers,
};

const FIELD_TYPES = [
  { value: "text", label: "Text" },
  { value: "number", label: "Number (Integer)" },
  { value: "decimal", label: "Decimal / Amount" },
  { value: "currency", label: "Currency (Formatted)" },
  { value: "date", label: "Date Picker" },
  { value: "select", label: "Dropdown (Select)" },
  { value: "textarea", label: "Multi-line Text (Textarea)" },
  { value: "toggle", label: "Yes / No (Toggle Switch)" },
];

function generateFieldKey(label, existingKeys = []) {
  const base = "cf_" + (label || "field").toLowerCase().replace(/[^a-z0-9_]/g, "_").replace(/^_+|_+$/g, "").slice(0, 30);
  let candidate = base;
  let counter = 1;
  while (existingKeys.includes(candidate)) {
    candidate = `${base}_${counter}`;
    counter++;
  }
  return candidate;
}

/**
 * CustomFieldsRenderer
 * Dynamically renders user-defined custom fields and custom visual section cards
 * for any workflow context (Client, Motor, Commercial, Generic lines).
 *
 * @param {string} section - Target form area: "personal" | "address" | "vehicle" | "coverage" | "business" | "assets" | "notes"
 * @param {string} appliesTo - Scoping context: "client" | "motor" | "commercial" | "generic" | "policy" | "all"
 * @param {object} values - Dictionary of field key to value { [key: string]: any }
 * @param {function} onChange - Callback (key: string, value: any) => void
 * @param {object} errors - Dictionary of field validation errors { [key: string]: string }
 * @param {boolean} readOnly - Render in read-only view mode
 * @param {string} className - Optional container styling
 */
export default function CustomFieldsRenderer({
  section,
  appliesTo = "all",
  values = {},
  onChange = () => {},
  errors = {},
  readOnly = false,
  className = "",
}) {
  const { settings, setSettings, currencySymbol } = useSettings();
  const setActivePage = useAppStore((s) => s.setActivePage);
  const definitions = settings?.customFieldDefinitions || [];
  const customSections = settings?.customSections || [];

  const [managingSection, setManagingSection] = useState(null);
  const [quickFieldLabel, setQuickFieldLabel] = useState("");
  const [quickFieldType, setQuickFieldType] = useState("text");
  const [quickFieldRequired, setQuickFieldRequired] = useState(false);
  const [isAddingField, setIsAddingField] = useState(false);

  // Active custom sections mapped by ID
  const activeSectionsMap = useMemo(() => {
    const map = new Map();
    (customSections || []).forEach((sec) => {
      if (sec.isActive !== false) {
        map.set(sec.id, sec);
      }
    });
    return map;
  }, [customSections]);

  // Filter active fields for this placement & scoping context
  const { ungroupedFields, groupedSections } = useMemo(() => {
    const targetContexts = Array.isArray(appliesTo) ? appliesTo : [appliesTo];

    // Find all sections matching this placement
    const matchingSections = (customSections || [])
      .filter((sec) => sec.isActive !== false)
      .filter((sec) => {
        if (section && sec.formSection && sec.formSection !== section) {
          const isStep1Compatible =
            (sec.formSection === "personal" && section === "business") ||
            (sec.formSection === "business" && section === "personal");
          if (!isStep1Compatible) {
            return false;
          }
        }
        if (sec.entity && sec.entity !== "all") {
          const matchesEntity =
            targetContexts.includes("all") ||
            targetContexts.includes(sec.entity) ||
            (sec.entity === "commercial" && targetContexts.includes("client")) ||
            (sec.entity === "client" && targetContexts.includes("commercial"));
          if (!matchesEntity) {
            return false;
          }
        }
        return true;
      });

    const matchingSectionIds = new Set(matchingSections.map((s) => s.id));

    // Filter fields
    const matchingFields = (definitions || []).filter((def) => {
      // If the field belongs to a custom section
      if (def.sectionId && activeSectionsMap.has(def.sectionId)) {
        return matchingSectionIds.has(def.sectionId);
      }

      // Standalone fields
      if (def.isActive === false) return false;

      if (section && def.section && def.section !== section) {
        const isStep1Compatible =
          (def.section === "personal" && section === "business") ||
          (def.section === "business" && section === "personal");
        if (!isStep1Compatible) {
          return false;
        }
      }

      if (!def.appliesTo || def.appliesTo.includes("all")) return true;
      if (targetContexts.includes("all")) return true;
      return def.appliesTo.some(
        (ctx) =>
          targetContexts.includes(ctx) ||
          ctx === "all" ||
          (ctx === "commercial" && targetContexts.includes("client")) ||
          (ctx === "client" && targetContexts.includes("commercial"))
      );
    });

    const ungrouped = [];
    const sectionGroups = new Map();

    // Initialize all matching sections so empty or all-hidden sections are preserved
    matchingSections.forEach((sec) => {
      sectionGroups.set(sec.id, {
        section: sec,
        fields: [],
        hiddenFields: [],
      });
    });

    matchingFields.forEach((field) => {
      if (field.sectionId && sectionGroups.has(field.sectionId)) {
        const group = sectionGroups.get(field.sectionId);
        if (field.isActive !== false) {
          group.fields.push(field);
        } else {
          group.hiddenFields.push(field);
        }
      } else if (!field.sectionId && field.isActive !== false) {
        ungrouped.push(field);
      }
    });

    const sortedGroups = Array.from(sectionGroups.values()).sort(
      (a, b) => (a.section.sortOrder || 0) - (b.section.sortOrder || 0)
    );

    return {
      ungroupedFields: ungrouped,
      groupedSections: sortedGroups,
    };
  }, [definitions, customSections, section, appliesTo, activeSectionsMap]);

  // Section Field Management Handlers
  const handleToggleFieldActive = (fieldId) => {
    const updated = (definitions || []).map((f) =>
      f.id === fieldId ? { ...f, isActive: f.isActive === false ? true : false } : f
    );
    setSettings((prev) => ({ ...prev, customFieldDefinitions: updated }));
  };

  const handleDeleteFieldQuick = (fieldId) => {
    const updated = (definitions || []).filter((f) => f.id !== fieldId);
    setSettings((prev) => ({ ...prev, customFieldDefinitions: updated }));
  };

  const handleAddQuickField = (e) => {
    e.preventDefault();
    if (!quickFieldLabel.trim() || !managingSection) return;

    const existingKeys = (definitions || []).map((d) => d.key);
    const key = generateFieldKey(quickFieldLabel, existingKeys);

    const newField = {
      id: `cf_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      label: quickFieldLabel.trim(),
      key,
      type: quickFieldType,
      sectionId: managingSection.id,
      section: managingSection.formSection || "business",
      appliesTo: managingSection.entity === "all" ? ["all"] : [managingSection.entity, "client"],
      required: quickFieldRequired,
      showInPDF: true,
      showInSummary: true,
      placeholder: "",
      hint: "",
      defaultValue: "",
      options: [{ value: "opt_1", label: "Option 1" }],
      sortOrder: (definitions.length || 0) + 1,
      isActive: true,
    };

    setSettings((prev) => ({
      ...prev,
      customFieldDefinitions: [...(prev?.customFieldDefinitions || []), newField],
    }));

    setQuickFieldLabel("");
    setQuickFieldType("text");
    setQuickFieldRequired(false);
    setIsAddingField(false);
  };

  const totalMatching = ungroupedFields.length + groupedSections.length;
  if (totalMatching === 0 && !managingSection) return null;

  // ----------------------------------------------------
  // READ-ONLY DISPLAY MODE (e.g. ClientView Sidebar / Summary)
  // ----------------------------------------------------
  if (readOnly) {
    const renderFieldRow = (field) => {
      const rawVal = values?.[field.key];
      let displayVal = rawVal;

      if (field.type === "toggle") {
        displayVal = rawVal ? "Yes" : "No";
      } else if (field.type === "currency" && rawVal != null && rawVal !== "") {
        displayVal = `${currencySymbol || "$"} ${Number(rawVal).toLocaleString()}`;
      } else if (field.type === "select" && Array.isArray(field.options)) {
        const matched = field.options.find((o) => (o && typeof o === "object" ? o.value === rawVal : o === rawVal));
        displayVal = matched ? (typeof matched === "object" ? (matched.label ?? matched.value) : matched) : rawVal;
      }

      if (displayVal === null || displayVal === undefined || displayVal === "") {
        displayVal = "—";
      }

      return (
        <div key={field.id} className="flex justify-between items-start text-xs py-1">
          <span className="text-slate-400">{field.label}</span>
          <span className="text-slate-200 font-medium text-right max-w-[60%] truncate">
            {String(displayVal)}
          </span>
        </div>
      );
    };

    const sectionsWithVisibleFields = groupedSections.filter((g) => g.fields.length > 0);
    if (ungroupedFields.length === 0 && sectionsWithVisibleFields.length === 0) return null;

    return (
      <div className={`space-y-4 ${className}`}>
        {/* Render grouped sections */}
        {sectionsWithVisibleFields.map(({ section: sec, fields }) => {
          const IconComp = ICON_MAP[sec.icon] || Layers;
          return (
            <div key={sec.id} className="p-3 bg-slate-900/60 rounded-lg border border-slate-800 space-y-2">
              <div className="flex items-center justify-between pb-1.5 border-b border-slate-800">
                <div className="flex items-center gap-2 text-[11px] font-bold text-slate-300 uppercase tracking-wider">
                  <IconComp size={13} className="text-primary" />
                  <span>{sec.title}</span>
                </div>
                <span className="text-[9px] uppercase font-mono text-muted-foreground bg-muted px-1.5 py-0.2 rounded border border-border/40">
                  Custom
                </span>
              </div>
              <div className="divide-y divide-slate-800/40">
                {fields.map(renderFieldRow)}
              </div>
            </div>
          );
        })}

        {/* Render standalone fields */}
        {ungroupedFields.length > 0 && (
          <div className="space-y-1 divide-y divide-slate-800/40">
            {ungroupedFields.map(renderFieldRow)}
          </div>
        )}
      </div>
    );
  }

  // ----------------------------------------------------
  // INTERACTIVE FORM EDITING MODE
  // ----------------------------------------------------
  const renderSingleField = (field) => {
    const val = values?.[field.key] ?? field.defaultValue ?? (field.type === "toggle" ? false : "");

    const handleChange = (e) => {
      if (field.type === "toggle") {
        onChange(field.key, Boolean(e?.target ? e.target.value : e));
      } else {
        const value = e?.target ? e.target.value : e;
        onChange(field.key, value);
      }
    };

    const fieldType = field.type === "currency" ? "decimal" : field.type;
    const prefix = field.type === "currency" ? currencySymbol || "$" : undefined;

    return (
      <FormField
        key={field.id}
        label={field.label}
        name={field.key}
        type={fieldType}
        value={val}
        onChange={handleChange}
        required={field.required}
        readOnly={readOnly}
        placeholder={field.placeholder || `Enter ${field.label.toLowerCase()}`}
        hint={field.hint}
        error={errors?.[field.key]}
        options={field.options || []}
        prefix={prefix}
      />
    );
  };

  const fieldsInManagingSection = managingSection
    ? (definitions || []).filter((f) => f.sectionId === managingSection.id)
    : [];

  return (
    <>
      {/* 1. Standalone Fields (Rendered inline inside parent section) */}
      {ungroupedFields.map(renderSingleField)}

      {/* 2. Custom Section Visual Cards */}
      {groupedSections.map(({ section: sec, fields, hiddenFields = [] }) => {
        const IconComp = ICON_MAP[sec.icon] || Layers;

        // If all fields in this section are hidden or empty: render a subtle dashed unhide placeholder
        if (fields.length === 0) {
          return (
            <div
              key={sec.id}
              className="col-span-full rounded-xl border border-dashed border-border/80 bg-muted/15 px-4 py-3 flex items-center justify-between my-2 transition-all"
            >
              <div className="flex items-center gap-2.5">
                <div className="flex h-7 w-7 items-center justify-center rounded-md bg-muted text-muted-foreground">
                  <IconComp size={14} />
                </div>
                <div>
                  <p className="text-xs font-semibold text-foreground/90">{sec.title}</p>
                  <p className="text-[10px] text-muted-foreground font-mono">
                    {hiddenFields.length > 0
                      ? `${hiddenFields.length} field${hiddenFields.length > 1 ? "s" : ""} hidden`
                      : "No active fields in section"}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setManagingSection(sec);
                  setIsAddingField(false);
                }}
                className="flex items-center gap-1.5 text-xs font-medium text-primary hover:opacity-80 bg-primary/10 hover:bg-primary/20 px-3 py-1 rounded-md transition cursor-pointer border border-primary/20"
              >
                <SlidersHorizontal size={11} />
                <span>{hiddenFields.length > 0 ? "Unhide / Manage" : "Add Field"}</span>
              </button>
            </div>
          );
        }

        return (
          <div
            key={sec.id}
            className="col-span-full rounded-xl border border-border bg-card shadow-xs overflow-hidden my-3 transition-all"
          >
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-border bg-muted/15">
              <div className="flex items-center gap-2.5">
                <div
                  className="flex h-7 w-7 items-center justify-center rounded-md shrink-0"
                  style={{ background: "color-mix(in srgb, hsl(var(--primary)) 14%, transparent)" }}
                >
                  <span style={{ color: "hsl(var(--primary))" }}>
                    <IconComp size={14} />
                  </span>
                </div>
                <div>
                  <p className="text-sm font-semibold text-foreground tracking-wide">{sec.title}</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[10px] font-medium tracking-wider uppercase text-muted-foreground/80 bg-muted/60 px-2 py-0.5 rounded-full border border-border/50">
                  Custom Section
                </span>
                {!readOnly && (
                  <button
                    type="button"
                    onClick={() => {
                      setManagingSection(sec);
                      setIsAddingField(false);
                    }}
                    className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground bg-muted/40 hover:bg-muted/80 px-2 py-0.5 rounded-md border border-border/60 transition cursor-pointer"
                    title="Quick manage fields in this section"
                  >
                    <SlidersHorizontal size={11} className="text-primary" />
                    <span>Manage</span>
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4">
              {fields.map(renderSingleField)}
            </div>
          </div>
        );
      })}

      {/* 3. QUICK SECTION MANAGEMENT MODAL / DRAWER */}
      {managingSection && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4 animate-in fade-in">
          <div className="bg-card border border-border rounded-xl max-w-md w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div className="flex items-center gap-2">
                <SlidersHorizontal size={16} className="text-primary" />
                <div>
                  <h3 className="text-xs font-bold text-foreground">{managingSection.title}</h3>
                  <p className="text-[10px] text-muted-foreground">Quick toggle fields on/off for this section</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setManagingSection(null)}
                className="text-muted-foreground hover:text-foreground p-1 rounded-md hover:bg-muted"
              >
                <X size={15} />
              </button>
            </div>

            {/* Fields List */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                <span>Section Fields ({fieldsInManagingSection.length})</span>
                <button
                  type="button"
                  onClick={() => setIsAddingField((p) => !p)}
                  className="text-primary hover:opacity-80 flex items-center gap-1 text-xs font-medium"
                >
                  <Plus size={12} />
                  {isAddingField ? "Cancel" : "Add Field"}
                </button>
              </div>

              {/* Add Field Form */}
              {isAddingField && (
                <form onSubmit={handleAddQuickField} className="p-3 bg-muted/40 rounded-lg border border-border space-y-2.5 animate-in fade-in">
                  <div>
                    <label className="block text-[10px] font-semibold uppercase text-muted-foreground mb-1">
                      Field Label *
                    </label>
                    <input
                      type="text"
                      value={quickFieldLabel}
                      onChange={(e) => setQuickFieldLabel(e.target.value)}
                      placeholder="e.g. Special Permit No."
                      className="w-full rounded-md border border-border bg-background px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-primary"
                      autoFocus
                      required
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] font-semibold uppercase text-muted-foreground mb-1">
                        Type
                      </label>
                      <Select
                        value={quickFieldType}
                        onValueChange={(val) => setQuickFieldType(val)}
                      >
                        <SelectTrigger className="w-full h-8 bg-background border-border text-xs">
                          <SelectValue placeholder="Type" />
                        </SelectTrigger>
                        <SelectContent className="z-[100] bg-card border border-border shadow-xl">
                          {FIELD_TYPES.map((t) => (
                            <SelectItem key={t.value} value={t.value}>
                              {t.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="flex items-end pb-1">
                      <label className="flex items-center gap-1.5 text-xs text-foreground cursor-pointer">
                        <input
                          type="checkbox"
                          checked={quickFieldRequired}
                          onChange={(e) => setQuickFieldRequired(e.target.checked)}
                          className="rounded border-border text-primary focus:ring-0"
                        />
                        <span>Required</span>
                      </label>
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full py-1.5 bg-primary text-primary-foreground text-xs font-semibold rounded-md hover:opacity-90 transition cursor-pointer"
                  >
                    Add Field to Section
                  </button>
                </form>
              )}

              <div className="max-h-60 overflow-y-auto divide-y divide-border/60 rounded-lg border border-border/50 bg-background/50">
                {fieldsInManagingSection.length === 0 ? (
                  <p className="text-[11px] text-muted-foreground italic p-3 text-center">
                    No fields assigned to this section yet.
                  </p>
                ) : (
                  fieldsInManagingSection.map((field) => {
                    const isActive = field.isActive !== false;

                    return (
                      <div
                        key={field.id}
                        className={`flex items-center justify-between p-2.5 transition ${
                          !isActive ? "opacity-40 bg-muted/20" : "hover:bg-muted/30"
                        }`}
                      >
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-medium text-foreground">{field.label}</span>
                            <span className="text-[9px] uppercase font-mono px-1 py-0.2 rounded bg-muted text-muted-foreground border border-border/40">
                              {field.type}
                            </span>
                            {field.required && (
                              <span className="text-[9px] font-semibold text-destructive">Req</span>
                            )}
                          </div>
                          <p className="text-[10px] text-muted-foreground font-mono">{field.key}</p>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleToggleFieldActive(field.id)}
                            className={`flex items-center gap-1 text-[11px] font-medium px-2 py-1 rounded transition cursor-pointer ${
                              isActive
                                ? "text-primary bg-primary/10 hover:bg-primary/20"
                                : "text-muted-foreground bg-muted hover:text-foreground"
                            }`}
                            title={isActive ? "Disable / Hide Field" : "Enable Field"}
                          >
                            {isActive ? <Eye size={12} /> : <EyeOff size={12} />}
                            <span>{isActive ? "Visible" : "Hidden"}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeleteFieldQuick(field.id)}
                            className="p-1 text-muted-foreground hover:text-destructive rounded transition hover:bg-muted"
                            title="Remove Field"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Modal Bottom Actions */}
            <div className="flex items-center justify-between pt-2 border-t border-border">
              <button
                type="button"
                onClick={() => {
                  setManagingSection(null);
                  if (setActivePage) setActivePage("settings");
                }}
                className="flex items-center gap-1 text-[11px] text-primary hover:underline cursor-pointer"
              >
                <ExternalLink size={12} />
                <span>Open Custom Fields Studio</span>
              </button>

              <button
                type="button"
                onClick={() => setManagingSection(null)}
                className="px-3 py-1.5 bg-primary text-primary-foreground text-xs font-semibold rounded-md hover:opacity-90 transition cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
