export function showToast(message, type = "error") {
  try {
    const globalStore = typeof window !== "undefined" ? window.__pelsure_store__ : null;
    if (globalStore && typeof globalStore.getState?.().showNotification === "function") {
      globalStore.getState().showNotification(message, type);
    } else {
      import("../store/useAppStore")
        .then(({ default: useAppStore }) => {
          if (typeof window !== "undefined") {
            window.__pelsure_store__ = useAppStore;
          }
          useAppStore.getState?.().showNotification?.(message, type);
        })
        .catch(() => {});
    }
  } catch {}

  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent("pelsure-toast", {
        detail: { message, type },
      })
    );
  }
}
