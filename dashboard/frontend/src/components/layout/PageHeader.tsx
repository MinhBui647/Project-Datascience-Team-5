import type { ReactNode } from "react";

export function PageHeader({
  title,
  description,
  badges,
  rightSlot,
}: {
  title: string;
  description: string;
  badges?: ReactNode;
  rightSlot?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 pb-1">
      <div className="space-y-1 min-w-0">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-lg sm:text-xl font-bold tracking-tight text-ink">
            {title}
          </h1>
          {badges}
        </div>
        <p className="text-xs sm:text-sm text-ink-muted leading-relaxed">
          {description}
        </p>
      </div>
      {rightSlot ? <div className="flex items-center gap-2 shrink-0">{rightSlot}</div> : null}
    </div>
  );
}
