"use client";

import { useMemo } from "react";
import type { EChartsOption } from "echarts";
import { Swords } from "lucide-react";
import { EChartBase } from "@/components/charts/EChartBase";
import {
  CHART_FONT_MONO,
  escapeHtml,
  getLabPalette,
  getLabTooltipStyle,
  getSmartTooltipPosition,
} from "@/components/charts/chartTheme";
import type { Tv6H2HPanel, Tv6Result } from "@/types/tv6";
import { num, pct, RESULT_VI, ResultPill, resultColors, shortDate, Stat, Tv6Card, type Tv6Theme } from "./tv6Shared";

function ResultStrip({ w, d, l, home, theme }: { w: number; d: number; l: number; home: string; theme: Tv6Theme }) {
  const rc = resultColors(theme);
  const n = w + d + l;
  if (!n) return null;
  const parts: Array<[Tv6Result, number, string]> = [
    ["W", w, `${home} thắng`],
    ["D", d, "Hòa"],
    ["L", l, `${home} thua`],
  ];
  return (
    <div className="space-y-1.5">
      <div className="flex h-3 w-full gap-[2px] overflow-hidden rounded-full" role="img" aria-label={`${home}: ${w} thắng, ${d} hòa, ${l} thua`}>
        {parts.map(([r, v]) => (v ? <div key={r} style={{ width: `${(v / n) * 100}%`, backgroundColor: rc[r] }} /> : null))}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-secondary">
        {parts.map(([r, v, label]) => (
          <span key={r} className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: rc[r] }} aria-hidden />
            {label}: <b className="font-mono text-ink">{v}</b>
          </span>
        ))}
      </div>
    </div>
  );
}

export function H2HPanel({ data, theme, home, away }: { data: Tv6H2HPanel; theme: Tv6Theme; home: string; away: string }) {
  const palette = getLabPalette(theme);
  const rc = resultColors(theme);

  const option = useMemo<EChartsOption | null>(() => {
    const pts = data.meetings.filter((m) => m.home_xg !== null && m.away_xg !== null);
    if (!data.has_xg || pts.length < 2) return null;
    const own = (m: (typeof pts)[number]) => (m.home_team === home ? m.home_xg! : m.away_xg!);
    const opp = (m: (typeof pts)[number]) => (m.home_team === home ? m.away_xg! : m.home_xg!);
    const max = Math.ceil(Math.max(2, ...pts.map(own), ...pts.map(opp)) + 0.3);
    return {
      tooltip: {
        ...getLabTooltipStyle(theme),
        position: getSmartTooltipPosition(16) as unknown as NonNullable<
          Exclude<EChartsOption["tooltip"], unknown[] | undefined>
        >["position"],
        trigger: "item",
        formatter: (p: unknown) => {
          const m = pts[(p as { dataIndex: number }).dataIndex];
          if (!m) return "";
          return `<div style="font-weight:700">${escapeHtml(shortDate(m.date))} · ${escapeHtml(m.season ?? "")}</div>
            <div>${escapeHtml(m.home_team)} <b style="font-family:${CHART_FONT_MONO}">${m.home_goals}–${m.away_goals}</b> ${escapeHtml(m.away_team)}</div>
            <div>xG: <b style="font-family:${CHART_FONT_MONO}">${num(m.home_xg, 2)} – ${num(m.away_xg, 2)}</b></div>
            ${m.home_manager ? `<div style="color:${palette.textMuted}">${escapeHtml(m.home_manager)} vs ${escapeHtml(m.away_manager ?? "?")}</div>` : ""}`;
        },
      },
      grid: { top: 14, left: 48, right: 14, bottom: 44 },
      xAxis: {
        type: "value", min: 0, max,
        name: `xG của ${home}`, nameLocation: "middle", nameGap: 28,
        nameTextStyle: { color: palette.textMuted, fontSize: 12 },
        axisLabel: { color: palette.textMuted, fontFamily: CHART_FONT_MONO, fontSize: 12 },
        splitLine: { lineStyle: { color: palette.hairline, type: "dashed" } },
      },
      yAxis: {
        type: "value", min: 0, max,
        name: `xG của ${away}`, nameLocation: "middle", nameGap: 32,
        nameTextStyle: { color: palette.textMuted, fontSize: 12 },
        axisLabel: { color: palette.textMuted, fontFamily: CHART_FONT_MONO, fontSize: 12 },
        splitLine: { lineStyle: { color: palette.hairline, type: "dashed" } },
      },
      series: [
        {
          type: "scatter",
          symbolSize: 12,
          data: pts.map((m) => ({
            value: [own(m), opp(m)],
            itemStyle: { color: rc[m.result], borderColor: palette.surface, borderWidth: 2 },
          })),
          markLine: {
            silent: true,
            symbol: "none",
            lineStyle: { color: palette.textMuted, type: "dashed", width: 1 },
            label: { show: true, formatter: "Cân bằng xG", color: palette.textMuted, fontSize: 12, position: "insideEndTop" },
            data: [[{ coord: [0, 0] }, { coord: [max, max] }]],
          },
        },
      ],
    };
  }, [data, home, away, theme, palette, rc]);

  const f = data.formation;
  return (
    <Tv6Card
      index="5"
      title="Đối đầu chiến thuật"
      question="Các lần gặp trước diễn ra thế nào, và HLV, sơ đồ của hai đội gặp nhau ra sao?"
      status={data.status}
      icon={<Swords size={15} className="text-info-ink" />}
    >
      {data.n ? (
        <>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            <Stat label="Số lần gặp (Premier League)" value={data.n} />
            <Stat label={`Tỷ lệ ${home} thắng`} value={pct(data.wins / data.n)} />
            <Stat label="Tổng bàn thắng" value={`${data.goals_for}–${data.goals_against}`} hint={`${home} – ${away}`} />
            <Stat label="Bàn/trận" value={((data.goals_for + data.goals_against) / data.n).toFixed(2)} />
          </div>
          <ResultStrip w={data.wins} d={data.draws} l={data.losses} home={home} theme={theme} />
        </>
      ) : null}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-ink">12 lần gặp gần nhất</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-hairline text-left text-xs text-ink-muted">
                  <th className="py-1.5 pr-2 font-medium">Ngày</th>
                  <th className="py-1.5 pr-2 font-medium">Trận</th>
                  {data.has_xg ? <th className="py-1.5 pr-2 text-right font-medium">xG</th> : null}
                  <th className="py-1.5 text-right font-medium">{home}</th>
                </tr>
              </thead>
              <tbody>
                {data.meetings.map((m) => (
                  <tr key={m.date} className="border-b border-hairline/60 last:border-0">
                    <td className="py-1.5 pr-2 text-left font-mono text-ink-muted">{shortDate(m.date)}</td>
                    <td className="py-1.5 pr-2 text-ink">
                      {m.home_team} <b className="font-mono">{m.home_goals}–{m.away_goals}</b> {m.away_team}
                    </td>
                    {data.has_xg ? (
                      <td className="py-1.5 pr-2 text-right font-mono text-ink-secondary">
                        {m.home_xg !== null ? `${num(m.home_xg, 1)}–${num(m.away_xg, 1)}` : "—"}
                      </td>
                    ) : null}
                    <td className="py-1.5 text-right" title={RESULT_VI[m.result]}>
                      <ResultPill result={m.result} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="space-y-4">
          {option ? (
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-ink">Mỗi lần gặp theo xG hai đội</h3>
              <p className="text-xs text-ink-muted">
                Chấm nằm dưới đường chéo: {home} tạo cơ hội tốt hơn. Màu là kết quả (xanh lá: {home} thắng, xám: hòa, đỏ: {home} thua).
              </p>
              <EChartBase option={option} height={250} ariaLabel="Các lần gặp nhau theo xG" />
            </div>
          ) : null}

          {data.home_manager || data.away_manager ? (
            <div className="rounded-lg border border-hairline bg-subtle px-3 py-2.5 text-xs">
              <div className="font-semibold text-ink">HLV gặp HLV</div>
              <div className="mt-1 text-ink-secondary">
                {data.home_manager ?? "?"} ({home}) vs {data.away_manager ?? "?"} ({away})
              </div>
              <div className="mt-1 text-ink">
                {data.manager_meetings
                  ? `Đã gặp ${data.manager_meetings} lần khi cùng dẫn hai đội này: ${home} thắng ${data.manager_wins}, hòa ${data.manager_draws}, thua ${data.manager_losses}.`
                  : "Hai HLV chưa gặp nhau khi cùng dẫn hai đội này."}
              </div>
            </div>
          ) : null}

          {f ? (
            <div className="rounded-lg border border-hairline bg-subtle px-3 py-2.5 text-xs">
              <div className="font-semibold text-ink">
                Sơ đồ quen dùng: {f.home_shape} ({home}) vs {f.away_shape} ({away})
              </div>
              <div className="mt-1 text-ink-secondary">
                Toàn giải {f.seasons}, đội đá {f.home_shape} gặp đội đá {f.away_shape}: {f.n} trận
              </div>
              {f.n ? (
                <div className="mt-1 text-ink">
                  Thắng {pct(f.win)} · hòa {pct(f.draw)} · thua {pct(f.loss)} · {num(f.ppg, 2)} điểm/trận
                  {f.xg_for !== null ? ` · xG ${num(f.xg_for, 2)} – ${num(f.xg_against, 2)}` : ""}
                </div>
              ) : null}
            </div>
          ) : null}
          {data.notes.map((n) => (
            <p key={n} className="text-xs text-ink-muted">
              {n}
            </p>
          ))}
        </div>
      </div>
    </Tv6Card>
  );
}
