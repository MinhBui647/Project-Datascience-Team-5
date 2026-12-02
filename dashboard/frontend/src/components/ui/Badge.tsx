import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export type BadgeTone = "neutral" | "positive" | "negative" | "warning" | "info";

const TONE_CLS: Record<BadgeTone, string> = {
  neutral: "bg-neutral-bg text-neutral-ink border-neutral-border",
  positive: "bg-positive-bg text-positive-ink border-positive-border",
  negative: "bg-negative-bg text-negative-ink border-negative-border",
  warning: "bg-warning-bg text-warning-ink border-warning-border",
  info: "bg-info-bg text-info-ink border-info-border",
};

export function Badge({
  children,
  tone = "neutral",
  size = "md",
  className,
}: {
  children: ReactNode;
  tone?: BadgeTone;
  size?: "sm" | "md";
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-[5px] border font-medium whitespace-nowrap",
        size === "sm" ? "px-1.5 py-0.5 text-[10.5px]" : "px-2 py-0.5 text-[11px]",
        TONE_CLS[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
