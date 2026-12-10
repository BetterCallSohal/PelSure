// src/components/onboarding/WelcomeSetupModal.jsx — Apple Pro Enterprise Onboarding Modal
import { useMemo } from "react";
import { createPortal } from "react-dom";
import {
  Compass,
  ArrowRight,
  ArrowUpRight,
  X,
  ShieldCheck,
  Database,
  Certificate,
  RocketLaunch,
} from "@phosphor-icons/react";
import { useSettings } from "../../SettingsContext";
import useAppStore from "../../store/useAppStore";
import useAuthStore from "../../store/useAuthStore";
import { computeChecklistProgress } from "../../lib/onboarding/checklistHelper.js";

const WELCOME_STORAGE_KEY = "pelsure_welcome_center_seen_v2";

export function isWelcomeModalSeen() {
  try {
    if (typeof localStorage === "undefined") return false;
    return localStorage.getItem(WELCOME_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

export function setWelcomeModalSeen(seen = true) {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(WELCOME_STORAGE_KEY, seen ? "true" : "false");
    localStorage.setItem("pelsure_welcome_center_seen_v1", "true");
  } catch {}
}

export function resetWelcomeModalSeen() {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.removeItem(WELCOME_STORAGE_KEY);
    localStorage.removeItem("pelsure_welcome_center_seen_v1");
  } catch {}
}

export default function WelcomeSetupModal({
  isOpen,
  onClose = () => {},
  onStartTour,
  onOpenChecklist,
}) {
  const { settings } = useSettings();
  const clients = useAppStore((s) => s.clients) || [];
  const policies = useAppStore((s) => s.policies) || [];
  const authState = useAuthStore();

  const checklistData = useMemo(() => {
    return computeChecklistProgress(settings, clients, policies, authState);
  }, [settings, clients, policies, authState]);

  const regionCode = String(settings?.countryCode || settings?.regionCode || "US").toUpperCase();
  const preset = checklistData.preset;

  if (!isOpen) return null;

  const handleDismiss = () => {
    setWelcomeModalSeen(true);
    onClose();
  };

  const handleStartTour = () => {
    setWelcomeModalSeen(true);
    onClose();
    if (typeof onStartTour === "function") {
      onStartTour();
    }
  };

  const handleOpenChecklist = () => {
    setWelcomeModalSeen(true);
    onClose();
    if (typeof onOpenChecklist === "function") {
      onOpenChecklist();
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[300] overflow-y-auto flex items-center justify-center p-4 select-none">
      {/* Apple Pro Deep Frosted Backdrop */}
      <div
        className="fixed inset-0 bg-black/80 backdrop-blur-md transition-opacity duration-300 animate-in fade-in"
        onClick={handleDismiss}
      />

      {/* Apple Pro Glass Surface Card */}
      <div
        className="relative w-full max-w-2xl bg-[#0e131d]/96 border border-white/[0.10] rounded-[24px] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08),0_32px_96px_-16px_rgba(0,0,0,0.92)] p-7 md:p-8 text-foreground z-[190] animate-in fade-in zoom-in-95 duration-200 overflow-hidden ring-1 ring-white/[0.04]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Subtle Ambient Specular Lighting */}
        <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-80 h-80 bg-[#00c0eb]/8 rounded-full blur-3xl pointer-events-none" />

        {/* Apple Pro Minimal Circular Close Button */}
        <button
          type="button"
          onClick={handleDismiss}
          className="absolute top-5 right-5 h-7 w-7 rounded-full border border-white/[0.08] bg-white/[0.04] hover:bg-white/[0.10] flex items-center justify-center text-white/50 hover:text-white transition-all cursor-pointer"
          title="Close (Esc)"
        >
          <X size={13} weight="bold" />
        </button>

        {/* Apple Pro Centered Brand Header */}
        <div className="text-center flex flex-col items-center mb-5">
          <div className="w-12 h-12 rounded-[16px] bg-white/[0.03] border border-white/[0.08] flex items-center justify-center shadow-[inset_0_1px_0_0_rgba(255,255,255,0.1)] mb-3 text-[#00c0eb]">
            <ShieldCheck size={26} weight="duotone" />
          </div>

          <div className="inline-flex items-center gap-2 mb-1.5">
            <h2 className="text-2xl font-semibold tracking-[-0.02em] text-white">
              Welcome to PelSure
            </h2>
            <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[#00c0eb]/10 text-[#00c0eb] border border-[#00c0eb]/25 uppercase tracking-wider">
              {regionCode} PRO
            </span>
          </div>

          <p className="text-xs text-white/50 max-w-md mx-auto leading-relaxed">
            The private, local-first operating system engineered for independent insurance brokers.
          </p>
        </div>

        {/* 3 Pillars: Apple Pro Clean Card Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 my-5">
          <div className="p-3.5 rounded-[14px] border border-white/[0.07] bg-white/[0.02] hover:bg-white/[0.04] hover:border-white/[0.12] transition-all space-y-2">
            <div className="w-7 h-7 rounded-lg bg-white/[0.04] border border-white/[0.07] flex items-center justify-center text-[#00c0eb]">
              <ShieldCheck size={16} weight="duotone" />
            </div>
            <h4 className="text-xs font-semibold text-white tracking-tight">
              {preset.regulator || "State DOI"} Licensed
            </h4>
            <p className="text-[11px] text-white/45 leading-[1.4]">
              Pre-configured statutory disclosures, NPN tracking, and resident licensing.
            </p>
          </div>

          <div className="p-3.5 rounded-[14px] border border-white/[0.07] bg-white/[0.02] hover:bg-white/[0.04] hover:border-white/[0.12] transition-all space-y-2">
            <div className="w-7 h-7 rounded-lg bg-white/[0.04] border border-white/[0.07] flex items-center justify-center text-[#00c0eb]">
              <Certificate size={16} weight="duotone" />
            </div>
            <h4 className="text-xs font-semibold text-white tracking-tight">
              {regionCode === "US" ? "ACORD 25 Standards" : "Statutory COI"}
            </h4>
            <p className="text-[11px] text-white/45 leading-[1.4]">
              Native US Letter format, custom policy numbering, and print-ready certificates.
            </p>
          </div>

          <div className="p-3.5 rounded-[14px] border border-white/[0.07] bg-white/[0.02] hover:bg-white/[0.04] hover:border-white/[0.12] transition-all space-y-2">
            <div className="w-7 h-7 rounded-lg bg-white/[0.04] border border-white/[0.07] flex items-center justify-center text-[#00c0eb]">
              <Database size={16} weight="duotone" />
            </div>
            <h4 className="text-xs font-semibold text-white tracking-tight">
              Hardware SQLite Vault
            </h4>
            <p className="text-[11px] text-white/45 leading-[1.4]">
              100% offline database encrypted with AES-256-GCM and sealed to host CPU.
            </p>
          </div>
        </div>

        {/* Minimalist Apple-style Callout Guide To The TopBar Button */}
        <div className="p-3.5 rounded-[14px] border border-white/[0.08] bg-white/[0.025] flex flex-col sm:flex-row items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-3 text-left">
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-[9px] border border-[#00c0eb]/30 bg-[#00c0eb]/10 text-white font-medium text-xs shadow-xs shrink-0">
              <RocketLaunch size={14} className="text-[#00c0eb]" weight="duotone" />
              <span>{regionCode} Setup</span>
              <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-[#00c0eb]/20 text-[#00c0eb] border border-[#00c0eb]/30">
                {checklistData.completedCount}/{checklistData.totalCount}
              </span>
            </div>
            <div>
              <span className="text-xs font-medium text-white block">
                Pinned in your top navigation bar
              </span>
              <span className="text-[11px] text-white/45 block">
                Your 7-step launch checklist is ready whenever you want to complete setup.
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1 text-[11px] font-semibold text-[#00c0eb] shrink-0">
            <span>Top-Right</span>
            <ArrowUpRight size={13} weight="bold" />
          </div>
        </div>

        {/* Apple Pro Actions Group */}
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleStartTour}
              className="flex items-center justify-center gap-2 px-5 py-3 rounded-[12px] bg-[#00c0eb] hover:bg-[#00b0d8] text-[#08101a] text-xs font-semibold tracking-tight transition-all shadow-[0_4px_16px_rgba(0,192,235,0.25)] cursor-pointer"
            >
              <Compass size={16} weight="bold" />
              <span>Start Interactive Tour</span>
            </button>

            <button
              type="button"
              onClick={handleOpenChecklist}
              className="flex items-center justify-center gap-2 px-5 py-3 rounded-[12px] bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.10] text-white text-xs font-semibold tracking-tight transition-all cursor-pointer"
            >
              <RocketLaunch size={16} weight="duotone" className="text-[#00c0eb]" />
              <span>Open Setup Checklist</span>
            </button>
          </div>

          {/* Cyan Clickable Pill Button for Direct Exploration */}
          <div className="text-center pt-1">
            <button
              type="button"
              onClick={handleDismiss}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#00c0eb] hover:text-[#00c0eb]/90 cursor-pointer bg-[#00c0eb]/10 hover:bg-[#00c0eb]/20 border border-[#00c0eb]/30 hover:border-[#00c0eb]/50 py-2 px-5 rounded-full transition-all shadow-xs"
            >
              <span>I'm ready — let me explore on my own</span>
              <ArrowRight size={12} weight="bold" />
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
