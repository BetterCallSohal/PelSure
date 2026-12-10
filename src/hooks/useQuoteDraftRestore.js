import { useEffect } from "react";
import useAppStore from "../store/useAppStore";

export function useQuoteDraftRestore() {
  const policyDraft    = useAppStore((s) => s.policyDraft);
  const quoteDrafts    = useAppStore((s) => s.quoteDrafts);
  const setPolicyDraft = useAppStore((s) => s.setPolicyDraft);

  useEffect(() => {
    if (!policyDraft?.clientId) return;

    // Starting a fresh quote should not auto-restore an older draft.
    if (policyDraft.forceNewDraftId) return;

    // If the caller asked for a specific saved draft, always hydrate from that draft.
    if (policyDraft.restoredDraftId) {
      const found = Object.values(quoteDrafts).find((d) => String(d.id) === String(policyDraft.restoredDraftId));
      if (found) {
        setPolicyDraft({
          ...policyDraft,
          quoteData: found.quoteData,
          restoredAt: found.savedAt || found.updatedAt || found.createdAt || null,
          savedAt: found.savedAt || null,
          updatedAt: found.updatedAt || null,
        });
        return;
      }
    }

    // If caller already provided quoteData with meaningful content, do not overwrite it.
    if (policyDraft.quoteData && typeof policyDraft.quoteData === "object") {
      const hasContent = Object.values(policyDraft.quoteData).some((v) => {
        if (v === "" || v === false || v === null || v === undefined) return false;
        if (Array.isArray(v)) return v.length > 0;
        if (typeof v === "object") return Object.keys(v).length > 0;
        return true;
      });
      if (hasContent) return;
    }

  }, []); // run only on mount

  return {
    hasSavedDraft: Object.values(quoteDrafts).some(
      (d) => d.clientId === policyDraft?.clientId
    ),
  };
}
