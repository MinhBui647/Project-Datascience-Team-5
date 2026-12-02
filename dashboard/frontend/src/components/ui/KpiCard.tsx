import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface KpiCardProps {
  label: string;
  value: string | number;
  sublabel?: string;
  tone?: "default" | "emerald" | "violet" | "amber" | "rose";
  icon?: ReactNode;
  className?: string;
}

const TONE_DOT: Record<NonNullable<KpiCardProps["tone"]>, string> = {
  default: "bg-neutral-mark",
  emerald: "bg-positive-mark",
  violet: "bg-info-mark",
  amber: "bg-warning-mark",
  rose: "bg-negative-mark",
};

export function KpiCard({
  label,
  value,
  sublabel,
  tone = "default",
  icon,
  className,
}: KpiCardProps) {
  return (
    <div
      className={cn(
        "dash-card px-5 py-4 flex flex-col justify-between gap-2",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2 text-xs text-ink-muted">
        <span className="inline-flex items-center gap-2 font-medium">
          <span className={cn("h-1.5 w-1.5 rounded-full", TONE_DOT[tone])} />
          {label}
        </span>
        {icon}
      </div>
      <div className="font-mono text-2xl font-semibold tracking-tight text-ink tabular-nums">
        {value}
      </div>
      {sublabel ? (
        <div className="text-[11.5px] text-ink-muted leading-snug">{sublabel}</div>
      ) : null}
    </div>
  );
}
