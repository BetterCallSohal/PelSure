import React from "react";
import {
  Package,
  Boat,
  Plus,
  Trash,
  AirplaneTilt,
  Truck,
  Train,
  ShieldCheck,
  Anchor,
} from "@phosphor-icons/react";
import { formatCurrency } from "../../utils/format.js";
import { safeArray } from "../../config/quoteFieldHelper.js";
import CommercialSelect from "./CommercialSelect.jsx";

const CONVEYANCE_MODES = [
  { value: "ocean_vessel", label: "Ocean Vessel / Container Ship", icon: Anchor },
  { value: "air_freight", label: "Air Cargo / Scheduled Air Freight", icon: AirplaneTilt },
  { value: "road_truck", label: "Inland Road Transit / Haulage", icon: Truck },
  { value: "rail_cargo", label: "Rail Freight / Intermodal", icon: Train },
];

const VALUATION_BASES = [
  { value: "CIF_PLUS_10", label: "CIF + 10% (Cost, Insurance, Freight + Profit)" },
  { value: "CIF_PLUS_20", label: "CIF + 20% (Extended Commercial Margin)" },
  { value: "FOB_PLUS_10", label: "FOB + 10% (Free on Board)" },
  { value: "INVOICE_VALUE", label: "Commercial Invoice Value (Pure Cost)" },
];

const PACKAGING_TYPES = [
  "Standard Dry Container (FCL - Full Container Load)",
  "Consolidated Groupage (LCL - Less Container Load)",
  "Refrigerated Container (Reefer)",
  "Palletized & Shrink-Wrapped",
  "Drums & Barrels (Liquid / Chemical)",
  "Heavy Wooden Crates / Break Bulk",
  "Bulk Cargo (Dry / Grain)",
];

const INSTITUTE_CLAUSES = [
  { code: "ICC_A", label: "Institute Cargo Clauses (A) — All Risks Standard" },
  { code: "ICC_B", label: "Institute Cargo Clauses (B) — Major Water / Perils" },
  { code: "ICC_C", label: "Institute Cargo Clauses (C) — Total Loss & Major Collision" },
  { code: "AIR_CARGO_ALL_RISKS", label: "Institute Air Cargo Clauses (All Risks)" },
];

function getOriginPortPlaceholder(countryCode = "MY") {
  switch (String(countryCode).toUpperCase()) {
    case "SG":
      return "e.g. Port of Singapore, Jurong Port, Keppel Terminal";
    case "UAE":
      return "e.g. Jebel Ali Port, Khalifa Port, Port Rashid";
    case "IN":
      return "e.g. JNPT Mumbai, Mundra Port, Chennai Port";
    case "US":
      return "e.g. Port of Los Angeles, Long Beach, New York / New Jersey";
    case "UK":
      return "e.g. Port of Felixstowe, Southampton, London Gateway";
    case "PH":
      return "e.g. Port of Manila, Batangas Port, Subic Bay";
    case "AU":
      return "e.g. Port of Melbourne, Port Botany Sydney, Brisbane";
    case "MY":
    default:
      return "e.g. Port Klang, Penang Port, Pasir Gudang, Tanjung Pelepas";
  }
}

// Clean legacy mock defaults if present in loaded draft
function sanitizeShipment(raw) {
  if (!raw) return null;
  const s = { ...raw };
  if (s.voyageFromPort === "Port of Singapore / Port Klang") s.voyageFromPort = "";
  if (s.voyageToDestination === "Rotterdam / Hamburg / Worldwide") s.voyageToDestination = "";
  if (s.cargoDescription === "Manufactured Electronics & Precision Components") s.cargoDescription = "";
  if (s.limitPerConveyance === 1500000 && (s.estimatedAnnualTurnover === 12000000 || !s.estimatedAnnualTurnover)) {
    s.limitPerConveyance = "";
  }
  if (s.estimatedAnnualTurnover === 12000000) {
    s.estimatedAnnualTurnover = "";
  }
  return s;
}

export default function MarineCargoSchedule({
  marineShipments: rawMarineShipments,
  currencySymbol = "$",
  countryCode = "MY",
  clientRevenue = null,
  onChangeMarineShipments,
  readOnly = false,
}) {
  const marineShipments = safeArray(rawMarineShipments);
  const rawActive = marineShipments[0];
  const activeShipment = sanitizeShipment(rawActive) || {
    id: crypto.randomUUID(),
    shipmentType: "annual_open_cover",
    conveyanceMode: "ocean_vessel",
    voyageFromPort: "",
    voyageToDestination: "",
    cargoDescription: "",
    packagingType: PACKAGING_TYPES[0],
    valuationBasis: "CIF_PLUS_10",
    limitPerConveyance: "",
    estimatedAnnualTurnover: clientRevenue ? Number(clientRevenue) : "",
    marineRatePct: 0.085,
    clausesCode: "ICC_A",
    hasWarStrikes: 1,
  };

  const updateField = (key, value) => {
    const updated = { ...activeShipment, [key]: value };
    onChangeMarineShipments([updated]);
  };

  const isSingleVoyage = activeShipment.shipmentType === "single_voyage";

  const ratingBasisAmount = isSingleVoyage
    ? Number(activeShipment.limitPerConveyance || 0)
    : Number(activeShipment.estimatedAnnualTurnover || 0);

  const calculatedDepositPremium =
    (ratingBasisAmount * Number(activeShipment.marineRatePct || 0)) / 100;

  return (
    <div className="space-y-4">
      {/* KPI Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="p-3.5 rounded-lg border border-border bg-card/60">
          <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            {isSingleVoyage ? "Single Consignment Value" : "Limit Any One Conveyance"}
          </p>
          <p className="text-xl font-bold text-foreground mt-1 text-primary">
            {activeShipment.limitPerConveyance ? formatCurrency(activeShipment.limitPerConveyance, currencySymbol) : "—"}
          </p>
        </div>
        <div className="p-3.5 rounded-lg border border-border bg-card/60">
          <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            {isSingleVoyage ? "Voyage Route Scope" : "Estimated Annual Turnover"}
          </p>
          <p className="text-xl font-bold text-foreground mt-1 truncate">
            {isSingleVoyage
              ? (activeShipment.voyageFromPort && activeShipment.voyageToDestination
                  ? `${activeShipment.voyageFromPort} → ${activeShipment.voyageToDestination}`
                  : "Single Transit Voyage")
              : (activeShipment.estimatedAnnualTurnover ? formatCurrency(activeShipment.estimatedAnnualTurnover, currencySymbol) : "—")}
          </p>
        </div>
        <div className="p-3.5 rounded-lg border border-border bg-card/60">
          <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            {isSingleVoyage ? "Indicative Single Voyage Premium" : "Indicative Annual Marine Premium"}
          </p>
          <p className="text-xl font-bold text-foreground mt-1 text-emerald-400">
            {calculatedDepositPremium > 0 ? formatCurrency(calculatedDepositPremium, currencySymbol) : "—"}
          </p>
        </div>
      </div>

      {/* Main Marine Parameters */}
      <div className="rounded-lg border border-border bg-card p-4 space-y-4">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary/15 text-primary">
              <Anchor size={16} weight="bold" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-foreground">
                Marine Cargo & Transit Underwriting Schedule
              </h4>
              <p className="text-xs text-muted-foreground">
                {isSingleVoyage
                  ? "Single specific voyage transit, consignment value, voyage route, and Institute clauses"
                  : "Annual open cover declarations, conveyance limits, packaging, and international Institute clauses"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 bg-muted/60 p-1 rounded-md text-xs font-semibold">
            <button
              type="button"
              disabled={readOnly}
              onClick={() => updateField("shipmentType", "annual_open_cover")}
              className={`px-3 py-1 rounded transition-colors cursor-pointer ${
                activeShipment.shipmentType === "annual_open_cover"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Annual Open Cover
            </button>
            <button
              type="button"
              disabled={readOnly}
              onClick={() => updateField("shipmentType", "single_voyage")}
              className={`px-3 py-1 rounded transition-colors cursor-pointer ${
                activeShipment.shipmentType === "single_voyage"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Single Voyage
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          <div>
            <CommercialSelect
              label="Conveyance Mode"
              required
              disabled={readOnly}
              value={activeShipment.conveyanceMode}
              onChange={(val) => updateField("conveyanceMode", val)}
              options={CONVEYANCE_MODES}
              placeholder="Select conveyance mode"
            />
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-muted-foreground flex items-center">
              <span>Port / City of Origin</span>
              <span className="ml-0.5 text-destructive font-bold">*</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              value={activeShipment.voyageFromPort || ""}
              onChange={(e) => updateField("voyageFromPort", e.target.value)}
              placeholder={getOriginPortPlaceholder(countryCode)}
              className="w-full h-10 rounded-md border border-border bg-input px-3 text-sm text-foreground outline-none transition-colors hover:border-primary/50 focus:border-primary/60 focus:ring-1 focus:ring-primary/20"
            />
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-muted-foreground flex items-center">
              <span>Port / Final Destination</span>
              <span className="ml-0.5 text-destructive font-bold">*</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              value={activeShipment.voyageToDestination || ""}
              onChange={(e) => updateField("voyageToDestination", e.target.value)}
              placeholder="e.g. Rotterdam, Hamburg, Los Angeles, Shanghai, Worldwide"
              className="w-full h-10 rounded-md border border-border bg-input px-3 text-sm text-foreground outline-none transition-colors hover:border-primary/50 focus:border-primary/60 focus:ring-1 focus:ring-primary/20"
            />
          </div>

          <div className="md:col-span-2 space-y-1">
            <label className="font-semibold text-muted-foreground flex items-center">
              <span>Cargo & Commodity Description</span>
              <span className="ml-0.5 text-destructive font-bold">*</span>
            </label>
            <input
              type="text"
              readOnly={readOnly}
              value={activeShipment.cargoDescription || ""}
              onChange={(e) => updateField("cargoDescription", e.target.value)}
              placeholder="e.g. Semiconductor wafers, precision components, general dry merchandise"
              className="w-full h-10 rounded-md border border-border bg-input px-3 text-sm text-foreground outline-none transition-colors hover:border-primary/50 focus:border-primary/60 focus:ring-1 focus:ring-primary/20"
            />
          </div>

          <div>
            <CommercialSelect
              label="Packaging Type"
              disabled={readOnly}
              value={activeShipment.packagingType}
              onChange={(val) => updateField("packagingType", val)}
              options={PACKAGING_TYPES}
              placeholder="Select packaging type"
            />
          </div>

          <div>
            <CommercialSelect
              label="Valuation Basis"
              disabled={readOnly}
              value={activeShipment.valuationBasis}
              onChange={(val) => updateField("valuationBasis", val)}
              options={VALUATION_BASES}
              placeholder="Select valuation basis"
            />
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-muted-foreground flex items-center">
              <span>{isSingleVoyage ? `Consignment Cargo Value (${currencySymbol})` : `Limit Per Conveyance (${currencySymbol})`}</span>
              <span className="ml-0.5 text-destructive font-bold">*</span>
            </label>
            <input
              type="text"
              inputMode="numeric"
              readOnly={readOnly}
              value={activeShipment.limitPerConveyance !== "" && activeShipment.limitPerConveyance !== null && activeShipment.limitPerConveyance !== undefined ? activeShipment.limitPerConveyance : ""}
              onChange={(e) => {
                const val = e.target.value.replace(/[^0-9.]/g, "");
                updateField("limitPerConveyance", val === "" ? "" : Number(val));
              }}
              placeholder={isSingleVoyage ? "e.g. 500,000" : "e.g. 1,500,000"}
              className="w-full h-10 rounded-md border border-border bg-input px-3 text-sm text-foreground font-mono outline-none transition-colors hover:border-primary/50 focus:border-primary/60 focus:ring-1 focus:ring-primary/20"
            />
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-muted-foreground">Estimated Annual Turnover ({currencySymbol})</label>
            {!isSingleVoyage ? (
              <input
                type="text"
                inputMode="numeric"
                readOnly={readOnly}
                value={activeShipment.estimatedAnnualTurnover !== "" && activeShipment.estimatedAnnualTurnover !== null && activeShipment.estimatedAnnualTurnover !== undefined ? activeShipment.estimatedAnnualTurnover : ""}
                onChange={(e) => {
                  const val = e.target.value.replace(/[^0-9.]/g, "");
                  updateField("estimatedAnnualTurnover", val === "" ? "" : Number(val));
                }}
                placeholder="e.g. 10,000,000"
                className="w-full h-10 rounded-md border border-border bg-input px-3 text-sm text-foreground font-mono outline-none transition-colors hover:border-primary/50 focus:border-primary/60 focus:ring-1 focus:ring-primary/20"
              />
            ) : (
              <div className="w-full h-10 rounded-md border border-border/60 bg-muted/30 px-3 flex items-center text-xs text-muted-foreground italic select-none">
                Not Applicable (Single Voyage Cover)
              </div>
            )}
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-muted-foreground">Indicative Marine Rate (%)</label>
            <input
              type="text"
              inputMode="decimal"
              readOnly={readOnly}
              value={activeShipment.marineRatePct !== "" && activeShipment.marineRatePct !== null && activeShipment.marineRatePct !== undefined ? activeShipment.marineRatePct : ""}
              onChange={(e) => {
                const val = e.target.value.replace(/[^0-9.]/g, "");
                updateField("marineRatePct", val === "" ? "" : val);
              }}
              placeholder="e.g. 0.085"
              className="w-full h-10 rounded-md border border-border bg-input px-3 text-sm text-foreground font-mono outline-none transition-colors hover:border-primary/50 focus:border-primary/60 focus:ring-1 focus:ring-primary/20"
            />
          </div>

          <div className="md:col-span-2">
            <CommercialSelect
              label="Institute Cargo Clauses Applicable"
              disabled={readOnly}
              value={activeShipment.clausesCode}
              onChange={(val) => updateField("clausesCode", val)}
              options={INSTITUTE_CLAUSES.map((cl) => ({ value: cl.code, label: cl.label }))}
              placeholder="Select cargo clauses"
            />
          </div>

          <div className="flex items-center gap-3 pt-6">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                disabled={readOnly}
                checked={Boolean(activeShipment.hasWarStrikes)}
                onChange={(e) => updateField("hasWarStrikes", e.target.checked ? 1 : 0)}
                className="rounded border-border text-primary focus:ring-0 h-4 w-4"
              />
              <span className="text-xs font-semibold text-foreground">
                Include Institute War & Strikes Clauses
              </span>
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}
