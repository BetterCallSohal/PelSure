// src/components/ui/ToastNotification.jsx — Universal PelSure Floating Notification Popup
import React from "react";
import { CheckCircle, WarningCircle, XCircle, Info, X } from "@phosphor-icons/react";
import useAppStore from "../../store/useAppStore";

export default function ToastNotification() {
  const notification = useAppStore((s) => s.notification);
  const setNotification = (val) => useAppStore.setState({ notification: val });

  if (!notification || !notification.msg) return null;

  const type = notification.type || "success";
  const msg = notification.msg;

  const config = {
    success: {
      border: "border-emerald-500/50",
      bg: "bg-[#0b1b1f]/95",
      badge: "bg-emerald-500/20 text-emerald-300",
      icon: <CheckCircle size={22} weight="fill" className="text-emerald-400 shrink-0" />,
      title: "Success",
    },
    error: {
      border: "border-rose-500/50",
      bg: "bg-[#1f0b11]/95",
      badge: "bg-rose-500/20 text-rose-300",
      icon: <XCircle size={22} weight="fill" className="text-rose-400 shrink-0" />,
      title: "Error",
    },
    warning: {
      border: "border-amber-500/50",
      bg: "bg-[#1f170b]/95",
      badge: "bg-amber-500/20 text-amber-300",
      icon: <WarningCircle size={22} weight="fill" className="text-amber-400 shrink-0" />,
      title: "Notice",
    },
    info: {
      border: "border-sky-500/50",
      bg: "bg-[#0b1426]/95",
      badge: "bg-sky-500/20 text-sky-300",
      icon: <Info size={22} weight="fill" className="text-sky-400 shrink-0" />,
      title: "Information",
    },
  };

  const current = config[type] || config.success;

  return (
    <div
      id="pelsure-floating-toast"
      className="fixed top-5 right-5 z-[99999] pointer-events-auto max-w-md animate-in fade-in slide-in-from-top-3 duration-200"
    >
      <div
        className={`flex items-start gap-3 p-4 rounded-xl border ${current.border} ${current.bg} text-white shadow-2xl backdrop-blur-md ring-1 ring-white/10`}
      >
        <div className="mt-0.5">{current.icon}</div>
        <div className="flex-1 min-w-0 pr-1">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-white">
              {current.title}
            </span>
          </div>
          <p className="text-xs text-slate-200 mt-1 leading-snug break-words font-medium">
            {msg}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setNotification(null)}
          className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer border-none bg-transparent shrink-0"
          title="Dismiss notification"
        >
          <X size={15} />
        </button>
      </div>
    </div>
  );
}
