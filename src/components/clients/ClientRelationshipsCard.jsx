// src/components/clients/ClientRelationshipsCard.jsx
import React, { useState, useMemo } from "react";
import {
  Plus,
  ArrowRight,
  Trash,
  Phone,
  ShieldCheck,
} from "@phosphor-icons/react";
import useAppStore from "../../store/useAppStore";
import ClientRelationshipsModal from "./ClientRelationshipsModal";
import { formatPhoneNumber } from "../../utils/phoneFormatter";
import { showToast } from "../../utils/showToast.js";

function getRelationshipBadgeClass(type) {
  const t = String(type || "").toLowerCase();
  if (t.includes("spouse") || t.includes("partner")) {
    return "bg-rose-500/10 text-rose-400 border-rose-500/20";
  }
  if (t.includes("child") || t.includes("son") || t.includes("daughter")) {
    return "bg-sky-500/10 text-sky-400 border-sky-500/20";
  }
  if (t.includes("parent") || t.includes("mother") || t.includes("father")) {
    return "bg-amber-500/10 text-amber-400 border-amber-500/20";
  }
  if (t.includes("director") || t.includes("company") || t.includes("corporate") || t.includes("employer")) {
    return "bg-indigo-500/10 text-indigo-400 border-indigo-500/20";
  }
  if (t.includes("referral") || t.includes("referred")) {
    return "bg-emerald-500/10 text-emerald-400 border-emerald-500/20";
  }
  return "bg-primary/10 text-primary border-primary/20";
}

export default function ClientRelationshipsCard({
  client,
  policies = [],
  fmt = (v) => `$${v}`,
  onSelectClient,
}) {
  const clients = useAppStore((s) => s.clients ?? []);
  const updateClient = useAppStore((s) => s.updateClient);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [unlinkingId, setUnlinkingId] = useState(null);

  // Client's relationships array
  const relationships = useMemo(() => {
    const raw = client?.relationships || client?.data?.relationships || [];
    return Array.isArray(raw) ? raw : [];
  }, [client]);

  // Lookup client objects & calculate portfolio metrics for each linked member
  const linkedMembers = useMemo(() => {
    const map = new Map();
    for (const c of clients || []) {
      if (c?.id) map.set(String(c.id), c);
    }

    return relationships.map((rel) => {
      const targetId = String(rel.relatedClientId || rel.clientId);
      const targetClient = map.get(targetId) || null;
      const targetName = targetClient?.name || targetClient?.displayName || targetClient?.fullName || "Unknown Member";

      // Target client's policies
      const targetPolicies = Array.isArray(policies)
        ? policies.filter((p) => p && String(p.clientId) === targetId)
        : [];
      const activePolicies = targetPolicies.filter((p) => (p.status || "Active").toLowerCase() === "active");
      const activePremium = activePolicies.reduce((sum, p) => sum + Number(p.premium ?? p.annualPremium ?? 0), 0);

      return {
        ...rel,
        targetClient,
        targetName,
        targetPhone: targetClient?.phone || targetClient?.alternatePhone || targetClient?.mobile,
        targetEmail: targetClient?.email,
        targetClientNo: targetClient?.clientNumber || targetClient?.clientNo,
        activePolicyCount: activePolicies.length,
        totalPolicyCount: targetPolicies.length,
        activePremium,
      };
    });
  }, [relationships, clients, policies]);

  // Current client active policies
  const currentActivePolicies = useMemo(() => {
    return (policies || []).filter(
      (p) => p && String(p.clientId) === String(client?.id) && (p.status || "Active").toLowerCase() === "active"
    );
  }, [policies, client?.id]);

  const currentActivePremium = useMemo(() => {
    return currentActivePolicies.reduce((sum, p) => sum + Number(p.premium ?? p.annualPremium ?? 0), 0);
  }, [currentActivePolicies]);

  // Combined Household Rollup
  const householdStats = useMemo(() => {
    const totalMembers = 1 + linkedMembers.length;
    const totalPolicies = currentActivePolicies.length + linkedMembers.reduce((sum, m) => sum + m.activePolicyCount, 0);
    const totalPremium = currentActivePremium + linkedMembers.reduce((sum, m) => sum + m.activePremium, 0);
    return { totalMembers, totalPolicies, totalPremium };
  }, [linkedMembers, currentActivePolicies.length, currentActivePremium]);

  const handleUnlink = async (rel, e) => {
    if (e) e.stopPropagation();
    const targetId = String(rel.relatedClientId || rel.clientId);

    setUnlinkingId(rel.id);
    try {
      // 1. Remove from current client
      const updatedCurrentRels = relationships.filter((r) => String(r.id) !== String(rel.id) && String(r.relatedClientId) !== targetId);

      await updateClient(client.id, {
        relationships: updatedCurrentRels,
        data: {
          ...(client.data || {}),
          relationships: updatedCurrentRels,
        },
      });

      // 2. Remove inverse from target client
      const targetClient = rel.targetClient || (clients || []).find((c) => String(c.id) === targetId);
      if (targetClient) {
        const targetRels = Array.isArray(targetClient.relationships)
          ? targetClient.relationships
          : Array.isArray(targetClient.data?.relationships)
          ? targetClient.data.relationships
          : [];
        const updatedTargetRels = targetRels.filter((r) => String(r.relatedClientId) !== String(client.id));

        await updateClient(targetClient.id, {
          relationships: updatedTargetRels,
          data: {
            ...(targetClient.data || {}),
            relationships: updatedTargetRels,
          },
        });
      }
    } catch (err) {
      console.error("[ClientRelationshipsCard] Failed to unlink:", err);
      showToast("Failed to unlink relationship: " + (err.message || "Unknown error"), "error");
    } finally {
      setUnlinkingId(null);
    }
  };

  return (
    <div className="rounded-xl border border-border bg-card overflow-hidden shadow-sm shrink-0">
      {/* Table Header Strip */}
      <div className="px-5 py-3.5 border-b border-border flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h3 className="text-sm font-bold text-foreground">Connected Accounts & Household</h3>
          {linkedMembers.length > 0 && (
            <span className="text-xs text-muted-foreground">
              ({linkedMembers.length} linked • Combined: <strong className="text-primary font-bold">{fmt(householdStats.totalPremium)}</strong> across {householdStats.totalPolicies} policies)
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setIsModalOpen(true)}
          className="inline-flex items-center gap-1.5 h-7 px-3 rounded-md border border-border bg-background hover:bg-muted text-xs font-semibold text-foreground transition-colors cursor-pointer"
        >
          <Plus size={13} /> Link Member
        </button>
      </div>

      {/* Table Body */}
      {linkedMembers.length === 0 ? (
        <div className="p-8 text-center text-sm text-muted-foreground">
          No connected accounts linked yet. Click{" "}
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="text-primary hover:underline font-medium border-none bg-transparent p-0 cursor-pointer"
          >
            Link Member
          </button>{" "}
          to connect family members, spouses, or corporate affiliations.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full text-xs">
            <thead>
              <tr className="border-b border-border bg-muted/20 text-muted-foreground">
                <th className="px-5 py-3 text-left font-semibold uppercase tracking-wider text-[11px]">Member / Client</th>
                <th className="px-5 py-3 text-left font-semibold uppercase tracking-wider text-[11px]">Relationship</th>
                <th className="px-5 py-3 text-left font-semibold uppercase tracking-wider text-[11px]">Remarks / Role</th>
                <th className="px-5 py-3 text-left font-semibold uppercase tracking-wider text-[11px]">Account / Contact</th>
                <th className="px-5 py-3 text-left font-semibold uppercase tracking-wider text-[11px]">Active Coverages</th>
                <th className="px-5 py-3 text-right font-semibold uppercase tracking-wider text-[11px]">Annual Premium</th>
                <th className="px-5 py-3 text-right font-semibold uppercase tracking-wider text-[11px]">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {linkedMembers.map((rel) => {
                const badgeStyle = getRelationshipBadgeClass(rel.relationshipType);

                return (
                  <tr
                    key={rel.id}
                    onClick={() => {
                      if (rel.targetClient && typeof onSelectClient === "function") {
                        onSelectClient(rel.targetClient);
                      }
                    }}
                    className="hover:bg-muted/30 transition-colors cursor-pointer"
                  >
                    {/* Member Name */}
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary font-bold text-xs">
                          {rel.targetName.slice(0, 2).toUpperCase()}
                        </div>
                        <span className="font-semibold text-foreground text-sm hover:text-primary transition-colors block">
                          {rel.targetName}
                        </span>
                      </div>
                    </td>

                    {/* Relationship Badge */}
                    <td className="px-5 py-3.5">
                      <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold border ${badgeStyle}`}>
                        {rel.relationshipType}
                      </span>
                    </td>

                    {/* Dedicated Remarks / Role Column */}
                    <td className="px-5 py-3.5 text-sm text-foreground/90 font-medium">
                      {rel.notes ? (
                        <span className="inline-block px-2 py-0.5 rounded bg-muted/60 border border-border/50 text-xs text-foreground font-normal">
                          {rel.notes}
                        </span>
                      ) : (
                        <span className="text-muted-foreground/60 text-xs">—</span>
                      )}
                    </td>

                    {/* Account & Contact */}
                    <td className="px-5 py-3.5 text-sm text-foreground/80">
                      <div className="space-y-0.5 font-mono text-xs">
                        {rel.targetClientNo && <div className="text-foreground font-semibold">{rel.targetClientNo}</div>}
                        {rel.targetPhone && (
                          <div className="text-muted-foreground flex items-center gap-1">
                            <Phone size={10} /> {formatPhoneNumber(rel.targetPhone)}
                          </div>
                        )}
                      </div>
                    </td>

                    {/* Active Coverage */}
                    <td className="px-5 py-3.5">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-500 bg-emerald-500/10 px-2.5 py-0.5 rounded-full">
                        <ShieldCheck size={13} weight="fill" />
                        <span>{rel.activePolicyCount} Active</span>
                      </span>
                    </td>

                    {/* Premium */}
                    <td className="px-5 py-3.5 text-right font-bold text-foreground text-sm tabular-nums font-mono">
                      {fmt(rel.activePremium)}
                    </td>

                    {/* Actions */}
                    <td className="px-5 py-3.5 text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            if (rel.targetClient && typeof onSelectClient === "function") {
                              onSelectClient(rel.targetClient);
                            }
                          }}
                          className="h-7 px-2.5 rounded-md border border-border bg-background hover:bg-muted text-xs font-medium text-foreground flex items-center gap-1 cursor-pointer transition-colors"
                          title="Open Client Profile"
                        >
                          <span>View</span>
                          <ArrowRight size={11} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleUnlink(rel, e)}
                          disabled={unlinkingId === rel.id}
                          className="h-7 w-7 rounded-md border border-border bg-background hover:bg-destructive/10 hover:text-destructive hover:border-destructive/30 text-muted-foreground flex items-center justify-center cursor-pointer transition-colors"
                          title="Unlink Relationship"
                        >
                          <Trash size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Link Modal */}
      {isModalOpen && (
        <ClientRelationshipsModal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          currentClient={client}
        />
      )}
    </div>
  );
}
