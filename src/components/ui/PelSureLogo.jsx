import React from "react";

/**
 * PelSureMark - Standalone Vector Mark
 * The official P-Shield monogram with 3 calibrated shades.
 */
export function PelSureMark({ className = "h-8 w-auto", ...props }) {
  return (
    <svg
      viewBox="0 0 27.38 35.2"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 select-none ${className}`}
      {...props}
    >
      <path
        d="M26.43,8.09H24.8c-3.07,0-5.52,0-7.31-.18h-.08a9.81,9.81,0,0,1-5.59-1.85,9.36,9.36,0,0,1-4.4,1.83V0h7A13,13,0,0,1,26.43,8.09Z"
        fill="#87d6f2"
      />
      <path
        d="M27.38,12.94A12.94,12.94,0,0,1,14.43,25.88h-.28l-6.9,7.9A4.09,4.09,0,0,1,4.14,35.2,4.13,4.13,0,0,1,0,31.07v-8a42.42,42.42,0,0,0,11.73-3.05h0a9.53,9.53,0,0,0,3.5-1.89,1.59,1.59,0,0,0,.37-.36,6,6,0,0,0,.49-.53,6.3,6.3,0,0,0,1.34-4v-4c1.77.12,4.19.19,7.37.19h2.09A12.65,12.65,0,0,1,27.38,12.94Z"
        fill="#41bfe8"
      />
      <path
        d="M10,19.33A42,42,0,0,1,0,21.73V2.51A2.51,2.51,0,0,1,2.52,0H6.06V8.33h0v4.95a6.34,6.34,0,0,0,1.63,4.35A8,8,0,0,0,10,19.33Z"
        fill="#bfe8f8"
      />
    </svg>
  );
}

/**
 * PelSureLogo - Full Vector Brand Lockup
 * (P-Shield Mark + PelSure)
 * 
 * Supports the high-contrast dark screen variation with white text & cyan accent
 */
export default function PelSureLogo({
  className = "h-10 w-auto",
  isDark = true,
  onScreen = true,
  sidebar = false,
  ...props
}) {
  const logoSrc = sidebar
    ? "/logo-for-side-bar.svg"
    : isDark
    ? onScreen
      ? "/logo-on-dark-screen.svg"
      : "/pelsure-logo-dark.svg"
    : "/pelsure-logo.svg";

  return (
    <img
      src={logoSrc}
      alt="PelSure"
      className={`shrink-0 select-none object-contain ${className}`}
      {...props}
    />
  );
}
