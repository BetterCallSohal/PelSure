import React, { useState, useMemo, useRef, useEffect } from "react";
import { useSettings } from "../../context/SettingsContext";
import { generateSecureUuid, generateFieldKey } from "../../utils/cryptoUuid";
import { INDUSTRY_PACKS, instantiateIndustryPack } from "../../config/industryPacks";
import { formatDateHuman } from "../../utils/formatDate.js";
import {
  Sliders,
  Database,
  Plus,
  Trash,
  PencilSimple,
  Check,
  X,
  Sparkle,
  Stack,
  FileText,
  WarningCircle,
  Boat,
  Airplane,
  Truck,
  Heartbeat,
  HardHat,
  ShieldCheck,
  CaretDown,
  CaretUp,
  DownloadSimple,
  Package,
  CheckCircle,
  Eye,
  Folders,
} from "@phosphor-icons/react";

const ICON_MAP = {
  Ship: Boat,
  Boat: Boat,
  Plane: Airplane,
  Airplane: Airplane,
  Truck: Truck,
  HeartPulse: Heartbeat,
  Heartbeat: Heartbeat,
  HardHat: HardHat,
  ShieldAlert: ShieldCheck,
  ShieldCheck: ShieldCheck,
  FileText: FileText,
  Layers: Stack,
  Stack: Stack,
  Package: Package,
};

const ENTITY_TABS = [
  { id: "all", label: "All Entities" },
  { id: "client", label: "Client Profile" },
  { id: "motor", label: "Motor / Auto" },
  { id: "commercial", label: "Commercial Lines" },
  { id: "generic", label: "Generic / Life / Health" },
  { id: "policy", label: "Policy Management" },
];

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

const FORM_SECTIONS = [
  // ── Client Profiles ──────────────────────────────────
  { value: "personal", label: "Client Profile — Step 1: Personal Identity & KYC" },
  { value: "business", label: "Client Profile — Step 1: Business Profile & Company" },
  { value: "address", label: "Client Profile — Step 2: Address & Location" },
  { value: "notes", label: "Client Profile — Step 2: Internal Notes & Tags" },

  // ── Motor & Auto Quotes ──────────────────────────────
  { value: "setup", label: "Auto Quote — Step 1: Quote Setup & Carriers" },
  { value: "vehicle", label: "Auto Quote — Step 2: Vehicle Specs & Schedule" },
  { value: "drivers", label: "Auto Quote — Step 3: Driver Details & Record" },
  { value: "incidents", label: "Auto Quote — Step 4: Prior Loss & Incidents" },
  { value: "coverage", label: "Auto Quote — Step 5: Coverage & Deductibles" },

  // ── Commercial Lines Quotes ──────────────────────────
  { value: "business", label: "Commercial Quote — Step 1: Business & Operations" },
  { value: "assets", label: "Commercial Quote — Step 2: Property & Building Schedule" },
  { value: "coverage", label: "Commercial Quote — Step 3: Coverage & Endorsements" },

  // ── Specialty / Generic Quotes ────────────────────────
  { value: "coverage", label: "Specialty / Medical Quote — Coverage & Plan Terms" },
];

const APPLIES_TO_OPTIONS = [
  { value: "all", label: "All Forms (Global)" },
  { value: "client", label: "New Client & Client Profile" },
  { value: "motor", label: "Motor / Auto Quotes" },
  { value: "commercial", label: "Commercial Lines Quotes" },
  { value: "generic", label: "Medical / PA / Travel / Life Quotes" },
  { value: "policy", label: "Policy Management" },
];

// ─── Design System Custom Dropdown (Sel) ──────────────────────────────────────
function CustomSelect({ value, onChange, options, placeholder = "Select option..." }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  const safeOptions = useMemo(() => {
    if (!Array.isArray(options)) return [];
    return options.filter((o) => o !== null && o !== undefined);
  }, [options]);

  const selectedOption = safeOptions.find((o) =>
    typeof o === "object" && o !== null ? o.value === value : o === value
  );
  const displayLabel = selectedOption
    ? (typeof selectedOption === "object" && selectedOption !== null ? selectedOption.label : selectedOption)
    : (value || placeholder);

  return (
    <div ref={ref} className="relative w-full">
      <button
        type="button"
        onClick={() => setOpen((p) => !p)}
        className="w-full flex items-center justify-between gap-2 px-3 py-2 bg-background border border-border rounded-md text-xs text-foreground cursor-pointer hover:border-primary transition-colors outline-none focus-visible:ring-1 focus-visible:ring-primary"
      >
        <span className="truncate">{displayLabel}</span>
        <CaretDown
          size={12}
          className="text-muted-foreground shrink-0 transition-transform duration-200"
          style={{ transform: open ? "rotate(180deg)" : "rotate(0deg)" }}
        />
      </button>
      {open && (
        <div className="absolute z-50 mt-1.5 w-full bg-card border border-border rounded-lg shadow-xl overflow-hidden py-1 px-1 max-h-60 overflow-y-auto">
          {safeOptions.map((opt, idx) => {
            const optVal = typeof opt === "object" && opt !== null ? opt.value : opt;
            const optLabel = typeof opt === "object" && opt !== null ? opt.label : opt;
            const isActive = String(optVal) === String(value);

            return (
              <button
                key={`${optVal ?? idx}`}
                type="button"
                onClick={() => {
                  onChange?.(optVal);
                  setOpen(false);
                }}
                className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs cursor-pointer transition-colors text-left rounded-md hover:bg-secondary"
                style={
                  isActive
                    ? {
                        background: "color-mix(in srgb, hsl(var(--primary)) 12%, transparent)",
                        color: "hsl(var(--primary))",
                        fontWeight: 600,
                      }
                    : {
                        color: "var(--foreground)",
                        fontWeight: 400,
                      }
                }
              >
                <span>{optLabel}</span>
                {isActive && <Check size={12} weight="bold" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Design System Toggle Switch ──────────────────────────────────────────────
function SwitchToggle({ value, onChange }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={value}
      onClick={() => onChange(!value)}
      style={{
        position: "relative",
        display: "inline-flex",
        alignItems: "center",
        width: 38,
        height: 20,
        borderRadius: 9999,
        border: "none",
        padding: 0,
        cursor: "pointer",
        flexShrink: 0,
        background: value ? "hsl(var(--primary))" : "var(--muted, #3f4150)",
        transition: "background 0.2s ease",
        outline: "none",
      }}
    >
      <span
        aria-hidden
        style={{
          position: "absolute",
          top: 2,
          left: value ? 20 : 2,
          width: 16,
          height: 16,
          borderRadius: 9999,
          background: "#fff",
          boxShadow: "0 1px 3px rgba(0,0,0,0.4)",
          transition: "left 0.18s ease",
        }}
      />
    </button>
  );
}

// ─── Studio Header Card ───────────────────────────────────────────────────────
function StudioCard({ children, className = "" }) {
  return <div className={`bg-card border border-border rounded-xl p-5 mb-4 ${className}`}>{children}</div>;
}

function StudioSectionHeader({ icon, title, sub, action }) {
  return (
    <div className="flex items-center justify-between mb-4 pb-3 border-b border-border">
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 shrink-0 flex items-center justify-center rounded-md bg-muted text-foreground">
          {icon}
        </div>
        <div>
          <div className="text-sm font-bold text-foreground">{title}</div>
          {sub && <div className="text-xs text-muted-foreground">{sub}</div>}
        </div>
      </div>
      {action && <div>{action}</div>}
    </div>
  );
}

export default function CustomFieldStudio() {
  const { settings, setSettings, currencySymbol } = useSettings();
  const customFieldDefinitions = settings?.customFieldDefinitions || [];
  const customSections = settings?.customSections || [];
  const customFieldTemplates = settings?.customFieldTemplates || [];

  const [selectedEntityTab, setSelectedEntityTab] = useState("all");

  const [isFieldModalOpen, setIsFieldModalOpen] = useState(false);
  const [editingFieldId, setEditingFieldId] = useState(null);

  const [isSectionModalOpen, setIsSectionModalOpen] = useState(false);
  const [editingSectionId, setEditingSectionId] = useState(null);

  const [isTemplateModalOpen, setIsTemplateModalOpen] = useState(false);
  const [templateNameInput, setTemplateNameInput] = useState("");
  const [notificationMsg, setNotificationMsg] = useState("");

  const [fieldForm, setFieldForm] = useState({
    label: "",
    key: "",
    type: "text",
    sectionId: "",
    section: "personal",
    appliesTo: ["client"],
    required: false,
    showInPDF: true,
    showInSummary: true,
    placeholder: "",
    hint: "",
    defaultValue: "",
    options: [{ value: "option_1", label: "Option 1" }],
    maxLength: 255,
  });

  const [newOptionInput, setNewOptionInput] = useState({ label: "", value: "" });
  const [fieldValidationError, setFieldValidationError] = useState("");

  const [sectionForm, setSectionForm] = useState({
    title: "",
    icon: "Stack",
    entity: "commercial",
    formSection: "business",
    sortOrder: 1,
  });
  const [sectionValidationError, setSectionValidationError] = useState("");

  const filteredSections = useMemo(() => {
    return customSections
      .filter((sec) => {
        if (selectedEntityTab === "all") return true;
        return sec.entity === selectedEntityTab || sec.entity === "all";
      })
      .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
  }, [customSections, selectedEntityTab]);

  const filteredFields = useMemo(() => {
    return customFieldDefinitions
      .filter((def) => {
        if (selectedEntityTab === "all") return true;
        if (!def.appliesTo || def.appliesTo.includes("all")) return true;
        return def.appliesTo.includes(selectedEntityTab);
      })
      .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
  }, [customFieldDefinitions, selectedEntityTab]);

  const showNotification = (msg) => {
    setNotificationMsg(msg);
    setTimeout(() => setNotificationMsg(""), 3500);
  };

  // Section Handlers
  const handleOpenNewSection = (defaultEntity = "commercial") => {
    setEditingSectionId(null);
    setSectionForm({
      title: "",
      icon: "Stack",
      entity: selectedEntityTab !== "all" ? selectedEntityTab : defaultEntity,
      formSection: selectedEntityTab === "motor" ? "vehicle" : selectedEntityTab === "client" ? "personal" : "business",
      sortOrder: (customSections.length || 0) + 1,
    });
    setSectionValidationError("");
    setIsSectionModalOpen(true);
  };

  const handleEditSection = (section) => {
    setEditingSectionId(section.id);
    setSectionForm({
      title: section.title,
      icon: section.icon || "Stack",
      entity: section.entity || "commercial",
      formSection: section.formSection || "business",
      sortOrder: section.sortOrder || 1,
    });
    setSectionValidationError("");
    setIsSectionModalOpen(true);
  };

  const handleSaveSection = (e) => {
    e.preventDefault();
    if (!sectionForm.title.trim()) {
      setSectionValidationError("Section title is required.");
      return;
    }

    if (editingSectionId) {
      const updated = customSections.map((sec) =>
        sec.id === editingSectionId ? { ...sec, ...sectionForm, title: sectionForm.title.trim() } : sec
      );
      setSettings((prev) => ({ ...prev, customSections: updated }));
      showNotification(`Section "${sectionForm.title}" updated.`);
    } else {
      const newSec = {
        id: `sec_${generateSecureUuid().slice(0, 10)}`,
        ...sectionForm,
        title: sectionForm.title.trim(),
        isActive: true,
      };
      setSettings((prev) => ({ ...prev, customSections: [...(prev?.customSections || []), newSec] }));
      showNotification(`Section "${sectionForm.title}" created.`);
    }

    setIsSectionModalOpen(false);
  };

  const handleDeleteSection = (sectionId, sectionTitle) => {
    const updatedSections = customSections.filter((s) => s.id !== sectionId);
    const updatedFields = customFieldDefinitions.map((f) =>
      f.sectionId === sectionId ? { ...f, sectionId: "" } : f
    );
    setSettings((prev) => ({
      ...prev,
      customSections: updatedSections,
      customFieldDefinitions: updatedFields,
    }));
    showNotification(`Section "${sectionTitle}" removed.`);
  };

  const handleToggleSectionActive = (sectionId) => {
    const updated = customSections.map((s) =>
      s.id === sectionId ? { ...s, isActive: !s.isActive } : s
    );
    setSettings((prev) => ({ ...prev, customSections: updated }));
  };

  // Field Handlers
  const handleOpenNewField = (presetSectionId = null) => {
    setEditingFieldId(null);
    let appliesToPreset = ["client"];
    let formSectionPreset = "personal";

    if (presetSectionId) {
      const parentSec = customSections.find((s) => s.id === presetSectionId);
      if (parentSec) {
        appliesToPreset = parentSec.entity === "all" ? ["all"] : [parentSec.entity];
        formSectionPreset = parentSec.formSection || "business";
      }
    } else if (selectedEntityTab !== "all") {
      appliesToPreset = [selectedEntityTab];
      if (selectedEntityTab === "motor") formSectionPreset = "vehicle";
      else if (selectedEntityTab === "commercial") formSectionPreset = "business";
      else if (selectedEntityTab === "generic") formSectionPreset = "coverage";
    }

    setFieldForm({
      label: "",
      key: "",
      type: "text",
      sectionId: presetSectionId || "",
      section: formSectionPreset,
      appliesTo: appliesToPreset,
      required: false,
      showInPDF: true,
      showInSummary: true,
      placeholder: "",
      hint: "",
      defaultValue: "",
      options: [{ value: "option_1", label: "Option 1" }],
      maxLength: 255,
    });
    setFieldValidationError("");
    setIsFieldModalOpen(true);
  };

  const handleEditField = (def) => {
    setEditingFieldId(def.id);
    setFieldForm({
      label: def.label || "",
      key: def.key || "",
      type: def.type || "text",
      sectionId: def.sectionId || "",
      section: def.section || "personal",
      appliesTo: Array.isArray(def.appliesTo) ? def.appliesTo : ["client"],
      required: Boolean(def.required),
      showInPDF: def.showInPDF !== false,
      showInSummary: def.showInSummary !== false,
      placeholder: def.placeholder || "",
      hint: def.hint || "",
      defaultValue: def.defaultValue ?? "",
      options: Array.isArray(def.options) && def.options.length > 0 ? def.options : [{ value: "option_1", label: "Option 1" }],
      maxLength: def.maxLength || 255,
    });
    setFieldValidationError("");
    setIsFieldModalOpen(true);
  };

  const handleFieldLabelChange = (e) => {
    const nextLabel = e.target.value;
    const existingKeys = customFieldDefinitions.filter((d) => d.id !== editingFieldId).map((d) => d.key);
    const generated = generateFieldKey(nextLabel, existingKeys);
    setFieldForm((prev) => ({ ...prev, label: nextLabel, key: generated }));
  };

  const handleSaveField = (e) => {
    e.preventDefault();
    if (!fieldForm.label.trim()) {
      setFieldValidationError("Field label is required.");
      return;
    }
    if (!fieldForm.key.trim() || !fieldForm.key.startsWith("cf_")) {
      setFieldValidationError("Key must begin with 'cf_' prefix.");
      return;
    }
    if (!fieldForm.appliesTo || fieldForm.appliesTo.length === 0) {
      setFieldValidationError("Please select at least one form context for 'Applies To'.");
      return;
    }

    if (editingFieldId) {
      const updated = customFieldDefinitions.map((d) => {
        if (d.id === editingFieldId) {
          return {
            ...d,
            ...fieldForm,
            label: fieldForm.label.trim(),
            key: fieldForm.key.trim(),
          };
        }
        return d;
      });
      setSettings((prev) => ({ ...prev, customFieldDefinitions: updated }));
      showNotification(`Field "${fieldForm.label}" updated.`);
    } else {
      const newDef = {
        id: generateSecureUuid(),
        ...fieldForm,
        label: fieldForm.label.trim(),
        key: fieldForm.key.trim(),
        sortOrder: customFieldDefinitions.length + 1,
        isActive: true,
      };
      setSettings((prev) => ({
        ...prev,
        customFieldDefinitions: [...(prev?.customFieldDefinitions || []), newDef],
      }));
      showNotification(`Field "${fieldForm.label}" created.`);
    }

    setIsFieldModalOpen(false);
  };

  const handleDeleteField = (id, label) => {
    const updated = customFieldDefinitions.filter((d) => d.id !== id);
    setSettings((prev) => ({ ...prev, customFieldDefinitions: updated }));
    showNotification(`Field "${label}" removed.`);
  };

  const handleToggleFieldActive = (id) => {
    const updated = customFieldDefinitions.map((d) =>
      d.id === id ? { ...d, isActive: !d.isActive } : d
    );
    setSettings((prev) => ({ ...prev, customFieldDefinitions: updated }));
  };

  const handleMoveFieldOrder = (fieldId, direction) => {
    const list = [...customFieldDefinitions];
    const index = list.findIndex((f) => f.id === fieldId);
    if (index < 0) return;
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= list.length) return;

    const temp = list[index];
    list[index] = list[targetIndex];
    list[targetIndex] = temp;

    const reordered = list.map((item, idx) => ({ ...item, sortOrder: idx + 1 }));
    setSettings((prev) => ({ ...prev, customFieldDefinitions: reordered }));
  };

  // Industry Packs
  const isPackInstalled = (packId) => {
    return (
      customSections.some((s) => s.packId === packId) ||
      customFieldDefinitions.some((f) => f.packId === packId)
    );
  };

  const handleInstallPack = (packId) => {
    const pack = INDUSTRY_PACKS.find((p) => p.id === packId);
    if (!pack) return;

    const { sections, fields } = instantiateIndustryPack(packId);

    setSettings((prev) => {
      const cleanSections = (prev?.customSections || []).filter((s) => s.packId !== packId);
      const cleanFields = (prev?.customFieldDefinitions || []).filter((f) => f.packId !== packId);
      return {
        ...prev,
        customSections: [...cleanSections, ...sections],
        customFieldDefinitions: [...cleanFields, ...fields],
      };
    });

    showNotification(`Installed "${pack.name}" (${fields.length} specialized fields).`);
  };

  const handleUninstallPack = (packId) => {
    const pack = INDUSTRY_PACKS.find((p) => p.id === packId);
    setSettings((prev) => ({
      ...prev,
      customSections: (prev?.customSections || []).filter((s) => s.packId !== packId),
      customFieldDefinitions: (prev?.customFieldDefinitions || []).filter((f) => f.packId !== packId),
    }));

    showNotification(`Uninstalled "${pack?.name || packId}".`);
  };

  // Templates
  const handleSaveAsTemplate = () => {
    if (!templateNameInput.trim()) return;
    const newTemplate = {
      id: `tpl_${generateSecureUuid().slice(0, 8)}`,
      name: templateNameInput.trim(),
      createdAt: new Date().toISOString(),
      sections: JSON.parse(JSON.stringify(customSections)),
      fields: JSON.parse(JSON.stringify(customFieldDefinitions)),
    };

    setSettings((prev) => ({
      ...prev,
      customFieldTemplates: [...(prev?.customFieldTemplates || []), newTemplate],
    }));

    setTemplateNameInput("");
    setIsTemplateModalOpen(false);
    showNotification(`Template "${newTemplate.name}" saved.`);
  };

  const handleLoadTemplate = (template) => {
    setSettings((prev) => ({
      ...prev,
      customSections: JSON.parse(JSON.stringify(template.sections || [])),
      customFieldDefinitions: JSON.parse(JSON.stringify(template.fields || [])),
    }));

    setIsTemplateModalOpen(false);
    showNotification(`Loaded template "${template.name}".`);
  };

  const handleDeleteTemplate = (templateId, templateName) => {
    setSettings((prev) => ({
      ...prev,
      customFieldTemplates: (prev?.customFieldTemplates || []).filter((t) => t.id !== templateId),
    }));
    showNotification(`Template "${templateName}" deleted.`);
  };

  return (
    <div className="flex flex-col gap-4 text-foreground pb-12">
      {/* ══ TOP SUMMARY & SCOPE CARDS (Matching Document Numbering Style) ══ */}
      <StudioCard>
        <StudioSectionHeader
          icon={<Sliders size={16} />}
          title="Custom Fields Studio"
          sub="Configure broker-defined visual cards, specialized inputs, and 1-click industry packs across all forms"
          action={
            <div className="flex items-center gap-2">
              <button
                onClick={() => setIsTemplateModalOpen(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-muted text-foreground border border-border rounded-md text-xs font-medium hover:bg-secondary transition"
              >
                <Package size={13} />
                Templates ({customFieldTemplates.length})
              </button>
              <button
                onClick={() => handleOpenNewSection()}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-muted text-foreground border border-border rounded-md text-xs font-medium hover:bg-secondary transition"
              >
                <Folders size={13} />
                New Section
              </button>
              <button
                onClick={() => handleOpenNewField()}
                className="flex items-center gap-1.5 px-3.5 py-1.5 bg-primary text-primary-foreground rounded-md text-xs font-semibold hover:opacity-90 transition shadow-sm"
              >
                <Plus size={13} weight="bold" />
                New Field
              </button>
            </div>
          }
        />

        <div className="grid grid-cols-1 gap-3 pt-1 lg:grid-cols-3">
          <div className="rounded-lg border border-border bg-background px-4 py-3">
            <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
              Zero Migration
            </div>
            <div className="mt-1 text-sm font-medium text-foreground">SQLite JSON Storage</div>
            <div className="mt-1 text-xs text-muted-foreground">
              Fields store in `data` JSON column without alter table commands.
            </div>
          </div>
          <div className="rounded-lg border border-border bg-background px-4 py-3">
            <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
              Multi-Entity Scoped
            </div>
            <div className="mt-1 text-sm font-medium text-foreground">Targeted Form Delivery</div>
            <div className="mt-1 text-xs text-muted-foreground">
              Route fields strictly to Clients, Auto, Commercial, or Life/Health.
            </div>
          </div>
          <div className="rounded-lg border border-border bg-background px-4 py-3">
            <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
              Industry Packs
            </div>
            <div className="mt-1 text-sm font-medium text-foreground">1-Click Specialty Lines</div>
            <div className="mt-1 text-xs text-muted-foreground">
              Pre-built field suites for Marine, Aviation, Fleet, and Medical.
            </div>
          </div>
        </div>
      </StudioCard>

      {/* Notification Toast */}
      {notificationMsg && (
        <div className="flex items-center gap-2 p-3 bg-muted border border-border rounded-lg text-foreground text-xs animate-in fade-in">
          <CheckCircle size={15} className="text-primary shrink-0" />
          <span>{notificationMsg}</span>
        </div>
      )}

      {/* ══ ENTITY FILTER TABS ═══════════════════════════════════════════ */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-border">
        {ENTITY_TABS.map((tab) => {
          const isActive = selectedEntityTab === tab.id;
          const count =
            tab.id === "all"
              ? customFieldDefinitions.length
              : customFieldDefinitions.filter((f) => !f.appliesTo || f.appliesTo.includes("all") || f.appliesTo.includes(tab.id)).length;

          return (
            <button
              key={tab.id}
              onClick={() => setSelectedEntityTab(tab.id)}
              className={`flex items-center gap-2 px-3.5 py-1.5 text-xs font-medium rounded-md transition whitespace-nowrap ${
                isActive
                  ? "bg-primary text-primary-foreground font-semibold"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted"
              }`}
            >
              {tab.label}
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${isActive ? "bg-primary-foreground/20 text-primary-foreground" : "bg-muted text-muted-foreground"}`}>
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* ══ 1-CLICK INDUSTRY PACKS LIBRARY ══════════════════════════════ */}
      <StudioCard>
        <StudioSectionHeader
          icon={<Sparkle size={16} />}
          title="1-Click Industry Field Packs"
          sub="Instantly equip PelSure for specialized underwriting verticals"
        />

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {INDUSTRY_PACKS.map((pack) => {
            const installed = isPackInstalled(pack.id);
            const IconComponent = ICON_MAP[pack.icon] || Package;

            return (
              <div
                key={pack.id}
                className={`flex flex-col justify-between p-3.5 rounded-lg border transition ${
                  installed
                    ? "bg-muted/40 border-primary/40 ring-1 ring-primary/20"
                    : "bg-background border-border hover:border-border/80"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2">
                      <div className={`p-1.5 rounded-md ${installed ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground"}`}>
                        <IconComponent size={15} />
                      </div>
                      <div>
                        <h4 className="text-xs font-bold text-foreground">{pack.name}</h4>
                        <span className="text-[10px] text-muted-foreground font-mono">{pack.category}</span>
                      </div>
                    </div>
                    {installed && (
                      <span className="text-[10px] font-semibold text-primary bg-primary/10 px-1.5 py-0.5 rounded border border-primary/20">
                        Installed
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-muted-foreground line-clamp-2 mb-3">{pack.description}</p>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-border/60">
                  <span className="text-[10px] text-muted-foreground font-mono">
                    {pack.fields.length} specialized fields
                  </span>
                  {installed ? (
                    <button
                      onClick={() => handleUninstallPack(pack.id)}
                      className="text-[11px] font-medium text-destructive hover:opacity-80 transition"
                    >
                      Uninstall
                    </button>
                  ) : (
                    <button
                      onClick={() => handleInstallPack(pack.id)}
                      className="flex items-center gap-1 text-[11px] font-semibold text-primary hover:opacity-80 transition"
                    >
                      <DownloadSimple size={12} />
                      Install Pack
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </StudioCard>

      {/* ══ CUSTOM SECTIONS & ASSIGNED FIELDS ════════════════════════════ */}
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Stack size={16} className="text-foreground" />
            <h3 className="text-sm font-bold text-foreground">
              Custom Sections & Grouped Fields ({filteredSections.length} Sections)
            </h3>
          </div>
          <button
            onClick={() => handleOpenNewSection()}
            className="text-xs font-medium text-primary hover:opacity-80 flex items-center gap-1"
          >
            <Plus size={12} weight="bold" />
            Add Section
          </button>
        </div>

        {filteredSections.length === 0 && (
          <div className="p-8 text-center bg-card rounded-xl border border-dashed border-border">
            <Stack size={28} className="text-muted-foreground/50 mx-auto mb-2" />
            <p className="text-xs text-muted-foreground">No custom sections defined for this entity view.</p>
            <p className="text-[11px] text-muted-foreground/70 mt-0.5">
              Click &quot;Add Section&quot; or install an Industry Pack to create visual cards in your forms.
            </p>
          </div>
        )}

        {filteredSections.map((section) => {
          const IconComponent = ICON_MAP[section.icon] || Stack;
          const sectionFields = customFieldDefinitions.filter((f) => f.sectionId === section.id);

          return (
            <StudioCard key={section.id} className={!section.isActive ? "opacity-60" : ""}>
              {/* Section Card Header */}
              <div className="flex items-center justify-between pb-3 mb-3 border-b border-border">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-md bg-muted flex items-center justify-center text-foreground">
                    <IconComponent size={15} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="text-xs font-bold text-foreground uppercase tracking-wider">{section.title}</h4>
                      <span className="text-[10px] font-mono bg-muted text-muted-foreground px-1.5 py-0.2 rounded">
                        {section.entity.toUpperCase()} • {section.formSection}
                      </span>
                      {section.packId && (
                        <span className="text-[10px] bg-primary/10 text-primary px-1.5 py-0.2 rounded border border-primary/20">
                          Pack
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-muted-foreground">
                      Visual card wrapper containing {sectionFields.length} field{sectionFields.length === 1 ? "" : "s"}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <SwitchToggle
                    value={section.isActive !== false}
                    onChange={() => handleToggleSectionActive(section.id)}
                  />
                  <button
                    onClick={() => handleEditSection(section)}
                    className="p-1.5 text-muted-foreground hover:text-foreground transition rounded-md hover:bg-muted"
                    title="Edit Section"
                  >
                    <PencilSimple size={14} />
                  </button>
                  <button
                    onClick={() => handleDeleteSection(section.id, section.title)}
                    className="p-1.5 text-muted-foreground hover:text-destructive transition rounded-md hover:bg-muted"
                    title="Delete Section"
                  >
                    <Trash size={14} />
                  </button>
                  <button
                    onClick={() => handleOpenNewField(section.id)}
                    className="flex items-center gap-1 text-[11px] font-semibold bg-muted hover:bg-secondary text-foreground px-2.5 py-1 rounded-md border border-border transition ml-1"
                  >
                    <Plus size={11} weight="bold" />
                    Add Field
                  </button>
                </div>
              </div>

              {/* Fields inside this Section */}
              <div className="space-y-1">
                {sectionFields.length === 0 ? (
                  <div className="py-4 text-center text-[11px] text-muted-foreground">
                    No fields assigned to this section yet. Click &quot;Add Field&quot; above to create one.
                  </div>
                ) : (
                  <div className="divide-y divide-border/60">
                    {sectionFields.map((field) => (
                      <div key={field.id} className="flex items-center justify-between py-2.5 px-2 hover:bg-muted/40 rounded-md transition">
                        <div className="flex items-center gap-3">
                          <div className="flex flex-col gap-0.5">
                            <button
                              onClick={() => handleMoveFieldOrder(field.id, "up")}
                              className="text-muted-foreground hover:text-foreground p-0.5"
                              title="Move Up"
                            >
                              <CaretUp size={11} />
                            </button>
                            <button
                              onClick={() => handleMoveFieldOrder(field.id, "down")}
                              className="text-muted-foreground hover:text-foreground p-0.5"
                              title="Move Down"
                            >
                              <CaretDown size={11} />
                            </button>
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-semibold text-foreground">{field.label}</span>
                              <span className="text-[10px] font-mono bg-background text-primary px-1.5 py-0.2 rounded border border-border">
                                {field.key}
                              </span>
                              <span className="text-[10px] bg-muted text-muted-foreground px-1.5 py-0.2 rounded uppercase">
                                {field.type}
                              </span>
                              {field.required && (
                                <span className="text-[10px] bg-destructive/10 text-destructive border border-destructive/20 px-1 py-0.2 rounded">
                                  Required
                                </span>
                              )}
                            </div>
                            {field.hint && <p className="text-[11px] text-muted-foreground mt-0.5">{field.hint}</p>}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <SwitchToggle
                            value={field.isActive !== false}
                            onChange={() => handleToggleFieldActive(field.id)}
                          />
                          <button
                            onClick={() => handleEditField(field)}
                            className="p-1.5 text-muted-foreground hover:text-foreground transition rounded-md hover:bg-muted"
                            title="Edit Field"
                          >
                            <PencilSimple size={13} />
                          </button>
                          <button
                            onClick={() => handleDeleteField(field.id, field.label)}
                            className="p-1.5 text-muted-foreground hover:text-destructive transition rounded-md hover:bg-muted"
                            title="Delete Field"
                          >
                            <Trash size={13} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </StudioCard>
          );
        })}
      </div>

      {/* ══ STANDALONE / UNGROUPED FIELDS ════════════════════════════════ */}
      <StudioCard>
        <StudioSectionHeader
          icon={<FileText size={16} />}
          title="Standalone Fields"
          sub="Fields rendered inline inside native prebuilt sections (Personal, Business, Address, Notes)"
          action={
            <button
              onClick={() => handleOpenNewField()}
              className="text-xs font-medium text-primary hover:opacity-80 flex items-center gap-1"
            >
              <Plus size={12} weight="bold" />
              Add Standalone Field
            </button>
          }
        />

        {filteredFields.filter((f) => !f.sectionId).length === 0 ? (
          <p className="text-[11px] text-muted-foreground italic py-2">No standalone fields for this view.</p>
        ) : (
          <div className="divide-y divide-border/60">
            {filteredFields
              .filter((f) => !f.sectionId)
              .map((field) => (
                <div key={field.id} className="flex items-center justify-between py-2.5 px-2 hover:bg-muted/40 rounded-md transition">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-foreground">{field.label}</span>
                      <span className="text-[10px] font-mono bg-background text-primary px-1.5 py-0.2 rounded border border-border">
                        {field.key}
                      </span>
                      <span className="text-[10px] bg-muted text-muted-foreground px-1.5 py-0.2 rounded uppercase">
                        {field.type}
                      </span>
                      <span className="text-[10px] bg-muted text-muted-foreground px-1.5 py-0.2 rounded">
                        Area: {field.section || "personal"}
                      </span>
                      {field.required && (
                        <span className="text-[10px] bg-destructive/10 text-destructive border border-destructive/20 px-1 py-0.2 rounded">
                          Required
                        </span>
                      )}
                    </div>
                    {field.hint && <p className="text-[11px] text-muted-foreground mt-0.5">{field.hint}</p>}
                  </div>

                  <div className="flex items-center gap-2">
                    <SwitchToggle
                      value={field.isActive !== false}
                      onChange={() => handleToggleFieldActive(field.id)}
                    />
                    <button
                      onClick={() => handleEditField(field)}
                      className="p-1.5 text-muted-foreground hover:text-foreground transition rounded-md hover:bg-muted"
                    >
                      <PencilSimple size={13} />
                    </button>
                    <button
                      onClick={() => handleDeleteField(field.id, field.label)}
                      className="p-1.5 text-muted-foreground hover:text-destructive transition rounded-md hover:bg-muted"
                    >
                      <Trash size={13} />
                    </button>
                  </div>
                </div>
              ))}
          </div>
        )}
      </StudioCard>

      {/* ══ FIELD MODAL (CREATE / EDIT) ═════════════════════════════════ */}
      {isFieldModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4 animate-in fade-in">
          <div className="bg-card border border-border rounded-xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                <Sliders size={16} className="text-primary" />
                {editingFieldId ? "Edit Custom Field" : "Create New Custom Field"}
              </h3>
              <button onClick={() => setIsFieldModalOpen(false)} className="text-muted-foreground hover:text-foreground">
                <X size={16} />
              </button>
            </div>

            {fieldValidationError && (
              <div className="flex items-center gap-2 p-3 mt-4 bg-destructive/10 border border-destructive/30 rounded-lg text-destructive text-xs">
                <WarningCircle size={15} />
                <span>{fieldValidationError}</span>
              </div>
            )}

            <form onSubmit={handleSaveField} className="space-y-4 mt-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground mb-1">
                    Field Label *
                  </label>
                  <input
                    type="text"
                    value={fieldForm.label}
                    onChange={handleFieldLabelChange}
                    placeholder="e.g. Vessel IMO Number"
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground outline-none transition-colors placeholder:text-muted-foreground/50 focus:border-primary"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground mb-1">
                    Database Key (JSON)
                  </label>
                  <input
                    type="text"
                    value={fieldForm.key}
                    onChange={(e) => {
                      let val = e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "");
                      if (!val.startsWith("cf_")) val = "cf_" + val.replace(/^cf_*/, "");
                      setFieldForm((p) => ({ ...p, key: val }));
                    }}
                    className="w-full rounded-md border border-border bg-background font-mono px-3 py-2 text-xs text-primary outline-none focus:border-primary transition-colors"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground mb-1">
                    Field Type
                  </label>
                  <CustomSelect
                    value={fieldForm.type}
                    onChange={(val) => setFieldForm((p) => ({ ...p, type: val }))}
                    options={FIELD_TYPES}
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground mb-1">
                    Assign to Custom Section
                  </label>
                  <CustomSelect
                    value={fieldForm.sectionId}
                    onChange={(val) => setFieldForm((p) => ({ ...p, sectionId: val }))}
                    options={[
                      { value: "", label: "Standalone (No section card)" },
                      ...customSections.map((sec) => ({
                        value: sec.id,
                        label: `${sec.title} (${sec.entity})`,
                      })),
                    ]}
                  />
                </div>
              </div>

              {!fieldForm.sectionId && (
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground mb-1">
                    Form Placement Area
                  </label>
                  <CustomSelect
                    value={fieldForm.section}
                    onChange={(val) => setFieldForm((p) => ({ ...p, section: val }))}
                    options={FORM_SECTIONS}
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground mb-1.5">
                  Applies To Forms (Scoping Context)
                </label>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                  {APPLIES_TO_OPTIONS.map((opt) => {
                    const isChecked = fieldForm.appliesTo?.includes(opt.value);
                    return (
                      <label
                        key={opt.value}
                        className={`flex items-center gap-2 p-2 rounded-md border text-xs cursor-pointer transition ${
                          isChecked
                            ? "bg-primary/10 border-primary text-foreground font-medium"
                            : "bg-background border-border text-muted-foreground hover:border-border/80"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            let next = [...(fieldForm.appliesTo || [])];
                            if (opt.value === "all") {
                              next = e.target.checked ? ["all"] : [];
                            } else {
                              next = next.filter((v) => v !== "all");
                              if (e.target.checked) next.push(opt.value);
                              else next = next.filter((v) => v !== opt.value);
                            }
                            setFieldForm((p) => ({ ...p, appliesTo: next }));
                          }}
                          className="rounded border-border text-primary focus:ring-primary"
                        />
                        <span>{opt.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground mb-1">
                    Placeholder Text
                  </label>
                  <input
                    type="text"
                    value={fieldForm.placeholder}
                    onChange={(e) => setFieldForm((p) => ({ ...p, placeholder: e.target.value }))}
                    placeholder="e.g. Enter IMO number..."
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground outline-none transition-colors placeholder:text-muted-foreground/50 focus:border-primary"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground mb-1">
                    Helper Hint
                  </label>
                  <input
                    type="text"
                    value={fieldForm.hint}
                    onChange={(e) => setFieldForm((p) => ({ ...p, hint: e.target.value }))}
                    placeholder="e.g. Required for marine transit policies"
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground outline-none transition-colors placeholder:text-muted-foreground/50 focus:border-primary"
                  />
                </div>
              </div>

              {/* Options for Select Type */}
              {fieldForm.type === "select" && (
                <div className="bg-background p-3 rounded-lg border border-border space-y-2">
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
                    Dropdown Options
                  </label>
                  <div className="space-y-1.5 max-h-32 overflow-y-auto">
                    {(fieldForm.options || []).map((opt, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={opt.label}
                          onChange={(e) => {
                            const updated = [...fieldForm.options];
                            updated[idx] = { label: e.target.value, value: e.target.value.toLowerCase().replace(/\s+/g, "_") };
                            setFieldForm((p) => ({ ...p, options: updated }));
                          }}
                          className="flex-1 bg-card border border-border rounded px-2 py-1 text-xs text-foreground"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const updated = fieldForm.options.filter((_, i) => i !== idx);
                            setFieldForm((p) => ({ ...p, options: updated }));
                          }}
                          className="text-destructive hover:opacity-80 p-1"
                        >
                          <Trash size={12} />
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      placeholder="Add new option..."
                      value={newOptionInput.label}
                      onChange={(e) => setNewOptionInput({ label: e.target.value, value: e.target.value.toLowerCase().replace(/\s+/g, "_") })}
                      className="flex-1 bg-card border border-border rounded px-2 py-1 text-xs text-foreground"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!newOptionInput.label.trim()) return;
                        setFieldForm((p) => ({ ...p, options: [...(p.options || []), newOptionInput] }));
                        setNewOptionInput({ label: "", value: "" });
                      }}
                      className="px-2.5 py-1 bg-muted hover:bg-secondary text-foreground rounded text-xs font-medium border border-border"
                    >
                      Add
                    </button>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-6 pt-2">
                <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={fieldForm.required}
                    onChange={(e) => setFieldForm((p) => ({ ...p, required: e.target.checked }))}
                    className="rounded border-border text-primary focus:ring-primary"
                  />
                  <span>Mandatory / Required Field</span>
                </label>

                <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={fieldForm.showInPDF}
                    onChange={(e) => setFieldForm((p) => ({ ...p, showInPDF: e.target.checked }))}
                    className="rounded border-border text-primary focus:ring-primary"
                  />
                  <span>Include in PDF / Print Exports</span>
                </label>

                <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={fieldForm.showInSummary}
                    onChange={(e) => setFieldForm((p) => ({ ...p, showInSummary: e.target.checked }))}
                    className="rounded border-border text-primary focus:ring-primary"
                  />
                  <span>Show in Client Summary Card</span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsFieldModalOpen(false)}
                  className="px-3.5 py-1.5 text-xs text-muted-foreground hover:text-foreground"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-semibold bg-primary text-primary-foreground rounded-md shadow-sm hover:opacity-90 transition"
                >
                  {editingFieldId ? "Save Changes" : "Create Field"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ══ SECTION MODAL (CREATE / EDIT) ═══════════════════════════════ */}
      {isSectionModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4 animate-in fade-in">
          <div className="bg-card border border-border rounded-xl max-w-md w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                <Folders size={16} className="text-primary" />
                {editingSectionId ? "Edit Custom Section" : "Create Custom Section"}
              </h3>
              <button onClick={() => setIsSectionModalOpen(false)} className="text-muted-foreground hover:text-foreground">
                <X size={16} />
              </button>
            </div>

            {sectionValidationError && (
              <div className="flex items-center gap-2 p-3 mt-4 bg-destructive/10 border border-destructive/30 rounded-lg text-destructive text-xs">
                <WarningCircle size={15} />
                <span>{sectionValidationError}</span>
              </div>
            )}

            <form onSubmit={handleSaveSection} className="space-y-4 mt-4">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground mb-1">
                  Section Title *
                </label>
                <input
                  type="text"
                  value={sectionForm.title}
                  onChange={(e) => setSectionForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="e.g. Vessel & Marine Specifications"
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground outline-none transition-colors placeholder:text-muted-foreground/50 focus:border-primary"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground mb-1">
                    Card Icon
                  </label>
                  <CustomSelect
                    value={sectionForm.icon}
                    onChange={(val) => setSectionForm((p) => ({ ...p, icon: val }))}
                    options={[
                      { value: "Stack", label: "Stack (Default)" },
                      { value: "Ship", label: "Ship (Marine)" },
                      { value: "Plane", label: "Plane (Aviation)" },
                      { value: "Truck", label: "Truck (Fleet)" },
                      { value: "HeartPulse", label: "Heartbeat (Health)" },
                      { value: "HardHat", label: "HardHat (Engineering)" },
                      { value: "ShieldAlert", label: "Shield (Cyber/HNW)" },
                      { value: "Package", label: "Package (Cargo)" },
                      { value: "FileText", label: "FileText (General)" },
                    ]}
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground mb-1">
                    Target Entity
                  </label>
                  <CustomSelect
                    value={sectionForm.entity}
                    onChange={(val) => setSectionForm((p) => ({ ...p, entity: val }))}
                    options={[
                      { value: "client", label: "Client Profile" },
                      { value: "motor", label: "Motor / Auto" },
                      { value: "commercial", label: "Commercial Lines" },
                      { value: "generic", label: "Generic / Health" },
                      { value: "policy", label: "Policy Management" },
                      { value: "all", label: "All (Global)" },
                    ]}
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground mb-1">
                  Form Placement Area
                </label>
                <CustomSelect
                  value={sectionForm.formSection}
                  onChange={(val) => setSectionForm((p) => ({ ...p, formSection: val }))}
                  options={FORM_SECTIONS}
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsSectionModalOpen(false)}
                  className="px-3.5 py-1.5 text-xs text-muted-foreground hover:text-foreground"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-semibold bg-primary text-primary-foreground rounded-md shadow-sm hover:opacity-90 transition"
                >
                  {editingSectionId ? "Save Changes" : "Create Section"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ══ TEMPLATES MODAL (SAVE / LOAD) ═══════════════════════════════ */}
      {isTemplateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4 animate-in fade-in">
          <div className="bg-card border border-border rounded-xl max-w-lg w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                <Package size={16} className="text-primary" />
                Custom Fields Templates
              </h3>
              <button onClick={() => setIsTemplateModalOpen(false)} className="text-muted-foreground hover:text-foreground">
                <X size={16} />
              </button>
            </div>

            <div className="p-4 bg-background rounded-lg border border-border mt-4">
              <h4 className="text-xs font-bold text-foreground mb-1">Save Current Setup as Template</h4>
              <p className="text-[11px] text-muted-foreground mb-3">
                Captures a snapshot of your {customSections.length} sections and {customFieldDefinitions.length} fields.
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  placeholder="e.g. Asia Maritime & Marine Brokerage Setup"
                  value={templateNameInput}
                  onChange={(e) => setTemplateNameInput(e.target.value)}
                  className="flex-1 bg-card border border-border rounded-md px-3 py-1.5 text-xs text-foreground outline-none placeholder:text-muted-foreground/50 focus:border-primary"
                />
                <button
                  type="button"
                  onClick={handleSaveAsTemplate}
                  disabled={!templateNameInput.trim()}
                  className="px-3 py-1.5 bg-primary text-primary-foreground disabled:opacity-40 rounded-md text-xs font-semibold hover:opacity-90"
                >
                  Save Template
                </button>
              </div>
            </div>

            <div className="mt-4">
              <h4 className="text-xs font-bold text-foreground mb-2">Saved Templates ({customFieldTemplates.length})</h4>
              {customFieldTemplates.length === 0 ? (
                <p className="text-[11px] text-muted-foreground italic py-3 text-center">No saved templates yet.</p>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {customFieldTemplates.map((tpl) => (
                    <div key={tpl.id} className="flex items-center justify-between p-3 bg-background rounded-md border border-border">
                      <div>
                        <span className="text-xs font-semibold text-foreground">{tpl.name}</span>
                        <div className="text-[10px] text-muted-foreground">
                          {tpl.sections?.length || 0} sections • {tpl.fields?.length || 0} fields •{" "}
                          {formatDateHuman(tpl.createdAt)}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleLoadTemplate(tpl)}
                          className="px-2.5 py-1 bg-muted hover:bg-secondary text-foreground border border-border rounded text-xs font-medium"
                        >
                          Load
                        </button>
                        <button
                          onClick={() => handleDeleteTemplate(tpl.id, tpl.name)}
                          className="text-destructive hover:opacity-80 p-1"
                        >
                          <Trash size={13} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end pt-4 border-t border-border mt-4">
              <button
                type="button"
                onClick={() => setIsTemplateModalOpen(false)}
                className="px-4 py-1.5 text-xs text-muted-foreground hover:text-foreground"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
