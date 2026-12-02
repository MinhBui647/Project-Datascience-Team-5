import { cn } from "@/lib/cn";

export function LoadingSkeleton({
  rows = 3,
  variant = "cards",
  className,
}: {
  rows?: number;
  variant?: "cards" | "predictor" | "overview" | "table";
  className?: string;
}) {
  if (variant === "predictor") {
    return (
      <div className={cn("space-y-5 animate-pulse", className)}>
        <div className="h-44 rounded-xl border border-hairline bg-surface/80" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="h-80 rounded-xl border border-hairline bg-surface/80" />
          <div className="h-80 rounded-xl border border-hairline bg-surface/80" />
        </div>
      </div>
    );
  }

  if (variant === "overview") {
    return (
      <div className={cn("space-y-5 animate-pulse", className)}>
        <div className="h-24 rounded-xl border border-hairline bg-surface/80" />
        <div className="h-96 rounded-xl border border-hairline bg-surface/80" />
        <div className="h-72 rounded-xl border border-hairline bg-surface/80" />
      </div>
    );
  }

  return (
    <div className={cn("space-y-3 animate-pulse", className)}>
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-24 rounded-xl border border-hairline bg-surface/80"
        />
      ))}
    </div>
  );
}
