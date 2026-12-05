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
import { Badge } from "@/components/ui/Badge";
import { TermHelp } from "@/components/ui/TermHelp";
import type { AudienceMode } from "@/stores/useDashboardStore";
import type { LinkEvalRow, SeasonPageRankRow } from "@/types/forecast";

function averageRanks(values: number[]): number[] {
  const indexed = values.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
  const ranks = new Array<number>(values.length);
  let k = 0;
  while (k < indexed.length) {
    let end = k + 1;
    while (end < indexed.length && indexed[end]!.v === indexed[k]!.v) {
      end++;
    }
    const avgRank = (k + 1 + end) / 2;
    for (let j = k; j < end; j++) {
      ranks[indexed[j]!.i] = avgRank;
    }
    k = end;
  }
  return ranks;
}

function computeSpearman(rows: SeasonPageRankRow[]): number | null {
  if (rows.length < 3) return null;
  const rx = averageRanks(rows.map((r) => r.rank_points));
  const ry = averageRanks(rows.map((r) => r.rank_pagerank));
  const n = rows.length;
  const meanX = rx.reduce((s, v) => s + v, 0) / n;
  const meanY = ry.reduce((s, v) => s + v, 0) / n;
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = rx[i]! - meanX;
    const dy = ry[i]! - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  const den = Math.sqrt(denX * denY);
  return den > 0 ? num / den : null;
}

export function PageRankComparisonChart({
  availableSeasons,
  selectedSeason,
  onSelectSeason,
  rows,
  linkEvaluation,
  theme,
  audienceMode,
}: {
  availableSeasons: string[];
  selectedSeason: string;
  onSelectSeason: (s: string) => void;
  rows: SeasonPageRankRow[];
  linkEvaluation: LinkEvalRow[];
  theme: "dark" | "light";
  audienceMode: AudienceMode;
}) {
  const palette = getLabPalette(theme);
  const isExpert = audienceMode === "expert";
  const [showAllRows, setShowAllRows] = useState(false);

  const spearmanRho = useMemo(() => computeSpearman(rows), [rows]);
  const rhoStr =
    spearmanRho !== null ? spearmanRho.toFixed(2).replace(".", ",") : "—";
  const rhoExpertStr =
    spearmanRho !== null ? spearmanRho.toFixed(4).replace(".", ",") : "—";

  const scatterOption = useMemo<EChartsOption>(() => {
    return {
      tooltip: {
        ...getLabTooltipStyle(theme),
        formatter: (params: unknown) => {
          const p = params as { dataIndex?: number };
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
          lineStyle: { type: "dashed", color: palette.borderStrong },
        },
        {
          type: "scatter",
          symbolSize: 11,
          itemStyle: { color: palette.violet },
          data: rows.map((r) => [r.rank_points, r.rank_pagerank]),
        },
      ],
    };
  }, [rows, theme, palette, isExpert]);

  const visibleRows = showAllRows ? rows : rows.slice(0, 10);

  return (
    <div className="space-y-5">
      <div className="dash-card">
        <div className="dash-card-header">
          <div>
            <h3 className="dash-card-title flex items-center gap-1.5">
              <span>
                {isExpert
                  ? `PageRank vs BXH mùa ${selectedSeason}`
                  : `Sức mạnh mạng lưới vs Thứ hạng (${selectedSeason})`}
              </span>
              <TermHelp term="pagerank" />
            </h3>
            <p className="dash-card-subtitle">
              {isExpert
                ? `Mùa ${selectedSeason}: Spearman ρ = ${rhoExpertStr} (TB toàn giai đoạn ≈ 0,9367)`
                : `Mùa ${selectedSeason}: tương quan thứ hạng Spearman = ${rhoStr} (TB 27 mùa ≈ 0,94).`}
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
                  <tr key={r.club_id} className="border-b border-hairline/50">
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

            {rows.length > 10 ? (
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

      {isExpert ? (
        <div className="dash-card">
          <div className="dash-card-header">
            <div>
              <h3 className="dash-card-title">Kiểm định H10 (Feature Redundancy)</h3>
              <p className="dash-card-subtitle">
                Đặc trưng đồ thị (gr_*) trùng thông tin với Elo (r = 0.65–0.94) khi ghép chung
              </p>
            </div>
          </div>
          <div className="dash-card-body overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-ink-muted text-[11px] border-b border-hairline">
                  <th className="py-1.5 text-left">Cấu hình</th>
                  <th className="py-1.5 text-right">Log Loss</th>
                  <th className="py-1.5 text-right">Δ LL</th>
                  <th className="py-1.5 text-right">CI 95%</th>
                </tr>
              </thead>
              <tbody>
                {linkEvaluation
                .filter(
                  (e) =>
                    !e.config.toLowerCase().includes("odds") &&
                    !e.label.toLowerCase().includes("kèo"),
                )
                .map((e, i) => (
                  <tr key={i} className="border-b border-hairline/50">
                    <td className="py-2 text-ink-secondary">{e.label}</td>
                    <td className="py-2 text-right font-mono text-ink">
                      {e.log_loss.toFixed(4)}
                    </td>
                    <td className="py-2 text-right font-mono">
                      <Badge size="sm" tone={e.delta < 0 ? "positive" : "neutral"}>
                        {e.delta >= 0 ? `+${e.delta.toFixed(4)}` : e.delta.toFixed(4)}
                      </Badge>
                    </td>
                    <td className="py-2 text-right font-mono text-ink-muted">
                      [{e.lo.toFixed(4)}, {e.hi.toFixed(4)}]
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  );
}
