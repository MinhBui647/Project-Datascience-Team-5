"use client";

import { useMemo, useState } from "react";
import type { EChartsOption } from "echarts";
import { ChevronDown, ChevronUp } from "lucide-react";
import { EChartBase } from "@/components/charts/EChartBase";
import {
  CHART_FONT_MONO,
  getLabPalette,
  getLabTooltipStyle,
} from "@/components/charts/chartTheme";
import { TermHelp } from "@/components/ui/TermHelp";
import type { AudienceMode } from "@/stores/useDashboardStore";
import type { SeasonPageRankRow } from "@/types/forecast";

export function PageRankComparisonChart({
  availableSeasons,
  selectedSeason,
  onSelectSeason,
  rows,
  spearmanMean,
  highlightClubId = null,
  theme,
  audienceMode,
}: {
  availableSeasons: string[];
  selectedSeason: string;
  onSelectSeason: (s: string) => void;
  rows: SeasonPageRankRow[];
  spearmanMean: number;
  highlightClubId?: string | null;
  theme: "dark" | "light";
  audienceMode: AudienceMode;
}) {
  const palette = getLabPalette(theme);
  const isExpert = audienceMode === "expert";
  const [showAllRows, setShowAllRows] = useState(false);

  const scatterOption = useMemo<EChartsOption>(() => {
    return {
      tooltip: {
        ...getLabTooltipStyle(theme),
        formatter: (params: unknown) => {
          const p = params as { dataIndex?: number; seriesType?: string };
          if (p.seriesType !== "scatter") return "";
          const r = rows[p.dataIndex ?? 0];
          if (!r) return "";
          return `<div style="font-weight:700">${r.team}</div>
                  <div>Hạng BXH điểm: <strong>#${r.rank_points}</strong> (${r.pts} đ)</div>
                  <div>Hạng ${isExpert ? "PageRank" : "mạng lưới"}: <strong>#${r.rank_pagerank}</strong></div>
                  <div>Chênh lệch: <span style="font-family:${CHART_FONT_MONO}">${r.rank_gap >= 0 ? "+" : ""}${r.rank_gap}</span></div>`;
        },
      },
      // Fixed: yAxis.nameLocation = "middle" + grid.left = 56 avoids overlapping X=20!
      grid: { top: 18, left: 56, right: 20, bottom: 48 },
      xAxis: {
        type: "value",
        min: 1,
        max: 20,
        inverse: true,
        name: "Hạng BXH thực tế",
        nameLocation: "middle",
        nameGap: 28,
        nameTextStyle: { color: palette.textMuted, fontSize: 11 },
        axisLabel: { color: palette.textMuted, fontFamily: CHART_FONT_MONO },
        splitLine: { lineStyle: { color: palette.hairline } },
      },
      yAxis: {
        type: "value",
        min: 1,
        max: 20,
        inverse: true,
        name: isExpert ? "Hạng PageRank" : "Hạng mạng lưới",
        nameLocation: "middle",
        nameGap: 36,
        nameTextStyle: { color: palette.textMuted, fontSize: 11 },
        axisLabel: { color: palette.textMuted, fontFamily: CHART_FONT_MONO },
        splitLine: { lineStyle: { color: palette.hairline } },
      },
      series: [
        {
          type: "line",
          data: [
            [1, 1],
            [20, 20],
          ],
          symbol: "none",
          silent: true,
          tooltip: { show: false },
          lineStyle: { type: "dashed", color: palette.borderStrong },
        },
        {
          type: "scatter",
          symbolSize: 11,
          itemStyle: { color: palette.violet },
          data: rows.map((r) => {
            const hit = r.club_id === highlightClubId;
            return {
              value: [r.rank_points, r.rank_pagerank],
              symbolSize: hit ? 16 : 11,
              itemStyle: { color: hit ? palette.amber : palette.violet },
              label: hit
                ? {
                    show: true,
                    position: "right",
                    formatter: r.team,
                    color: palette.textPrimary,
                    fontSize: 11,
                    fontWeight: 600,
                  }
                : undefined,
            };
          }),
        },
      ],
    };
  }, [rows, theme, palette, isExpert, highlightClubId]);

  const highlightIdx = rows.findIndex((r) => r.club_id === highlightClubId);
  const visibleRows = showAllRows || highlightIdx >= 10 ? rows : rows.slice(0, 10);

  return (
    <div className="space-y-5">
      <div className="dash-card">
        <div className="dash-card-header">
          <div>
            <h3 className="dash-card-title flex items-center gap-1.5">
              <span>
                {isExpert
                  ? `PageRank cuối mùa so với BXH ${selectedSeason}`
                  : `Sức mạnh mạng lưới so với thứ hạng mùa ${selectedSeason}`}
              </span>
              <TermHelp term="pagerank" />
            </h3>
            <p className="dash-card-subtitle">
              {isExpert
                ? `Tính trên toàn bộ trận của mùa, chỉ để mô tả · Spearman TB các mùa: ${spearmanMean.toFixed(4)}`
                : `Chấm càng gần đường chéo, hạng mạng lưới càng giống hạng BXH (độ khớp TB ${spearmanMean.toFixed(2)} trên thang 0–1)`}
            </p>
          </div>
          <select
            aria-label="Chọn mùa cho PageRank"
            value={selectedSeason}
            onChange={(e) => onSelectSeason(e.target.value)}
            className="rounded-lg border border-hairline bg-subtle px-2.5 py-1.5 font-mono text-xs text-ink outline-none"
          >
            {availableSeasons.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div className="dash-card-body space-y-4">
          <EChartBase option={scatterOption} height={240} ariaLabel="Scatter Hạng điểm vs PageRank" />

          <div className="border-t border-hairline pt-3 space-y-2">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-ink-muted text-[11px] border-b border-hairline">
                  <th className="py-1.5 text-left">CLB</th>
                  <th className="py-1.5 text-right">Điểm</th>
                  <th className="py-1.5 text-right">Hạng BXH</th>
                  <th className="py-1.5 text-right">
                    {isExpert ? "Hạng PR" : "Hạng mạng"}
                  </th>
                  {isExpert ? <th className="py-1.5 text-right">PageRank</th> : null}
                </tr>
              </thead>
              <tbody>
                {visibleRows.map((r) => (
                  <tr
                    key={r.club_id}
                    className={`border-b border-hairline/50 ${r.club_id === highlightClubId ? "bg-warning-bg" : ""}`}
                  >
                    <td className="py-1.5 font-medium text-ink">{r.team}</td>
                    <td className="py-1.5 text-right font-mono text-ink">{r.pts}</td>
                    <td className="py-1.5 text-right font-mono text-ink-secondary">
                      #{r.rank_points}
                    </td>
                    <td className="py-1.5 text-right font-mono text-info-ink">
                      #{r.rank_pagerank}
                    </td>
                    {isExpert ? (
                      <td className="py-1.5 text-right font-mono text-ink-muted">
                        {r.pagerank.toFixed(3)}
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>

            {rows.length > 10 && highlightIdx < 10 ? (
              <button
                type="button"
                onClick={() => setShowAllRows((v) => !v)}
                className="w-full inline-flex items-center justify-center gap-1 rounded-lg border border-hairline bg-subtle py-1.5 text-xs font-medium text-ink-secondary hover:text-ink cursor-pointer"
              >
                {showAllRows ? (
                  <>
                    <ChevronUp size={13} /> Thu gọn Top 10
                  </>
                ) : (
                  <>
                    <ChevronDown size={13} /> Xem đủ {rows.length} CLB
                  </>
                )}
              </button>
            ) : null}
          </div>
        </div>
      </div>

    </div>
  );
}
