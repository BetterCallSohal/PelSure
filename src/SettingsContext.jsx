// This file intentionally forwards to the richer context implementation under
// `src/context/SettingsContext.jsx`. The project historically had two
// implementations; make the root import path resolve to the full-featured one
// so consumers (pages/components) get `regionPreset`, `currencySymbol`, and
// derived helpers like `formatCurrency`.

export * from "./context/SettingsContext.jsx";
