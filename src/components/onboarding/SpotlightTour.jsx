// src/components/onboarding/SpotlightTour.jsx — Interactive Product Tour Engine
import { useState, useEffect, useCallback, useMemo } from "react";
import { createPortal } from "react-dom";
import {
  Compass,
  ArrowRight,
  ArrowLeft,
  X,
  CheckCircle,
  Users,
  Files,
  FileText,
  Buildings,
  RocketLaunch,
  Cpu,
} from "@phosphor-icons/react";
import { useSettings } from "../../SettingsContext";

const TOUR_STORAGE_KEY = "pelsure_product_tour_completed_v1";

export function isTourCompleted() {
  try {
    if (typeof localStorage === "undefined") return false;
    return localStorage.getItem(TOUR_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

export function setTourCompleted(val = true) {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(TOUR_STORAGE_KEY, val ? "true" : "false");
  } catch {}
}

export default function SpotlightTour({ isOpen, onClose, onOpenChecklist }) {
  const { settings } = useSettings();
  const regionCode = String(settings?.countryCode || settings?.regionCode || "US").toUpperCase();

  const [currentStep, setCurrentStep] = useState(0);
  const [targetRect, setTargetRect] = useState(null);

  const steps = useMemo(() => [
    {
      id: "checklist",
      targetId: "topbar-checklist",
      title: "Broker Launch Flight Checklist",
      icon: RocketLaunch,
      description:
        regionCode === "US"
          ? "Your operational command center. Track State DOI licensing, statutory premium escrow accounts, ACORD 25 standards, and automated daily SQLite backups."
          : `Your operational command center. Track ${regionCode} regulatory licensing, statutory client money trust accounts, and automated daily SQLite backups.`,
      badge: "Quick-Start",
    },
    {
      id: "client",
      targetId: "btn-add-client",
      title: "Client Onboarding & KYC",
      icon: Users,
      description:
        regionCode === "US"
          ? "Register personal clients (with Driver's License & SSN) or commercial enterprises (EIN, FEIN, LLC/Corp). All personal data is encrypted locally with AES-256-GCM."
          : `Register personal clients (${regionCode} National ID) or commercial enterprises (Tax & Registration IDs). Sealed with local AES-256-GCM encryption.`,
      badge: "Clients",
    },
    {
      id: "quotes",
      targetId: "nav-quotes",
      title: "Multi-Line Quote Generator",
      icon: Files,
      description:
        "Draft and compare instant quotes across Auto, Commercial Lines, Property, and Life. Calculates statutory taxes, fees, and broker commissions automatically.",
      badge: "Underwriting",
    },
    {
      id: "policies",
      targetId: "nav-policies",
      title: "Policy Portfolio & ACORD 25",
      icon: FileText,
      description:
        regionCode === "US"
          ? "Manage active coverage terms, renewals, and claims. Generate print-ready ACORD 25 Certificates of Liability Insurance with a single click."
          : `Manage active coverage terms, renewals, and claims. Generate print-ready statutory Certificates of Currency and Broking Slips with a single click.`,
      badge: "Active Book",
    },
    {
      id: "agency",
      targetId: "nav-agencystudio",
      title: "Agency Studio & Regional Standards",
      icon: Buildings,
      description:
        regionCode === "US"
          ? "Upload letterhead, set paper format to US Letter (8.5 × 11 in), configure custom numbering sequences (POL-US-XXXX), and configure trust escrow banking."
          : `Upload letterhead, set paper format, configure custom numbering sequences, and configure statutory client money trust accounts.`,
      badge: "Branding",
    },
    {
      id: "ai",
      targetId: "topbar-ai",
      title: "Local Document Intelligence (100% Offline)",
      icon: Cpu,
      description:
        "Extract policy schedules and dec pages directly from incoming PDFs using local Ollama models. Client financial and identity data never leaves your local encrypted database.",
      badge: "Private OCR",
    },
  ], [regionCode]);

  const step = steps[currentStep] || steps[0];

  const updateTargetPosition = useCallback(() => {
    if (!isOpen) return;
    const target =
      document.querySelector(`[data-tour-id="${step.targetId}"]`) ||
      document.getElementById(step.targetId);

    if (target) {
      const rect = target.getBoundingClientRect();
      setTargetRect({
        top: rect.top,
        left: rect.left,
        width: rect.width,
        height: rect.height,
        bottom: rect.bottom,
        right: rect.right,
      });
    } else {
      setTargetRect(null);
    }
  }, [isOpen, step.targetId]);

  useEffect(() => {
    if (isOpen) {
      updateTargetPosition();
      const handleResize = () => updateTargetPosition();
      window.addEventListener("resize", handleResize);
      window.addEventListener("scroll", handleResize, true);
      return () => {
        window.removeEventListener("resize", handleResize);
        window.removeEventListener("scroll", handleResize, true);
      };
    }
  }, [isOpen, updateTargetPosition]);

  // Keyboard navigation
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        handleFinish();
      } else if (e.key === "ArrowRight") {
        handleNext();
      } else if (e.key === "ArrowLeft") {
        handlePrev();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, currentStep]);

  const handleNext = () => {
    if (currentStep < steps.length - 1) {
      setCurrentStep((c) => c + 1);
    } else {
      handleFinish();
    }
  };

  const handlePrev = () => {
    if (currentStep > 0) {
      setCurrentStep((c) => c - 1);
    }
  };

  const handleFinish = () => {
    setTourCompleted(true);
    onClose();
  };

  if (!isOpen) return null;

  const Icon = step.icon;
  const isLast = currentStep === steps.length - 1;

  // Tooltip position calculation
  let tooltipStyle = {
    position: "fixed",
    zIndex: 220,
    maxWidth: 420,
    width: "90vw",
  };

  if (targetRect) {
    const spaceBelow = window.innerHeight - targetRect.bottom;
    const placeAbove = spaceBelow < 250 && targetRect.top > 250;

    let left = targetRect.left;
    if (left + 420 > window.innerWidth) {
      left = Math.max(16, window.innerWidth - 436);
    }

    if (placeAbove) {
      tooltipStyle.bottom = window.innerHeight - targetRect.top + 14;
      tooltipStyle.left = Math.max(16, left);
    } else {
      tooltipStyle.top = targetRect.bottom + 14;
      tooltipStyle.left = Math.max(16, left);
    }
  } else {
    // Center fallback
    tooltipStyle.top = "50%";
    tooltipStyle.left = "50%";
    tooltipStyle.transform = "translate(-50%, -50%)";
  }

  return createPortal(
    <div className="fixed inset-0 z-[400] overflow-hidden select-none pointer-events-auto">
      {/* Click-away backdrop */}
      <div
        className={`fixed inset-0 transition-opacity duration-300 ${
          targetRect ? "bg-transparent" : "bg-black/45 backdrop-blur-[1px]"
        }`}
        onClick={handleFinish}
      />

      {/* Spotlight Cutout Overlay */}
      {targetRect && (
        <div
          style={{
            position: "fixed",
            top: targetRect.top - 6,
            left: targetRect.left - 6,
            width: targetRect.width + 12,
            height: targetRect.height + 12,
            borderRadius: 12,
            boxShadow:
              "0 0 0 9999px rgba(0, 0, 0, 0.45), 0 0 0 3px hsl(var(--primary)), 0 0 24px hsl(var(--primary) / 0.5)",
            pointerEvents: "none",
            zIndex: 210,
            transition: "all 0.25s cubic-bezier(0.4, 0, 0.2, 1)",
          }}
        />
      )}

      {/* Tooltip Card */}
      <div
        style={tooltipStyle}
        className="bg-[#0e131d]/98 border border-white/[0.12] rounded-[20px] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08),0_24px_64px_-12px_rgba(0,0,0,0.92)] p-5 text-foreground animate-in fade-in zoom-in-95 duration-200 backdrop-blur-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Step Header */}
        <div className="flex items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-white/[0.05] border border-white/[0.08] flex items-center justify-center text-[#00c0eb]">
              <Icon size={18} weight="duotone" />
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#00c0eb] px-2 py-0.5 rounded-full bg-[#00c0eb]/10 border border-[#00c0eb]/25">
                Step {currentStep + 1} of {steps.length} • {step.badge}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleFinish}
            className="h-7 w-7 rounded-full border border-white/[0.08] bg-white/[0.04] hover:bg-white/[0.10] flex items-center justify-center text-white/50 hover:text-white transition-all cursor-pointer"
            title="Exit Tour (Esc)"
          >
            <X size={13} weight="bold" />
          </button>
        </div>

        {/* Step Title & Body */}
        <h3 className="text-sm font-bold text-foreground mb-1.5">
          {step.title}
        </h3>
        <p className="text-xs text-muted-foreground leading-relaxed mb-4">
          {step.description}
        </p>

        {/* Footer Navigation */}
        <div className="flex items-center justify-between pt-3 border-t border-border/60">
          <div className="flex items-center gap-1">
            {steps.map((_, i) => (
              <div
                key={i}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  i === currentStep
                    ? "w-5 bg-primary"
                    : "w-1.5 bg-muted-foreground/30"
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            {currentStep > 0 && (
              <button
                type="button"
                onClick={handlePrev}
                className="px-3 py-1.5 rounded-lg border border-border bg-background hover:bg-secondary text-xs font-semibold text-foreground transition-colors cursor-pointer flex items-center gap-1"
              >
                <ArrowLeft size={12} />
                <span>Back</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleNext}
              className="px-4 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer flex items-center gap-1.5 shadow-sm"
            >
              <span>{isLast ? "Finish Tour" : "Next"}</span>
              <ArrowRight size={12} />
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
