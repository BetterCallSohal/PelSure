import React, { memo } from "react";
import InteractiveCyberGlobe from "../ui/InteractiveCyberGlobe";
import CyberEarthCrescent from "../ui/CyberEarthCrescent";
import PelSureLogo from "../ui/PelSureLogo";
import {
  ShieldCheck as PhShieldCheck,
  Sparkle as PhSparkle,
  FileText as PhFileText,
  Lightning as PhLightning,
  LockKey as PhLockKey,
  Key as PhKey,
} from "@phosphor-icons/react";
import {
  FolderCheck,
  Sparkles,
  FileCheck,
  ShieldCheck,
  CheckCircle2,
  Database,
  Zap,
  Lock,
  Key,
  ShieldAlert,
  FileText,
} from "lucide-react";

function LoginLeftPanel({ setupStep, selectedRegion, recoveryKey }) {
  return (
    <div className="w-full lg:w-1/2 h-full bg-background relative flex flex-col justify-center items-center overflow-hidden border-r border-border">
      {/* If on Region Selection Step: Show ONLY the full-view realistic 3D Globe with zero text */}
      {setupStep === 1 ? (
        <div className="w-full h-full flex items-center justify-center p-8 relative animate-in fade-in zoom-in-95 duration-500">
          <InteractiveCyberGlobe selectedRegion={selectedRegion} />
        </div>
      ) : setupStep === 2 ? (
        <>
          {/* Background Graphic: Cyber AI Scanner Graphic for AI Inbox */}
          <div className="absolute right-0 sm:right-2 lg:right-4 2xl:right-14 top-[24%] sm:top-[26%] 2xl:top-[30%] -translate-y-1/2 pointer-events-none z-0 scale-[0.68] sm:scale-[0.74] lg:scale-[0.80] 2xl:scale-100 origin-right transition-all">
            <div className="relative w-[280px] h-[280px] flex items-center justify-center">
              <div className="absolute w-[160px] h-[160px] bg-primary/20 rounded-full blur-[50px] pointer-events-none" />

              <svg width="280" height="280" viewBox="0 0 280 280" fill="none" xmlns="http://www.w3.org/2000/svg" className="absolute inset-0">
                {/* Outer clockwise orbital ring with orbiting neon satellite dots */}
                <g className="animate-orbit-cw" style={{ transformBox: "view-box", transformOrigin: "140px 140px" }}>
                  <animateTransform
                    attributeName="transform"
                    type="rotate"
                    from="0 140 140"
                    to="360 140 140"
                    dur="16s"
                    repeatCount="indefinite"
                  />
                  <circle cx="140" cy="140" r="115" stroke="currentColor" strokeWidth="1" className="text-primary/20" />
                  <circle cx="140" cy="25" r="3.5" className="fill-primary" style={{ filter: "drop-shadow(0 0 8px rgba(45, 215, 197, 1.0))" }} />
                  <circle cx="140" cy="255" r="2.5" className="fill-primary/60" style={{ filter: "drop-shadow(0 0 4px rgba(45, 215, 197, 0.7))" }} />
                </g>

                {/* Inner counter-clockwise dashed orbital ring with reverse orbiting satellite dots */}
                <g className="animate-orbit-ccw" style={{ transformBox: "view-box", transformOrigin: "140px 140px" }}>
                  <animateTransform
                    attributeName="transform"
                    type="rotate"
                    from="360 140 140"
                    to="0 140 140"
                    dur="22s"
                    repeatCount="indefinite"
                  />
                  <circle cx="140" cy="140" r="90" stroke="currentColor" strokeWidth="1" className="text-primary/30" strokeDasharray="4 6" />
                  <circle cx="230" cy="140" r="3.5" className="fill-primary" style={{ filter: "drop-shadow(0 0 8px rgba(45, 215, 197, 1.0))" }} />
                  <circle cx="50" cy="140" r="2" className="fill-primary/50" />
                </g>

                {/* Holographic AI Ingestion Document Box */}
                <g transform="translate(140, 140)">
                  {/* Document Outer Bezel */}
                  <rect
                    x="-42" y="-52" width="84" height="104" rx="12"
                    className="fill-primary/10 stroke-primary"
                    strokeWidth="2"
                    style={{ filter: "drop-shadow(0 0 14px rgba(45, 215, 197, 0.6))" }}
                  />

                  {/* Document Header Title Bar */}
                  <rect x="-30" y="-40" width="28" height="4" rx="2" fill="#2DD7C5" fillOpacity="0.8" />
                  <rect x="4" y="-40" width="14" height="4" rx="2" fill="#2DD7C5" fillOpacity="0.4" />
                  <line x1="-30" y1="-30" x2="30" y2="-30" stroke="rgba(45, 215, 197, 0.25)" strokeWidth="1" strokeLinecap="round" />

                  {/* Permanent Base Lines */}
                  <line x1="-30" y1="-20" x2="30" y2="-20" stroke="rgba(45, 215, 197, 0.2)" strokeWidth="2.5" strokeLinecap="round" />
                  <line x1="-30" y1="-9" x2="20" y2="-9" stroke="rgba(45, 215, 197, 0.2)" strokeWidth="2.5" strokeLinecap="round" />
                  <line x1="-30" y1="2" x2="28" y2="2" stroke="rgba(45, 215, 197, 0.2)" strokeWidth="2.5" strokeLinecap="round" />
                  <line x1="-30" y1="13" x2="16" y2="13" stroke="rgba(45, 215, 197, 0.2)" strokeWidth="2.5" strokeLinecap="round" />
                  <line x1="-30" y1="24" x2="26" y2="24" stroke="rgba(45, 215, 197, 0.2)" strokeWidth="2.5" strokeLinecap="round" />
                  <line x1="-30" y1="35" x2="10" y2="35" stroke="rgba(45, 215, 197, 0.2)" strokeWidth="2.5" strokeLinecap="round" />

                  {/* Active AI Typing / Streaming Highlights */}
                  <line x1="-30" y1="-20" x2="30" y2="-20" stroke="#2DD7C5" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="60" strokeDashoffset="60" style={{ filter: "drop-shadow(0 0 4px #2DD7C5)" }}>
                    <animate attributeName="strokeDashoffset" values="60;0;0;0;60" keyTimes="0;0.2;0.7;0.85;1" dur="3.6s" repeatCount="indefinite" />
                    <animate attributeName="strokeOpacity" values="0;1;0.9;0.4;0" keyTimes="0;0.2;0.7;0.85;1" dur="3.6s" repeatCount="indefinite" />
                  </line>

                  <line x1="-30" y1="-9" x2="20" y2="-9" stroke="#2DD7C5" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="50" strokeDashoffset="50" style={{ filter: "drop-shadow(0 0 4px #2DD7C5)" }}>
                    <animate attributeName="strokeDashoffset" values="50;50;0;0;0;50" keyTimes="0;0.12;0.32;0.7;0.85;1" dur="3.6s" repeatCount="indefinite" />
                    <animate attributeName="strokeOpacity" values="0;0;1;0.9;0.4;0" keyTimes="0;0.12;0.32;0.7;0.85;1" dur="3.6s" repeatCount="indefinite" />
                  </line>

                  <line x1="-30" y1="2" x2="28" y2="2" stroke="#2DD7C5" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="58" strokeDashoffset="58" style={{ filter: "drop-shadow(0 0 4px #2DD7C5)" }}>
                    <animate attributeName="strokeDashoffset" values="58;58;0;0;0;58" keyTimes="0;0.24;0.44;0.7;0.85;1" dur="3.6s" repeatCount="indefinite" />
                    <animate attributeName="strokeOpacity" values="0;0;1;0.9;0.4;0" keyTimes="0;0.24;0.44;0.7;0.85;1" dur="3.6s" repeatCount="indefinite" />
                  </line>

                  <line x1="-30" y1="13" x2="16" y2="13" stroke="#2DD7C5" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="46" strokeDashoffset="46" style={{ filter: "drop-shadow(0 0 4px #2DD7C5)" }}>
                    <animate attributeName="strokeDashoffset" values="46;46;0;0;0;46" keyTimes="0;0.36;0.56;0.7;0.85;1" dur="3.6s" repeatCount="indefinite" />
                    <animate attributeName="strokeOpacity" values="0;0;1;0.9;0.4;0" keyTimes="0;0.36;0.56;0.7;0.85;1" dur="3.6s" repeatCount="indefinite" />
                  </line>

                  <line x1="-30" y1="24" x2="26" y2="24" stroke="#2DD7C5" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="56" strokeDashoffset="56" style={{ filter: "drop-shadow(0 0 4px #2DD7C5)" }}>
                    <animate attributeName="strokeDashoffset" values="56;56;0;0;0;56" keyTimes="0;0.48;0.68;0.7;0.85;1" dur="3.6s" repeatCount="indefinite" />
                    <animate attributeName="strokeOpacity" values="0;0;1;0.9;0.4;0" keyTimes="0;0.48;0.68;0.7;0.85;1" dur="3.6s" repeatCount="indefinite" />
                  </line>

                  <line x1="-30" y1="35" x2="10" y2="35" stroke="#2DD7C5" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="40" strokeDashoffset="40" style={{ filter: "drop-shadow(0 0 4px #2DD7C5)" }}>
                    <animate attributeName="strokeDashoffset" values="40;40;0;0;0;40" keyTimes="0;0.6;0.8;0.85;0.92;1" dur="3.6s" repeatCount="indefinite" />
                    <animate attributeName="strokeOpacity" values="0;0;1;0.9;0.4;0" keyTimes="0;0.6;0.8;0.85;0.92;1" dur="3.6s" repeatCount="indefinite" />
                  </line>

                  {/* Smooth AI Laser Scanning Ray that sweeps over the document */}
                  <g className="animate-laser-scan">
                    <animateTransform
                      attributeName="transform"
                      type="translate"
                      values="0 -45; 0 42; 0 -45"
                      dur="2.8s"
                      repeatCount="indefinite"
                    />
                    <line x1="-38" y1="0" x2="38" y2="0" stroke="#2DD7C5" strokeWidth="2" strokeLinecap="round" style={{ filter: "drop-shadow(0 0 8px #2DD7C5)" }} />
                    <circle cx="36" cy="0" r="2.5" className="fill-white" style={{ filter: "drop-shadow(0 0 6px #2DD7C5)" }} />
                  </g>
                </g>
              </svg>
            </div>
          </div>

          <div className="w-[85%] max-w-[450px] xl:max-w-[500px] 2xl:max-w-[650px] relative z-10 flex flex-col pl-4">
            <div className="flex items-center gap-4 mb-6 2xl:mb-8">
              <PelSureLogo className="w-[160px] 2xl:w-[200px] h-auto" isDark={true} onScreen={true} />
            </div>

            <div className="space-y-3 2xl:space-y-4 animate-in fade-in duration-300">
              <h1 className="text-3xl xl:text-4xl 2xl:text-[3.2rem] font-bold text-foreground leading-[1.15] tracking-tight">
                Automated Local <br />
                <span className="text-primary">AI Document Inbox</span>
              </h1>
              <p className="text-muted-foreground text-xs xl:text-sm 2xl:text-[16px] leading-relaxed max-w-[380px] 2xl:max-w-[500px]">
                Drop client policy PDFs, renewal schedules, and claims directly into your local folder. PelSure automatically parses, structures, and files them into your database.
              </p>
            </div>

            <div className="mt-6 2xl:mt-8 max-w-[480px] 2xl:max-w-[520px] space-y-3 2xl:space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-400">
              <div className="flex items-start gap-4">
                <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0 mt-0.5">
                  <FolderCheck className="w-5 h-5" strokeWidth={1.75} />
                </div>
                <div>
                  <h4 className="text-foreground font-semibold text-[14px] leading-snug">Zero-Touch Folder Watcher</h4>
                  <p className="text-muted-foreground text-[13px] leading-relaxed mt-0.5">Watches your local PelSure Inbox folder in real time and automatically parses incoming files.</p>
                </div>
              </div>

              <div className="flex items-start gap-4">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-500 shrink-0 mt-0.5">
                  <Sparkles className="w-5 h-5" strokeWidth={1.75} />
                </div>
                <div>
                  <h4 className="text-foreground font-semibold text-[14px] leading-snug">Instant On-Device AI Extraction</h4>
                  <p className="text-muted-foreground text-[13px] leading-relaxed mt-0.5">Extracts insured parties, policy terms, premiums, and endorsements with high accuracy.</p>
                </div>
              </div>

              <div className="flex items-start gap-4">
                <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400 shrink-0 mt-0.5">
                  <FileCheck className="w-5 h-5" strokeWidth={1.75} />
                </div>
                <div>
                  <h4 className="text-foreground font-semibold text-[14px] leading-snug">Automatic Client & Policy Filing</h4>
                  <p className="text-muted-foreground text-[13px] leading-relaxed mt-0.5">Intelligently matches existing client profiles or generates new policy and client records automatically.</p>
                </div>
              </div>

              <div className="flex items-start gap-4">
                <div className="w-10 h-10 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400 shrink-0 mt-0.5">
                  <ShieldCheck className="w-5 h-5" strokeWidth={1.75} />
                </div>
                <div>
                  <h4 className="text-foreground font-semibold text-[14px] leading-snug">100% On-Device Privacy & Security</h4>
                  <p className="text-muted-foreground text-[13px] leading-relaxed mt-0.5">Zero cloud uploads. All OCR and document intelligence runs strictly on your machine.</p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3.5 2xl:gap-5 mt-10 pt-6 border-t border-border/70 text-[12px] 2xl:text-[13px] text-muted-foreground font-medium">
              <div className="flex items-center gap-2 text-foreground/90">
                <PhShieldCheck size={16} weight="duotone" className="text-emerald-400" />
                <span className="whitespace-nowrap">100% Local OCR</span>
              </div>
              <span className="text-muted-foreground/30">•</span>
              <div className="flex items-center gap-2">
                <PhLightning size={16} weight="duotone" className="text-primary" />
                <span className="whitespace-nowrap">Instant Ingestion</span>
              </div>
              <span className="text-muted-foreground/30">•</span>
              <div className="flex items-center gap-2">
                <PhLockKey size={16} weight="duotone" className="text-primary" />
                <span className="whitespace-nowrap">Zero Cloud Uploads</span>
              </div>
            </div>
          </div>
        </>
      ) : setupStep === 3 ? (
        <>
          {/* Background Graphic: Cyber Launch Ready Hologram */}
          <div className="absolute right-0 sm:right-2 lg:right-4 2xl:right-14 top-[24%] sm:top-[26%] 2xl:top-[30%] -translate-y-1/2 pointer-events-none z-0 scale-[0.68] sm:scale-[0.74] lg:scale-[0.80] 2xl:scale-100 origin-right transition-all">
            <div className="relative w-[280px] h-[280px] flex items-center justify-center">
              <div className="absolute w-[160px] h-[160px] bg-primary/20 rounded-full blur-[50px] pointer-events-none" />

              <svg width="280" height="280" viewBox="0 0 280 280" fill="none" xmlns="http://www.w3.org/2000/svg" className="absolute inset-0">
                <g className="animate-orbit-cw" style={{ transformBox: "view-box", transformOrigin: "140px 140px" }}>
                  <animateTransform
                    attributeName="transform"
                    type="rotate"
                    from="0 140 140"
                    to="360 140 140"
                    dur="16s"
                    repeatCount="indefinite"
                  />
                  <circle cx="140" cy="140" r="115" stroke="currentColor" strokeWidth="1" className="text-primary/20" />
                  <circle cx="140" cy="25" r="3.5" className="fill-emerald-400" style={{ filter: "drop-shadow(0 0 8px rgba(52, 211, 153, 1.0))" }} />
                  <circle cx="140" cy="255" r="2.5" className="fill-primary/60" style={{ filter: "drop-shadow(0 0 4px rgba(45, 215, 197, 0.7))" }} />
                </g>

                <g className="animate-orbit-ccw" style={{ transformBox: "view-box", transformOrigin: "140px 140px" }}>
                  <animateTransform
                    attributeName="transform"
                    type="rotate"
                    from="360 140 140"
                    to="0 140 140"
                    dur="22s"
                    repeatCount="indefinite"
                  />
                  <circle cx="140" cy="140" r="90" stroke="currentColor" strokeWidth="1" className="text-primary/30" strokeDasharray="4 6" />
                  <circle cx="230" cy="140" r="3.5" className="fill-emerald-400" style={{ filter: "drop-shadow(0 0 8px rgba(52, 211, 153, 1.0))" }} />
                  <circle cx="50" cy="140" r="2" className="fill-primary/50" />
                </g>

                <g transform="translate(140, 140)">
                  <path
                    d="M 0 -52 L 40 -35 C 40 20 18 52 0 65 C -18 52 -40 20 -40 -35 Z"
                    className="fill-primary/10 stroke-primary"
                    strokeWidth="2"
                    style={{ filter: "drop-shadow(0 0 14px rgba(45, 215, 197, 0.6))" }}
                  />
                  <path
                    d="M 0 -42 L 30 -29 C 30 14 14 38 0 49 C -14 38 -30 14 -30 -29 Z"
                    className="fill-transparent stroke-emerald-400/40"
                    strokeWidth="1"
                  />
                </g>
              </svg>

              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <CheckCircle2 className="w-9 h-9 text-emerald-400 relative z-10" strokeWidth={2} style={{ filter: "drop-shadow(0 0 10px rgba(52, 211, 153, 0.8))" }} />
              </div>
            </div>
          </div>

          <div className="w-[85%] max-w-[450px] xl:max-w-[500px] 2xl:max-w-[650px] relative z-10 flex flex-col pl-4">
            <div className="flex items-center gap-4 mb-6 2xl:mb-8">
              <PelSureLogo className="w-[160px] 2xl:w-[200px] h-auto" isDark={true} onScreen={true} />
            </div>

            <div className="space-y-3 2xl:space-y-4 animate-in fade-in duration-300">
              <h1 className="text-3xl xl:text-4xl 2xl:text-[3.2rem] font-bold text-foreground leading-[1.15] tracking-tight">
                System Initialized. <br />
                <span className="text-primary">Workspace Ready.</span>
              </h1>
              <p className="text-muted-foreground text-xs xl:text-sm 2xl:text-[16px] leading-relaxed max-w-[380px] 2xl:max-w-[500px]">
                Your encrypted local vault is active, regional compliance presets are applied, and local AI engines are standing by to process your documents.
              </p>
            </div>

            <div className="mt-6 2xl:mt-8 max-w-[480px] 2xl:max-w-[520px] space-y-3 2xl:space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-400">
              <div className="flex items-start gap-4">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-500 shrink-0 mt-0.5">
                  <ShieldCheck className="w-5 h-5" strokeWidth={1.75} />
                </div>
                <div>
                  <h4 className="text-foreground font-semibold text-[14px] leading-snug">Zero-Cloud Security</h4>
                  <p className="text-muted-foreground text-[13px] leading-relaxed mt-0.5">Your policies, clients, and data never leave this device.</p>
                </div>
              </div>

              <div className="flex items-start gap-4">
                <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0 mt-0.5">
                  <Database className="w-5 h-5" strokeWidth={1.75} />
                </div>
                <div>
                  <h4 className="text-foreground font-semibold text-[14px] leading-snug">Local Storage & Auto-Backups</h4>
                  <p className="text-muted-foreground text-[13px] leading-relaxed mt-0.5">Local database vault with automatic snapshot backups.</p>
                </div>
              </div>

              <div className="flex items-start gap-4">
                <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400 shrink-0 mt-0.5">
                  <Sparkles className="w-5 h-5" strokeWidth={1.75} />
                </div>
                <div>
                  <h4 className="text-foreground font-semibold text-[14px] leading-snug">On-Device AI Document Intelligence</h4>
                  <p className="text-muted-foreground text-[13px] leading-relaxed mt-0.5">Fast neural OCR and policy document extraction.</p>
                </div>
              </div>

              <div className="flex items-start gap-4">
                <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-500 shrink-0 mt-0.5">
                  <Zap className="w-5 h-5" strokeWidth={1.75} />
                </div>
                <div>
                  <h4 className="text-foreground font-semibold text-[14px] leading-snug">Instant Search & Performance</h4>
                  <p className="text-muted-foreground text-[13px] leading-relaxed mt-0.5">Sub-millisecond instant search across all records.</p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3.5 2xl:gap-5 mt-10 pt-6 border-t border-border/70 text-[12px] 2xl:text-[13px] text-muted-foreground font-medium">
              <div className="flex items-center gap-2 text-foreground/90">
                <PhShieldCheck size={16} weight="duotone" className="text-emerald-400" />
                <span className="whitespace-nowrap">100% Local Vault</span>
              </div>
              <span className="text-muted-foreground/30">•</span>
              <div className="flex items-center gap-2">
                <PhLightning size={16} weight="duotone" className="text-primary" />
                <span className="whitespace-nowrap">Instant Local Speed</span>
              </div>
              <span className="text-muted-foreground/30">•</span>
              <div className="flex items-center gap-2">
                <PhLockKey size={16} weight="duotone" className="text-primary" />
                <span className="whitespace-nowrap">100% Private & Offline</span>
              </div>
            </div>
          </div>
        </>
      ) : (
        <>
          {/* Background Graphic: Cyber Vault on Recovery Key, Tapered Arc on Login */}
          {recoveryKey ? (
            <div className="absolute right-0 sm:right-2 lg:right-4 2xl:right-14 top-[24%] sm:top-[26%] 2xl:top-[30%] -translate-y-1/2 pointer-events-none z-0 scale-[0.68] sm:scale-[0.74] lg:scale-[0.80] 2xl:scale-100 origin-right transition-all">
              <div className="relative w-[280px] h-[280px] flex items-center justify-center">
                <div className="absolute w-[160px] h-[160px] bg-primary/20 rounded-full blur-[50px] pointer-events-none" />

                <svg width="280" height="280" viewBox="0 0 280 280" fill="none" xmlns="http://www.w3.org/2000/svg" className="absolute inset-0">
                  <g className="animate-orbit-cw" style={{ transformBox: "view-box", transformOrigin: "140px 140px" }}>
                    <animateTransform
                      attributeName="transform"
                      type="rotate"
                      from="0 140 140"
                      to="360 140 140"
                      dur="16s"
                      repeatCount="indefinite"
                    />
                    <circle cx="140" cy="140" r="115" stroke="currentColor" strokeWidth="1" className="text-primary/20" />
                    <circle cx="140" cy="25" r="3.5" className="fill-primary" style={{ filter: "drop-shadow(0 0 8px rgba(45, 215, 197, 1.0))" }} />
                    <circle cx="140" cy="255" r="2.5" className="fill-primary/60" style={{ filter: "drop-shadow(0 0 4px rgba(45, 215, 197, 0.7))" }} />
                  </g>

                  <g className="animate-orbit-ccw" style={{ transformBox: "view-box", transformOrigin: "140px 140px" }}>
                    <animateTransform
                      attributeName="transform"
                      type="rotate"
                      from="360 140 140"
                      to="0 140 140"
                      dur="22s"
                      repeatCount="indefinite"
                    />
                    <circle cx="140" cy="140" r="90" stroke="currentColor" strokeWidth="1" className="text-primary/30" strokeDasharray="4 6" />
                    <circle cx="230" cy="140" r="3.5" className="fill-primary" style={{ filter: "drop-shadow(0 0 8px rgba(45, 215, 197, 1.0))" }} />
                    <circle cx="50" cy="140" r="2" className="fill-primary/50" />
                  </g>

                  <g transform="translate(140, 140)">
                    <path
                      d="M 0 -52 L 40 -35 C 40 20 18 52 0 65 C -18 52 -40 20 -40 -35 Z"
                      className="fill-primary/10 stroke-primary"
                      strokeWidth="2"
                      style={{ filter: "drop-shadow(0 0 14px rgba(45, 215, 197, 0.6))" }}
                    />
                    <path
                      d="M 0 -42 L 30 -29 C 30 14 14 38 0 49 C -14 38 -30 14 -30 -29 Z"
                      className="fill-transparent stroke-primary/30"
                      strokeWidth="1"
                    />
                  </g>
                </svg>

                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <Lock className="w-8 h-8 text-primary relative z-10" strokeWidth={2} style={{ filter: "drop-shadow(0 0 8px rgba(45, 215, 197, 0.8))" }} />
                </div>
              </div>
            </div>
          ) : (
            <div className="absolute right-[20px] 2xl:right-[50px] top-[55%] -translate-y-1/2 mt-[-85px] 2xl:mt-[-125px] pointer-events-none z-0 scale-75 2xl:scale-100 origin-right transition-transform login-globe-reveal">
              <CyberEarthCrescent />
            </div>
          )}

          <div className="w-[90%] max-w-[500px] xl:max-w-[580px] 2xl:max-w-[740px] relative z-10 flex flex-col pl-4 login-hero-reveal">
            <div className="flex items-center gap-4 mb-6 2xl:mb-8">
              <PelSureLogo className="w-[160px] 2xl:w-[200px] h-auto" isDark={true} onScreen={true} />
            </div>

            {recoveryKey ? (
              <div className="space-y-3 2xl:space-y-4 animate-in fade-in duration-300">
                <h1 className="text-2xl sm:text-3xl xl:text-4xl 2xl:text-[3.2rem] font-bold text-foreground leading-[1.15] tracking-tight">
                  Your Master <span className="text-primary">Vault</span> <br /> is now protected.
                </h1>
                <p className="text-muted-foreground text-xs xl:text-sm 2xl:text-[16px] leading-relaxed max-w-[380px] 2xl:max-w-[500px]">
                  The recovery key shown on the right is the only way to restore your Master Password if you ever forget it. Store it safely. PelSure cannot reset it for you.
                </p>
              </div>
            ) : (
              <div className="space-y-4 2xl:space-y-6">
                <h1 className="text-4xl 2xl:text-[56px] font-bold text-foreground leading-[1.15] 2xl:leading-[64px] tracking-tight">
                  The modern operating <br /> system for <span className="text-primary">insurance</span>
                </h1>
                <p className="text-muted-foreground text-sm 2xl:text-[17px] leading-relaxed max-w-[360px] 2xl:max-w-[480px]">
                  PelSure helps modern brokers manage policies,<br className="2xl:hidden" /> quotes, and<br className="hidden 2xl:inline" /> clients — 100% private and offline.
                </p>
              </div>
            )}

            {recoveryKey ? (
              <div className="mt-6 2xl:mt-8 max-w-[520px] space-y-3 2xl:space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-400">
                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0 mt-0.5">
                    <Key className="w-5 h-5" strokeWidth={1.75} />
                  </div>
                  <div>
                    <h4 className="text-foreground font-semibold text-[14px] leading-snug">This is your Master Vault</h4>
                    <p className="text-muted-foreground text-[13px] leading-relaxed mt-0.5">All your data is encrypted and protected by your master password.</p>
                  </div>
                </div>

                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-500 shrink-0 mt-0.5">
                    <Lock className="w-5 h-5" strokeWidth={1.75} />
                  </div>
                  <div>
                    <h4 className="text-foreground font-semibold text-[14px] leading-snug">You are in full control</h4>
                    <p className="text-muted-foreground text-[13px] leading-relaxed mt-0.5">PelSure stores everything locally on your device. No cloud. No access.</p>
                  </div>
                </div>

                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-500 shrink-0 mt-0.5">
                    <ShieldAlert className="w-5 h-5" strokeWidth={1.75} />
                  </div>
                  <div>
                    <h4 className="text-foreground font-semibold text-[14px] leading-snug">Losing this key means losing access</h4>
                    <p className="text-muted-foreground text-[13px] leading-relaxed mt-0.5">Without this key, your data cannot be recovered.</p>
                  </div>
                </div>

                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400 shrink-0 mt-0.5">
                    <FileText className="w-5 h-5" strokeWidth={1.75} />
                  </div>
                  <div>
                    <h4 className="text-foreground font-semibold text-[14px] leading-snug">Keep it private. Keep it safe.</h4>
                    <p className="text-muted-foreground text-[13px] leading-relaxed mt-0.5">Store your recovery key offline in a secure place you trust.</p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-4 gap-x-3.5 2xl:gap-x-6 gap-y-6 2xl:gap-y-10 mt-8 2xl:mt-10 max-w-[600px]">
                <div className="group flex flex-col gap-3.5">
                  <div className="w-10 h-10 border border-primary/25 rounded-xl flex items-center justify-center bg-primary/10 text-primary shadow-sm shadow-primary/5 transition-all duration-200 group-hover:scale-105 group-hover:border-primary/40 group-hover:bg-primary/15">
                    <PhShieldCheck size={20} weight="duotone" className="text-primary" />
                  </div>
                  <div>
                    <h4 className="text-foreground font-semibold text-[13px] 2xl:text-[14px] tracking-tight mb-1 whitespace-nowrap">Local Vault</h4>
                    <p className="text-muted-foreground text-[12px] 2xl:text-[13px] leading-relaxed">Client data stays<br />100% on device</p>
                  </div>
                </div>

                <div className="group flex flex-col gap-3.5">
                  <div className="w-10 h-10 border border-primary/25 rounded-xl flex items-center justify-center bg-primary/10 text-primary shadow-sm shadow-primary/5 transition-all duration-200 group-hover:scale-105 group-hover:border-primary/40 group-hover:bg-primary/15">
                    <PhSparkle size={20} weight="duotone" className="text-primary" />
                  </div>
                  <div>
                    <h4 className="text-foreground font-semibold text-[13px] 2xl:text-[14px] tracking-tight mb-1 whitespace-nowrap">Document AI</h4>
                    <p className="text-muted-foreground text-[12px] 2xl:text-[13px] leading-relaxed">Auto-parses policy<br />PDFs & schedules</p>
                  </div>
                </div>

                <div className="group flex flex-col gap-3.5">
                  <div className="w-10 h-10 border border-primary/25 rounded-xl flex items-center justify-center bg-primary/10 text-primary shadow-sm shadow-primary/5 transition-all duration-200 group-hover:scale-105 group-hover:border-primary/40 group-hover:bg-primary/15">
                    <PhFileText size={20} weight="duotone" className="text-primary" />
                  </div>
                  <div>
                    <h4 className="text-foreground font-semibold text-[13px] 2xl:text-[14px] tracking-tight mb-1 whitespace-nowrap">Quote Engine</h4>
                    <p className="text-muted-foreground text-[12px] 2xl:text-[13px] leading-relaxed">Instant quotes &<br />renewal tracking</p>
                  </div>
                </div>

                <div className="group flex flex-col gap-3.5">
                  <div className="w-10 h-10 border border-primary/25 rounded-xl flex items-center justify-center bg-primary/10 text-primary shadow-sm shadow-primary/5 transition-all duration-200 group-hover:scale-105 group-hover:border-primary/40 group-hover:bg-primary/15">
                    <PhLightning size={20} weight="duotone" className="text-primary" />
                  </div>
                  <div>
                    <h4 className="text-foreground font-semibold text-[13px] 2xl:text-[14px] tracking-tight mb-1 whitespace-nowrap">Instant Speed</h4>
                    <p className="text-muted-foreground text-[12px] 2xl:text-[13px] leading-relaxed">Lightning search<br />across all records</p>
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-nowrap items-center gap-2.5 xl:gap-3.5 2xl:gap-5 mt-7 2xl:mt-12 pt-4 2xl:pt-6 border-t border-border/70 text-[11px] xl:text-[12px] 2xl:text-[13px] text-muted-foreground font-medium whitespace-nowrap overflow-x-auto no-scrollbar">
              {recoveryKey ? (
                <>
                  <div className="flex items-center gap-1.5 xl:gap-2 text-foreground/90 shrink-0">
                    <PhShieldCheck size={16} weight="duotone" className="text-emerald-400 shrink-0" />
                    <span className="whitespace-nowrap">Master Vault Protected</span>
                  </div>
                  <span className="text-muted-foreground/30 shrink-0 select-none">•</span>
                  <div className="flex items-center gap-1.5 xl:gap-2 shrink-0">
                    <PhLockKey size={16} weight="duotone" className="text-primary shrink-0" />
                    <span className="whitespace-nowrap">100% Private & Offline</span>
                  </div>
                  <span className="text-muted-foreground/30 shrink-0 select-none">•</span>
                  <div className="flex items-center gap-1.5 xl:gap-2 shrink-0">
                    <PhKey size={16} weight="duotone" className="text-primary shrink-0" />
                    <span className="whitespace-nowrap">Fully Encrypted</span>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-1.5 xl:gap-2 text-foreground/90 shrink-0">
                    <PhShieldCheck size={16} weight="duotone" className="text-emerald-400 shrink-0" />
                    <span className="whitespace-nowrap">Built for Independent Brokers</span>
                  </div>
                  <span className="text-muted-foreground/30 shrink-0 select-none">•</span>
                  <div className="flex items-center gap-1.5 xl:gap-2 shrink-0">
                    <PhLockKey size={16} weight="duotone" className="text-primary shrink-0" />
                    <span className="whitespace-nowrap">100% Private & Offline</span>
                  </div>
                  <span className="text-muted-foreground/30 shrink-0 select-none">•</span>
                  <div className="flex items-center gap-1.5 xl:gap-2 shrink-0">
                    <PhKey size={16} weight="duotone" className="text-primary shrink-0" />
                    <span className="whitespace-nowrap">Fully Encrypted</span>
                  </div>
                </>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default memo(LoginLeftPanel);
