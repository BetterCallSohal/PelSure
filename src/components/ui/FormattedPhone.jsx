import React from "react";
import { formatPhoneNumber, getCleanPhoneDigits } from "../../utils/phoneFormatter";
import { useSettings } from "../../context/SettingsContext";

/**
 * Reusable presentation component for phone numbers across PelSure.
 * Formats according to the current agency regional preset (MY, SG, IN, UAE, US, UK, PH, GLOBAL).
 */
export default function FormattedPhone({
  phone,
  regionCode,
  fallback = "—",
  className = "",
  mono = false,
  showLink = false
}) {
  let settingsRegion = "MY";
  try {
    const { regionPreset, settings } = useSettings?.() || {};
    settingsRegion = regionPreset?.code || settings?.regionCode || "MY";
  } catch (e) {
    settingsRegion = "MY";
  }

  const effectiveRegion = (regionCode || settingsRegion || "MY").toUpperCase();
  const formatted = formatPhoneNumber(phone, effectiveRegion);

  if (!formatted) {
    return <span className={`text-muted-foreground ${className}`}>{fallback}</span>;
  }

  const cleanDigits = getCleanPhoneDigits(phone);

  if (showLink && cleanDigits) {
    return (
      <a
        href={`tel:${cleanDigits}`}
        className={`hover:underline hover:text-primary transition-colors inline-block ${mono ? "font-mono" : ""} ${className}`}
        title={`Call ${formatted}`}
        onClick={(e) => e.stopPropagation()}
      >
        {formatted}
      </a>
    );
  }

  return (
    <span className={`inline-block ${mono ? "font-mono" : ""} ${className}`}>
      {formatted}
    </span>
  );
}
