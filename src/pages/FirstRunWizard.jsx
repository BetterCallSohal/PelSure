import { useState, useEffect } from "react";
import useAppStore from "../store/useAppStore";
import { useSettings } from "../SettingsContext";
import { Globe, Folder, Database, Cpu, Check, ArrowRight, Lock } from "@phosphor-icons/react";
import { ensureInboxFolder } from "../lib/inboxWatcher";
import { openPath } from '@tauri-apps/plugin-opener';
import useAuthStore from "../store/useAuthStore";

export default function FirstRunWizard() {
  const [step, setStep] = useState(1);
  const completeOnboarding = useAppStore(s => s.completeOnboarding);
  const { settings, setSettings } = useSettings();
  const { createOwner, isOwnerSetup, initAuth } = useAuthStore();
  
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [recoveryKey, setRecoveryKey] = useState("");
  const [isCreatingPassword, setIsCreatingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState("");

  const [showPassword, setShowPassword] = useState(false);

  const handleCreatePassword = async () => {
    if (!password || password.length < 8) {
      setPasswordError("Password must be at least 8 characters.");
      return;
    }
    if (password !== passwordConfirm) {
      setPasswordError("Passwords do not match.");
      return;
    }
    setIsCreatingPassword(true);
    setPasswordError("");
    const res = await createOwner(password);
    if (res.success) {
      setRecoveryKey(res.recoveryKey);
      initAuth();
    } else {
      setPasswordError(res.error || "Failed to create password.");
      setIsCreatingPassword(false);
    }
  };

  const handleComplete = () => {
    completeOnboarding();
  };

  const handleImportSkip = () => {
    handleComplete();
    useAppStore.setState({ activePage: "ImportClients" });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background text-foreground">
      <div className="max-w-2xl w-full p-8 rounded-xl border border-border bg-card shadow-2xl">
        <div className="flex items-center gap-3 mb-8">
          <div className="h-10 w-10 bg-primary text-primary-foreground rounded-lg flex items-center justify-center font-bold text-xl">
            P
          </div>
          <h1 className="text-2xl font-bold">Welcome to PelSure</h1>
        </div>

        {step === 1 && (
          <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4">
            <h2 className="text-xl font-semibold flex items-center gap-2"><Globe className="text-primary"/> Let's set your region</h2>
            <p className="text-muted-foreground">Choose your primary region. This configures defaults for currency, dates, and ID formats.</p>
            <div className="grid grid-cols-2 gap-4">
              {[
                { code: 'US', label: 'United States', sub: 'USD ($) • DOI / NAIC • MM/DD/YYYY' },
                { code: 'UK', label: 'United Kingdom', sub: 'GBP (£) • FCA • DD/MM/YYYY' },
                { code: 'SG', label: 'Singapore', sub: 'SGD (S$) • MAS • DD/MM/YYYY' },
                { code: 'MY', label: 'Malaysia', sub: 'MYR (RM) • BNM • DD/MM/YYYY' },
                { code: 'UAE', label: 'United Arab Emirates', sub: 'AED • CBUAE • DD/MM/YYYY' },
                { code: 'IN', label: 'India', sub: 'INR (₹) • IRDAI • DD/MM/YYYY' },
              ].map(({ code, label, sub }) => (
                <button
                  key={code}
                  onClick={() => setSettings(s => ({ ...s, regionCode: code, countryCode: code }))}
                  className={`p-4 rounded-lg border text-left transition-colors cursor-pointer ${settings?.regionCode === code ? 'border-primary bg-primary/10' : 'border-border hover:border-primary/50'}`}
                >
                  <div className="font-semibold text-foreground">{label}</div>
                  <div className="text-xs text-muted-foreground mt-0.5">{sub}</div>
                </button>
              ))}
            </div>
            <div className="flex justify-end pt-4">
              <button onClick={() => setStep(2)} className="flex items-center gap-2 px-6 py-2 bg-primary text-primary-foreground rounded-md font-medium hover:bg-primary/90">
                Next <ArrowRight size={16}/>
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4">
            <h2 className="text-xl font-semibold flex items-center gap-2"><Lock className="text-primary"/> Master Password</h2>
            
            {recoveryKey ? (
              <div className="space-y-4">
                <div className="p-4 bg-yellow-500/10 border border-yellow-500/20 rounded-md">
                  <h3 className="font-semibold text-yellow-600 mb-2">Save Your Recovery Key</h3>
                  <div className="text-sm text-muted-foreground mb-4 space-y-2">
                    <p>PelSure never sends your password anywhere. If you forget your password, <strong>this recovery key is the only way to unlock your data</strong>.</p>
                  </div>
                  <div className="bg-background p-3 rounded font-mono text-center text-sm border select-all">
                    {recoveryKey}
                  </div>
                </div>
                <div className="flex justify-end pt-4">
                  <button onClick={() => setStep(3)} className="flex items-center gap-2 px-6 py-2 bg-primary text-primary-foreground rounded-md font-medium hover:bg-primary/90">
                    I have saved it! Continue <ArrowRight size={16}/>
                  </button>
                </div>
              </div>
            ) : isOwnerSetup ? (
              <div className="space-y-4">
                <p className="text-emerald-500 font-medium">Master Password is already configured for this device.</p>
                <div className="flex justify-between pt-4">
                  <button onClick={() => setStep(1)} className="px-4 py-2 text-muted-foreground hover:text-foreground">Back</button>
                  <button onClick={() => setStep(3)} className="flex items-center gap-2 px-6 py-2 bg-primary text-primary-foreground rounded-md font-medium hover:bg-primary/90">
                    Next <ArrowRight size={16}/>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <p className="text-muted-foreground">PelSure works 100% locally and offline. Secure your database with a Master Password.</p>
                <div className="space-y-3 relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    placeholder="Create Master Password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full h-11 rounded-lg border border-border bg-background px-4 pr-10 text-sm text-foreground outline-none focus:border-primary"
                  />
                  <button 
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute top-2 right-3 text-muted-foreground hover:text-foreground"
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                  <input
                    type={showPassword ? "text" : "password"}
                    placeholder="Confirm Master Password"
                    value={passwordConfirm}
                    onChange={(e) => setPasswordConfirm(e.target.value)}
                    className="w-full h-11 rounded-lg border border-border bg-background px-4 text-sm text-foreground outline-none focus:border-primary"
                  />
                  {passwordError && <p className="text-xs text-red-500">{passwordError}</p>}
                </div>
                <div className="flex justify-between pt-4">
                  <button onClick={() => setStep(1)} className="px-4 py-2 text-muted-foreground hover:text-foreground">Back</button>
                  <button onClick={handleCreatePassword} disabled={isCreatingPassword} className="flex items-center gap-2 px-6 py-2 bg-primary text-primary-foreground rounded-md font-medium hover:bg-primary/90">
                    {isCreatingPassword ? "Securing..." : "Set Password"} <Check size={16}/>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {step === 3 && (
          <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4">
            <h2 className="text-xl font-semibold flex items-center gap-2"><Folder className="text-primary"/> Automated AI Inbox</h2>
            <p className="text-muted-foreground">PelSure watches a special folder on your computer. Drop any PDF or image into this folder, and PelSure will automatically extract the data and file it for you.</p>
            
            <div className="p-4 bg-muted/50 rounded-lg border border-border flex items-center justify-between">
              <div>
                <div className="font-medium">PelSure Inbox Location</div>
                <div className="text-sm text-muted-foreground">Documents / PelSure Inbox</div>
              </div>
              <button 
                onClick={async () => {
                  const path = await ensureInboxFolder();
                  if (path) {
                    try {
                      const { invoke } = await import('@tauri-apps/api/core');
                      await invoke('open_folder', { path });
                    } catch(e) {
                      console.error("Failed to open folder:", e);
                    }
                  }
                }}
                className="px-4 py-2 bg-secondary text-secondary-foreground rounded-md text-sm hover:bg-secondary/80"
              >
                Open Folder
              </button>
            </div>

            <div className="flex justify-between pt-4">
              <button onClick={() => setStep(2)} className="px-4 py-2 text-muted-foreground hover:text-foreground">Back</button>
              <div className="flex items-center gap-3">
                <button onClick={() => setStep(4)} className="px-4 py-2 text-muted-foreground hover:text-foreground">Skip for now</button>
                <button onClick={() => setStep(4)} className="flex items-center gap-2 px-6 py-2 bg-primary text-primary-foreground rounded-md font-medium hover:bg-primary/90">
                  Next <ArrowRight size={16}/>
                </button>
              </div>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4">
            <h2 className="text-xl font-semibold flex items-center gap-2"><Cpu className="text-primary"/> You're all set!</h2>
            <p className="text-muted-foreground">PelSure is ready. Remember, all AI extraction runs entirely offline on your local machine, keeping your clients' data completely private.</p>
            
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-2 text-sm text-emerald-500"><Check size={16}/> Settings configured</div>
              <div className="flex items-center gap-2 text-sm text-emerald-500"><Check size={16}/> Master password secured</div>
              <div className="flex items-center gap-2 text-sm text-emerald-500"><Check size={16}/> Inbox watcher active</div>
              <div className="flex items-center gap-2 text-sm text-emerald-500"><Check size={16}/> Database initialized</div>
            </div>

            <div className="flex justify-between pt-4 border-t border-border">
              <button onClick={() => setStep(3)} className="px-4 py-2 text-muted-foreground hover:text-foreground">Back</button>
              <button onClick={handleComplete} className="flex items-center gap-2 px-8 py-2 bg-primary text-primary-foreground rounded-md font-medium hover:bg-primary/90 shadow-lg shadow-primary/20">
                Start Using PelSure
              </button>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
