"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, ChevronDown, ChevronUp, Search, X, XCircle } from "lucide-react";
import { forecastApi } from "@/lib/api";
import { formatQaCheck } from "@/lib/briefing";
import { useDashboardStore } from "@/stores/useDashboardStore";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorBanner } from "@/components/ui/ErrorBanner";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import { RuledKpiStrip } from "@/components/ui/RuledKpiStrip";
import type { MetaResponse } from "@/types/forecast";

function buildPipelineStages(meta?: MetaResponse) {
  const seasonsLabel = meta ? `${meta.total_seasons} mùa` : "toàn bộ các mùa";
  const clubsLabel = meta ? `${meta.total_clubs} CLB` : "các CLB";
  const matchesLabel = meta ? meta.total_matches.toLocaleString("vi-VN") : "toàn bộ";
  const testLabel = meta?.n_test_matches ? meta.n_test_matches.toLocaleString("vi-VN") : "tập";

  return [
    {
      stage: "Bước 0 · Đồng bộ đám mây",
      owner: "TV9 · Đỗ Lê Hoàng",
      desc: "Tải và đồng bộ tập tin dữ liệu sạch từ Hugging Face Hub.",
    },
    {
      stage: "Bước 1 · Làm sạch & Chống rò rỉ",
      owner: "TV2 · Bùi Anh Minh",
      desc: `Kiểm tra hợp lệ toàn diện, chuẩn hóa ${clubsLabel} & trọng tài, kiểm tra các quy tắc đặc trưng trước trận.`,
    },
    {
      stage: `Bước 2 · Khám phá ${seasonsLabel} (EDA)`,
      owner: "TV4 · Vũ Hoàng Dương",
      desc: "Kiểm toán dữ liệu, khám phá biến động theo mùa và đề xuất các giả thuyết.",
    },
    {
      stage: "Bước 3 · Phân tích Mạng lưới CLB",
      owner: "TV5 · Đoàn Quốc Khánh",
      desc: `Dựng đồ thị đối đầu ${clubsLabel} suy giảm theo thời gian và kiểm chứng giả thuyết H4 / H10.`,
    },
    {
      stage: "Bước 4 · Bảng đặc trưng chuẩn",
      owner: "TV9 · Đỗ Lê Hoàng",
      desc: `Hợp nhất toàn bộ ${matchesLabel} trận đấu và 107 đặc trưng trước giờ bóng lăn.`,
    },
    {
      stage: "Bước 5 · Huấn luyện Mô hình Thống kê",
      owner: "TV7 · Mỵ Duy Hải Anh",
      desc: `Huấn luyện Poisson + Dixon–Coles & Logistic Regression, kiểm thử trên ${testLabel} trận thực tế.`,
    },
  ];
}

export function DataQualityView({ meta }: { meta?: MetaResponse }) {
  const pipelineStages = useMemo(() => buildPipelineStages(meta), [meta]);
  const audienceMode = useDashboardStore((s) => s.audienceMode);
  const isExpert = audienceMode === "expert";
  const [search, setSearch] = useState("");
  const [showAllQa, setShowAllQa] = useState(false);

  const query = useQuery({
    queryKey: ["qa-report"],
    queryFn: () => forecastApi.getQaReport(),
  });

  const formattedItems = useMemo(() => {
    const items = query.data?.items ?? [];
    const q = search.trim().toLowerCase();
    const mapped = items.map((item) => ({
      ...item,
      formatted: formatQaCheck(item.name, item.detail),
    }));
    if (!q) return mapped;
    return mapped.filter(
      (i) =>
        i.formatted.title.toLowerCase().includes(q) ||
        i.formatted.summary.toLowerCase().includes(q) ||
        i.name.toLowerCase().includes(q),
    );
  }, [query.data, search]);

  if (query.isLoading) return <LoadingSkeleton variant="overview" />;
  if (query.isError) {
    return (
      <ErrorBanner
        message={(query.error as Error).message}
        onRetry={() => query.refetch()}
      />
    );
  }

  const data = query.data;
  if (!data) return null;

  const visibleItems = showAllQa ? formattedItems : formattedItems.slice(0, 10);

  return (
    <div className="space-y-5">
      <RuledKpiStrip
        items={[
          {
            label: "Kiểm tra chất lượng (QA)",
            value: `${data.passed} / ${data.checks}`,
            sublabel: "Số kiểm tra đạt trong báo cáo pipeline",
            tone: "emerald",
          },
          {
            label: "Số lỗi phát hiện",
            value: data.failed.length,
            sublabel: "Theo phạm vi kiểm tra tự động hiện có",
            tone: data.failed.length > 0 ? "rose" : "emerald",
          },
          {
            label: "Lưu ý nguồn dữ liệu thô",
            value: data.warnings.length,
            sublabel: "Đọc cảnh báo nguồn trước khi diễn giải",
            tone: "amber",
          },
          {
            label: "Mô hình đang phục vụ",
            value: isExpert
              ? String(data.run_info.final_model ?? "M3 LR 6 + lam_diff")
              : "Mô hình Dự đoán EPL (M3)",
            sublabel: `Huấn luyện ${String(data.run_info.train_seasons ?? "")} · Test từ ${String(data.run_info.test_from ?? "2024/25")}`,
            tone: "violet",
          },
        ]}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="dash-card">
          <div className="dash-card-header">
            <div>
              <h3 className="dash-card-title">Quy trình xử lý dữ liệu 6 bước (KHDL Nhóm 5)</h3>
              <p className="dash-card-subtitle">
                Các bước xử lý và phạm vi kiểm tra của pipeline
              </p>
            </div>
          </div>
          <div className="dash-card-body space-y-2.5">
            {pipelineStages.map((st) => (
              <div
                key={st.stage}
                className="rounded-lg border border-hairline bg-subtle/60 px-3.5 py-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-ink">{st.stage}</span>
                  <Badge tone="info" size="sm">{st.owner}</Badge>
                </div>
                <p className="text-ink-muted mt-1 leading-relaxed">{st.desc}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="dash-card">
          <div className="dash-card-header">
            <div>
              <h3 className="dash-card-title">
                Danh mục kiểm định sạch ({data.items.length} nhóm kiểm tra)
              </h3>
              <p className="dash-card-subtitle">
                Đã chuẩn hóa từ báo cáo kiểm tra tự động trước khi huấn luyện
              </p>
            </div>
            <div className="relative">
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-muted" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm hạng mục..."
                className="min-h-[44px] md:min-h-8 rounded-lg border border-hairline bg-subtle pl-8 pr-10 py-1.5 text-xs text-ink outline-none"
              />
              {search ? (
                <button
                  type="button"
                  aria-label="Xóa từ khóa QA"
                  onClick={() => setSearch("")}
                  className="absolute right-0 top-1/2 -translate-y-1/2 inline-flex min-h-[44px] min-w-[44px] md:min-h-[28px] md:min-w-[28px] items-center justify-center text-ink-muted hover:text-ink cursor-pointer"
                >
                  <X size={13} />
                </button>
              ) : null}
            </div>
          </div>

          <div className="dash-card-body space-y-3">
            {data.warnings.length > 0 ? (
              <div className="rounded-lg border border-warning-border bg-warning-bg px-3.5 py-2.5 text-xs text-warning-ink space-y-1">
                <div className="font-semibold">Ghi chú dữ liệu lịch sử đã xác nhận:</div>
                {data.warnings.map((warning, index) => <p key={`${index}-${warning}`}>{warning}</p>)}
              </div>
            ) : null}

            {visibleItems.length === 0 ? (
              <EmptyState
                title={`Không tìm thấy kiểm định khớp "${search}"`}
                onReset={() => setSearch("")}
              />
            ) : (
              <div className="space-y-1.5">
                {visibleItems.map((item) => (
                  <div
                    key={item.name}
                    className="rounded-lg border border-hairline bg-subtle/50 px-3 py-2 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-medium text-ink">{item.formatted.title}</div>
                        <div className="text-xs text-ink-muted">
                          {item.formatted.summary}
                        </div>
                      </div>
                      <Badge tone={item.passed ? "positive" : "negative"} size="sm">
                        {item.passed ? <CheckCircle2 size={12} /> : <XCircle size={12} />}
                        {item.passed ? "Đạt" : "Lỗi"}
                      </Badge>
                    </div>
                    {isExpert && item.formatted.rawDetail ? (
                      <details className="text-xs text-ink-muted">
                        <summary className="inline-flex min-h-[44px] md:min-h-[28px] items-center cursor-pointer hover:text-ink">
                          Xem dữ liệu kiểm toán gốc ({item.name})
                        </summary>
                        <pre className="mt-1 overflow-x-auto rounded bg-surface p-2 font-mono text-xs">
                          {item.formatted.rawDetail}
                        </pre>
                      </details>
                    ) : null}
                  </div>
                ))}

                {formattedItems.length > 10 ? (
                  <button
                    type="button"
                    onClick={() => setShowAllQa((v) => !v)}
                    className="w-full min-h-[44px] md:min-h-[34px] inline-flex items-center justify-center gap-1 rounded-lg border border-hairline bg-subtle py-1.5 text-xs font-medium text-ink-secondary hover:text-ink cursor-pointer"
                  >
                    {showAllQa ? (
                      <>
                        <ChevronUp size={13} /> Thu gọn danh sách
                      </>
                    ) : (
                      <>
                        <ChevronDown size={13} /> Xem tất cả {formattedItems.length} hạng mục
                      </>
                    )}
                  </button>
                ) : null}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
