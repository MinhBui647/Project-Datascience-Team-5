"use client";

import { useMemo, useState } from "react";
import type { EChartsOption } from "echarts";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { EChartBase } from "@/components/charts/EChartBase";
import {
  CHART_FONT_MONO,
  getLabPalette,
  getLabTooltipStyle,
} from "@/components/charts/chartTheme";
import { ErrorBanner } from "@/components/ui/ErrorBanner";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import { TermHelp } from "@/components/ui/TermHelp";
import { forecastApi } from "@/lib/api";
import type { AudienceMode } from "@/stores/useDashboardStore";
import type { GraphEloOverlapResponse } from "@/types/forecast";

/** Break the line when a club is out of the league (gap between two matches > 120 days). */
const GAP_MS = 120 * 24 * 3600 * 1000;

function withGaps(
  points: Array<[string, number | null]>,
): Array<[string, number | null] | [string, null]> {
  const out: Array<[string, number | null]> = [];
  let prev: number | null = null;
  for (const p of points) {
    const t = Date.parse(p[0]);
    if (prev !== null && t - prev > GAP_MS) out.push([p[0], null]);
    out.push(p);
    prev = t;
  }
  return out;
}

export function GraphEloOverlapPanel({
  theme,
  audienceMode,
  networkMatches,
}: {
  theme: "dark" | "light";
  audienceMode: AudienceMode;
  /** Match count of the network results (network_summary.json), to explain any gap */
  networkMatches?: number;
}) {
  const palette = getLabPalette(theme);
  const isExpert = audienceMode === "expert";
  const [team, setTeam] = useState("Arsenal");

  const query = useQuery({
    queryKey: ["network-elo-overlap", team],
    queryFn: () => forecastApi.getGraphEloOverlap(team),
    placeholderData: keepPreviousData,
  });

  const data: GraphEloOverlapResponse | undefined = query.data;

  const trajectoryOption = useMemo<EChartsOption | null>(() => {
    if (!data) return null;
    const traj = data.trajectory;
    const opponentByDate = new Map(traj.map((p) => [p.date, p]));
    return {
      tooltip: {
        ...getLabTooltipStyle(theme),
        trigger: "axis",
        formatter: (params: unknown) => {
          const list = params as Array<{ value: [string, number | null]; seriesName: string; color: string }>;
          const first = list.find((x) => x.value?.[1] !== null);
          if (!first) return "";
          const p = opponentByDate.get(first.value[0]);
          const head = p
            ? `<div style="font-weight:600">${p.date} · ${p.venue === "H" ? "tiếp" : "làm khách"} ${p.opponent}</div>`
            : "";
          const rows = list
            .filter((x) => x.value?.[1] !== null)
            .map(
              (x) =>
                `<div><span style="color:${x.color}">●</span> ${x.seriesName}: <strong style="font-family:${CHART_FONT_MONO}">${x.value[1]}</strong></div>`,
            )
            .join("");
          return head + rows;
        },
      },
      legend: {
        top: 0,
        type: "scroll",
        textStyle: { color: palette.textSecondary, fontSize: 11 },
        data: ["Elo trước trận", isExpert ? "PageRank trước trận" : "Sức mạnh mạng lưới trước trận"],
      },
      grid: { top: 36, left: 52, right: 52, bottom: 64 },
      xAxis: {
        type: "time",
        axisLabel: { color: palette.textMuted, fontFamily: CHART_FONT_MONO, fontSize: 11 },
        splitLine: { show: false },
      },
      yAxis: [
        {
          type: "value",
          name: "Elo",
          scale: true,
          nameTextStyle: { color: palette.textMuted, fontSize: 11 },
          axisLabel: { color: palette.textMuted, fontFamily: CHART_FONT_MONO, fontSize: 11 },
          splitLine: { lineStyle: { color: palette.hairline } },
        },
        {
          type: "value",
          name: "PageRank",
          scale: true,
          nameTextStyle: { color: palette.textMuted, fontSize: 11 },
          axisLabel: { color: palette.textMuted, fontFamily: CHART_FONT_MONO, fontSize: 11 },
          splitLine: { show: false },
        },
      ],
      dataZoom: [
        { type: "inside", start: 70, end: 100 },
        { type: "slider", start: 70, end: 100, height: 18, bottom: 14 },
      ],
      series: [
        {
          name: "Elo trước trận",
          type: "line",
          showSymbol: false,
          connectNulls: false,
          lineStyle: { width: 1.6, color: palette.sky },
          itemStyle: { color: palette.sky },
          data: withGaps(traj.map((p) => [p.date, p.elo])),
        },
        {
          name: isExpert ? "PageRank trước trận" : "Sức mạnh mạng lưới trước trận",
          type: "line",
          yAxisIndex: 1,
          showSymbol: false,
          connectNulls: false,
          lineStyle: { width: 1.6, color: palette.violet },
          itemStyle: { color: palette.violet },
          data: withGaps(traj.map((p) => [p.date, p.pagerank])),
        },
      ],
    };
  }, [data, palette, theme, isExpert]);

  const pagerankCorr = data?.correlations.find((c) => c.feature === "gr_pagerank_log_ratio");

  const scatterOption = useMemo<EChartsOption | null>(() => {
    if (!data) return null;
    return {
      tooltip: { show: false },
      grid: { top: 16, left: 52, right: 16, bottom: 44 },
      xAxis: {
        type: "value",
        name: isExpert ? "elo_diff (nhà − khách)" : "Chênh lệch Elo (đội nhà − đội khách)",
        nameLocation: "middle",
        nameGap: 28,
        nameTextStyle: { color: palette.textMuted, fontSize: 11 },
        axisLabel: { color: palette.textMuted, fontFamily: CHART_FONT_MONO, fontSize: 11 },
        splitLine: { lineStyle: { color: palette.hairline } },
      },
      yAxis: {
        type: "value",
        name: isExpert ? "gr_pagerank_log_ratio" : "Chênh lệch PageRank (log)",
        nameLocation: "middle",
        nameGap: 36,
        nameTextStyle: { color: palette.textMuted, fontSize: 11 },
        axisLabel: { color: palette.textMuted, fontFamily: CHART_FONT_MONO, fontSize: 11 },
        splitLine: { lineStyle: { color: palette.hairline } },
      },
      series: [
        {
          type: "scatter",
          symbolSize: 3,
          large: true,
          itemStyle: { color: palette.violet, opacity: 0.35 },
          data: data.scatter.map((p) => [p.elo_diff, p.pagerank_log_ratio]),
        },
      ],
    };
  }, [data, palette, isExpert]);

  if (query.isLoading && !data) return <LoadingSkeleton variant="overview" />;
  if (query.isError && !data) {
    return <ErrorBanner message={(query.error as Error).message} onRetry={() => query.refetch()} />;
  }
  if (!data || data.n_matches === 0 || !trajectoryOption || !scatterOption) return null;

  return (
    <div className="dash-card">
      <div className="dash-card-header">
        <div>
          <h3 className="dash-card-title flex items-center gap-1.5">
            <span>
              {isExpert
                ? "Mức độ tương quan giữa PageRank và Elo"
                : "Mức độ tương đồng giữa sức mạnh mạng lưới và Elo"}
            </span>
            <TermHelp term="pagerank" />
          </h3>
          <p className="dash-card-subtitle">
            Mọi giá trị là đặc trưng trước giờ bóng lăn, chỉ tính từ các trận đã diễn ra trước đó ·{" "}
            {data.n_matches.toLocaleString("vi-VN")} trận có đủ cả Elo và PageRank
          </p>
        </div>
        <select
          aria-label="Chọn CLB để xem diễn biến sức mạnh"
          value={data.team}
          onChange={(e) => setTeam(e.target.value)}
          className="rounded-lg border border-hairline bg-subtle px-2.5 py-1.5 text-xs text-ink outline-none cursor-pointer"
        >
          {data.available_teams.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </div>

      {data.n_total > 0 ? (
        <p className="px-5 pt-4 text-xs text-ink-muted leading-relaxed">
          Số trận ở phần này lấy từ bảng đặc trưng của khâu Tích hợp dữ liệu (master_features.csv, gồm{" "}
          {data.n_total.toLocaleString("vi-VN")} trận). Trong đó {data.n_missing_pagerank} trận chưa có PageRank trước
          trận: vòng mở màn mùa 2000/01 (chưa có trận nào trước đó) và trận đầu tiên của các đội mới lên hạng chưa có dữ
          liệu trong 3 năm gần nhất.
          {networkMatches && networkMatches !== data.n_total
            ? ` Bảng đặc trưng và kết quả mạng lưới ở các phần trên (${networkMatches.toLocaleString("vi-VN")} trận) được tạo ở hai thời điểm cập nhật dữ liệu khác nhau, nên tổng số trận chênh nhau ${Math.abs(data.n_total - networkMatches).toLocaleString("vi-VN")} trận của mùa đang diễn ra.`
            : ""}
        </p>
      ) : null}
      <div className="dash-card-body grid grid-cols-1 xl:grid-cols-[1.35fr_1fr] gap-5">
        <div className="space-y-2">
          <div className="text-xs font-semibold text-ink">
            {data.team}: Elo và PageRank trước mỗi trận
          </div>
          <EChartBase
            option={trajectoryOption}
            height={300}
            ariaLabel={`Diễn biến Elo và PageRank trước trận của ${data.team}`}
          />
          <p className="text-xs text-ink-muted leading-relaxed">
            Hai đường lên xuống gần như cùng nhịp: cả hai đều tóm tắt chuỗi thắng thua trong quá khứ. Đường đứt
            đoạn là các mùa đội không ở Ngoại hạng Anh. Kéo thanh bên dưới để xem giai đoạn khác.
          </p>
        </div>

        <div className="space-y-3">
          <div className="text-xs font-semibold text-ink">
            {isExpert
              ? `Toàn bộ trận: elo_diff vs gr_pagerank_log_ratio${pagerankCorr ? ` (r = ${pagerankCorr.r.toFixed(2)})` : ""}`
              : "Mỗi chấm là một trận: hai thước đo cùng tăng cùng giảm"}
          </div>
          <EChartBase
            option={scatterOption}
            height={200}
            ariaLabel="Phân tán chênh lệch Elo và chênh lệch PageRank"
          />
          <div className="space-y-1.5">
            <div className="text-[11px] text-ink-muted">
              {isExpert
                ? "Hệ số tương quan Pearson với elo_diff"
                : "Mức tương đồng với chênh lệch Elo (0 = không liên quan, 1 = giống hệt)"}
            </div>
            {data.correlations.map((c) => (
              <div key={c.feature} className="flex items-center gap-2 text-xs">
                <span className="w-44 shrink-0 truncate text-ink-secondary" title={c.feature}>
                  {isExpert ? c.feature : c.label}
                </span>
                <span className="relative h-2 flex-1 rounded-full bg-subtle overflow-hidden">
                  <span
                    className="absolute inset-y-0 left-0 rounded-full"
                    style={{
                      width: `${Math.min(100, Math.abs(c.r) * 100)}%`,
                      backgroundColor: palette.violet,
                    }}
                  />
                </span>
                <span className="w-12 text-right font-mono tabular-nums text-ink">{c.r.toFixed(2)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
