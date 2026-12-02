import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface RuledKpiItem {
  label: string;
  value: string | number;
  sublabel?: string;
  tone?: "default" | "emerald" | "violet" | "amber" | "rose";
  extra?: ReactNode;
}

const DOT_CLS: Record<NonNullable<RuledKpiItem["tone"]>, string> = {
  default: "bg-neutral-mark",
  emerald: "bg-positive-mark",
  violet: "bg-info-mark",
  amber: "bg-warning-mark",
  rose: "bg-negative-mark",
};

export function RuledKpiStrip({
  items,
  className,
}: {
  items: RuledKpiItem[];
  className?: string;
}) {
  return (
    <div
      className={cn(
        "dash-card grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-hairline",
        className,
      )}
    >
      {items.map((item) => (
        <div key={item.label} className="px-5 py-4 flex flex-col justify-between gap-1.5">
          <div className="flex items-center justify-between gap-2 text-xs text-ink-muted">
            <span className="inline-flex items-center gap-2 font-medium">
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full shrink-0",
                  DOT_CLS[item.tone ?? "default"],
                )}
              />
              {item.label}
            </span>
            {item.extra}
          </div>
          <div className="font-mono text-2xl font-bold tracking-tight text-ink tabular-nums">
            {item.value}
          </div>
          {item.sublabel ? (
            <div className="text-[11.5px] text-ink-muted leading-snug">
              {item.sublabel}
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}
