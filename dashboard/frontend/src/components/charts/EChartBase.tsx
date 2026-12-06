"use client";

import { useEffect, useRef } from "react";
import * as echarts from "echarts";
import type { ECharts, EChartsOption } from "echarts";
import { cn } from "@/lib/cn";
import { useDashboardStore } from "@/stores/useDashboardStore";
import {
  CHART_FONT_SANS,
  ensureLabChartTheme,
  LAB_THEME_NAME,
} from "./chartTheme";

// Resolve CSS var(--font-*) into loaded font-family strings for canvas rendering
function resolveChartFonts(value: unknown, styles: CSSStyleDeclaration): unknown {
  if (Array.isArray(value)) return value.map((item) => resolveChartFonts(item, styles));
  if (!value || typeof value !== "object" || Object.getPrototypeOf(value) !== Object.prototype) {
    return value;
  }
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      key === "fontFamily" && typeof item === "string"
        ? item.replace(/var\((--[\w-]+)\),?\s*/g, (_, token: string) => {
            const font = styles.getPropertyValue(token).trim();
            return font ? `${font}, ` : "";
          })
        : resolveChartFonts(item, styles),
    ]),
  );
}

export interface EChartBaseProps {
  option: EChartsOption | null;
  height?: number;
  className?: string;
  notMerge?: boolean;
  renderer?: "svg" | "canvas";
  onReady?: (instance: ECharts) => void;
  onEvents?: Record<string, ((params: unknown) => void) | undefined>;
  ariaLabel?: string;
}

export function EChartBase({
  option,
  height = 340,
  className,
  notMerge = true,
  renderer = "svg",
  onReady,
  onEvents,
  ariaLabel,
}: EChartBaseProps) {
  const theme = useDashboardStore((s) => s.theme);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<ECharts | null>(null);
  const eventsRef = useRef(onEvents);
  const onReadyRef = useRef(onReady);

  useEffect(() => {
    eventsRef.current = onEvents;
  }, [onEvents]);

  useEffect(() => {
    onReadyRef.current = onReady;
  }, [onReady]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    ensureLabChartTheme(echarts);
    const dpr = typeof window !== "undefined" ? Math.max(window.devicePixelRatio || 1, 2) : 2;
    const instance = echarts.init(el, LAB_THEME_NAME, {
      renderer,
      ...(renderer === "canvas" ? { devicePixelRatio: dpr } : {}),
    });
    chartRef.current = instance;
    onReadyRef.current?.(instance);

    let rafId: number | null = null;
    const ro = new ResizeObserver(() => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        if (chartRef.current && !chartRef.current.isDisposed()) {
          chartRef.current.resize();
        }
      });
    });
    ro.observe(el);

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      ro.disconnect();
      if (!instance.isDisposed()) instance.dispose();
      if (chartRef.current === instance) chartRef.current = null;
    };
  }, [renderer]);

  useEffect(() => {
    const instance = chartRef.current;
    if (!instance || instance.isDisposed()) return;
    if (!option) {
      instance.clear();
      return;
    }
    const styles = getComputedStyle(containerRef.current!);
    const defaultTextColor = theme === "dark" ? "#B6C2CF" : "#334155";
    const resolved = resolveChartFonts(
      {
        ...option,
        ...(window.matchMedia("(prefers-reduced-motion: reduce)").matches ? { animation: false } : {}),
        textStyle: {
          color: defaultTextColor,
          fontSize: 12,
          fontFamily: CHART_FONT_SANS,
          ...(option.textStyle ?? {}),
        },
      },
      styles,
    ) as EChartsOption;

    instance.setOption(resolved, { notMerge, lazyUpdate: false });

    let cancelled = false;
    void document.fonts.ready.then(() => {
      if (!cancelled && !instance.isDisposed()) instance.resize();
    });
    return () => {
      cancelled = true;
    };
  }, [option, notMerge, theme]);

  const eventNamesKey = onEvents ? Object.keys(onEvents).sort().join("|") : "";
  useEffect(() => {
    const instance = chartRef.current;
    if (!instance || instance.isDisposed() || !eventNamesKey) return;

    const names = eventNamesKey.split("|").filter(Boolean);
    const bound: Array<{ name: string; handler: (params: unknown) => void }> = [];

    for (const name of names) {
      const handler = (params: unknown) => {
        eventsRef.current?.[name]?.(params);
      };
      instance.on(name, handler);
      bound.push({ name, handler });
    }

    return () => {
      if (instance.isDisposed()) return;
      for (const { name, handler } of bound) {
        instance.off(name, handler);
      }
    };
  }, [eventNamesKey]);

  return (
    <div
      ref={containerRef}
      role={ariaLabel ? "img" : undefined}
      aria-label={ariaLabel}
      style={{ height: `${height}px` }}
      className={cn("w-full select-none", className)}
    />
  );
}
