import { useSettings } from "../context/SettingsContext.jsx";
import useAppStore from "../store/useAppStore";
import { REGION_PRESETS } from "../config/regionPresets.js";
import { formatCurrency as formatCurrencyHelper, getCurrencyForRegion } from "../utils/format.js";

export function useCurrency() {
  const settingsFromContext = useSettings();
  const storeSettings = useAppStore((s) => s.settings) || {};
  let savedLocalRegion = null;
  try {
    const raw = localStorage.getItem("pelsure_settings") || localStorage.getItem("pelsure_settings");
    if (raw) {
      const parsed = JSON.parse(raw);
      savedLocalRegion = parsed.regionCode || parsed.countryCode;
    }
  } catch (e) {}

  const region = settingsFromContext?.regionCode ?? savedLocalRegion ?? useAppStore.getState().settings?.regionCode ?? storeSettings?.regionCode ?? storeSettings?.countryCode ?? storeSettings?.region ?? "IN";
  const preset = REGION_PRESETS[region] || REGION_PRESETS.IN;
  const rawCurrency = preset?.currency || getCurrencyForRegion(region);

  const currency = settingsFromContext?.currency || storeSettings?.customCurrency || storeSettings?.currency || (storeSettings?.customCurrencySymbol === "¥" ? "CNY" : rawCurrency);
  const symbol = settingsFromContext?.currencySymbol || storeSettings?.customCurrencySymbol || storeSettings?.currencySymbol || preset?.currencySymbol || currency;
  const REGION_LOCALES = {
    IN: "en-IN",
    MY: "en-MY",
    SG: "en-SG",
    UK: "en-GB",
    US: "en-US",
    AU: "en-AU",
    UAE: "en-AE",
    AE: "en-AE",
    PH: "en-PH",
  };

  const activeLocale = settingsFromContext?.locale || storeSettings?.locale || REGION_LOCALES[region] || "en-US";
  const locale = activeLocale;

  /**
   * fmt(12500)        → "RM 12,500"  or  "₹1,25,000"  etc.
   * fmt(12500, true)  → "RM 12,500.00"
   */
  const fmt = (amount, showDecimals = false) => {
    if (amount === null || amount === undefined || amount === "") return "—";
    const num = typeof amount === "number" ? amount : Number(String(amount).replace(/[^0-9.-]+/g, ""));
    if (!Number.isFinite(num)) return "—";
    const hasDecimals = !Number.isInteger(num);
    const formatted = (showDecimals || hasDecimals)
      ? num.toLocaleString(activeLocale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      : num.toLocaleString(activeLocale);
    return `${symbol} ${formatted}`;
  };

  return { fmt, symbol, currency, locale };
}