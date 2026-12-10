// src/components/ui/PrivacyMask.jsx — PelSure
import React from "react";
import useAuthStore from "../../store/useAuthStore";

export function maskText(value, maskPattern = "•••• ••••") {
  if (value === null || value === undefined || value === "") return "—";
  const str = String(value);
  if (str.length <= 4) return "••••";
  // Keep last 3-4 chars visible for context
  return `${"•".repeat(Math.min(8, Math.max(4, str.length - 4)))} ${str.slice(-4)}`;
}

export default function PrivacyMask({
  children,
  value,
  mask,
  className = "",
  as: Component = "span",
  ...props
}) {
  const privacyMode = useAuthStore((s) => s.privacyMode);

  if (!privacyMode) {
    return <Component className={className} {...props}>{children ?? value ?? "—"}</Component>;
  }

  const maskedDisplay = mask || (value ? maskText(value) : "•••• ••••");

  return (
    <Component
      className={`select-none filter blur-[0.5px] opacity-80 font-mono ${className}`}
      title="Hidden in Privacy Mode (Ctrl+Shift+P to reveal)"
      {...props}
    >
      {typeof children === "string" ? maskText(children) : maskedDisplay}
    </Component>
  );
}
