import React from "react";
import {
  Handshake,
  Plus,
  Trash,
  Crown,
  CheckCircle,
  WarningCircle,
  ShieldCheck,
} from "@phosphor-icons/react";
import { formatCurrency } from "../../utils/format.js";
import { safeArray } from "../../config/quoteFieldHelper.js";

export default function CoinsuranceSyndicateManager({
  coinsuranceShares: rawCoinsuranceShares,
  grossPremium = 0,
  currencySymbol = "RM",
  onChangeCoinsuranceShares,
  carriers = [],
  primaryCarrier = "",
  readOnly = false,
}) {
  const coinsuranceShares = safeArray(rawCoinsuranceShares);
  const isCoinsuranceActive = coinsuranceShares.length > 0;

  const handleToggleCoinsurance = (enable) => {
    if (enable) {
      const activeCarriers = safeArray(carriers).filter((c) => c?.enabled);
      const leadName = primaryCarrier || activeCarriers[0]?.name || "Allianz Malaysia";
      const followName = activeCarriers.find((c) => c?.name && c?.name !== leadName)?.name || "Takaful Malaysia";
      const defaultSyndicate = [
        {
          id: crypto.randomUUID(),
          insurerName: leadName,
          isLeadInsurer: 1,
          participationPercentage: 60.0,
          sharePremium: (grossPremium * 60) / 100,
          leaderCommissionFeePct: 2.5,
        },
        {
          id: crypto.randomUUID(),
          insurerName: followName,
          isLeadInsurer: 0,
          participationPercentage: 40.0,
          sharePremium: (grossPremium * 40) / 100,
          leaderCommissionFeePct: 0,
        },
      ];
      onChangeCoinsuranceShares(defaultSyndicate);
    } else {
      onChangeCoinsuranceShares([]);
    }
  };

  const handleAddParticipant = () => {
    const newParticipant = {
      id: crypto.randomUUID(),
      insurerName: `Co-Insurer #${coinsuranceShares.length + 1}`,
      isLeadInsurer: 0,
      participationPercentage: 10.0,
      sharePremium: (grossPremium * 10) / 100,
      leaderCommissionFeePct: 0,
    };
    onChangeCoinsuranceShares([...coinsuranceShares, newParticipant]);
  };

  const handleUpdate = (id, key, val) => {
    const next = coinsuranceShares.map((item) => {
      if (item.id !== id) return item;
      const updated = { ...item, [key]: val };
      if (key === "participationPercentage") {
        const pct = Number(val) || 0;
        updated.sharePremium = (grossPremium * pct) / 100;
      }
      return updated;
    });
    onChangeCoinsuranceShares(next);
  };

  const handleSetLead = (leadId) => {
    const next = coinsuranceShares.map((item) => ({
      ...item,
      isLeadInsurer: item.id === leadId ? 1 : 0,
      leaderCommissionFeePct: item.id === leadId ? (item.leaderCommissionFeePct || 2.5) : 0,
    }));
    onChangeCoinsuranceShares(next);
  };

  const handleRemove = (id) => {
    if (coinsuranceShares.length <= 1) return;
    onChangeCoinsuranceShares(coinsuranceShares.filter((c) => c.id !== id));
  };

  const totalPercentage = coinsuranceShares.reduce(
    (sum, c) => sum + (Number(c.participationPercentage) || 0),
    0
  );

  const isValidSyndicate = Math.abs(totalPercentage - 100.0) < 0.01;

  return (
    <div className="rounded-lg border border-border bg-card p-4 space-y-4">
      <div className="flex items-center justify-between border-b border-border pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary/15 text-primary">
            <Handshake size={16} weight="bold" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-foreground">
              Co-Insurance Risk Syndication & Subscription Market
            </h4>
            <p className="text-xs text-muted-foreground">
              Distribute high-value commercial exposures across a syndicated panel of co-insurers
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-2 cursor-pointer select-none text-xs font-semibold text-foreground">
            <input
              type="checkbox"
              disabled={readOnly}
              checked={isCoinsuranceActive}
              onChange={(e) => handleToggleCoinsurance(e.target.checked)}
              className="rounded border-border text-primary focus:ring-0 h-4 w-4"
            />
            <span>Enable Co-Insurance Panel</span>
          </label>
        </div>
      </div>

      {isCoinsuranceActive && (
        <div className="space-y-3">
          {/* Status Indicator */}
          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-1.5">
              {isValidSyndicate ? (
                <div className="flex items-center gap-1 text-emerald-400 font-semibold">
                  <CheckCircle size={15} weight="fill" />
                  <span>100% Risk Syndication Fully Allocated</span>
                </div>
              ) : (
                <div className="flex items-center gap-1 text-amber-400 font-semibold">
                  <WarningCircle size={15} weight="fill" />
                  <span>
                    Allocation Total: {totalPercentage.toFixed(1)}% (Must equal 100.0%)
                  </span>
                </div>
              )}
            </div>
            {!readOnly && (
              <button
                type="button"
                onClick={handleAddParticipant}
                className="flex items-center gap-1 text-xs text-primary font-semibold hover:underline cursor-pointer"
              >
                <Plus size={12} weight="bold" />
                <span>Add Panel Insurer</span>
              </button>
            )}
          </div>

          {/* Table */}
          <div className="overflow-x-auto rounded-md border border-border bg-background">
            <table className="w-full min-w-[720px] text-left text-xs">
              <thead>
                <tr className="border-b border-border bg-muted/30 text-muted-foreground font-semibold">
                  <th className="py-2.5 px-3">Role</th>
                  <th className="py-2.5 px-3">Insurer Name</th>
                  <th className="py-2.5 px-3 text-right">Participation %</th>
                  <th className="py-2.5 px-3 text-right">Apportioned Premium ({currencySymbol})</th>
                  <th className="py-2.5 px-3 text-right">Lead Fee %</th>
                  {!readOnly && <th className="py-2.5 px-2 text-center w-8"></th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {coinsuranceShares.map((row) => (
                  <tr key={row.id} className="hover:bg-muted/15 transition-colors">
                    <td className="py-2 px-3 font-medium">
                      <button
                        type="button"
                        disabled={readOnly}
                        onClick={() => handleSetLead(row.id)}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold cursor-pointer transition-colors ${
                          row.isLeadInsurer
                            ? "bg-amber-500/20 text-amber-400 border border-amber-500/30"
                            : "bg-muted text-muted-foreground hover:bg-muted/80"
                        }`}
                        title={row.isLeadInsurer ? "Lead Underwriter" : "Click to designate as Lead Underwriter"}
                      >
                        <Crown size={12} weight={row.isLeadInsurer ? "fill" : "regular"} />
                        <span>{row.isLeadInsurer ? "Leader" : "Follower"}</span>
                      </button>
                    </td>
                    <td className="py-2 px-3">
                      <input
                        type="text"
                        list="coinsurance-carrier-list"
                        readOnly={readOnly}
                        value={row.insurerName || ""}
                        onChange={(e) => handleUpdate(row.id, "insurerName", e.target.value)}
                        placeholder="Insurer Company Name"
                        className="w-full bg-transparent border border-border rounded px-2 py-1 text-xs outline-none focus:border-primary text-foreground font-semibold"
                      />
                    </td>
                    <td className="py-2 px-3 text-right">
                      <input
                        type="number"
                        step="0.1"
                        readOnly={readOnly}
                        value={row.participationPercentage ?? ""}
                        onChange={(e) =>
                          handleUpdate(row.id, "participationPercentage", Number(e.target.value) || 0)
                        }
                        className="w-20 text-right bg-transparent border border-border rounded px-2 py-1 text-xs outline-none focus:border-primary font-mono text-foreground font-bold"
                      />
                    </td>
                    <td className="py-2 px-3 text-right font-bold text-foreground font-mono">
                      {currencySymbol}{" "}
                      {((grossPremium * (Number(row.participationPercentage) || 0)) / 100).toLocaleString("en-US", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </td>
                    <td className="py-2 px-3 text-right">
                      {Boolean(row.isLeadInsurer) ? (
                        <div className="inline-flex items-center justify-end gap-1">
                          <input
                            type="number"
                            step="0.1"
                            readOnly={readOnly}
                            value={row.leaderCommissionFeePct ?? ""}
                            onChange={(e) =>
                              handleUpdate(row.id, "leaderCommissionFeePct", Number(e.target.value) || 0)
                            }
                            className="w-16 text-right bg-transparent border border-border rounded px-2 py-1 text-xs outline-none focus:border-primary font-mono text-foreground font-semibold"
                          />
                          <span className="text-muted-foreground text-xs font-mono">%</span>
                        </div>
                      ) : (
                        <span className="text-muted-foreground font-mono text-xs pr-3 select-none" title="Lead Fee applies only to Lead Underwriter">—</span>
                      )}
                    </td>
                    {!readOnly && (
                      <td className="py-2 px-2 text-center">
                        <button
                          type="button"
                          onClick={() => handleRemove(row.id)}
                          className="text-muted-foreground hover:text-destructive cursor-pointer p-1"
                          title="Remove Co-Insurer"
                        >
                          <Trash size={13} />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
            <datalist id="coinsurance-carrier-list">
              <option value="Allianz Malaysia" />
              <option value="Takaful Malaysia" />
              <option value="Etiqa Insurance" />
              <option value="Zurich Insurance" />
              <option value="MSIG Malaysia" />
              <option value="Tokio Marine Malaysia" />
              <option value="Berjaya Sompo" />
              <option value="Lonpac Insurance" />
              <option value="RHB Insurance" />
              <option value="Kurnia / AmGeneral" />
              <option value="Generali Malaysia" />
              <option value="Chubb Insurance" />
              <option value="AIG Malaysia" />
              <option value="QBE Insurance" />
            </datalist>
          </div>
        </div>
      )}
    </div>
  );
}
