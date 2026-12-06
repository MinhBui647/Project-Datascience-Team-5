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
  emeraldText: string;
  violet: string;
  violetText: string;
  amber: string;
  rose: string;
  roseText: string;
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
      textMuted: "#94A3B8",
      emerald: "#10B981",
      emeraldText: "#34D399",
      violet: "#8B5CF6",
      violetText: "#A78BFA",
      amber: "#F59E0B",
      rose: "#F43F5E",
      roseText: "#FB7185",
      sky: "#38BDF8",
      neutral: "#94A3B8",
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
    textMuted: "#475569",
    emerald: "#059669",
    emeraldText: "#065F46",
    violet: "#7C3AED",
    violetText: "#6D28D9",
    amber: "#D97706",
    rose: "#E11D48",
    roseText: "#BE123C",
    sky: "#0284C7",
    neutral: "#475569",
  };
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.trim().replace(/^#/, "");
  if (clean.length === 3) {
    const r = parseInt(clean[0]! + clean[0]!, 16);
    const g = parseInt(clean[1]! + clean[1]!, 16);
    const b = parseInt(clean[2]! + clean[2]!, 16);
    return [r, g, b];
  }
  const full = clean.padEnd(6, "0").slice(0, 6);
  return [
    parseInt(full.slice(0, 2), 16) || 0,
    parseInt(full.slice(2, 4), 16) || 0,
    parseInt(full.slice(4, 6), 16) || 0,
  ];
}

function toHexByte(n: number): string {
  return Math.max(0, Math.min(255, Math.round(n)))
    .toString(16)
    .padStart(2, "0");
}

function relativeLuminance(hex: string): number {
  const [r8, g8, b8] = parseHexRgb(hex);
  const toLin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLin(r8) + 0.7152 * toLin(g8) + 0.0722 * toLin(b8);
}

/**
 * Linearly interpolates a hex color ramp at normalized ratio in [0, 1].
 */
export function interpolateHex(stops: readonly string[], ratio: number): string {
  if (stops.length === 0) return "#0F172A";
  if (stops.length === 1) return stops[0]!;
  const t = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
  const scaled = t * (stops.length - 1);
  const idx = Math.min(stops.length - 2, Math.floor(scaled));
  const localT = scaled - idx;
  const [r1, g1, b1] = parseHexRgb(stops[idx]!);
  const [r2, g2, b2] = parseHexRgb(stops[idx + 1]!);
  return `#${toHexByte(r1 + (r2 - r1) * localT)}${toHexByte(g1 + (g2 - g1) * localT)}${toHexByte(b1 + (b2 - b1) * localT)}`;
}

/**
 * Selects high-contrast foreground text color (`>= 4.5:1` WCAG AA) for any cell background hex.
 */
export function getReadableTextOnBg(
  bgHex: string,
  theme: "dark" | "light" = "light",
): string {
  const bgL = relativeLuminance(bgHex);
  const darkInk = theme === "dark" ? "#0B1118" : "#0F172A";
  const lightInk = theme === "dark" ? "#F0F6FC" : "#FFFFFF";
  const darkL = relativeLuminance(darkInk);
  const lightL = relativeLuminance(lightInk);

  const contrastDark = (Math.max(bgL, darkL) + 0.05) / (Math.min(bgL, darkL) + 0.05);
  const contrastLight = (Math.max(bgL, lightL) + 0.05) / (Math.min(bgL, lightL) + 0.05);

  if (theme === "light" && bgL > 0.35) return "#0F172A";

  const bestContrast = Math.max(contrastDark, contrastLight);
  if (bestContrast >= 4.5) {
    return contrastDark >= contrastLight ? darkInk : lightInk;
  }

  // Fallback to near-black (#020617, L=0.0014) vs #FFFFFF without ever emitting literal #000000
  const nearBlack = "#020617";
  const nearBlackL = relativeLuminance(nearBlack);
  const contrastNearBlack = (Math.max(bgL, nearBlackL) + 0.05) / (Math.min(bgL, nearBlackL) + 0.05);
  const contrastWhite = 1.05 / (bgL + 0.05);
  return contrastNearBlack >= contrastWhite ? nearBlack : "#FFFFFF";
}

export const HEATMAP_STOPS_DARK = [
  "#131C28",
  "#0F3B36",
  "#065F46",
  "#047857",
  "#34D399",
] as const;
export const HEATMAP_STOPS_LIGHT = [
  "#F1F5F9",
  "#A7F3D0",
  "#34D399",
  "#047857",
  "#065F46",
] as const;

export function getHeatmapLabelColor(
  normalizedRatio: number,
  mode: "dark" | "light",
): string {
  const stops = mode === "dark" ? HEATMAP_STOPS_DARK : HEATMAP_STOPS_LIGHT;
  const bgHex = interpolateHex(stops, normalizedRatio);
  return getReadableTextOnBg(bgHex, mode);
}

/**
 * Auto-flipping ECharts tooltip position callback keeping >= `offset` px away from hovered cell/bar.
 */
export function getSmartTooltipPosition(offset = 16) {
  return (
    point: [number, number],
    _params: unknown,
    _dom: unknown,
    _rect: unknown,
    size: { contentSize: [number, number]; viewSize: [number, number] },
  ): [number, number] => {
    const [mx, my] = point;
    const [tw, th] = size.contentSize;
    const [vw, vh] = size.viewSize;
    const margin = 8;

    let x = mx + offset;
    if (x + tw > vw - margin) {
      x = mx - tw - offset;
    }
    if (x < margin) {
      x = Math.max(margin, Math.min(vw - tw - margin, mx - tw / 2));
    }

    let y = my - th / 2;
    if (y + th > vh - margin) {
      y = my - th - offset;
    }
    if (y < margin) {
      y = Math.min(vh - th - margin, my + offset);
    }

    return [Math.round(x), Math.round(Math.max(margin, y))];
  };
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
