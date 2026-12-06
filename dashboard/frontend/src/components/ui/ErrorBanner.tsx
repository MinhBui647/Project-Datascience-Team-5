import { AlertTriangle } from "lucide-react";

export function ErrorBanner({
  title = "Không thể tải dữ liệu",
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="rounded-xl border border-negative-border bg-negative-bg px-5 py-4 text-sm text-negative-ink flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-start gap-3">
        <AlertTriangle size={18} className="mt-0.5 shrink-0" />
        <div>
          <div className="font-semibold">{title}</div>
          <div className="text-xs opacity-90 mt-0.5">{message}</div>
        </div>
      </div>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex min-h-[44px] md:min-h-8 items-center justify-center rounded-lg border border-negative-border bg-surface px-3.5 py-1.5 text-xs font-medium text-ink hover:bg-subtle cursor-pointer"
        >
          Thử lại
        </button>
      ) : null}
    </div>
  );
}
