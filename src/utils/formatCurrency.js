export {
  REGION_CURRENCY,
  formatCurrency,
  formatCurrencyCompact,
  getCurrencyForRegion,
} from "./format.js";

export function formatNumber(amount) {
  if (!amount && amount !== 0) return "—";
  return new Intl.NumberFormat("en").format(amount);
}