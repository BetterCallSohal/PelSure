// src/components/auth/LockScreenModal.jsx — Option 1: macOS / 1Password Focused Elegance
import React, { useState, useEffect, useRef } from "react";
import {
  LockKey,
  Key,
  ArrowRight,
  Eye,
  EyeSlash,
  WarningCircle,
  ArrowFatUp,
} from "@phosphor-icons/react";
import useAuthStore from "../../store/useAuthStore";
import { PelSureMark } from "../ui/PelSureLogo";

export default function LockScreenModal() {
  const isLocked = useAuthStore((s) => s.isLocked);
  const unlockSession = useAuthStore((s) => s.unlockSession);
  const forgotPassword = useAuthStore((s) => s.forgotPassword);

  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [useRecovery, setUseRecovery] = useState(false);
  const [recoveryKey, setRecoveryKey] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [isCapsLockOn, setIsCapsLockOn] = useState(false);

  const inputRef = useRef(null);

  // Autofocus input when screen is locked
  useEffect(() => {
    if (isLocked) {
      setPassword("");
      setError("");
      setUseRecovery(false);
      setTimeout(() => {
        inputRef.current?.focus();
      }, 100);
    }
  }, [isLocked]);

  const handleKeyDown = (e) => {
    if (e.getModifierState) {
      setIsCapsLockOn(e.getModifierState("CapsLock"));
    }
  };

  const handleKeyUp = (e) => {
    if (e.getModifierState) {
      setIsCapsLockOn(e.getModifierState("CapsLock"));
    }
  };

  if (!isLocked) return null;

  const handleUnlock = async (e) => {
    e?.preventDefault();
    if (!password) {
      setError("Please enter your master password");
      return;
    }
    setLoading(true);
    setError("");

    const res = await unlockSession(password);
    setLoading(false);
    if (!res.success) {
      setError("Incorrect Master Password");
      setPassword("");
      inputRef.current?.focus();
    }
  };

  const handleRecoverySubmit = async (e) => {
    e?.preventDefault();
    if (!recoveryKey || !newPassword) {
      setError("Please enter both your recovery key and a new password");
      return;
    }
    if (newPassword.length < 4) {
      setError("New password must be at least 4 characters long");
      return;
    }
    const cleanRecovery = recoveryKey.trim().toLowerCase().replace(/[- :]/g, "");
    const cleanNewPwd = newPassword.trim().toLowerCase().replace(/[- :]/g, "");
    if (cleanRecovery === cleanNewPwd || recoveryKey.trim() === newPassword.trim()) {
      setError("New password cannot be your recovery key");
      return;
    }
    setLoading(true);
    setError("");

    const res = await forgotPassword(recoveryKey.trim(), newPassword);
    setLoading(false);
    if (res.success) {
      await unlockSession(newPassword);
    } else {
      setError(res.error || "Invalid Emergency Recovery Key");
    }
  };

  return (
    <div
      className="fixed inset-0 z-[99999] flex items-center justify-center p-6 select-none bg-[#080c14] text-slate-100"
    >
      <div className="w-full max-w-sm flex flex-col items-center bg-[#0d1322]/95 border border-slate-800 rounded-2xl p-7 shadow-2xl backdrop-blur-md animate-in fade-in zoom-in-95 duration-200">
        
        {/* PelSure Vector Mark */}
        <div className="w-14 h-16 flex items-center justify-center mb-4">
          <PelSureMark className="w-12 h-14 drop-shadow-[0_4px_16px_rgba(45,215,197,0.25)]" />
        </div>

        {/* Header */}
        <h1 className="text-xl font-semibold text-white tracking-tight">
          Unlock PelSure
        </h1>
        <p className="text-xs text-slate-400 mt-1 mb-6 text-center">
          Enter your master password to continue
        </p>

        {!useRecovery ? (
          <form onSubmit={handleUnlock} className="w-full space-y-3">
            <div className="space-y-1.5">
              <div className="relative">
                <input
                  ref={inputRef}
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyDown={handleKeyDown}
                  onKeyUp={handleKeyUp}
                  placeholder="Master Password"
                  className="w-full h-11 rounded-xl border border-slate-600 bg-[#131b2e] px-3.5 pr-10 text-sm text-white placeholder:text-slate-400 shadow-sm transition-all focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 flex items-center pr-3 text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
                  title={showPassword ? "Hide password" : "Show password"}
                  tabIndex={-1}
                >
                  {showPassword ? <EyeSlash size={16} /> : <Eye size={16} />}
                </button>
              </div>

              {isCapsLockOn && (
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-amber-400 px-1 pt-0.5">
                  <ArrowFatUp size={12} weight="fill" />
                  <span>Caps Lock is ON</span>
                </div>
              )}
            </div>

            {error && (
              <div className="flex items-center gap-2 p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs">
                <WarningCircle size={15} weight="bold" className="shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading || !password}
              className="w-full h-11 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold rounded-xl text-sm transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shadow-sm active:scale-[0.99]"
            >
              {loading ? (
                <span>Unlocking...</span>
              ) : (
                <>
                  <span>Unlock</span>
                  <ArrowRight size={15} weight="bold" />
                </>
              )}
            </button>

            <div className="text-center pt-2">
              <button
                type="button"
                onClick={() => {
                  setUseRecovery(true);
                  setError("");
                }}
                className="text-xs text-slate-400 hover:text-slate-300 transition-colors cursor-pointer"
              >
                Forgot password? Unlock with recovery key
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleRecoverySubmit} className="w-full space-y-3 text-left">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Emergency Recovery Key
              </label>
              <input
                type="text"
                value={recoveryKey}
                onChange={(e) => setRecoveryKey(e.target.value)}
                placeholder="32-character recovery key"
                className="w-full h-10 rounded-xl border border-slate-600 bg-[#131b2e] px-3 font-mono text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                New Master Password
              </label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Enter new password"
                className="w-full h-10 rounded-xl border border-slate-600 bg-[#131b2e] px-3 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            </div>

            {error && (
              <div className="flex items-center gap-2 p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs">
                <WarningCircle size={15} weight="bold" className="shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading || !recoveryKey || !newPassword}
              className="w-full h-10 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold rounded-xl text-xs transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40"
            >
              {loading ? "Unlocking..." : "Reset Password & Unlock"}
            </button>

            <div className="text-center pt-1">
              <button
                type="button"
                onClick={() => {
                  setUseRecovery(false);
                  setError("");
                }}
                className="text-xs text-slate-400 hover:text-slate-300 transition-colors cursor-pointer"
              >
                ← Back to Password Login
              </button>
            </div>
          </form>
        )}

      </div>
    </div>
  );
}
