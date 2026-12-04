"use client";

import { AlertTriangle, ArrowRight, Clock, Sparkles } from "lucide-react";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { cn } from "@/lib/cn";
import { useDashboardStore } from "@/stores/useDashboardStore";
import type { ReadinessModuleItem } from "@/types/readiness";

const TARGET_TAB_LABEL: Record<ReadinessModuleItem["target_tab"], string> = {
  predict: "Dự đoán",
  overview: "Giải đấu & CLB",
  lab: "Độ tin cậy AI",
};

function getModuleStatusMeta(
  status: string,
  isExpert: boolean,
): {
  tone: BadgeTone;
  label: string;
} {
  const normalized = status.trim().toUpperCase();
  if (normalized === "READY") {
    return { tone: "positive", label: "✅ Sẵn sàng" };
  }
  if (normalized === "READY_WITH_CONDITIONS") {
    return {
      tone: "warning",
      label: isExpert ? "⚠️ Có điều kiện" : "⚠️ Có lưu ý",
    };
  }
  return { tone: "negative", label: "⛔ Chưa sẵn sàng" };
}

function formatModuleReason(
  modKey: string,
  reason: string,
  isExpert: boolean,
): string {
  if (isExpert) return reason;
  const lower = reason.toLowerCase();

  if (lower.includes("train_from") || modKey === "strength") {
    return "Một số chỉ số nâng cao chỉ áp dụng cho các mùa gần đây khi có đủ dữ liệu thống kê chi tiết.";
  }
  if (
    lower.includes("trục 2") ||
    lower.includes("hai nửa dữ liệu") ||
    modKey === "style"
  ) {
    return "Tạm ẩn chiều lối chơi thứ 2 do chưa ổn định; trang web chỉ hiển thị chiều lối chơi chính và từng chỉ số riêng lẻ.";
  }
  if (
    lower.includes("cần 30") ||
    lower.includes("tỉ lệ đúng") ||
    modKey === "track"
  ) {
    const matchCount = /(\d+)\s+dự đoán/i.exec(reason)?.[1];
    return matchCount
      ? `Chưa đủ 30 trận thực tế (hiện có ${matchCount}/30 trận đã có kết quả) nên tạm khóa bảng điểm chính xác live.`
      : "Chưa đủ 30 trận thực tế nên tạm khóa bảng điểm chính xác live.";
  }
  return reason;
}

export function ModuleStatusGrid({
  modules,
  onNavigateTab,
}: {
  modules: ReadinessModuleItem[];
  onNavigateTab: (tab: ReadinessModuleItem["target_tab"]) => void;
}) {
  const audienceMode = useDashboardStore((s) => s.audienceMode);
  const isExpert = audienceMode === "expert";

  return (
    <section aria-label="Trạng thái 6 mô-đun sản phẩm" className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-base font-bold tracking-tight text-ink">
            Trạng thái sẵn sàng 6 mô-đun
          </h2>
          <p className="text-xs text-ink-muted mt-0.5">
            {isExpert
              ? "Đánh giá điều kiện phát hành, danh sách đặc trưng đầu vào (tô nổi nhóm khuyên dùng) và liên kết chuyển thẳng tới mô-đun tương ứng."
              : "Tình trạng hoạt động của 6 tính năng trên web, câu hỏi bóng đá tương ứng và lưu ý phạm vi sử dụng (nếu có)."}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {modules.map((mod) => {
          const statusMeta = getModuleStatusMeta(mod.status, isExpert);
          const recommendedSet = new Set(mod.recommended);
          const recommendedCount = mod.features.filter((f) =>
            recommendedSet.has(f),
          ).length;

          return (
            <article
              key={mod.key}
              className="dash-card flex flex-col justify-between"
            >
              <div>
                <div className="px-4 py-3.5 border-b border-hairline flex items-start justify-between gap-2.5">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-ink leading-snug">
                      {mod.name}
                    </h3>
                    <p className="text-xs text-ink-muted mt-0.5 leading-relaxed">
                      {mod.question}
                    </p>
                  </div>
                  <Badge size="sm" tone={statusMeta.tone} className="shrink-0">
                    {statusMeta.label}
                  </Badge>
                </div>

                {(mod.reasons.length > 0 || isExpert) ? (
                  <div className="p-4 space-y-3">
                    {mod.reasons.length > 0 ? (
                      <div className="rounded-lg border border-warning-border/70 bg-warning-bg/35 px-3 py-2 space-y-1">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-warning-ink">
                          <AlertTriangle size={12} />
                          <span>
                            {isExpert
                              ? "Điều kiện / Lưu ý áp dụng"
                              : "Lưu ý phạm vi sử dụng"}
                          </span>
                        </div>
                        <ul className="space-y-1 text-xs text-ink-secondary list-disc pl-4">
                          {mod.reasons.map((reason, idx) => (
                            <li key={`${mod.key}-reason-${idx}`}>
                              {formatModuleReason(mod.key, reason, isExpert)}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}

                    {isExpert ? (
                      <>
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-[11px] text-ink-muted">
                            <span className="font-medium">
                              Đặc trưng sử dụng ({mod.features.length})
                            </span>
                            {recommendedCount > 0 ? (
                              <span className="inline-flex items-center gap-1 text-positive-ink font-medium">
                                <Sparkles size={11} />
                                {recommendedCount} khuyên dùng
                              </span>
                            ) : null}
                          </div>

                          {mod.features.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5">
                              {mod.features.map((feat) => {
                                const isRec = recommendedSet.has(feat);
                                return (
                                  <span
                                    key={`${mod.key}-${feat}`}
                                    title={
                                      isRec
                                        ? "Đặc trưng trọng tâm được cổng kiểm định khuyên dùng"
                                        : undefined
                                    }
                                    className={cn(
                                      "inline-flex items-center gap-1 rounded-[5px] border px-1.5 py-0.5 font-mono text-[10.5px] leading-tight",
                                      isRec
                                        ? "border-positive-border bg-positive-bg text-positive-ink font-semibold"
                                        : "border-neutral-border bg-neutral-bg text-ink-secondary",
                                    )}
                                  >
                                    {isRec ? <Sparkles size={10} /> : null}
                                    {feat}
                                  </span>
                                );
                              })}
                            </div>
                          ) : (
                            <div className="text-xs text-ink-muted italic">
                              Không khai báo danh sách đặc trưng tĩnh (theo dõi
                              lịch sử dự đoán).
                            </div>
                          )}
                        </div>

                        {mod.issue_codes.length > 0 ||
                        mod.waiting_on.length > 0 ? (
                          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-hairline/70">
                            {mod.issue_codes.map((code) => (
                              <Badge
                                key={`${mod.key}-issue-${code}`}
                                size="sm"
                                tone="warning"
                              >
                                #{code}
                              </Badge>
                            ))}
                            {mod.waiting_on.length > 0 ? (
                              <span className="inline-flex items-center gap-1 text-[11px] text-ink-muted ml-auto">
                                <Clock size={11} />
                                Chờ: {mod.waiting_on.join(", ")}
                              </span>
                            ) : null}
                          </div>
                        ) : null}
                      </>
                    ) : null}
                  </div>
                ) : null}
              </div>

              <div className="dash-card-footer">
                <span className="text-[11px] text-ink-muted">
                  Tab đích:{" "}
                  <strong className="text-ink-secondary font-medium">
                    {TARGET_TAB_LABEL[mod.target_tab]}
                  </strong>
                </span>

                <button
                  type="button"
                  onClick={() => onNavigateTab(mod.target_tab)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-hairline-strong bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:bg-elevated hover:border-positive-border transition-colors cursor-pointer"
                >
                  <span>Mở mô-đun</span>
                  <ArrowRight size={13} />
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
