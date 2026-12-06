import { SearchX } from "lucide-react";

export function EmptyState({
  title = "Không tìm thấy kết quả phù hợp",
  description = "Thử thay đổi từ khóa tìm kiếm hoặc đặt lại bộ lọc để xem đầy đủ dữ liệu.",
  onReset,
  resetLabel = "Đặt lại bộ lọc",
}: {
  title?: string;
  description?: string;
  onReset?: () => void;
  resetLabel?: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-10 px-4">
      <div className="flex h-10 w-10 items-center justify-center rounded-full border border-hairline bg-subtle text-ink-muted mb-3">
        <SearchX size={18} />
      </div>
      <div className="text-sm font-semibold text-ink">{title}</div>
      <p className="text-xs text-ink-muted mt-1 max-w-md">{description}</p>
      {onReset ? (
        <button
          type="button"
          onClick={onReset}
          className="mt-3 inline-flex min-h-[44px] md:min-h-8 items-center justify-center rounded-lg border border-hairline-strong bg-subtle px-3.5 py-1.5 text-xs font-semibold text-ink hover:bg-elevated cursor-pointer"
        >
          {resetLabel}
        </button>
      ) : null}
    </div>
  );
}
