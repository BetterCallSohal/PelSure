// src/utils/desktopNotification.js — Zero-Cloud OS Desktop Push & Audio Chime Service
import { dbGetSettings } from "../db/queries.ts";

/**
 * Request OS / Webview Notification permission
 */
export async function requestNotificationPermission() {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }
  if (Notification.permission === "granted") {
    return "granted";
  }
  if (Notification.permission !== "denied") {
    try {
      const perm = await Notification.requestPermission();
      return perm;
    } catch {
      return "denied";
    }
  }
  return Notification.permission;
}

/**
 * Synthesize a clean, enterprise-grade dual-frequency harmonic chime via Web Audio API.
 * 100% offline, zero external file dependencies, ultra-low latency.
 */
export function playNotificationSound(type = "default") {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gainNode = ctx.createGain();

    if (type === "urgent" || type === "warning") {
      // Urgent tone: 784Hz (G5) -> 1046.5Hz (C6)
      osc1.frequency.setValueAtTime(784, now);
      osc2.frequency.setValueAtTime(1046.5, now);
    } else {
      // Pleasant chime: 880Hz (A5) & 1318.5Hz (E6)
      osc1.frequency.setValueAtTime(880, now);
      osc2.frequency.setValueAtTime(1318.5, now + 0.08);
    }

    osc1.type = "sine";
    osc2.type = "triangle";

    gainNode.gain.setValueAtTime(0, now);
    gainNode.gain.linearRampToValueAtTime(0.2, now + 0.03);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, now + 0.7);

    osc1.connect(gainNode);
    osc2.connect(gainNode);
    gainNode.connect(ctx.destination);

    osc1.start(now);
    osc2.start(now + 0.04);
    osc1.stop(now + 0.7);
    osc2.stop(now + 0.7);

    setTimeout(() => {
      try {
        ctx.close();
      } catch {}
    }, 1000);
  } catch (err) {
    console.debug("[NotificationSound] AudioContext autoplay blocked or unavailable:", err);
  }
}

/**
 * Dispatches an OS-level desktop push notification & sound alert based on settings.
 */
export async function triggerDesktopNotification({
  title,
  body,
  icon,
  tag,
  onClick,
  sound = true,
  settings: directSettings = null,
}) {
  let settings = directSettings;
  if (!settings) {
    try {
      settings = (await dbGetSettings()) || {};
    } catch {
      settings = {};
    }
  }

  // 1. Play Sound Alert if enabled in settings
  const shouldPlaySound =
    sound &&
    (settings.soundAlerts === true ||
      (directSettings && directSettings.soundAlerts === true));

  if (shouldPlaySound) {
    playNotificationSound();
  }

  // 2. Check Desktop Push Notification preference (defaults to true)
  const isPushEnabled = settings.desktopPush !== false;
  if (!isPushEnabled) {
    return null;
  }

  // 3. Trigger Native Windows / macOS OS-Level Toast Notification via Rust
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke("send_native_notification", {
      title: String(title || "PelSure Alert"),
      body: String(body || "New business update in PelSure"),
    });
  } catch (tauriErr) {
    console.debug("[DesktopNotification] Native OS toast trigger fallback:", tauriErr);
  }

  if (typeof window === "undefined" || !("Notification" in window)) {
    return null;
  }

  // 4. Also trigger standard Webview Notification as secondary
  let permission = Notification.permission;
  if (permission === "default") {
    permission = await requestNotificationPermission();
  }

  if (permission !== "granted") {
    return null;
  }

  // 5. Construct and display Webview Notification
  try {
    const notif = new Notification(title, {
      body: body || "PelSure Alert",
      icon: icon || "/favicon.ico",
      tag: tag || undefined,
      silent: true, // we handle custom pleasant sound above
    });

    notif.onclick = async () => {
      try {
        window.focus?.();
        // Bring Tauri window to front if running in desktop shell
        const { getCurrentWebviewWindow } = await import("@tauri-apps/api/webviewWindow");
        const appWindow = getCurrentWebviewWindow();
        if (appWindow) {
          await appWindow.unminimize?.();
          await appWindow.show?.();
          await appWindow.setFocus?.();
        }
      } catch {}
      if (typeof onClick === "function") {
        onClick();
      }
      try {
        notif.close();
      } catch {}
    };

    return notif;
  } catch (err) {
    console.debug("[DesktopNotification] Error spawning notification:", err);
    return null;
  }
}
