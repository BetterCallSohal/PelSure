import { useEffect } from "react";
import { createPortal } from "react-dom";
import {
  Car,
  Buildings,
  House,
  FirstAid,
  Shield,
  Airplane,
  Motorcycle,
  Heart,
  X,
  ShieldCheck,
} from "@phosphor-icons/react";
import { useSettings } from "../../SettingsContext";
import { REGION_PRESETS } from "../../config/regionPresets";

const QUOTE_TYPES = [
  {
    id: "auto",
    label: "Motor Vehicle",
    subtitle: "Car, SUV & Bike",
    policyType: "Motor Vehicle",
    targetPage: "AutoQuote",
    icon: Car,
  },
  {
    id: "motorcycle",
    label: "Motorcycle",
    subtitle: "Bike Coverage",
    policyType: "Motorcycle",
    targetPage: "AutoQuote",
    icon: Motorcycle,
  },
  {
    id: "dwelling",
    label: "Dwelling / Fire",
    subtitle: "Home & Property",
    policyType: "Dwelling / Fire",
    targetPage: "AutoQuote",
    icon: House,
  },
  {
    id: "commercial",
    label: "Commercial Lines",
    subtitle: "Business Coverage",
    policyType: "Commercial Combined Package",
    targetPage: "CommercialLines",
    icon: Buildings,
  },
  {
    id: "medical",
    label: "Medical / Health",
    subtitle: "Health Coverage",
    policyType: "Medical / Health",
    targetPage: "GenericQuote",
    icon: FirstAid,
  },
  {
    id: "pa",
    label: "Personal Accident",
    subtitle: "Personal Protection",
    policyType: "Personal Accident",
    targetPage: "GenericQuote",
    icon: Shield,
  },
  {
    id: "travel",
    label: "Travel",
    subtitle: "Trip & Baggage",
    policyType: "Travel",
    targetPage: "GenericQuote",
    icon: Airplane,
  },
  {
    id: "life",
    label: "Life / Term",
    subtitle: "Life Insurance",
    policyType: "Life / Term",
    targetPage: "GenericQuote",
    icon: Heart,
  },
];

export function QuoteTypeModal({ isOpen, clientName, onClose = () => {}, onSelect }) {
  const settingsCtx = useSettings();
  const appSettings = settingsCtx?.settings || (typeof window !== "undefined" ? (window.__PELSURE_SETTINGS__ || window.__PELSURE_SETTINGS__) : null) || {};
  const regionCode = String(appSettings?.regionPreset?.code || appSettings?.regionCode || appSettings?.countryCode || "MY").toUpperCase();
  const regionPreset = REGION_PRESETS[regionCode] || REGION_PRESETS["MY"];

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const modalJsx = (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="relative max-h-[90vh] w-full max-w-4xl overflow-auto rounded-2xl border border-border bg-card shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 border-b border-border bg-card px-6 py-4 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-semibold text-foreground">Select Policy Type</h2>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-primary/10 text-primary border border-primary/20">
                <ShieldCheck size={12} weight="bold" />
                {regionPreset.name} · {regionPreset.currency}
              </span>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              Choose an insurance product line for{" "}
              <span className="font-medium text-foreground">{clientName}</span>
            </p>
          </div>
          <button
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Grid */}
        <div className="p-6">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {QUOTE_TYPES.map((type) => {
              const IconComponent = type.icon;
              return (
                <button
                  key={type.id}
                  type="button"
                  onClick={() => onSelect({ policyType: type.policyType, targetPage: type.targetPage })}
                  className="flex flex-col items-start gap-3 rounded-lg border border-border bg-background px-4 py-3 text-left transition-all duration-200 hover:border-primary hover:bg-primary/5 active:bg-primary/10"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <IconComponent size={20} weight="fill" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-foreground">{type.label}</p>
                    <p className="text-xs text-muted-foreground">{type.subtitle}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalJsx, document.body) : modalJsx;
}
