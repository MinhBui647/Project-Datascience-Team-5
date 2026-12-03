import type * as echarts from "echarts";

export const CHART_FONT_SANS =
  '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
export const CHART_FONT_MONO =
  '"JetBrains Mono", "IBM Plex Mono", Consolas, monospace';

export const SERIES_PALETTE = [
  "#10B981",
  "#8B5CF6",
  "#F59E0B",
  "#38BDF8",
  "#F43F5E",
  "#94A3B8",
] as const;

export interface LabChartPalette {
  canvas: string;
  surface: string;
  subtle: string;
  hairline: string;
  borderStrong: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  emerald: string;
  violet: string;
  amber: string;
  rose: string;
  sky: string;
  neutral: string;
}

export function getLabPalette(mode: "dark" | "light"): LabChartPalette {
  if (mode === "dark") {
    return {
      canvas: "#0B1118",
      surface: "#121923",
      subtle: "#192230",
      hairline: "rgba(240, 246, 252, 0.09)",
      borderStrong: "rgba(240, 246, 252, 0.17)",
      textPrimary: "#F0F6FC",
      textSecondary: "#B6C2CF",
      textMuted: "#8492A6",
      emerald: "#10B981",
      violet: "#8B5CF6",
      amber: "#F59E0B",
      rose: "#F43F5E",
      sky: "#38BDF8",
      neutral: "#8492A6",
    };
  }
  return {
    canvas: "#F5F7FB",
    surface: "#FFFFFF",
    subtle: "#EFF3F8",
    hairline: "#E2E8F0",
    borderStrong: "#CBD5E1",
    textPrimary: "#0F172A",
    textSecondary: "#334155",
    textMuted: "#64748B",
    emerald: "#059669",
    violet: "#7C3AED",
    amber: "#D97706",
    rose: "#E11D48",
    sky: "#0284C7",
    neutral: "#64748B",
  };
}

export function getHeatmapLabelColor(
  normalizedRatio: number,
  mode: "dark" | "light",
): string {
  if (mode === "dark") {
    return normalizedRatio >= 0.55 ? "#0B1118" : "#F0F6FC";
  }
  return normalizedRatio >= 0.42 ? "#FFFFFF" : "#0F172A";
}

export function getLabTooltipStyle(mode: "dark" | "light") {
  if (mode === "dark") {
    return {
      backgroundColor: "#192230",
      borderColor: "rgba(240, 246, 252, 0.17)",
      borderWidth: 1,
      confine: true,
      padding: [10, 12] as [number, number],
      textStyle: {
        color: "#F0F6FC",
        fontSize: 12,
        fontFamily: CHART_FONT_SANS,
      },
      extraCssText:
        "box-shadow: 0 8px 24px rgba(0, 0, 0, 0.36); border-radius: 8px; max-width: 320px; white-space: normal;",
    };
  }
  return {
    backgroundColor: "#FFFFFF",
    borderColor: "#CBD5E1",
    borderWidth: 1,
    confine: true,
    padding: [10, 12] as [number, number],
    textStyle: {
      color: "#0F172A",
      fontSize: 12,
      fontFamily: CHART_FONT_SANS,
    },
    extraCssText:
      "box-shadow: 0 8px 24px rgba(15, 23, 42, 0.10); border-radius: 8px; max-width: 320px; white-space: normal;",
  };
}

let themeRegistered = false;
export const LAB_THEME_NAME = "khdl-forecast-lab";

export function ensureLabChartTheme(echartsApi: typeof echarts): void {
  if (themeRegistered) return;
  echartsApi.registerTheme(LAB_THEME_NAME, {
    backgroundColor: "transparent",
    textStyle: { fontFamily: CHART_FONT_SANS, fontSize: 12 },
    animationDuration: 360,
    animationDurationUpdate: 260,
    animationEasing: "cubicInOut",
  });
  themeRegistered = true;
}

export function escapeHtml(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
