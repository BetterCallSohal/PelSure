import { useState } from "react";
import { useSettings } from "../../context/SettingsContext";
import { generateSecureUuid, generateFieldKey } from "../../utils/cryptoUuid";
import {
  Plus,
  Trash2,
  Edit3,
  Check,
  X,
  Sliders,
  Sparkles,
  Layers,
  FileText,
  AlertCircle,
  ToggleLeft,
  ToggleRight,
} from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";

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

const SECTIONS = [
  { value: "personal", label: "Personal Details / Client Info" },
  { value: "address", label: "Address & Location" },
  { value: "vehicle", label: "Vehicle / Motor Details" },
  { value: "coverage", label: "Coverage & Plan Terms" },
  { value: "business", label: "Business & Company Info" },
  { value: "assets", label: "Property & Asset Risks" },
  { value: "notes", label: "Internal Notes & Tags" },
];

const APPLIES_TO_OPTIONS = [
  { value: "all", label: "All Forms (Global)" },
  { value: "client", label: "New Client & Client Profile" },
  { value: "motor", label: "Motor / Auto Quotes" },
  { value: "commercial", label: "Commercial Lines Quotes" },
  { value: "generic", label: "Medical / PA / Travel / Life Quotes" },
  { value: "policy", label: "Policy Management" },
];

export default function CustomFieldsBuilder() {
  const { settings, setSettings, currencySymbol } = useSettings();
  const customFieldDefinitions = settings?.customFieldDefinitions || [];

  const [isEditing, setIsEditing] = useState(false);
  const [editingId, setEditingId] = useState(null);

  // Form state for creating/editing a custom field
  const [formState, setFormState] = useState({
    label: "",
    key: "",
    type: "text",
    section: "personal",
    appliesTo: ["client"],
    required: false,
    placeholder: "",
    hint: "",
    defaultValue: "",
    options: [{ value: "option_1", label: "Option 1" }],
    maxLength: 255,
  });

  const [newOptionInput, setNewOptionInput] = useState({ label: "", value: "" });
  const [validationError, setValidationError] = useState("");
  const [fieldToDelete, setFieldToDelete] = useState(null);

  const handleOpenNew = () => {
    setEditingId(null);
    setFormState({
      label: "",
      key: "",
      type: "text",
      section: "personal",
      appliesTo: ["client"],
      required: false,
      placeholder: "",
      hint: "",
      defaultValue: "",
      options: [{ value: "option_1", label: "Option 1" }],
      maxLength: 255,
    });
    setValidationError("");
    setIsEditing(true);
  };

  const handleOpenEdit = (field) => {
    setEditingId(field.id);
    setFormState({
      label: field.label || "",
      key: field.key || "",
      type: field.type || "text",
      section: field.section || "personal",
      appliesTo: Array.isArray(field.appliesTo) ? field.appliesTo : ["client"],
      required: Boolean(field.required),
      placeholder: field.placeholder || "",
      hint: field.hint || "",
      defaultValue: field.defaultValue ?? "",
      options: Array.isArray(field.options) && field.options.length > 0 ? field.options : [{ value: "option_1", label: "Option 1" }],
      maxLength: field.maxLength || 255,
    });
    setValidationError("");
    setIsEditing(true);
  };

  const handleLabelChange = (e) => {
    const val = e.target.value;
    if (!editingId) {
      // Auto-generate key only when creating new
      const key = generateFieldKey(val, customFieldDefinitions);
      setFormState((prev) => ({ ...prev, label: val, key }));
    } else {
      setFormState((prev) => ({ ...prev, label: val }));
    }
  };

  const handleToggleAppliesTo = (optionValue) => {
    setFormState((prev) => {
      let nextAppliesTo = [...prev.appliesTo];
      if (optionValue === "all") {
        nextAppliesTo = nextAppliesTo.includes("all") ? ["client"] : ["all"];
      } else {
        nextAppliesTo = nextAppliesTo.filter((v) => v !== "all");
        if (nextAppliesTo.includes(optionValue)) {
          nextAppliesTo = nextAppliesTo.filter((v) => v !== optionValue);
          if (nextAppliesTo.length === 0) nextAppliesTo = ["client"];
        } else {
          nextAppliesTo.push(optionValue);
        }
      }
      return { ...prev, appliesTo: nextAppliesTo };
    });
  };

  const handleAddOption = () => {
    if (!newOptionInput.label.trim()) return;
    const optValue = newOptionInput.value.trim() || newOptionInput.label.toLowerCase().trim().replace(/[^a-z0-9]+/g, "_");
    setFormState((prev) => ({
      ...prev,
      options: [...prev.options, { value: optValue, label: newOptionInput.label.trim() }],
    }));
    setNewOptionInput({ label: "", value: "" });
  };

  const handleRemoveOption = (index) => {
    setFormState((prev) => ({
      ...prev,
      options: prev.options.filter((_, idx) => idx !== index),
    }));
  };

  const handleSaveField = () => {
    if (!formState.label.trim()) {
      setValidationError("Field Label is required.");
      return;
    }

    if (!formState.key.trim()) {
      setValidationError("Field Key is required.");
      return;
    }

    const cleanedKey = formState.key.startsWith("cf_")
      ? formState.key
      : `cf_${formState.key.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`;

    // Duplicate check for new fields
    if (!editingId) {
      const exists = customFieldDefinitions.some((f) => f.key === cleanedKey);
      if (exists) {
        setValidationError(`A custom field with key '${cleanedKey}' already exists.`);
        return;
      }
    }

    let updatedDefinitions;
    if (editingId) {
      updatedDefinitions = customFieldDefinitions.map((f) => {
        if (f.id === editingId) {
          return {
            ...f,
            label: formState.label.trim(),
            key: cleanedKey,
            type: formState.type,
            section: formState.section,
            appliesTo: formState.appliesTo,
            required: formState.required,
            placeholder: formState.placeholder,
            hint: formState.hint,
            defaultValue: formState.defaultValue,
            options: formState.type === "select" ? formState.options : [],
            maxLength: Number(formState.maxLength) || 255,
            updatedAt: new Date().toISOString(),
          };
        }
        return f;
      });
    } else {
      const newDef = {
        id: generateSecureUuid(),
        label: formState.label.trim(),
        key: cleanedKey,
        type: formState.type,
        section: formState.section,
        appliesTo: formState.appliesTo,
        required: formState.required,
        placeholder: formState.placeholder,
        hint: formState.hint,
        defaultValue: formState.defaultValue,
        options: formState.type === "select" ? formState.options : [],
        maxLength: Number(formState.maxLength) || 255,
        sortOrder: customFieldDefinitions.length,
        isActive: true,
        createdAt: new Date().toISOString(),
      };
      updatedDefinitions = [...customFieldDefinitions, newDef];
    }

    setSettings({
      ...settings,
      customFieldDefinitions: updatedDefinitions,
    });

    setIsEditing(false);
    setEditingId(null);
    setValidationError("");
  };

  const handleToggleActive = (id, currentStatus) => {
    const updated = customFieldDefinitions.map((f) =>
      f.id === id ? { ...f, isActive: !currentStatus, updatedAt: new Date().toISOString() } : f
    );
    setSettings({
      ...settings,
      customFieldDefinitions: updated,
    });
  };

  const handleDeleteField = (id, label) => {
    setFieldToDelete({ id, label });
  };

  const handleConfirmDeleteField = () => {
    if (!fieldToDelete) return;
    const updated = customFieldDefinitions.filter((f) => f.id !== fieldToDelete.id);
    setSettings({
      ...settings,
      customFieldDefinitions: updated,
    });
    setFieldToDelete(null);
  };

  return (
    <div className="rounded-xl border border-slate-700/60 bg-slate-900/60 p-6 backdrop-blur-md">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <Sliders className="h-5 w-5 text-cyan-400" />
            <h3 className="text-lg font-semibold text-white">Custom Fields Builder</h3>
            <span className="rounded-full bg-cyan-500/10 px-2.5 py-0.5 text-xs font-medium text-cyan-400 border border-cyan-500/20">
              Zero-Migration Hybrid
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-400">
            Define broker-specific custom fields for Client profiles, Auto quotes, Commercial Lines, and Generic lines. All values persist automatically in SQLite.
          </p>
        </div>
        {!isEditing && (
          <button
            type="button"
            onClick={handleOpenNew}
            className="flex items-center gap-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 px-4 py-2 text-sm font-medium text-slate-950 transition-colors shadow-sm"
          >
            <Plus className="h-4 w-4" />
            Add Custom Field
          </button>
        )}
      </div>

      {/* Editor Modal / Inline Form */}
      {isEditing && (
        <div className="my-6 rounded-xl border border-cyan-500/30 bg-slate-950/80 p-5 shadow-xl ring-1 ring-cyan-500/20">
          <div className="flex items-center justify-between pb-4 border-b border-slate-800">
            <h4 className="text-sm font-semibold text-cyan-300 uppercase tracking-wider flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-cyan-400" />
              {editingId ? "Edit Custom Field Definition" : "Create New Custom Field"}
            </h4>
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="text-slate-400 hover:text-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {validationError && (
            <div className="mt-4 flex items-center gap-2 rounded-lg bg-rose-500/10 border border-rose-500/20 p-3 text-xs text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
              {validationError}
            </div>
          )}

          <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Field Label */}
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Field Label <span className="text-rose-400">*</span>
              </label>
              <input
                type="text"
                value={formState.label}
                onChange={handleLabelChange}
                placeholder="e.g. Workshop Panel, Mulkiya No, Vessel Tonnage"
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
              />
            </div>

            {/* Field Key */}
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Database Key (Immutable in JSON)
              </label>
              <input
                type="text"
                value={formState.key}
                disabled={Boolean(editingId)}
                onChange={(e) => setFormState((prev) => ({ ...prev, key: e.target.value }))}
                placeholder="cf_workshop_panel"
                className={`w-full rounded-lg border border-slate-700 bg-slate-900/50 px-3 py-2 text-sm font-mono text-cyan-400 placeholder-slate-500 focus:border-cyan-500 focus:outline-none ${
                  editingId ? "opacity-60 cursor-not-allowed" : ""
                }`}
              />
            </div>

            {/* Field Type */}
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Field Type</label>
              <Select
                value={formState.type}
                onValueChange={(val) => setFormState((prev) => ({ ...prev, type: val }))}
              >
                <SelectTrigger className="w-full h-9 rounded-lg border-slate-700 bg-slate-900 text-sm text-slate-100 focus:border-cyan-500">
                  <SelectValue placeholder="Select Field Type" />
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

            {/* Form Section */}
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Form Section</label>
              <Select
                value={formState.section}
                onValueChange={(val) => setFormState((prev) => ({ ...prev, section: val }))}
              >
                <SelectTrigger className="w-full h-9 rounded-lg border-slate-700 bg-slate-900 text-sm text-slate-100 focus:border-cyan-500">
                  <SelectValue placeholder="Select Form Section" />
                </SelectTrigger>
                <SelectContent className="z-[100] bg-card border border-border shadow-xl">
                  {SECTIONS.map((s) => (
                    <SelectItem key={s.value} value={s.value}>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Placeholder */}
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Placeholder Text</label>
              <input
                type="text"
                value={formState.placeholder}
                onChange={(e) => setFormState((prev) => ({ ...prev, placeholder: e.target.value }))}
                placeholder="e.g. Enter preferred workshop..."
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
              />
            </div>

            {/* Hint / Helper */}
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Helper Hint Text</label>
              <input
                type="text"
                value={formState.hint}
                onChange={(e) => setFormState((prev) => ({ ...prev, hint: e.target.value }))}
                placeholder="e.g. Authorized by the Underwriting committee"
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
              />
            </div>
          </div>

          {/* If Select Type: Dropdown Option Manager */}
          {formState.type === "select" && (
            <div className="mt-4 rounded-lg border border-slate-800 bg-slate-900/80 p-4">
              <label className="block text-xs font-semibold text-cyan-400 mb-2 uppercase tracking-wider">
                Dropdown Options
              </label>
              <div className="space-y-2 mb-3">
                {formState.options.map((opt, idx) => (
                  <div key={idx} className="flex items-center justify-between rounded bg-slate-950 px-3 py-1.5 border border-slate-800">
                    <span className="text-xs text-slate-200">{opt.label}</span>
                    <span className="text-xs font-mono text-slate-500">({opt.value})</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveOption(idx)}
                      className="text-slate-400 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Option label (e.g. Tier 1 Workshop)"
                  value={newOptionInput.label}
                  onChange={(e) => setNewOptionInput((prev) => ({ ...prev, label: e.target.value }))}
                  className="flex-1 rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddOption}
                  className="rounded bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200"
                >
                  Add Option
                </button>
              </div>
            </div>
          )}

          {/* Applies To Scope */}
          <div className="mt-4">
            <label className="block text-xs font-medium text-slate-300 mb-2">
              Applies To Forms (Scoping Context)
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {APPLIES_TO_OPTIONS.map((opt) => {
                const isSelected = formState.appliesTo.includes(opt.value) || (opt.value !== "all" && formState.appliesTo.includes("all"));
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => handleToggleAppliesTo(opt.value)}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors text-left ${
                      isSelected
                        ? "border-cyan-500/50 bg-cyan-500/10 text-cyan-300"
                        : "border-slate-800 bg-slate-900 text-slate-400 hover:border-slate-700"
                    }`}
                  >
                    <div
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                        isSelected ? "border-cyan-400 bg-cyan-500 text-slate-950" : "border-slate-600"
                      }`}
                    >
                      {isSelected && <Check className="h-3 w-3" />}
                    </div>
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Required Checkbox */}
          <div className="mt-4 flex items-center gap-3">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={formState.required}
                onChange={(e) => setFormState((prev) => ({ ...prev, required: e.target.checked }))}
                className="h-4 w-4 rounded border-slate-700 bg-slate-900 text-cyan-500 focus:ring-cyan-400"
              />
              <span className="text-xs text-slate-300 font-medium">Mark this field as Mandatory / Required</span>
            </label>
          </div>

          {/* Actions */}
          <div className="mt-6 flex justify-end gap-3 pt-4 border-t border-slate-800">
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveField}
              className="rounded-lg bg-cyan-500 hover:bg-cyan-400 px-5 py-2 text-xs font-medium text-slate-950 transition-colors shadow"
            >
              {editingId ? "Update Field" : "Save Custom Field"}
            </button>
          </div>
        </div>
      )}

      {/* Field List View */}
      {customFieldDefinitions.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed border-slate-800 p-8 text-center">
          <Layers className="mx-auto h-8 w-8 text-slate-600" />
          <p className="mt-2 text-sm font-medium text-slate-400">No custom fields defined yet.</p>
          <p className="mt-1 text-xs text-slate-500">
            Click &quot;Add Custom Field&quot; above to create specialized fields tailored for your brokerage.
          </p>
        </div>
      ) : (
        <div className="mt-6 space-y-3">
          {customFieldDefinitions.map((field) => (
            <div
              key={field.id}
              className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border p-4 transition-all ${
                field.isActive
                  ? "border-slate-800 bg-slate-950/60 hover:border-slate-700"
                  : "border-slate-900 bg-slate-950/30 opacity-60"
              }`}
            >
              {/* Field Meta */}
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-medium text-slate-200 text-sm">{field.label}</span>
                  <span className="font-mono text-xs text-cyan-400/80 bg-cyan-950/40 border border-cyan-800/40 rounded px-1.5 py-0.5">
                    {field.key}
                  </span>
                  <span className="rounded bg-slate-800 px-2 py-0.5 text-xs text-slate-300">
                    {field.type}
                  </span>
                  {field.required && (
                    <span className="rounded bg-rose-500/10 border border-rose-500/20 px-2 py-0.5 text-xs text-rose-400">
                      Required
                    </span>
                  )}
                  {!field.isActive && (
                    <span className="rounded bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 text-xs text-amber-400">
                      Disabled (Data Retained)
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-4 text-xs text-slate-400 flex-wrap">
                  <span>
                    <strong className="text-slate-300">Section:</strong> {field.section}
                  </span>
                  <span>
                    <strong className="text-slate-300">Applies To:</strong>{" "}
                    {Array.isArray(field.appliesTo) ? field.appliesTo.join(", ") : "client"}
                  </span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2 self-end sm:self-center">
                <button
                  type="button"
                  title={field.isActive ? "Disable field (preserves historical data)" : "Enable field"}
                  onClick={() => handleToggleActive(field.id, field.isActive)}
                  className={`rounded p-1.5 transition-colors ${
                    field.isActive
                      ? "text-cyan-400 hover:bg-cyan-500/10"
                      : "text-slate-500 hover:bg-slate-800 hover:text-slate-300"
                  }`}
                >
                  {field.isActive ? <ToggleRight className="h-5 w-5" /> : <ToggleLeft className="h-5 w-5" />}
                </button>
                <button
                  type="button"
                  title="Edit field configuration"
                  onClick={() => handleOpenEdit(field)}
                  className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-200 transition-colors"
                >
                  <Edit3 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  title="Delete field"
                  onClick={() => handleDeleteField(field.id, field.label)}
                  className="rounded p-1.5 text-slate-400 hover:bg-rose-500/10 hover:text-rose-400 transition-colors"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── Remove Field Confirmation Modal ── */}
      {fieldToDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: "rgba(0, 0, 0, 0.7)", backdropFilter: "blur(4px)" }}
        >
          <div className="relative w-full max-w-md rounded-xl border border-slate-700 bg-slate-900 shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
              <div className="flex items-center gap-2 text-amber-400 font-semibold text-sm">
                <AlertCircle className="h-5 w-5" />
                <span>Remove Custom Field</span>
              </div>
              <button
                type="button"
                onClick={() => setFieldToDelete(null)}
                className="text-slate-400 hover:text-white p-1 rounded-md transition-colors bg-transparent border-none cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 text-xs text-slate-300 space-y-2">
              <p>
                Are you sure you want to remove <strong className="text-white">'{fieldToDelete.label}'</strong>?
              </p>
              <p className="text-slate-400">
                Any previously entered values on existing client and policy records will remain safely preserved in the SQLite database.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-slate-800 bg-slate-950/40">
              <button
                type="button"
                onClick={() => setFieldToDelete(null)}
                className="h-8 px-4 rounded-md border border-slate-700 bg-slate-800 text-xs font-medium text-slate-200 hover:bg-slate-700 cursor-pointer transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteField}
                className="h-8 px-4 rounded-md text-xs font-medium text-white cursor-pointer transition-colors bg-rose-600 hover:bg-rose-700 border-none inline-flex items-center gap-1.5"
              >
                <Trash2 className="h-3.5 w-3.5" /> Remove Field
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
