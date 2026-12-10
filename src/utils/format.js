export const REGION_CURRENCY = {
  IN: "INR",
  US: "USD",
  UK: "GBP",
  UAE: "AED",
  SG: "SGD",
  MY: "MYR",
  PH: "PHP",
  GLOBAL: "USD",
};

export const CURRENCY_SYMBOLS = {
  MYR: "RM",
  RM: "RM",
  INR: "₹",
  USD: "$",
  GBP: "£",
  EUR: "€",
  AED: "AED",
  SGD: "S$",
  PHP: "₱",
};

export const REGION_LOCALE = {
  IN: "en-IN",
  US: "en-US",
  UK: "en-GB",
  UAE: "en-AE",
  SG: "en-SG",
  MY: "en-MY",
  PH: "en-PH",
  GLOBAL: "en-US",
};

export function getCurrencyForRegion(region) {
  if (region === "MY") return "RM";
  return REGION_CURRENCY[region] ?? "INR";
}

export function getCurrencySymbol(currency = "INR", region = "") {
  if (region === "MY" || currency === "MYR" || currency === "RM") return "RM";
  if (region === "SG" || currency === "SGD" || currency === "S$") return "S$";
  if (region === "IN" || currency === "INR" || currency === "₹") return "₹";
  if (region === "UK" || currency === "GBP" || currency === "£") return "£";
  if (region === "PH" || currency === "PHP" || currency === "₱") return "₱";
  if (region === "UAE" || currency === "AED") return "AED";
  if (region === "US" || currency === "USD" || currency === "$") return "$";
  return CURRENCY_SYMBOLS[currency] || currency || "$";
}

export function formatCurrency(amount, currency = "INR", region = "IN") {
  if (amount === null || amount === undefined || amount === "") {
    return "—";
  }

  const cleanNum = typeof amount === "number" ? amount : Number(String(amount).replace(/[^0-9.-]+/g, ""));
  if (!Number.isFinite(cleanNum)) return "—";

  // Direct regional currency formatting
  if (currency === "MYR" || currency === "RM" || region === "MY") {
    return `RM ${cleanNum.toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  if (currency === "SGD" || currency === "S$" || region === "SG") {
    return `S$ ${cleanNum.toLocaleString("en-SG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  if (currency === "USD" || currency === "$" || region === "US") {
    return `$${cleanNum.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  if (currency === "GBP" || currency === "£" || region === "UK") {
    return `£${cleanNum.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  if (currency === "AED" || region === "UAE") {
    return `AED ${cleanNum.toLocaleString("en-AE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  if (currency === "PHP" || currency === "₱" || region === "PH") {
    return `₱${cleanNum.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  const locale = REGION_LOCALE[region] || (typeof navigator !== "undefined" ? navigator.language : "en-US") || "en-US";
  const validCurrency = currency && typeof currency === "string" && currency.length === 3 ? currency.toUpperCase() : (REGION_CURRENCY[region] || "USD");

  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: validCurrency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(cleanNum);
  } catch {
    const sym = getCurrencySymbol(validCurrency, region);
    return `${sym} ${cleanNum.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
}

export function formatCurrencyCompact(amount, currency = "INR") {
  if (amount === null || amount === undefined || amount === "") return "—";

  const n = typeof amount === "number" ? amount : Number(String(amount).replace(/[^0-9.-]+/g, ""));
  if (!Number.isFinite(n)) return "—";

  const symbol = getCurrencySymbol(currency);
  if (n >= 1_000_000) return `${symbol} ${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${symbol} ${(n / 1_000).toFixed(1)}K`;
  return `${symbol} ${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
