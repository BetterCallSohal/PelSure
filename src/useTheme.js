import { useSettings } from "./SettingsContext";

export function useTheme() {
  const settings = useSettings(); // ✅ no { } destructure

  const isDark = (settings?.theme || "dark") === "dark";

  return {
    isDark,
    ACCENT:  settings?.accentColor || "#00d4e8",
    BG:      isDark ? "#0f1e30" : "#dff2f8",
    CARD:    isDark ? "#1f2937" : "#ffffff",
    CARD2:   isDark ? "#16202e" : "#f0fafd",
    INPUT:   isDark ? "#1f2937" : "#f5fcff",
    BORDER:  isDark ? "#2e3c4e" : "#b8dce8",
    TEXT1:   isDark ? "#f8fafc" : "#0a1a24",
    TEXT2:   isDark ? "#94a3b8" : "#2a5a70",
    TEXT3:   isDark ? "#243447" : "#7aaabb",
    RED:     "#ef4444",
    GREEN:   "#10b981",
    YELLOW:  "#f59e0b",
    ORANGE:  "#f97316",
    PURPLE:  "#8b5cf6",
  };
}