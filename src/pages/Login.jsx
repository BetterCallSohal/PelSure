import { useState, useEffect, memo } from "react";
import useAuthStore from "../store/useAuthStore";
import useAppStore from "../store/useAppStore";
import { useSettings } from "../SettingsContext";
import { Lock, Shield, Zap, Database, WifiOff, Eye, EyeOff, CheckCircle2, Circle, Key, Copy, AlertTriangle, Globe, Folder, Cpu, ArrowRight, ChevronRight, FileText, ShieldAlert, Sparkles, FolderCheck, ShieldCheck, FileCheck } from "lucide-react";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { ensureInboxFolder } from "../lib/inboxWatcher";
import { resetWelcomeModalSeen, setWelcomeModalSeen } from "../components/onboarding/WelcomeSetupModal";
import { setVaultPromptDismissed } from "../components/onboarding/VaultRestorePromptModal";
import LoginLeftPanel from "../components/auth/LoginLeftPanel";

function formatRecoveryKeyChunks(key) {
  if (!key) return "";
  const cleaned = key.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  return cleaned.match(/.{1,4}/g)?.join("  ") || key;
}

const loginAnimationStyles = `
@keyframes login-screen-fade {
  0% {
    opacity: 0;
  }
  100% {
    opacity: 1;
  }
}

@keyframes login-hero-slide {
  0% {
    opacity: 0;
    transform: translateY(18px);
  }
  100% {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes login-card-slide {
  0% {
    opacity: 0;
    transform: translateY(24px) scale(0.985);
  }
  100% {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

@keyframes login-fade-only {
  0% {
    opacity: 0;
  }
  100% {
    opacity: 1;
  }
}

.login-screen-reveal {
  animation: login-screen-fade 1400ms cubic-bezier(0.16, 1, 0.3, 1) both;
}

.login-hero-reveal {
  animation: login-hero-slide 1200ms cubic-bezier(0.16, 1, 0.3, 1) 80ms both;
  will-change: opacity, transform;
}

.login-card-reveal {
  animation: login-card-slide 1300ms cubic-bezier(0.16, 1, 0.3, 1) 160ms both;
  will-change: opacity, transform;
}

.login-globe-reveal {
  animation: login-fade-only 1600ms cubic-bezier(0.16, 1, 0.3, 1) 100ms both;
  will-change: opacity;
}

@media (prefers-reduced-motion: reduce) {
  .login-screen-reveal,
  .login-hero-reveal,
  .login-card-reveal,
  .login-globe-reveal {
    animation: none !important;
    opacity: 1 !important;
    transform: none !important;
  }
}
`;

export default function Login() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [recoveryKey, setRecoveryKey] = useState("");
  const [isForgotMode, setIsForgotMode] = useState(false);
  const [recoveryInput, setRecoveryInput] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [sessionData, setSessionData] = useState(null);
  const [showPassword, setShowPassword] = useState(false);
  const [hasSavedKey, setHasSavedKey] = useState(false);
  const [copied, setCopied] = useState(false);
  const [setupStep, setSetupStep] = useState(0); // 0 = Auth, 1 = Region, 2 = AI Inbox
  const [selectedRegion, setSelectedRegion] = useState("");
  const [isCapsLockOn, setIsCapsLockOn] = useState(false);

  const { login, unlockSession, createOwner, loginGuest, forgotPassword, isOwnerSetup, acknowledgeRecoveryKey, isLocked } = useAuthStore();
  const completeOnboarding = useAppStore(s => s.completeOnboarding);
  const setActivePage = useAppStore(s => s.setActivePage);
  const { settings, setSettings } = useSettings();

  // Auto pre-select region from preserved settings/vault if available
  useEffect(() => {
    if (settings?.regionCode && !selectedRegion) {
      setSelectedRegion(settings.regionCode);
    } else if (!selectedRegion) {
      setSelectedRegion("MY");
    }
  }, [settings?.regionCode]);

  // Password strength checks
  const isLengthValid = (isForgotMode ? newPassword : password).length >= 4;
  const hasMixedCase = /[a-z]/.test(isForgotMode ? newPassword : password) && /[A-Z]/.test(isForgotMode ? newPassword : password);
  const hasNumbers = /\d/.test(isForgotMode ? newPassword : password);
  const hasSpecial = /[!@#$%^&*(),.?":{}|<>]/.test(isForgotMode ? newPassword : password);
  
  const isNotRecoveryKey = !isForgotMode || !recoveryInput || !newPassword || (
    newPassword.trim().toLowerCase().replace(/[- :]/g, "") !== recoveryInput.trim().toLowerCase().replace(/[- :]/g, "")
  );

  const strengthScore = [isLengthValid, hasMixedCase, hasNumbers, hasSpecial].filter(Boolean).length;
  const isFormValid = strengthScore === 4 && isNotRecoveryKey;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccessMsg("");
    setLoading(true);
    
    if (isForgotMode) {
      if (!recoveryInput || !newPassword) {
        setError("Both fields are required");
        setLoading(false);
        return;
      }
      if (newPassword.length < 4) {
        setError("New master password must be at least 4 characters long.");
        setLoading(false);
        return;
      }
      const cleanRecovery = recoveryInput.trim().toLowerCase().replace(/[- :]/g, "");
      const cleanNewPwd = newPassword.trim().toLowerCase().replace(/[- :]/g, "");
      if (cleanRecovery === cleanNewPwd || recoveryInput.trim() === newPassword.trim()) {
        setError("New master password cannot be your recovery key. Please choose a different, secure password.");
        setLoading(false);
        return;
      }
      const res = await forgotPassword(recoveryInput.trim(), newPassword);
      if (res.success) {
        setSuccessMsg("Password reset successfully. Please save your NEW recovery key!");
        setRecoveryKey(res.newRecoveryKey);
        setIsForgotMode(false);
        setRecoveryInput("");
        setNewPassword("");
        setPassword("");
      } else {
        setError(res.error || "Failed to reset password. Check your recovery key.");
      }
      setLoading(false);
      return;
    }

    if (!password) {
      setLoading(false);
      return;
    }
    
    let res;
    if (isOwnerSetup && isLocked) {
      res = await (unlockSession ? unlockSession(password) : login(password));
      if (res.success) {
        setWelcomeModalSeen(true);
      }
    } else if (isOwnerSetup) {
      res = await login(password);
      if (res.success) {
        setWelcomeModalSeen(true);
      }
    } else {
      res = await createOwner(password);
      if (res.success && res.recoveryKey) {
        setRecoveryKey(res.recoveryKey);
        setSessionData(res.session);
      }
    }
    
    if (!res.success) {
      let err = res.error || "Authentication failed";
      if (err.toLowerCase().includes("incorrect email") || err.toLowerCase().includes("incorrect master password")) {
        err = "Incorrect Master Password. Please check Caps Lock and try again.";
      }
      setError(err);
    }
    setLoading(false);
  };

  const handleAcknowledge = () => {
    if (sessionData && !isOwnerSetup) {
      // First run: go to Region selection
      setSetupStep(1);
    } else if (sessionData) {
      // Existing user resetting password
      acknowledgeRecoveryKey(sessionData);
    } else {
      setRecoveryKey("");
    }
  };

  const handleFinishSetup = () => {
    setActivePage("Dashboard");
    completeOnboarding();
    setVaultPromptDismissed(true);
    resetWelcomeModalSeen();
    useAppStore.getState().setShowWelcomeModal?.(true);
    if (sessionData) {
      acknowledgeRecoveryKey(sessionData);
    }
  };

  return (
    <div className="flex h-screen w-full font-sans text-white overflow-hidden login-screen-reveal">
      <style>{loginAnimationStyles}</style>
      
      {/* LEFT HALF (Memoized for zero re-render overhead while typing) */}
      <LoginLeftPanel
        setupStep={setupStep}
        selectedRegion={selectedRegion}
        recoveryKey={recoveryKey}
      />

      {/* RIGHT HALF */}
      <div className="w-full lg:w-1/2 h-full bg-card/20 flex items-center justify-center relative overflow-y-auto no-scrollbar py-6 2xl:py-0">
        
        {/* Soft center glow behind card */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-primary/5 rounded-full blur-[120px] pointer-events-none login-globe-reveal" />
        
        {/* BIGGER FORM CARD */}
        <div className="w-full max-w-[500px] 2xl:max-w-[580px] bg-card border border-border shadow-2xl rounded-[24px] p-7 sm:p-9 2xl:p-12 2xl:lg:p-14 relative z-10 my-auto login-card-reveal">
          
          <div className="flex flex-col items-center">
            {!recoveryKey && setupStep === 0 && (
              <>
                {/* Lock Icon Box */}
                <div className="w-14 h-14 2xl:w-16 2xl:h-16 bg-background rounded-[18px] flex items-center justify-center mb-4 2xl:mb-6 shadow-sm border border-border">
                  <Lock className="w-6 h-6 2xl:w-7 2xl:h-7 text-primary" strokeWidth={1.75} />
                </div>
                
                <h2 className="text-xl 2xl:text-2xl font-semibold text-foreground mb-2 text-center tracking-tight">
                  {isForgotMode 
                    ? "Reset Master Password" 
                    : (isOwnerSetup && isLocked) 
                      ? "Workstation Locked" 
                      : isOwnerSetup 
                        ? (settings?.agencyName?.trim() || "Sign In")
                        : "Create Master Password"}
                </h2>
                <p className="text-muted-foreground text-xs 2xl:text-[14px] text-center mb-6 2xl:mb-10 max-w-[340px] leading-relaxed">
                  {isForgotMode 
                    ? "Enter your recovery key and choose a new master password."
                    : (isOwnerSetup && isLocked)
                      ? "Enter your master password to unlock your active workspace."
                      : isOwnerSetup 
                        ? "Enter your master password to decrypt your workspace." 
                        : "Set a strong master password to secure your PelSure data. You'll use this to unlock your workspace."}
                </p>
              </>
            )}

            {error && setupStep === 0 && (
              <div className="w-full p-3 mb-6 text-[13px] text-destructive bg-destructive/10 rounded-lg border border-destructive/20 text-center">
                {error}
              </div>
            )}
            
            {successMsg && setupStep === 0 && (
              <div className="w-full p-3 mb-6 text-[13px] text-green-500 bg-green-500/10 rounded-lg border border-green-500/20 text-center">
                {successMsg}
              </div>
            )}            {setupStep === 1 && (
              <div className="w-full animate-in fade-in zoom-in-95 duration-500 flex flex-col items-center">
                <div className="w-12 h-12 2xl:w-14 2xl:h-14 bg-primary/10 rounded-full flex items-center justify-center mb-3 2xl:mb-4 ring-4 ring-primary/5">
                  <Globe className="w-6 h-6 2xl:w-7 2xl:h-7 text-primary" strokeWidth={1.75} />
                </div>
                <h3 className="text-xl 2xl:text-2xl font-semibold text-foreground tracking-tight mb-1.5 2xl:mb-2">Select Your Region</h3>
                <p className="text-xs 2xl:text-[14px] text-muted-foreground text-center mb-4 2xl:mb-6 leading-relaxed max-w-[360px]">
                  Choose your primary region. This configures defaults for currency, tax, phone code, and registry IDs.
                </p>
                <div className="grid grid-cols-2 gap-2 2xl:gap-2.5 w-full mb-5 2xl:mb-8 p-1">
                  {[
                    { code: 'IN', name: 'India', flag: '🇮🇳', currency: '₹ (INR)' },
                    { code: 'MY', name: 'Malaysia', flag: '🇲🇾', currency: 'RM (MYR)' },
                    { code: 'SG', name: 'Singapore', flag: '🇸🇬', currency: 'S$ (SGD)' },
                    { code: 'UAE', name: 'United Arab Emirates', flag: '🇦🇪', currency: 'AED' },
                    { code: 'US', name: 'United States', flag: '🇺🇸', currency: '$ (USD)' },
                    { code: 'UK', name: 'United Kingdom', flag: '🇬🇧', currency: '£ (GBP)' },
                    { code: 'PH', name: 'Philippines', flag: '🇵🇭', currency: '₱ (PHP)' },
                    { code: 'GLOBAL', name: 'Global / Custom', flag: '🌐', currency: 'Custom' },
                  ].map(region => {
                    const isSelected = selectedRegion === region.code;
                    return (
                      <button
                        key={region.code}
                        type="button"
                        onClick={() => {
                          setSelectedRegion(region.code);
                          setSettings(s => ({ ...s, regionCode: region.code }));
                        }}
                        className={`p-2.5 2xl:p-3 rounded-xl border text-left flex items-center justify-between transition-all cursor-pointer ${
                          isSelected
                            ? 'border-primary bg-primary/15 ring-2 ring-primary/80 shadow-[0_0_16px_rgba(45, 215, 197,0.3)]' 
                            : 'border-border bg-background hover:border-primary/40 hover:bg-card/50'
                        }`}
                      >
                        <div className="flex items-center gap-2 2xl:gap-2.5">
                          <span className="text-base 2xl:text-lg">{region.flag}</span>
                          <div>
                            <div className="font-semibold text-xs 2xl:text-[13px] text-foreground leading-snug">{region.name}</div>
                            <div className="text-[10px] 2xl:text-[11px] text-muted-foreground">{region.currency}</div>
                          </div>
                        </div>
                        {isSelected && <CheckCircle2 className="w-4 h-4 text-primary shrink-0 ml-1" />}
                      </button>
                    );
                  })}
                </div>
                <Button 
                  disabled={!selectedRegion}
                  className="w-full h-11 2xl:h-14 text-sm 2xl:text-[15px] font-medium shadow-lg shadow-primary/20 transition-all hover:scale-[1.02] bg-primary text-primary-foreground border-0 rounded-xl disabled:opacity-40 disabled:pointer-events-none disabled:hover:scale-100 cursor-pointer" 
                  onClick={() => setSetupStep(2)}
                >
                  Next Step <ArrowRight className="w-4 h-4 ml-2" />
                </Button>
              </div>
            )}

            {setupStep === 2 && (
              <div className="w-full animate-in fade-in zoom-in-95 duration-500 flex flex-col items-center">
                <div className="w-12 h-12 2xl:w-14 2xl:h-14 bg-primary/10 rounded-full flex items-center justify-center mb-3 2xl:mb-4 ring-4 ring-primary/5">
                  <Folder className="w-6 h-6 2xl:w-7 2xl:h-7 text-primary" strokeWidth={1.75} />
                </div>
                <h3 className="text-xl 2xl:text-2xl font-semibold text-foreground tracking-tight mb-1.5 2xl:mb-2">Automated AI Inbox</h3>
                <p className="text-xs 2xl:text-[14px] text-muted-foreground text-center mb-5 2xl:mb-8 leading-relaxed max-w-[360px]">
                  PelSure automatically watches a folder on your computer. Drop any client PDF or image to extract and file policies instantly.
                </p>
                <div className="w-full p-3.5 2xl:p-4 bg-background rounded-xl border border-border flex items-center justify-between mb-5 2xl:mb-8">
                  <div>
                    <div className="font-medium text-xs 2xl:text-[14px] text-foreground">PelSure Inbox Folder</div>
                    <div className="text-[11px] 2xl:text-[12px] text-muted-foreground">Documents / PelSure Inbox</div>
                  </div>
                  <Button 
                    type="button"
                    variant="outline"
                    className="h-8 2xl:h-9 text-xs 2xl:text-[13px] border-border hover:bg-muted"
                    onClick={async () => {
                      const path = await ensureInboxFolder();
                      if (path) {
                        try {
                          const { invoke } = await import('@tauri-apps/api/core');
                          await invoke('open_folder', { path });
                        } catch(e) { console.error(e); }
                      }
                    }}
                  >
                    Open Folder
                  </Button>
                </div>
                <div className="w-full flex gap-3">
                  <Button type="button" variant="ghost" className="h-11 2xl:h-14 flex-1 text-xs 2xl:text-[14px] text-muted-foreground hover:text-foreground hover:bg-card/50 rounded-xl" onClick={() => handleFinishSetup()}>
                    Skip for now
                  </Button>
                  <Button type="button" className="h-11 2xl:h-14 flex-[2] text-sm 2xl:text-[15px] font-medium shadow-lg shadow-primary/20 transition-all hover:scale-[1.02] bg-primary text-primary-foreground border-0 rounded-xl" onClick={() => setSetupStep(3)}>
                    Enable AI Inbox <ArrowRight className="w-4 h-4 ml-2" />
                  </Button>
                </div>
              </div>
            )}

            {setupStep === 3 && (
              <div className="w-full animate-in fade-in zoom-in-95 duration-500 flex flex-col items-center">
                <div className="w-12 h-12 2xl:w-14 2xl:h-14 bg-primary/10 rounded-full flex items-center justify-center mb-3 2xl:mb-4 ring-4 ring-primary/5">
                  <Cpu className="w-6 h-6 2xl:w-7 2xl:h-7 text-primary" strokeWidth={1.75} />
                </div>
                <h3 className="text-xl 2xl:text-2xl font-semibold text-foreground tracking-tight mb-1.5 2xl:mb-2">You're all set!</h3>
                <p className="text-xs 2xl:text-[14px] text-muted-foreground text-center mb-5 2xl:mb-8 leading-relaxed max-w-[360px]">
                  PelSure is configured and ready. All AI document extraction runs locally and privately on your machine.
                </p>
                <div className="w-full flex flex-col gap-2.5 2xl:gap-3.5 mb-5 2xl:mb-8 bg-background border border-border rounded-xl p-4 2xl:p-5">
                  <div className="flex items-center gap-3 text-xs 2xl:text-[14px] text-foreground"><CheckCircle2 className="w-4 h-4 2xl:w-5 2xl:h-5 text-primary shrink-0"/> Regional Settings configured ({settings?.regionCode || 'IN'})</div>
                  <div className="flex items-center gap-3 text-xs 2xl:text-[14px] text-foreground"><CheckCircle2 className="w-4 h-4 2xl:w-5 2xl:h-5 text-primary shrink-0"/> Master password & Recovery key secured</div>
                  <div className="flex items-center gap-3 text-xs 2xl:text-[14px] text-foreground"><CheckCircle2 className="w-4 h-4 2xl:w-5 2xl:h-5 text-primary shrink-0"/> AI Inbox folder watcher active</div>
                  <div className="flex items-center gap-3 text-xs 2xl:text-[14px] text-foreground"><CheckCircle2 className="w-4 h-4 2xl:w-5 2xl:h-5 text-primary shrink-0"/> Local Database Vault initialized</div>
                </div>
                <Button 
                  type="button"
                  className="w-full h-11 2xl:h-14 text-sm 2xl:text-[15px] font-medium shadow-lg shadow-primary/20 transition-all hover:scale-[1.02] bg-primary text-primary-foreground border-0 rounded-xl" 
                  onClick={handleFinishSetup}
                >
                  Launch PelSure
                </Button>
              </div>
            )}

            {setupStep === 0 && recoveryKey ? (
              <div className="w-full animate-in fade-in zoom-in-95 duration-500">
                <div className="flex flex-col items-center mb-4 2xl:mb-8">
                  <div className="w-12 h-12 2xl:w-14 2xl:h-14 bg-primary/10 rounded-full flex items-center justify-center mb-3 2xl:mb-4 ring-4 ring-primary/5">
                    <Key className="w-6 h-6 2xl:w-7 2xl:h-7 text-primary" strokeWidth={1.75} />
                  </div>
                  <h3 className="text-xl 2xl:text-2xl font-semibold text-foreground tracking-tight">Recovery Key Generated</h3>
                  <p className="text-xs 2xl:text-[14px] text-muted-foreground text-center mt-2 2xl:mt-3 leading-relaxed max-w-[340px]">
                    This is your <strong>only</strong> way to recover your data if you forget your master password. PelSure cannot reset it for you.
                  </p>
                </div>

                <div className="relative group mb-4 2xl:mb-8">
                  <div className="absolute -inset-1 bg-gradient-to-r from-primary/20 via-primary/5 to-primary/20 rounded-2xl blur opacity-70"></div>
                  <div className="relative bg-card border border-border rounded-xl p-4 2xl:p-6 flex flex-col items-center gap-4 2xl:gap-5 shadow-2xl">
                    <code className="font-mono text-xs sm:text-[14px] 2xl:text-[17px] font-medium text-foreground tracking-[0.16em] break-all text-center select-all w-full p-3 2xl:p-4 bg-background/80 border border-border rounded-xl leading-relaxed">
                      {formatRecoveryKeyChunks(recoveryKey)}
                    </code>
                    <Button 
                      type="button"
                      variant="outline" 
                      className={`w-full h-10 2xl:h-12 gap-2 text-xs 2xl:text-[14px] border-border hover:bg-muted transition-colors ${copied ? 'text-green-500 border-green-500/30 bg-green-500/5 hover:bg-green-500/10 hover:text-green-500' : ''}`}
                      onClick={() => {
                        try {
                          navigator.clipboard?.writeText(recoveryKey).catch(() => {});
                        } catch {}
                        setCopied(true);
                        setTimeout(() => setCopied(false), 2000);
                      }}
                    >
                      {copied ? (
                        <><CheckCircle2 className="w-4 h-4 text-green-500" /> Copied to Clipboard</>
                      ) : (
                        <><Copy className="w-4 h-4" /> Copy to Clipboard</>
                      )}
                    </Button>
                  </div>
                </div>
                
                <div 
                  className={`flex items-center justify-between mb-5 2xl:mb-8 p-3 2xl:p-4 rounded-xl border cursor-pointer transition-all ${
                    hasSavedKey 
                      ? 'bg-primary/10 border-primary/50 text-foreground' 
                      : 'bg-background border-border text-muted-foreground hover:border-primary/40'
                  }`} 
                  onClick={() => setHasSavedKey(!hasSavedKey)}
                >
                  <div className="flex items-center gap-3">
                    <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors ${hasSavedKey ? 'border-primary' : 'border-muted-foreground/40'}`}>
                      {hasSavedKey && <div className="w-2.5 h-2.5 rounded-full bg-primary" />}
                    </div>
                    <span className="text-xs 2xl:text-[14px] font-medium select-none">
                      I have safely stored my recovery key
                    </span>
                  </div>
                  {hasSavedKey && (
                    <div className="w-5 h-5 2xl:w-6 2xl:h-6 rounded-full bg-emerald-500/20 text-emerald-500 flex items-center justify-center">
                      <CheckCircle2 className="w-3.5 h-3.5 2xl:w-4 2xl:h-4" />
                    </div>
                  )}
                </div>

                <Button 
                  type="button"
                  className="w-full h-11 2xl:h-14 text-sm 2xl:text-[15px] font-medium shadow-lg shadow-primary/20 transition-all hover:scale-[1.02] hover:shadow-primary/30 bg-primary hover:bg-primary/90 text-primary-foreground border-0 rounded-xl disabled:opacity-50 disabled:hover:scale-100 disabled:shadow-none flex items-center justify-center gap-2" 
                  onClick={handleAcknowledge}
                  disabled={!hasSavedKey}
                >
                  <span>Continue to Workspace</span>
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
            ) : setupStep === 0 ? (
              <form onSubmit={handleSubmit} className="w-full space-y-4 2xl:space-y-6">
                {isForgotMode ? (
                  <>
                    <div className="space-y-2 2xl:space-y-3">
                      <label className="text-[13px] font-medium text-foreground block">Recovery Key</label>
                      <Input
                        type="text"
                        placeholder="Enter your Recovery Key"
                        value={recoveryInput}
                        onChange={(e) => setRecoveryInput(e.target.value)}
                        disabled={loading}
                        className="h-12 2xl:h-14 font-mono bg-background text-foreground border-border focus-visible:ring-1 focus-visible:ring-primary focus-visible:border-primary rounded-xl text-[14px]"
                        autoFocus
                      />
                    </div>
                    <div className="space-y-2 2xl:space-y-3">
                      <label className="text-[13px] font-medium text-foreground block">New Master Password</label>
                      <div className="relative">
                        <Input
                          type={showPassword ? "text" : "password"}
                          placeholder="Create a strong master password"
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          disabled={loading}
                          className="h-12 2xl:h-14 bg-background text-foreground border-border focus-visible:ring-1 focus-visible:ring-primary focus-visible:border-primary rounded-xl text-[14px] pr-12 [&::-ms-reveal]:hidden [&::-ms-clear]:hidden"
                        />
                        <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                          {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                        </button>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="space-y-2 2xl:space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="text-[13px] font-medium text-foreground block">Master Password</label>
                      {isCapsLockOn && (
                        <div className="flex items-center gap-1 text-[12px] font-medium text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20 animate-pulse">
                          <AlertTriangle className="w-3 h-3" />
                          <span>Caps Lock ON</span>
                        </div>
                      )}
                    </div>
                    <div className="relative">
                      <Input
                        type={showPassword ? "text" : "password"}
                        placeholder={isOwnerSetup ? "Enter your master password" : "Create a strong master password"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        onKeyDown={(e) => setIsCapsLockOn(e.getModifierState("CapsLock"))}
                        onKeyUp={(e) => setIsCapsLockOn(e.getModifierState("CapsLock"))}
                        disabled={loading}
                        className="h-12 2xl:h-14 bg-background text-foreground border-border focus-visible:ring-1 focus-visible:ring-primary focus-visible:border-primary rounded-xl text-[14px] pr-12 placeholder:text-muted-foreground [&::-ms-reveal]:hidden [&::-ms-clear]:hidden"
                        autoFocus
                      />
                      <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors">
                        {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                      </button>
                    </div>
                  </div>
                )}

                {(!isOwnerSetup || isForgotMode) && (
                  <div className="space-y-4 2xl:space-y-6 pt-1 2xl:pt-2">
                    {/* Strength Meter (4 blocks) */}
                    <div className="flex gap-2 h-[4px] w-full">
                      {[1, 2, 3, 4].map((level) => (
                        <div 
                          key={level} 
                          className={`flex-1 rounded-full transition-all duration-300 ${
                            level <= strengthScore 
                              ? 'bg-primary shadow-[0_0_10px_rgba(var(--primary),0.8)]'
                              : 'bg-muted'
                          }`} 
                        />
                      ))}
                    </div>
                    
                    {/* Requirements List */}
                    <div className="space-y-2 2xl:space-y-3">
                      <div className="flex items-center gap-3 text-[13px]">
                        <Circle className={`w-[16px] h-[16px] ${isLengthValid ? "text-primary fill-primary/20" : "text-muted-foreground"}`} strokeWidth={2} />
                        <span className={isLengthValid ? "text-foreground" : "text-muted-foreground"}>At least 4 characters long</span>
                      </div>
                      <div className="flex items-center gap-3 text-[13px]">
                        <Circle className={`w-[16px] h-[16px] ${hasMixedCase ? "text-primary fill-primary/20" : "text-muted-foreground"}`} strokeWidth={2} />
                        <span className={hasMixedCase ? "text-foreground" : "text-muted-foreground"}>Include uppercase & lowercase letters</span>
                      </div>
                      <div className="flex items-center gap-3 text-[13px]">
                        <Circle className={`w-[16px] h-[16px] ${hasNumbers ? "text-primary fill-primary/20" : "text-muted-foreground"}`} strokeWidth={2} />
                        <span className={hasNumbers ? "text-foreground" : "text-muted-foreground"}>Include numbers</span>
                      </div>
                      <div className="flex items-center gap-3 text-[13px]">
                        <Circle className={`w-[16px] h-[16px] ${hasSpecial ? "text-primary fill-primary/20" : "text-muted-foreground"}`} strokeWidth={2} />
                        <span className={hasSpecial ? "text-foreground" : "text-muted-foreground"}>Include special characters</span>
                      </div>
                      {isForgotMode && (
                        <div className="flex items-center gap-3 text-[13px]">
                          <Circle className={`w-[16px] h-[16px] ${isNotRecoveryKey ? "text-primary fill-primary/20" : "text-rose-500 fill-rose-500/20"}`} strokeWidth={2} />
                          <span className={isNotRecoveryKey ? "text-foreground" : "text-rose-400"}>Must not match recovery key</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}
                
                <div className="pt-4 2xl:pt-6">
                  <Button 
                    type="submit" 
                    className="w-full h-12 2xl:h-14 text-sm 2xl:text-[15px] font-medium shadow-lg shadow-primary/20 transition-all hover:scale-[1.02] hover:shadow-primary/30 bg-primary hover:bg-primary/90 text-primary-foreground border-0 rounded-xl disabled:opacity-50 disabled:hover:scale-100" 
                    disabled={loading || ((!isOwnerSetup || isForgotMode) && !isFormValid)}
                  >
                    <Lock className="w-[16px] h-[16px] mr-2 opacity-90" />
                    {loading ? "Please wait..." : isForgotMode ? "Reset Password" : (isOwnerSetup ? "Unlock Workspace" : "Set Master Password")}
                  </Button>
                  
                  {!isOwnerSetup && !isForgotMode && (
                    <Button 
                      type="button"
                      variant="ghost"
                      className="w-full h-12 2xl:h-14 mt-2.5 2xl:mt-3 text-xs 2xl:text-[14px] font-medium text-muted-foreground hover:text-foreground hover:bg-card/50 rounded-xl cursor-pointer"
                      disabled={loading}
                      onClick={async () => {
                        setLoading(true);
                        const res = await loginGuest();
                        if (res.success) {
                          setActivePage("Dashboard");
                          completeOnboarding();
                        } else {
                          setError("Guest login failed: " + res.error);
                        }
                        setLoading(false);
                      }}
                    >
                      Continue as Guest
                    </Button>
                  )}
                </div>

                {isOwnerSetup && !recoveryKey && (
                  <div className="text-center pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setIsForgotMode(!isForgotMode);
                        setError("");
                        setSuccessMsg("");
                      }}
                      className="text-[13px] text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                    >
                      {isForgotMode ? "Back to Login" : "Forgot password?"}
                    </button>
                  </div>
                )}
              </form>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

