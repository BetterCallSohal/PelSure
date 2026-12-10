import React, { useState } from "react";
import {
  Buildings,
  Plus,
  Trash,
  PencilSimple,
  MapPin,
  Check,
  CaretDown,
  Warehouse,
  ShieldCheck,
  WarningCircle,
} from "@phosphor-icons/react";
import { formatCurrency } from "../../utils/format.js";
import { safeArray } from "../../config/quoteFieldHelper.js";
import CommercialSelect from "./CommercialSelect.jsx";

const ITEM_CATEGORIES = [
  { value: "building", label: "Building Reinstatement" },
  { value: "plant_machinery", label: "Plant & Machinery" },
  { value: "stock_in_trade", label: "Stock in Trade" },
  { value: "business_interruption", label: "Business Interruption (BI)" },
  { value: "removal_of_debris", label: "Removal of Debris" },
];

const BI_INDEMNITY_OPTIONS = [
  { value: "6", label: "6 Mos" },
  { value: "12", label: "12 Mos" },
  { value: "18", label: "18 Mos" },
  { value: "24", label: "24 Mos" },
  { value: "36", label: "36 Mos" },
];

const CONSTRUCTION_CLASSES = [
  "Class 1 (Reinforced Concrete / Brick)",
  "Class 2 (Steel Framed Fire-Resistant)",
  "Class 3 (Masonry & Timber Infill)",
  "Class 4 (Mixed / Light Material)",
];

const OCCUPANCY_TYPES = [
  "Commercial Office",
  "Retail & Showroom",
  "Warehouse & Logistics",
  "Manufacturing / Factory",
  "Hospitality & F&B",
  "Healthcare & Clinic",
  "Educational Institution",
  "Data Center / IT Facility",
  "Mixed Use Commercial",
];

const BI_INDEMNITY_MONTHS = [6, 12, 18, 24, 36];

export default function MultiLocationSchedule({
  locations: rawLocations,
  propertyItems: rawPropertyItems,
  currencySymbol = "RM",
  primaryRiskAddress = null,
  onChangeLocations,
  onChangePropertyItems,
  readOnly = false,
}) {
  const locations = safeArray(rawLocations);
  const propertyItems = safeArray(rawPropertyItems);
  const [activeLocIndex, setActiveLocIndex] = useState(0);
  const [showAddLocModal, setShowAddLocModal] = useState(false);
  const [newLocData, setNewLocData] = useState({
    locationName: "",
    riskAddress: "",
    riskCity: "",
    riskState: "",
    riskPostal: "",
    constructionClass: CONSTRUCTION_CLASSES[0],
    occupancyType: OCCUPANCY_TYPES[0],
    yearBuilt: new Date().getFullYear() - 10,
    squareFootage: 5000,
    hasSprinkler: 1,
    hasFireHydrant: 1,
    hasAlarmSystem: 1,
  });

  const activeLocation = locations[activeLocIndex] || locations[0] || null;

  // Filter property items belonging to active location
  const currentItems = propertyItems.filter(
    (item) => item.locationId === (activeLocation?.id || String(activeLocIndex))
  );

  const handleSeedFromRiskAddress = () => {
    if (!primaryRiskAddress?.riskAddress) return;
    const newLoc = {
      id: crypto.randomUUID(),
      locationNumber: 1,
      locationName: primaryRiskAddress.businessName ? `${primaryRiskAddress.businessName} (Main Premises)` : "Headquarters / Main Premises",
      riskAddress: primaryRiskAddress.riskAddress,
      riskCity: primaryRiskAddress.riskCity || "",
      riskState: primaryRiskAddress.riskState || "",
      riskPostal: primaryRiskAddress.riskPostal || "",
      constructionClass: CONSTRUCTION_CLASSES[0],
      roofType: "Concrete Slab / Tile",
      occupancyType: OCCUPANCY_TYPES[0],
      yearBuilt: new Date().getFullYear() - 10,
      squareFootage: 5000,
      hasSprinkler: 1,
      hasFireHydrant: 1,
      hasAlarmSystem: 1,
    };

    onChangeLocations([newLoc]);
    onChangePropertyItems([]);
    setActiveLocIndex(0);
  };

  const handleAddLocation = () => {
    if (!newLocData.riskAddress.trim()) return;
    const newLoc = {
      id: crypto.randomUUID(),
      locationNumber: locations.length + 1,
      locationName: newLocData.locationName || `Location ${locations.length + 1}`,
      riskAddress: newLocData.riskAddress,
      riskCity: newLocData.riskCity,
      riskState: newLocData.riskState,
      riskPostal: newLocData.riskPostal,
      constructionClass: newLocData.constructionClass,
      roofType: "Concrete Slab / Tile",
      occupancyType: newLocData.occupancyType,
      yearBuilt: Number(newLocData.yearBuilt) || null,
      squareFootage: Number(newLocData.squareFootage) || null,
      hasSprinkler: newLocData.hasSprinkler ? 1 : 0,
      hasFireHydrant: newLocData.hasFireHydrant ? 1 : 0,
      hasAlarmSystem: newLocData.hasAlarmSystem ? 1 : 0,
    };

    const nextLocations = [...locations, newLoc];
    onChangeLocations(nextLocations);

    onChangePropertyItems([...propertyItems]);
    setActiveLocIndex(nextLocations.length - 1);
    setShowAddLocModal(false);
    setNewLocData({
      locationName: "",
      riskAddress: "",
      riskCity: "",
      riskState: "",
      riskPostal: "",
      constructionClass: CONSTRUCTION_CLASSES[0],
      occupancyType: OCCUPANCY_TYPES[0],
      yearBuilt: new Date().getFullYear() - 10,
      squareFootage: 5000,
      hasSprinkler: 1,
      hasFireHydrant: 1,
      hasAlarmSystem: 1,
    });
  };

  const handleRemoveLocation = (indexToRemove) => {
    if (locations.length <= 1) return;
    const removedLoc = locations[indexToRemove];
    const nextLocations = locations.filter((_, idx) => idx !== indexToRemove);
    const nextItems = propertyItems.filter((item) => item.locationId !== removedLoc.id);
    onChangeLocations(nextLocations);
    onChangePropertyItems(nextItems);
    setActiveLocIndex(Math.max(0, indexToRemove - 1));
  };

  const handleUpdateItem = (itemId, key, val) => {
    const nextItems = propertyItems.map((item) => {
      if (item.id !== itemId) return item;
      const updated = { ...item, [key]: val };
      if (key === "sumInsured" || key === "ratePct") {
        const si = Number(key === "sumInsured" ? val : updated.sumInsured) || 0;
        const rate = Number(key === "ratePct" ? val : updated.ratePct) || 0;
        updated.premium = (si * rate) / 100;
      }
      return updated;
    });
    onChangePropertyItems(nextItems);
  };

  const handleAddItem = () => {
    if (!activeLocation) return;
    const newItem = {
      id: crypto.randomUUID(),
      locationId: activeLocation.id,
      itemCategory: "stock_in_trade",
      itemDescription: "Additional Property Schedule Item",
      sumInsured: 50000,
      ratePct: 0.15,
      premium: 75,
      biIndemnityMonths: 12,
      deductibleAmount: 1000,
    };
    onChangePropertyItems([...propertyItems, newItem]);
  };

  const handleRemoveItem = (itemId) => {
    onChangePropertyItems(propertyItems.filter((i) => i.id !== itemId));
  };

  // Grand totals across all locations
  const totalPropertySi = propertyItems
    .filter((i) => i.itemCategory !== "business_interruption")
    .reduce((sum, i) => sum + (Number(i.sumInsured) || 0), 0);

  const totalBiSi = propertyItems
    .filter((i) => i.itemCategory === "business_interruption")
    .reduce((sum, i) => sum + (Number(i.sumInsured) || 0), 0);

  const totalPremium = propertyItems.reduce(
    (sum, i) => sum + (Number(i.premium) || 0),
    0
  );

  return (
    <div className="space-y-4">
      {/* Top Banner KPI Bar */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-lg border border-border bg-card/60">
          <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            Total Locations
          </p>
          <p className="text-xl font-bold text-foreground mt-1">
            {locations.length} Site{locations.length === 1 ? "" : "s"}
          </p>
        </div>
        <div className="p-3.5 rounded-lg border border-border bg-card/60">
          <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            Total Property SI
          </p>
          <p className="text-xl font-bold text-foreground mt-1 text-primary">
            {formatCurrency(totalPropertySi, currencySymbol)}
          </p>
        </div>
        <div className="p-3.5 rounded-lg border border-border bg-card/60">
          <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            Business Interruption SI
          </p>
          <p className="text-xl font-bold text-foreground mt-1 text-emerald-400">
            {formatCurrency(totalBiSi, currencySymbol)}
          </p>
        </div>
        <div className="p-3.5 rounded-lg border border-border bg-card/60">
          <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            Schedule Premium
          </p>
          <p className="text-xl font-bold text-foreground mt-1">
            {formatCurrency(totalPremium, currencySymbol)}
          </p>
        </div>
      </div>

      {/* Locations Tab Navigation */}
      <div className="flex items-center justify-between border-b border-border pb-2">
        <div className="flex items-center gap-1.5 overflow-x-auto py-1">
          {locations.map((loc, idx) => (
            <button
              key={loc.id || idx}
              type="button"
              onClick={() => setActiveLocIndex(idx)}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                activeLocIndex === idx
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              <Buildings size={14} weight={activeLocIndex === idx ? "bold" : "regular"} />
              <span>{loc.locationName || `Location ${idx + 1}`}</span>
              {locations.length > 1 && !readOnly && (
                <span
                  onClick={(e) => {
                    e.stopPropagation();
                    handleRemoveLocation(idx);
                  }}
                  className="hover:text-destructive cursor-pointer ml-1 text-sm font-bold opacity-70 hover:opacity-100"
                  title="Remove location"
                >
                  ×
                </span>
              )}
            </button>
          ))}
        </div>
        {!readOnly && (
          <button
            type="button"
            onClick={() => setShowAddLocModal(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-secondary text-secondary-foreground hover:bg-secondary/80 text-xs font-medium cursor-pointer transition-colors shrink-0"
          >
            <Plus size={13} weight="bold" />
            <span>Add Location</span>
          </button>
        )}
      </div>

      {/* Active Location Details Card */}
      {activeLocation ? (
        <div className="rounded-lg border border-border bg-card p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary/15 text-primary">
                <MapPin size={16} weight="bold" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-foreground">
                  {activeLocation.locationName || `Location ${activeLocIndex + 1}`}
                </h4>
                <p className="text-xs text-muted-foreground">
                  {activeLocation.riskAddress}, {activeLocation.riskCity},{" "}
                  {activeLocation.riskState} {activeLocation.riskPostal}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-muted text-muted-foreground border border-border">
                {activeLocation.constructionClass}
              </span>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-muted text-muted-foreground border border-border">
                {activeLocation.occupancyType}
              </span>
            </div>
          </div>

          {/* Underwriting Property Items Table */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h5 className="text-xs font-bold text-foreground uppercase tracking-wider">
                Property & Business Interruption Schedule
              </h5>
              {!readOnly && (
                <button
                  type="button"
                  onClick={handleAddItem}
                  className="flex items-center gap-1 text-xs text-primary font-semibold hover:underline cursor-pointer"
                >
                  <Plus size={12} weight="bold" />
                  <span>Add Line Item</span>
                </button>
              )}
            </div>

            <div className="overflow-x-auto rounded-md border border-border bg-background">
              <table className="w-full min-w-[880px] text-left text-xs">
                <thead>
                  <tr className="border-b border-border bg-muted/30 text-muted-foreground font-semibold">
                    <th className="py-2.5 px-3">Item Category</th>
                    <th className="py-2.5 px-3">Description</th>
                    <th className="py-2.5 px-3 text-right">Sum Insured ({currencySymbol})</th>
                    <th className="py-2.5 px-3 text-right">Rate (%)</th>
                    <th className="py-2.5 px-3 text-right">Premium ({currencySymbol})</th>
                    <th className="py-2.5 px-3">BI Months</th>
                    <th className="py-2.5 px-3 text-right">Deductible</th>
                    {!readOnly && <th className="py-2.5 px-2 text-center w-8"></th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {currentItems.map((item) => (
                    <tr key={item.id} className="hover:bg-muted/15 transition-colors">
                      <td className="py-2 px-3 font-medium text-foreground">
                        <div className="w-[185px]">
                          <CommercialSelect
                            size="sm"
                            disabled={readOnly}
                            value={item.itemCategory}
                            onChange={(val) =>
                              handleUpdateItem(item.id, "itemCategory", val)
                            }
                            options={ITEM_CATEGORIES}
                            placeholder="Select Category"
                          />
                        </div>
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="text"
                          readOnly={readOnly}
                          value={item.itemDescription || ""}
                          onChange={(e) =>
                            handleUpdateItem(item.id, "itemDescription", e.target.value)
                          }
                          className="w-full bg-transparent border border-border rounded px-2 py-1 text-xs outline-none focus:border-primary text-foreground"
                        />
                      </td>
                      <td className="py-2 px-3 text-right">
                        <input
                          type="number"
                          readOnly={readOnly}
                          value={item.sumInsured ?? ""}
                          onChange={(e) =>
                            handleUpdateItem(item.id, "sumInsured", e.target.value)
                          }
                          className="w-28 text-right bg-transparent border border-border rounded px-2 py-1 text-xs outline-none focus:border-primary font-mono text-foreground"
                        />
                      </td>
                      <td className="py-2 px-3 text-right">
                        <input
                          type="number"
                          step="0.01"
                          readOnly={readOnly}
                          value={item.ratePct ?? ""}
                          onChange={(e) =>
                            handleUpdateItem(item.id, "ratePct", e.target.value)
                          }
                          className="w-16 text-right bg-transparent border border-border rounded px-2 py-1 text-xs outline-none focus:border-primary font-mono text-foreground"
                        />
                      </td>
                      <td className="py-2 px-3 text-right font-bold text-foreground font-mono">
                        {currencySymbol}{" "}
                        {((Number(item.premium) || 0)).toLocaleString("en-US", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </td>
                      <td className="py-2 px-3">
                        {item.itemCategory === "business_interruption" ? (
                          <div className="w-[90px]">
                            <CommercialSelect
                              size="sm"
                              disabled={readOnly}
                              value={String(item.biIndemnityMonths || 12)}
                              onChange={(val) =>
                                handleUpdateItem(
                                  item.id,
                                  "biIndemnityMonths",
                                  Number(val)
                                )
                              }
                              options={BI_INDEMNITY_OPTIONS}
                              placeholder="Months"
                            />
                          </div>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="py-2 px-3 text-right">
                        <input
                          type="number"
                          readOnly={readOnly}
                          value={item.deductibleAmount ?? ""}
                          onChange={(e) =>
                            handleUpdateItem(item.id, "deductibleAmount", e.target.value)
                          }
                          className="w-20 text-right bg-transparent border border-border rounded px-2 py-1 text-xs outline-none focus:border-primary font-mono text-foreground"
                        />
                      </td>
                      {!readOnly && (
                        <td className="py-2 px-2 text-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(item.id)}
                            className="text-muted-foreground hover:text-destructive cursor-pointer p-1"
                            title="Delete item"
                          >
                            <Trash size={13} />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                  {currentItems.length === 0 && (
                    <tr>
                      <td
                        colSpan={readOnly ? 7 : 8}
                        className="py-6 text-center text-xs text-muted-foreground italic"
                      >
                        No items added for this location yet. Click "Add Line Item" above.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-lg border border-dashed border-border/80 bg-card/60 p-8 text-center space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Buildings size={30} weight="duotone" />
          </div>
          <div className="max-w-md mx-auto space-y-1.5">
            <h4 className="text-base font-bold text-foreground">
              No Insured Risk Locations Scheduled
            </h4>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Commercial Combined Package requires at least one operating site to schedule building reinstatement sums, machinery, stock in trade, and business interruption coverage.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {primaryRiskAddress?.riskAddress && (
              <button
                type="button"
                onClick={handleSeedFromRiskAddress}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition-all cursor-pointer shadow-xs"
              >
                <MapPin size={14} weight="bold" />
                <span>Use Risk Address from Step 2 ({primaryRiskAddress.riskAddress}{primaryRiskAddress.riskCity ? `, ${primaryRiskAddress.riskCity}` : ""})</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (primaryRiskAddress?.riskAddress && !newLocData.riskAddress) {
                  setNewLocData((prev) => ({
                    ...prev,
                    locationName: primaryRiskAddress.businessName ? `${primaryRiskAddress.businessName} (Main Premises)` : "Main Premises",
                    riskAddress: primaryRiskAddress.riskAddress || "",
                    riskCity: primaryRiskAddress.riskCity || "",
                    riskState: primaryRiskAddress.riskState || "",
                    riskPostal: primaryRiskAddress.riskPostal || "",
                  }));
                }
                setShowAddLocModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-secondary text-secondary-foreground hover:bg-secondary/80 text-xs font-medium cursor-pointer transition-colors"
            >
              <Plus size={14} weight="bold" />
              <span>Add Custom Location</span>
            </button>
          </div>
        </div>
      )}

      {/* Add Location Modal */}
      {showAddLocModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg rounded-xl border border-border bg-card p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <Warehouse size={18} className="text-primary" weight="bold" />
                <h3 className="text-sm font-bold text-foreground">Add Risk Location Site</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAddLocModal(false)}
                className="text-muted-foreground hover:text-foreground text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="md:col-span-2 space-y-1">
                <label className="font-semibold text-muted-foreground">Location Nickname / Building Name</label>
                <input
                  type="text"
                  placeholder="e.g. Headquarters / Distribution Center"
                  value={newLocData.locationName}
                  onChange={(e) =>
                    setNewLocData({ ...newLocData, locationName: e.target.value })
                  }
                  className="w-full rounded-md border border-border bg-input px-3 py-2 text-foreground outline-none focus:border-primary"
                />
              </div>

              <div className="md:col-span-2 space-y-1">
                <label className="font-semibold text-muted-foreground flex items-center">
                  <span>Street Risk Address</span>
                  <span className="ml-0.5 text-destructive font-bold">*</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. 100 Industrial Parkway"
                  value={newLocData.riskAddress}
                  onChange={(e) =>
                    setNewLocData({ ...newLocData, riskAddress: e.target.value })
                  }
                  className="w-full rounded-md border border-border bg-input px-3 py-2 text-foreground outline-none focus:border-primary"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-muted-foreground">City</label>
                <input
                  type="text"
                  placeholder="City"
                  value={newLocData.riskCity}
                  onChange={(e) =>
                    setNewLocData({ ...newLocData, riskCity: e.target.value })
                  }
                  className="w-full rounded-md border border-border bg-input px-3 py-2 text-foreground outline-none focus:border-primary"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-muted-foreground">State / Province</label>
                <input
                  type="text"
                  placeholder="State"
                  value={newLocData.riskState}
                  onChange={(e) =>
                    setNewLocData({ ...newLocData, riskState: e.target.value })
                  }
                  className="w-full rounded-md border border-border bg-input px-3 py-2 text-foreground outline-none focus:border-primary"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-muted-foreground">Postal / Zip Code</label>
                <input
                  type="text"
                  placeholder="Postal Code"
                  value={newLocData.riskPostal}
                  onChange={(e) =>
                    setNewLocData({ ...newLocData, riskPostal: e.target.value })
                  }
                  className="w-full rounded-md border border-border bg-input px-3 py-2 text-foreground outline-none focus:border-primary"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-muted-foreground">Year Built</label>
                <input
                  type="number"
                  placeholder="e.g. 2012"
                  value={newLocData.yearBuilt}
                  onChange={(e) =>
                    setNewLocData({ ...newLocData, yearBuilt: e.target.value })
                  }
                  className="w-full rounded-md border border-border bg-input px-3 py-2 text-foreground outline-none focus:border-primary"
                />
              </div>

              <div className="md:col-span-2">
                <CommercialSelect
                  label="Construction Class"
                  value={newLocData.constructionClass}
                  onChange={(val) =>
                    setNewLocData({ ...newLocData, constructionClass: val })
                  }
                  options={CONSTRUCTION_CLASSES}
                  placeholder="Select construction class"
                />
              </div>

              <div className="md:col-span-2">
                <CommercialSelect
                  label="Occupancy / Primary Activity"
                  value={newLocData.occupancyType}
                  onChange={(val) =>
                    setNewLocData({ ...newLocData, occupancyType: val })
                  }
                  options={OCCUPANCY_TYPES}
                  placeholder="Select occupancy activity"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-border pt-3">
              <button
                type="button"
                onClick={() => setShowAddLocModal(false)}
                className="px-3 py-1.5 rounded-md border border-border text-xs font-semibold text-muted-foreground hover:bg-muted cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleAddLocation}
                className="px-4 py-1.5 rounded-md bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 cursor-pointer shadow-xs"
              >
                Add Location & Setup Items
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
