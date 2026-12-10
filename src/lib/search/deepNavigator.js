// src/lib/search/deepNavigator.js — PelSure Universal Deep-Focus Navigator
import useAppStore from "../../store/useAppStore";
import useAuthStore from "../../store/useAuthStore";

/**
 * Attaches a spotlight pulse glow to a DOM element and smoothly centers it in viewport.
 * Automatically cleans up glow styles after 2.5 seconds.
 */
export function spotlightElement(elementId) {
  if (!elementId) return;

  const trySpotlight = () => {
    const el =
      document.getElementById(elementId) ||
      document.querySelector(`[data-tour-id="${elementId}"]`) ||
      document.querySelector(`[data-omni-id="${elementId}"]`);

    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });

      // Visual spotlight accent pulse
      el.classList.add(
        "ring-2",
        "ring-primary",
        "ring-offset-2",
        "ring-offset-background",
        "animate-pulse"
      );

      setTimeout(() => {
        el.classList.remove(
          "ring-2",
          "ring-primary",
          "ring-offset-2",
          "ring-offset-background",
          "animate-pulse"
        );
      }, 2500);
      return true;
    }
    return false;
  };

  // Immediate attempt
  if (!trySpotlight()) {
    // Staggered attempts to allow React page transition and tab mounting
    const t1 = setTimeout(trySpotlight, 60);
    const t2 = setTimeout(trySpotlight, 180);
    const t3 = setTimeout(trySpotlight, 420);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }
}

/**
 * Universal Deep Navigator for PelSure Omni-Search.
 * Handles instant page routing, subtab switching, action triggers, and spotlight glow.
 */
export function deepNavigate(item, context = {}) {
  if (!item) return;

  const {
    setActivePage,
    onClose,
    setViewingClient,
    setSelectedClient,
    setViewingPolicy,
    setClientBreadcrumbSource,
    setClientViewTab,
    setContextData,
  } = context;

  // 1. Direct Actions
  if (item.action) {
    switch (item.action) {
      case "NEW_CLIENT":
        setActivePage?.("NewClient");
        onClose?.();
        return;

      case "NEW_QUOTE":
        setActivePage?.("AutoQuote");
        onClose?.();
        return;

      case "RECORD_PAYMENT":
        setActivePage?.("CashReceipts");
        window.dispatchEvent(new CustomEvent("pelsure-open-payment-modal"));
        onClose?.();
        return;

      case "RECONCILE_STATEMENT":
        setActivePage?.("CashReceipts");
        window.dispatchEvent(new CustomEvent("pelsure-open-reconcile-modal"));
        onClose?.();
        return;

      case "EXPORT_ACCOUNTING":
        setActivePage?.("CashReceipts");
        window.dispatchEvent(new CustomEvent("pelsure-open-export-modal"));
        onClose?.();
        return;

      case "EXPORT_GL_CSV":
        setActivePage?.("GeneralLedger");
        window.dispatchEvent(new CustomEvent("pelsure-export-gl-csv"));
        onClose?.();
        return;

      case "EXPORT_TAX_CSV":
        setActivePage?.("TaxInvoices");
        window.dispatchEvent(new CustomEvent("pelsure-export-tax-csv"));
        onClose?.();
        return;

      case "EXPORT_STATUTORY_CSV":
        setActivePage?.("StatutoryDocs");
        window.dispatchEvent(new CustomEvent("pelsure-export-statutory-csv"));
        onClose?.();
        return;

      case "LOCK_APP":
        useAuthStore.getState().lock?.();
        onClose?.();
        return;

      case "TOGGLE_PRIVACY":
        useAuthStore.getState().togglePrivacyMode?.();
        onClose?.();
        return;

      case "TOGGLE_THEME": {
        const isDark = document.documentElement.classList.contains("dark");
        document.documentElement.classList.toggle("dark", !isDark);
        window.dispatchEvent(new CustomEvent("pelsure-theme-toggle", { detail: { dark: !isDark } }));
        onClose?.();
        return;
      }

      case "SHOW_HELP":
        if (item.helpText) {
          useAppStore.getState().showNotification?.(item.helpText, "info");
        }
        onClose?.();
        return;

      default:
        break;
    }
  }

  // 2. Navigation by Page
  if (item.page) {
    setActivePage?.(item.page);
  }

  // 3. Tab Switching Events with Staggered Retries (Agency Studio, Settings, etc.)
  if (item.tab) {
    if (typeof window !== "undefined") {
      window.__pelsure_target_tab = item.tab;
    }
    const tabDetail = { detail: { tabId: item.tab } };
    const dispatchTab = () => {
      window.dispatchEvent(new CustomEvent("pelsure-navigate-tab", tabDetail));
      window.dispatchEvent(new CustomEvent("pelsure-tab-switch", tabDetail));
      window.dispatchEvent(new CustomEvent("ai-navigate-tab", tabDetail));
    };
    dispatchTab();
    setTimeout(dispatchTab, 50);
    setTimeout(dispatchTab, 150);
    setTimeout(dispatchTab, 300);
    setTimeout(dispatchTab, 500);
  }

  // 4. Subtab Switching Events with Staggered Retries (Statutory Docs, Policy Transactions, etc.)
  if (item.subtab) {
    if (typeof window !== "undefined") {
      window.__pelsure_target_subtab = item.subtab;
    }
    const subtabDetail = { detail: { subtabId: item.subtab } };
    const dispatchSubtab = () => {
      window.dispatchEvent(new CustomEvent("pelsure-subtab-switch", subtabDetail));
    };
    dispatchSubtab();
    setTimeout(dispatchSubtab, 50);
    setTimeout(dispatchSubtab, 150);
    setTimeout(dispatchSubtab, 300);
    setTimeout(dispatchSubtab, 500);
  }

  // 5. Deep Control Auto-Scroll and Spotlight Glow
  if (item.elementId) {
    useAppStore.getState().setHighlightedElement?.(item.elementId);
    spotlightElement(item.elementId);
  }

  // 6. Registry Records (Clients, Policies, Claims, Quotes, Renewals, Commissions, Transactions)
  if (item.type === "Client" || item.type === "Linked" || item.type === "Household") {
    const clients = useAppStore.getState().clients || [];
    const clientObj = clients.find((c) => String(c.id) === String(item.id)) || item;
    setViewingClient?.(item.id);
    if (clientObj && setSelectedClient) setSelectedClient(clientObj);
    setClientBreadcrumbSource?.("Clients");
    setClientViewTab?.("overview");
    setActivePage?.("ClientView");
  } else if (item.type === "Policy") {
    const policies = useAppStore.getState().policies || [];
    const clients = useAppStore.getState().clients || [];
    const policyObj = policies.find((p) => String(p.id) === String(item.id)) || item;
    if (policyObj) {
      if (policyObj.clientId) {
        setViewingClient?.(policyObj.clientId);
        const clientObj = clients.find((c) => String(c.id) === String(policyObj.clientId));
        if (clientObj && setSelectedClient) setSelectedClient(clientObj);
      }
      setViewingPolicy?.(policyObj);
      setClientViewTab?.("policies");
      setActivePage?.("ClientView");
    }
  } else if (item.type === "Transaction" || item.badge === "Receipt" || item.badge === "Payment") {
    setActivePage?.("CashReceipts");
    if (typeof window !== "undefined") {
      window.__pelsure_target_subtab = "all";
    }
    const dispatchSub = () => {
      window.dispatchEvent(
        new CustomEvent("pelsure-subtab-switch", {
          detail: { subtabId: "all" },
        })
      );
    };
    dispatchSub();
    setTimeout(dispatchSub, 60);
    setTimeout(dispatchSub, 180);
    setTimeout(dispatchSub, 350);

    if (item.id) {
      spotlightElement(`tx-row-${item.id}`);
    }
  } else if (item.type === "Tax Invoice" || item.badge === "Tax Invoice") {
    setActivePage?.("TaxInvoices");
  } else if (item.type === "Claim") {
    setClientViewTab?.("claims");
    setActivePage?.("ClaimTransactions");
  } else if (item.type === "Quote") {
    const quoteStore = useAppStore.getState().quoteDrafts || [];
    const quoteObj = quoteStore.find((q) => String(q.id) === String(item.id));
    if (quoteObj) {
      useAppStore.getState().setPolicyDraft?.(quoteObj);
      const pType = (quoteObj.policyType || "").toLowerCase();
      if (pType.includes("business") || pType.includes("commercial")) {
        setActivePage?.("CommercialLines");
      } else if (
        pType.includes("auto") ||
        pType.includes("motor") ||
        pType.includes("dwelling") ||
        pType.includes("home")
      ) {
        setActivePage?.("AutoQuote");
      } else {
        setActivePage?.("GenericQuote");
      }
    } else {
      setActivePage?.("Quotes");
    }
  } else if (item.type === "Renewal") {
    setActivePage?.("Renewals");
  } else if (item.type === "Commission") {
    setActivePage?.("CommissionOverview");
  } else if (item.type === "Follow-up") {
    setActivePage?.("FollowupsAll");
  }

  onClose?.();
}
