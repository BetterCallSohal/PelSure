// src/components/clients/ClientRelationshipsModal.jsx
import React, { useState, useMemo, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  X,
  UsersThree,
  UserPlus,
  MagnifyingGlass,
  Check,
  CaretDown,
  Sparkle,
  Buildings,
  User,
  Heart,
  Briefcase,
  ShareNetwork,
  Lightbulb,
} from "@phosphor-icons/react";
import useAppStore from "../../store/useAppStore";
import { formatPhoneNumber } from "../../utils/phoneFormatter";
import { showToast } from "../../utils/showToast.js";

export const RELATIONSHIP_TYPES = [
  { id: "spouse", label: "Spouse / Partner", inverse: "Spouse / Partner", category: "Family", icon: Heart },
  { id: "child", label: "Child / Son / Daughter", inverse: "Parent / Mother / Father", category: "Family", icon: User },
  { id: "parent", label: "Parent / Mother / Father", inverse: "Child / Son / Daughter", category: "Family", icon: User },
  { id: "sibling", label: "Sibling / Brother / Sister", inverse: "Sibling / Brother / Sister", category: "Family", icon: UsersThree },
  { id: "relative", label: "Relative (Other)", inverse: "Relative (Other)", category: "Family", icon: UsersThree },
  { id: "director", label: "Director / Executive", inverse: "Corporate Entity / Company", category: "Corporate", icon: Briefcase },
  { id: "company", label: "Corporate Entity / Company", inverse: "Director / Executive", category: "Corporate", icon: Buildings },
  { id: "partner", label: "Business Partner", inverse: "Business Partner", category: "Corporate", icon: Briefcase },
  { id: "employee", label: "Employee / Staff", inverse: "Employer / Company", category: "Corporate", icon: User },
  { id: "employer", label: "Employer / Company", inverse: "Employee / Staff", category: "Corporate", icon: Buildings },
  { id: "referred_by", label: "Referred By / Introducer", inverse: "Referred Client", category: "Referral", icon: ShareNetwork },
  { id: "referred_client", label: "Referred Client", inverse: "Referred By / Introducer", category: "Referral", icon: ShareNetwork },
  { id: "other", label: "Other Affiliation", inverse: "Other Affiliation", category: "Other", icon: UsersThree },
];

export function getInverseRelationship(typeLabel) {
  const match = RELATIONSHIP_TYPES.find((r) => r.label === typeLabel || r.id === typeLabel);
  return match ? match.inverse : "Related Contact";
}

export default function ClientRelationshipsModal({
  isOpen,
  onClose = () => {},
  currentClient,
  onRelationshipAdded,
}) {
  const clients = useAppStore((s) => s.clients ?? []);
  const updateClient = useAppStore((s) => s.updateClient);

  const [search, setSearch] = useState("");
  const [selectedTargetClient, setSelectedTargetClient] = useState(null);
  const [relationshipType, setRelationshipType] = useState(RELATIONSHIP_TYPES[0].label);
  const [notes, setNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSelectOpen, setIsSelectOpen] = useState(false);
  const selectDropdownRef = useRef(null);

  // Close select on outside click
  useEffect(() => {
    if (!isSelectOpen) return;
    const handleClick = (e) => {
      if (selectDropdownRef.current && !selectDropdownRef.current.contains(e.target)) {
        setIsSelectOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [isSelectOpen]);

  // Escape key listener for modal
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  // Filter out current client and already linked clients
  const existingLinkedIds = useMemo(() => {
    const rels = currentClient?.relationships || currentClient?.data?.relationships || [];
    return new Set(rels.map((r) => String(r.relatedClientId || r.clientId)));
  }, [currentClient]);

  const candidateClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (clients || [])
      .filter((c) => c && c.id && String(c.id) !== String(currentClient?.id))
      .filter((c) => !existingLinkedIds.has(String(c.id)))
      .filter((c) => {
        if (!q) return true;
        const name = (c.name || c.displayName || c.fullName || "").toLowerCase();
        const clientNo = (c.clientNumber || c.clientNo || "").toLowerCase();
        const phone = (c.phone || c.alternatePhone || c.mobile || "").toLowerCase();
        const email = (c.email || "").toLowerCase();
        const city = (c.city || "").toLowerCase();
        return (
          name.includes(q) ||
          clientNo.includes(q) ||
          phone.includes(q) ||
          email.includes(q) ||
          city.includes(q)
        );
      })
      .slice(0, 8);
  }, [clients, currentClient?.id, existingLinkedIds, search]);

  if (!isOpen || !currentClient) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedTargetClient) return;

    setIsSubmitting(true);
    try {
      const inverseType = getInverseRelationship(relationshipType);
      const relationshipId = crypto.randomUUID();
      const timestamp = new Date().toISOString();

      // 1. Update Current Client
      const currentRels = Array.isArray(currentClient.relationships)
        ? [...currentClient.relationships]
        : Array.isArray(currentClient.data?.relationships)
        ? [...currentClient.data.relationships]
        : [];

      const newRelForCurrent = {
        id: relationshipId,
        relatedClientId: selectedTargetClient.id,
        relationshipType,
        notes: notes.trim(),
        createdAt: timestamp,
      };

      const updatedCurrentRels = [
        ...currentRels.filter((r) => String(r.relatedClientId) !== String(selectedTargetClient.id)),
        newRelForCurrent,
      ];

      // 2. Update Target Client
      const targetRels = Array.isArray(selectedTargetClient.relationships)
        ? [...selectedTargetClient.relationships]
        : Array.isArray(selectedTargetClient.data?.relationships)
        ? [...selectedTargetClient.data.relationships]
        : [];

      const newRelForTarget = {
        id: crypto.randomUUID(),
        relatedClientId: currentClient.id,
        relationshipType: inverseType,
        notes: notes.trim(),
        createdAt: timestamp,
      };

      const updatedTargetRels = [
        ...targetRels.filter((r) => String(r.relatedClientId) !== String(currentClient.id)),
        newRelForTarget,
      ];

      // 3. Persist both clients to SQLite & Zustand store
      await updateClient(currentClient.id, {
        relationships: updatedCurrentRels,
        data: {
          ...(currentClient.data || {}),
          relationships: updatedCurrentRels,
        },
      });

      await updateClient(selectedTargetClient.id, {
        relationships: updatedTargetRels,
        data: {
          ...(selectedTargetClient.data || {}),
          relationships: updatedTargetRels,
        },
      });

      if (typeof onRelationshipAdded === "function") {
        onRelationshipAdded(newRelForCurrent);
      }

      onClose();
    } catch (err) {
      console.error("[ClientRelationshipsModal] Failed to link relationship:", err);
      showToast("Failed to link relationship: " + (err.message || "Unknown error"), "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const currentClientName = currentClient.name || currentClient.displayName || "Client";

  const modalJsx = (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-xl border border-border bg-card shadow-2xl overflow-hidden flex flex-col"
        style={{ backgroundColor: "hsl(var(--card, 222 47% 11%))" }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <UsersThree size={18} weight="bold" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-foreground">Link Relationship / Household</h2>
              <p className="text-xs text-muted-foreground">
                Connect family members, spouses, or business affiliations to{" "}
                <span className="font-semibold text-foreground">{currentClientName}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer border-none bg-transparent"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body Form */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {/* Step 1: Select Target Client */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground">
              1. Select Contact or Household Member <span className="text-primary">*</span>
            </label>

            {selectedTargetClient ? (
              <div className="flex items-center justify-between p-3 rounded-lg border border-primary/30 bg-primary/5">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/15 text-primary font-bold text-xs">
                    {(selectedTargetClient.name || selectedTargetClient.displayName || "U").slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-foreground">
                      {selectedTargetClient.name || selectedTargetClient.displayName}
                    </h4>
                    <p className="text-xs text-muted-foreground">
                      {selectedTargetClient.clientNumber || "Client"} • {formatPhoneNumber(selectedTargetClient.phone) || selectedTargetClient.email || "No phone"}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedTargetClient(null)}
                  className="text-xs text-muted-foreground hover:text-primary underline cursor-pointer bg-transparent border-none"
                >
                  Change
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="relative">
                  <MagnifyingGlass size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search by client name, phone, email, city..."
                    className="w-full h-9 pl-9 pr-3 rounded-lg border border-border bg-background text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                    autoFocus
                  />
                </div>

                <div className="max-h-48 overflow-y-auto rounded-lg border border-border divide-y divide-border/60 bg-background/50">
                  {candidateClients.length === 0 ? (
                    <div className="p-4 text-center text-xs text-muted-foreground">
                      {search ? "No matching contacts found." : "Type a name to search existing clients."}
                    </div>
                  ) : (
                    candidateClients.map((cand) => {
                      const name = cand.name || cand.displayName || "Unknown";
                      return (
                        <button
                          key={cand.id}
                          type="button"
                          onClick={() => setSelectedTargetClient(cand)}
                          className="w-full flex items-center justify-between p-2.5 text-left hover:bg-muted/40 transition-colors cursor-pointer bg-transparent border-none"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-muted text-foreground font-semibold text-xs">
                              {name.slice(0, 2).toUpperCase()}
                            </div>
                            <div className="truncate">
                              <span className="text-xs font-semibold text-foreground block truncate">{name}</span>
                              <span className="text-[11px] text-muted-foreground block truncate">
                                {cand.clientNumber || formatPhoneNumber(cand.phone) || cand.email || "Contact"}
                              </span>
                            </div>
                          </div>
                          <span className="text-[11px] font-medium text-primary shrink-0 pl-2">Select →</span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Step 2: Relationship Type */}
          <div className="space-y-1.5" ref={selectDropdownRef}>
            <label className="text-xs font-semibold text-foreground">
              2. Relationship to {currentClientName} <span className="text-primary">*</span>
            </label>

            <div className="relative">
              <button
                type="button"
                onClick={() => setIsSelectOpen((o) => !o)}
                className="w-full h-9 px-3 rounded-lg border border-border bg-background flex items-center justify-between text-xs text-foreground cursor-pointer hover:bg-muted/20 transition-colors"
              >
                <span className="font-medium">{relationshipType}</span>
                <CaretDown size={14} className="text-muted-foreground" />
              </button>

              {isSelectOpen && (
                <div
                  className="absolute left-0 right-0 top-full mt-1 rounded-lg border border-border bg-card shadow-2xl p-1 z-50 max-h-60 overflow-y-auto"
                  style={{ backgroundColor: "hsl(var(--card, 222 47% 11%))" }}
                >
                  {RELATIONSHIP_TYPES.map((type) => {
                    const isSelected = relationshipType === type.label;
                    const Icon = type.icon;
                    return (
                      <button
                        key={type.id}
                        type="button"
                        onClick={() => {
                          setRelationshipType(type.label);
                          setIsSelectOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-md text-xs transition-colors cursor-pointer border-none ${
                          isSelected
                            ? "bg-primary/10 text-primary font-semibold"
                            : "text-foreground hover:bg-muted bg-transparent"
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <Icon size={14} className={isSelected ? "text-primary" : "text-muted-foreground"} />
                          <span>{type.label}</span>
                        </div>
                        {isSelected && <Check size={14} weight="bold" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <p className="text-[11px] text-muted-foreground flex items-center gap-1.5">
              <Lightbulb size={13} weight="fill" className="text-amber-400 shrink-0" />
              <span>
                Inverse relationship on {selectedTargetClient ? (selectedTargetClient.name || selectedTargetClient.displayName) : "their"} profile will automatically be set to:{" "}
                <strong className="text-foreground">{getInverseRelationship(relationshipType)}</strong>.
              </span>
            </p>
          </div>

          {/* Step 3: Optional Notes */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground">3. Notes / Remarks (Optional)</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Joint policyholder, Co-signer, Dependent on motor cover..."
              className="w-full h-8 px-3 rounded-lg border border-border bg-background text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>

          {/* Footer Buttons */}
          <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3.5 rounded-lg border border-border bg-background hover:bg-muted text-xs font-medium text-foreground cursor-pointer transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!selectedTargetClient || isSubmitting}
              className="h-8 px-4 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold shadow-sm transition-all cursor-pointer border-none disabled:opacity-40"
            >
              {isSubmitting ? "Linking..." : "Link Relationship"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalJsx, document.body) : modalJsx;
}
