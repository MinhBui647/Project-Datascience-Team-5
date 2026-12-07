"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { EChartsOption } from "echarts";
import {
  Activity,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  Lock,
  Scale,
} from "lucide-react";
import { forecastApi } from "@/lib/api";
import { useDashboardStore } from "@/stores/useDashboardStore";
import { EChartBase } from "@/components/charts/EChartBase";
import {
  CHART_FONT_MONO,
  CHART_FONT_SANS,
  escapeHtml,
  getLabPalette,
  getLabTooltipStyle,
} from "@/components/charts/chartTheme";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorBanner } from "@/components/ui/ErrorBanner";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import type { CalibrationBinItem } from "@/types/system";

function formatTrackRecordValue(what: string, value: number): string {
  if (/trận đã có kết quả/i.test(what)) {
    return Math.round(value).toLocaleString("vi-VN");
  }
  if (/\/\s*11|số cầu thủ/i.test(what)) {
    return `${value.toFixed(2)} / 11`;
  }
  if (/log[ _-]?loss|brier|rps|mae|rmse|ece/i.test(what)) {
    return value.toFixed(3);
  }
  if (
    value >= 0 &&
    value <= 1 &&
    /đúng|tỷ lệ|tỉ lệ|rate|acc|precision|recall|hit/i.test(what)
  ) {
    return `${(value * 100).toFixed(1)}%`;
  }
  return Number.isInteger(value)
    ? value.toLocaleString("vi-VN")
    : value.toFixed(3);
}

function isRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === "object" && val !== null && !Array.isArray(val);
}

function asFiniteNumber(val: unknown): number | null {
  return typeof val === "number" && Number.isFinite(val) ? val : null;
}

function asString(val: unknown): string | null {
  return typeof val === "string" && val.trim() ? val.trim() : null;
}

interface CalPointMeta {
  bin: string;
  n: number;
  meanPct: number;
  obsPct: number;
}

interface TooltipParamLike {
  seriesName?: unknown;
  color?: unknown;
  data?: unknown;
}

function extractTooltipParams(raw: unknown): TooltipParamLike[] {
  if (Array.isArray(raw)) {
    return raw.filter(isRecord) as TooltipParamLike[];
  }
  return isRecord(raw) ? [raw as TooltipParamLike] : [];
}

function formatMetric(val: number | null, digits = 3): string {
  return val !== null ? val.toFixed(digits) : "—";
}

function formatPct(val: number | null, digits = 1): string {
  return val !== null ? `${(val * 100).toFixed(digits)}%` : "—";
}

export function TrackRecordGateCard({
  pipelineBaseCount,
  mode = "full",
}: {
  pipelineBaseCount?: number;
  mode?: "full" | "live4a-only";
} = {}) {
  const theme = useDashboardStore((s) => s.theme);
  const audienceMode = useDashboardStore((s) => s.audienceMode);
  const openDataQuality = useDashboardStore((s) => s.openDataQuality);
  const isExpert = audienceMode === "expert";
  const [showLive4a, setShowLive4a] = useState(false);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["system", "track-record"],
    queryFn: () => forecastApi.getSystemTrackRecord(),
    staleTime: 60_000,
    enabled: mode === "full" || isExpert,
  });

  const palette = getLabPalette(theme);

  const calibrationOption: EChartsOption | null = useMemo(() => {
    if (!data?.calibration?.length) return null;

    const outcomes: ReadonlyArray<{
      code: "H" | "D" | "A";
      label: string;
      color: string;
    }> = [
      { code: "H", label: "Chủ nhà thắng (H)", color: palette.emerald },
      { code: "D", label: "Hòa (D)", color: palette.amber },
      { code: "A", label: "Khách thắng (A)", color: palette.violet },
    ];

    const byOutcome = (code: string): CalibrationBinItem[] =>
      data.calibration
        .filter(
          (item) =>
            item.outcome.trim().toUpperCase() === code &&
            item.mean_prob !== null &&
            item.observed !== null &&
            Number.isFinite(item.mean_prob) &&
            Number.isFinite(item.observed),
        )
        .sort((a, b) => (a.mean_prob ?? 0) - (b.mean_prob ?? 0));

    const seriesList = outcomes.map((cfg) => {
      const items = byOutcome(cfg.code);
      return {
        name: cfg.label,
        type: "line" as const,
        smooth: false,
        symbol: "circle",
        symbolSize: 8,
        lineStyle: { width: 2.2, color: cfg.color },
        itemStyle: { color: cfg.color },
        data: items.map((item) => {
          const meanPct = Number(((item.mean_prob ?? 0) * 100).toFixed(2));
          const obsPct = Number(((item.observed ?? 0) * 100).toFixed(2));
          const meta: CalPointMeta = {
            bin: item.bin,
            n: item.n,
            meanPct,
            obsPct,
          };
          return {
            value: [meanPct, obsPct],
            meta,
          };
        }),
      };
    });

    return {
      tooltip: {
        ...getLabTooltipStyle(theme),
        trigger: "item",
        formatter: (raw: unknown) => {
          const list = extractTooltipParams(raw);
          const first = list[0];
          if (!first) return "";
          const seriesName =
            typeof first.seriesName === "string" ? first.seriesName : "";
          const rawData = isRecord(first.data) ? first.data : null;
          const meta = rawData && isRecord(rawData.meta) ? rawData.meta : null;

          if (!meta) {
            return `<div style="font-weight:600">${escapeHtml(seriesName)}</div>`;
          }

          const bin = typeof meta.bin === "string" ? meta.bin : "—";
          const n = typeof meta.n === "number" ? meta.n : 0;
          const meanPct =
            typeof meta.meanPct === "number" ? meta.meanPct.toFixed(1) : "—";
          const obsPct =
            typeof meta.obsPct === "number" ? meta.obsPct.toFixed(1) : "—";

          return [
            `<div style="font-weight:600;margin-bottom:4px">${escapeHtml(seriesName)}</div>`,
            `<div style="font-size:12px;opacity:0.85">Khoảng xác suất: <b>${escapeHtml(bin)}</b> (n=${escapeHtml(n)})</div>`,
            `<div style="font-size:12px;margin-top:2px">Xác suất dự báo TB: <b>${escapeHtml(meanPct)}%</b></div>`,
            `<div style="font-size:12px">Tần suất thực tế: <b>${escapeHtml(obsPct)}%</b></div>`,
          ].join("");
        },
      },
      legend: {
        top: 2,
        left: "center",
        textStyle: {
          color: palette.textSecondary,
          fontSize: 12,
          fontFamily: CHART_FONT_SANS,
        },
      },
      grid: {
        top: 42,
        right: 20,
        bottom: 46,
        left: 52,
      },
      xAxis: {
        type: "value",
        min: 0,
        max: 100,
        name: "Xác suất dự báo (%)",
        nameLocation: "middle",
        nameGap: 28,
        nameTextStyle: {
          color: palette.textMuted,
          fontSize: 12,
          fontFamily: CHART_FONT_SANS,
        },
        axisLabel: {
          color: palette.textMuted,
          fontSize: 12,
          fontFamily: CHART_FONT_MONO,
          formatter: "{value}%",
        },
        axisLine: { lineStyle: { color: palette.hairline } },
        splitLine: { lineStyle: { color: palette.hairline, type: "dashed" } },
      },
      yAxis: {
        type: "value",
        min: 0,
        max: 100,
        name: "Tần suất thực tế (%)",
        nameTextStyle: {
          color: palette.textMuted,
          fontSize: 12,
          fontFamily: CHART_FONT_SANS,
        },
        axisLabel: {
          color: palette.textMuted,
          fontSize: 12,
          fontFamily: CHART_FONT_MONO,
          formatter: "{value}%",
        },
        axisLine: { lineStyle: { color: palette.hairline } },
        splitLine: { lineStyle: { color: palette.hairline, type: "dashed" } },
      },
      series: [
        {
          name: "Lý tưởng (y = x)",
          type: "line",
          symbol: "none",
          silent: true,
          itemStyle: { color: palette.neutral },
          lineStyle: {
            width: 1.5,
            type: "dashed",
            color: palette.neutral,
          },
          data: [
            [0, 0],
            [100, 100],
          ],
        },
        ...seriesList,
      ],
    };
  }, [data, palette, theme]);

  if (mode === "live4a-only" && !isExpert) {
    return null;
  }

  if (isLoading && !data) {
    return <LoadingSkeleton variant="cards" rows={2} />;
  }

  if (isError) {
    return (
      <ErrorBanner
        title="Không thể tải bảng kiểm chứng hệ thống (Mô-đun 5)"
        message={error instanceof Error ? error.message : "Lỗi kết nối máy chủ."}
        onRetry={() => void refetch()}
      />
    );
  }

  if (!data?.available) {
    return (
      <EmptyState
        title="Chưa có dữ liệu kiểm chứng hệ thống"
        description="Không tìm thấy track_record.csv, calibration_4a.csv hoặc summary.json."
      />
    );
  }

  const minResolved = Math.max(1, data.min_resolved || 30);
  const resolved = Math.max(0, data.resolved);
  const progressPct = Math.min(100, Math.round((resolved / minResolved) * 100));
  const isPublished = data.publish === true;

  const gateNote =
    data.rows.find((r) => r.note.trim().length > 0)?.note ??
    `Chưa công bố: cần tối thiểu ${minResolved} trận đã có kết quả để đảm bảo ý nghĩa thống kê.`;

  // Trích xuất an toàn eval_summary (hỗ trợ cả nested coherence và flat keys)
  const summary = isRecord(data.eval_summary) ? data.eval_summary : {};
  const coherence = isRecord(summary.coherence) ? summary.coherence : {};
  const eceObj = isRecord(summary.ece) ? summary.ece : {};

  const poissonMatrixLogLoss =
    asFiniteNumber(coherence.poisson_matrix_log_loss) ??
    asFiniteNumber(summary.poisson_matrix_log_loss);
  const logisticLogLoss =
    asFiniteNumber(coherence.logistic_log_loss) ??
    asFiniteNumber(summary.logistic_log_loss);
  const drawLabelPrecision =
    asFiniteNumber(coherence.draw_label_precision) ??
    asFiniteNumber(summary.draw_label_precision);
  const likeliestScoreExactHit =
    asFiniteNumber(coherence.likeliest_score_exact_hit) ??
    asFiniteNumber(summary.likeliest_score_exact_hit);
  const gapExternalReference = asFiniteNumber(summary.gap_external_reference);

  const nTest = asFiniteNumber(summary.n_test);
  const testFrom = asString(summary.test_from);
  const eceH = asFiniteNumber(eceObj.H);
  const eceD = asFiniteNumber(eceObj.D);
  const eceA = asFiniteNumber(eceObj.A);

  const baseCount =
    typeof pipelineBaseCount === "number" && Number.isFinite(pipelineBaseCount)
      ? pipelineBaseCount
      : null;
  const live4aCount = nTest;
  const live4aDelta =
    nTest !== null && baseCount !== null && nTest > baseCount
      ? nTest - baseCount
      : null;

  return (
    <section className="space-y-4">
      {mode === "full" ? (
      /* Khối 1: Trạng thái Cổng Kiểm chứng Thực chiến (Track Record Gate) */
      <div className="rounded-xl border border-hairline bg-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {isPublished ? (
              <CheckCircle2 size={18} className="text-positive-ink" />
            ) : (
              <Lock size={18} className="text-warning-ink" />
            )}
            <div>
              <h3 className="text-base font-bold text-ink">
                Trạng thái Cổng Kiểm chứng Thực chiến
              </h3>
              <p className="text-xs text-ink-muted">
                {isExpert
                  ? "Theo dõi độ chính xác các dự đoán hệ thống sau khi khóa cổng và trận đấu kết thúc."
                  : "Theo dõi số trận thực tế đã có kết quả sau khi khóa cổng công bố."}
              </p>
            </div>
          </div>

          <Badge tone={isPublished ? "positive" : "warning"}>
            {isPublished
              ? `Đã mở công bố (${resolved}/${minResolved} trận)`
              : `Đang khóa cổng công bố (${resolved}/${minResolved} trận)`}
          </Badge>
        </div>

        {/* Tuân thủ cổng publish: khi publish === false TUYỆT ĐỐI KHÔNG hiển thị value */}
        {!isPublished ? (
          <div className="rounded-xl border border-warning-border bg-warning-bg/50 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-warning-ink">
                Tiến độ tích lũy sau khi khóa cổng
              </span>
              <span className="font-mono font-bold tabular-nums text-ink">
                {resolved} / {minResolved} trận ({progressPct}%)
              </span>
            </div>

            <div className="h-2.5 w-full overflow-hidden rounded-full border border-warning-border/60 bg-surface">
              <div
                className="h-full rounded-full bg-warning-mark transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-xs text-ink-secondary leading-relaxed">
                {isExpert ? (
                  <>
                    <strong className="text-warning-ink">Ghi chú cổng kiểm soát:</strong>{" "}
                    {gateNote} (tối thiểu{" "}
                    <span className="font-mono font-semibold tabular-nums">
                      {minResolved}
                    </span>{" "}
                    trận đã có kết quả trước khi công bố chỉ số live).
                  </>
                ) : (
                  <>
                    Đang tích lũy{" "}
                    <span className="font-mono font-semibold tabular-nums">
                      {resolved}/{minResolved}
                    </span>{" "}
                    trận thực tế trước khi mở công bố tỷ lệ đúng.
                  </>
                )}
              </p>

              <button
                type="button"
                onClick={() => openDataQuality()}
                className="inline-flex min-h-[44px] md:min-h-[32px] items-center gap-1.5 rounded-lg border border-warning-border bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:bg-elevated cursor-pointer shrink-0"
              >
                <span>Xem chất lượng dữ liệu</span>
                <ArrowRight size={13} />
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {data.rows.map((row, idx) => (
              <div
                key={`${row.what}-${idx}`}
                className="rounded-xl border border-positive-border/60 bg-positive-bg/30 p-4 space-y-1.5"
              >
                <div className="text-xs font-semibold text-ink-secondary">
                  {row.what}
                </div>
                <div className="font-mono text-2xl font-bold tabular-nums text-positive-ink">
                  {row.publish && row.value !== null
                    ? formatTrackRecordValue(row.what, row.value)
                    : "Đang chờ đủ mẫu"}
                </div>
                <div className="text-xs text-ink-muted">
                  Mẫu: <span className="font-mono tabular-nums">{row.n}</span> trận
                  {row.note ? ` · ${row.note}` : ""}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      ) : null}

      {/* Khối 2 (Chỉ ở Chuyên sâu KHDL, mặc định thu gọn): Đối chiếu Tập kiểm thử mở rộng Live 4a */}
      {isExpert ? (
        <div className="rounded-xl border border-hairline bg-surface">
          <button
            type="button"
            aria-expanded={showLive4a}
            onClick={() => setShowLive4a((open) => !open)}
            className="flex w-full flex-wrap items-center justify-between gap-3 px-5 py-4 text-left hover:bg-subtle/40 transition-colors cursor-pointer rounded-xl"
          >
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <BarChart3 size={16} className="text-info-ink shrink-0" />
                <span className="text-sm font-bold text-ink">
                  Tập kiểm thử mở rộng Live 4a
                  {live4aCount !== null
                    ? ` (${live4aCount.toLocaleString("vi-VN")} trận)`
                    : ""}
                </span>
                {live4aDelta !== null && baseCount !== null ? (
                  <Badge tone="info" size="sm">
                    +{live4aDelta.toLocaleString("vi-VN")} trận mới so với tập chuẩn Pipeline ({baseCount.toLocaleString("vi-VN")} trận)
                  </Badge>
                ) : null}
              </div>
              <p className="text-xs text-ink-muted">
                Đối chiếu thêm Calibration 4a, 4 chỉ số tổng hợp và khoảng cách với Mốc tham chiếu bên ngoài (không thay thế bộ kiểm định chuẩn Pipeline phía dưới).
              </p>
            </div>

            <span className="inline-flex min-h-[44px] md:min-h-[30px] items-center gap-1.5 rounded-lg border border-hairline bg-subtle px-3 py-1.5 text-xs font-semibold text-ink shrink-0">
              <span>{showLive4a ? "Thu gọn" : "Mở đối chiếu"}</span>
              <ChevronDown
                size={14}
                className={`transition-transform duration-200 ${showLive4a ? "rotate-180" : ""}`}
              />
            </span>
          </button>

          {showLive4a ? (
            <div className="border-t border-hairline p-5 grid grid-cols-1 xl:grid-cols-[1.25fr_1fr] gap-5">
              {/* Biểu đồ Calibration 4a */}
              <div className="rounded-xl border border-hairline bg-subtle/20 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Activity size={16} className="text-positive-ink" />
                    <h4 className="text-sm font-bold text-ink">
                      Độ hiệu chỉnh xác suất (Calibration 4a)
                    </h4>
                  </div>
                  {eceH !== null || eceD !== null || eceA !== null ? (
                    <div className="flex flex-wrap items-center gap-1.5 text-xs font-mono tabular-nums">
                      <Badge tone="neutral" size="sm">
                        ECE H {formatMetric(eceH, 3)}
                      </Badge>
                      <Badge tone="neutral" size="sm">
                        D {formatMetric(eceD, 3)}
                      </Badge>
                      <Badge tone="neutral" size="sm">
                        A {formatMetric(eceA, 3)}
                      </Badge>
                    </div>
                  ) : null}
                </div>

                <p className="text-xs text-ink-muted max-w-[68ch]">
                  So sánh xác suất dự báo trung bình của mô hình 4a với tần suất thực tế trên 3 kết quả (Chủ thắng / Hòa / Khách thắng). Đường càng sát đường chéo <span className="font-mono">y = x</span> thì xác suất càng đáng tin cậy.
                </p>

                {calibrationOption ? (
                  <EChartBase
                    option={calibrationOption}
                    height={320}
                    ariaLabel="Biểu đồ Calibration mô hình 4a cho 3 kết quả H, D, A"
                  />
                ) : (
                  <EmptyState
                    title="Chưa có dữ liệu Calibration"
                    description="Không tìm thấy các bin hiệu chỉnh trong calibration_4a.csv."
                  />
                )}
              </div>

              {/* Tóm tắt kiểm thử mô hình hệ thống (eval_summary) */}
              <div className="rounded-xl border border-hairline bg-subtle/20 p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <BarChart3 size={16} className="text-info-ink" />
                    <h4 className="text-sm font-bold text-ink">
                      Chỉ số Tập kiểm thử mở rộng Live 4a
                    </h4>
                  </div>
                  {live4aCount !== null || testFrom ? (
                    <Badge tone="neutral" size="sm">
                      {live4aCount !== null
                        ? `${live4aCount.toLocaleString("vi-VN")} trận`
                        : "Tập mở rộng"}
                      {testFrom ? ` · từ ${testFrom}` : ""}
                    </Badge>
                  ) : null}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-lg border border-hairline bg-surface p-3.5">
                    <div className="text-xs text-ink-muted">
                      Poisson Matrix Log-Loss
                    </div>
                    <div className="mt-1 font-mono text-xl font-bold tabular-nums text-ink">
                      {formatMetric(poissonMatrixLogLoss, 4)}
                    </div>
                    <div className="mt-0.5 text-xs text-ink-muted">
                      Từ ma trận tỷ số Poisson 4a
                    </div>
                  </div>

                  <div className="rounded-lg border border-hairline bg-surface p-3.5">
                    <div className="text-xs text-ink-muted">Logistic Log-Loss</div>
                    <div className="mt-1 font-mono text-xl font-bold tabular-nums text-ink">
                      {formatMetric(logisticLogLoss, 4)}
                    </div>
                    <div className="mt-0.5 text-xs text-ink-muted">
                      Từ mô hình phân loại 1X2
                    </div>
                  </div>

                  <div className="rounded-lg border border-hairline bg-surface p-3.5">
                    <div className="text-xs text-ink-muted">
                      Độ chính xác nhãn Hòa (Draw Precision)
                    </div>
                    <div className="mt-1 font-mono text-xl font-bold tabular-nums text-warning-ink">
                      {formatPct(drawLabelPrecision, 1)}
                    </div>
                    <div className="mt-0.5 text-xs text-ink-muted">
                      Tỷ lệ đúng khi gắn nhãn Dễ hòa
                    </div>
                  </div>

                  <div className="rounded-lg border border-hairline bg-surface p-3.5">
                    <div className="text-xs text-ink-muted">
                      Trúng chính xác tỷ số top-1
                    </div>
                    <div className="mt-1 font-mono text-xl font-bold tabular-nums text-positive-ink">
                      {formatPct(likeliestScoreExactHit, 1)}
                    </div>
                    <div className="mt-0.5 text-xs text-ink-muted">
                      Tỷ lệ khớp đúng likeliest_score
                    </div>
                  </div>
                </div>

                {/* Mốc tham chiếu bên ngoài */}
                <div className="rounded-xl border border-info-border/50 bg-info-bg/30 p-4 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-ink">
                      <Scale size={14} className="text-info-ink" />
                      <span>Khoảng cách so với Mốc tham chiếu bên ngoài</span>
                    </div>
                    <span className="font-mono text-base font-bold tabular-nums text-info-ink">
                      {gapExternalReference !== null
                        ? `${gapExternalReference >= 0 ? "+" : ""}${gapExternalReference.toFixed(4)}`
                        : "—"}
                    </span>
                  </div>
                  <p className="text-xs text-ink-secondary leading-relaxed">
                    Chênh lệch Log-Loss giữa mô hình hệ thống và{" "}
                    <strong className="text-ink">Mốc tham chiếu bên ngoài</strong> trên tập kiểm thử mở rộng (giá trị nhỏ hơn cho thấy mô hình tiệm cận sát hơn với chuẩn tham chiếu độc lập).
                  </p>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
