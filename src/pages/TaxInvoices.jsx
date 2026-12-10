// src/pages/TaxInvoices.jsx — PelSure Dedicated Tax Invoices & Billing View
import { useMemo } from "react";
import { ShieldCheck, Receipt } from "@phosphor-icons/react";
import useAppStore from "../store/useAppStore";
import { useSettings } from "../SettingsContext";
import { REGION_PRESETS } from "../config/regionPresets";
import TaxInvoiceRegister from "../components/reports/TaxInvoiceRegister.jsx";

export default function TaxInvoices({ isActive = true, clients: propClients, policies: propPolicies, setActivePage }) {
  const clientsRaw  = useAppStore((s) => s.clients);
  const policiesRaw = useAppStore((s) => s.policies);
  const settingsCtx = useSettings();
  const appSettings = settingsCtx?.settings || (typeof window !== "undefined" ? window.__PELSURE_SETTINGS__ : null) || {};

  const clients = useMemo(
    () => {
      if (!isActive) return [];
      return (propClients ?? clientsRaw ?? []).filter((c) => c && c.id);
    },
    [isActive, propClients, clientsRaw]
  );
  const policies = useMemo(
    () => {
      if (!isActive) return [];
      return (propPolicies ?? policiesRaw ?? []).filter((p) => p && p.id);
    },
    [isActive, propPolicies, policiesRaw]
  );

  const regionCode = String(appSettings?.regionPreset?.code || appSettings?.regionCode || appSettings?.countryCode || "MY").toUpperCase();
  const regionPreset = REGION_PRESETS[regionCode] || REGION_PRESETS["MY"];

  const taxLabel = appSettings.taxLabel || regionPreset.taxLabel || "Tax";
  const taxRate = Number(appSettings.taxRate ?? regionPreset.taxRate ?? 0.08);
  const taxAuthority = appSettings.taxAuthority || regionPreset.taxAuthority || "Tax Authority";

  return (
    <div className="flex flex-col gap-4 px-6 py-5 h-full overflow-hidden">
      {/* Dedicated Page Header (NO cross-section report tabs) */}
      <div className="flex items-center justify-between flex-wrap gap-3 shrink-0">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
              <Receipt size={18} weight="bold" />
            </div>
            <h1 className="text-xl font-semibold text-foreground">Tax Invoices &amp; Billing</h1>
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            {taxAuthority} {taxLabel} indirect tax registers, client billing statements &amp; debit notes · {regionPreset.name}
          </p>
        </div>

        {/* Regional & Regulatory Badges */}
        <div id="badge-tax-authority" className="flex items-center gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-primary/10 text-primary border border-primary/20">
            <ShieldCheck size={14} weight="bold" />
            <span>{regionPreset.regulator || "Insurance Authority"} Regulated</span>
          </span>
          <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-semibold bg-muted text-muted-foreground border border-border">
            {taxLabel} {Math.round(taxRate * 100)}%
          </span>
          <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-bold font-mono bg-muted text-foreground border border-border">
            {regionPreset.currencySymbol || "$"} ({regionPreset.currency || "USD"})
          </span>
        </div>
      </div>

      {/* Main Tax Invoices Register Component */}
      <TaxInvoiceRegister isActive={isActive} policies={policies} clients={clients} />
    </div>
  );
}
