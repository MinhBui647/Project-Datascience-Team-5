"use client";

import { ClipboardCheck, Target } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import type { PredictionRow } from "@/types/forecast";
import type { Tv6PrematchResponse } from "@/types/tv6";
import { pct, signed, TeamDot, type Tv6Theme, teamColors } from "./tv6Shared";

interface Check {
  label: string;
  expected: string;
  actual: string;
}

/** Kiểm chứng: đặt các tín hiệu trước trận cạnh diễn biến thật của trận đã đá. */
function buildChecks(d: Tv6PrematchResponse): Check[] {
  const a = d.actual;
  if (!a) return [];
  const { home_team: home, away_team: away } = d.match;
  const [hg = 0, ag = 0] = a.score.split("-").map(Number);
  const checks: Check[] = [];

  const fh = d.form.home;
  const fa = d.form.away;
  if (fh && fa && fh.matches.length && fa.matches.length) {
    const ppgH = fh.points / fh.matches.length;
    const ppgA = fa.points / fa.matches.length;
    const better = Math.abs(ppgH - ppgA) < 0.2 ? null : ppgH > ppgA ? home : away;
    checks.push({
      label: "Phong độ 10 trận",
      expected: better ? `${better} có phong độ tốt hơn (${ppgH.toFixed(2)} so với ${ppgA.toFixed(2)} điểm/trận)` : "Hai đội ngang phong độ",
      actual: hg === ag ? "Hòa" : `${hg > ag ? home : away} thắng`,
    });
    if (fh.finishing_delta !== null && Math.abs(fh.finishing_delta) >= 2.5) {
      checks.push({
        label: `Dứt điểm của ${home}`,
        expected: `Đang ${fh.finishing_delta > 0 ? "vượt" : "dưới"} xG ${signed(fh.finishing_delta)} bàn`,
        actual: a.stats.find((s) => s.label.startsWith("xG")) ? `Ghi ${hg} bàn, xG trận này ${a.stats.find((s) => s.label.startsWith("xG"))!.home}` : `Ghi ${hg} bàn`,
      });
    }
  }
  const r = d.rest;
  if (r.rest_diff !== null && r.rest_diff !== 0 && r.home && r.away) {
    const fresher = r.rest_diff > 0 ? home : away;
    const freshWon = (r.rest_diff > 0 && hg > ag) || (r.rest_diff < 0 && ag > hg);
    checks.push({
      label: "Ngày nghỉ",
      expected: `${fresher} nghỉ nhiều hơn ${Math.abs(r.rest_diff)} ngày`,
      actual: freshWon ? `${fresher} thắng` : hg === ag ? "Hòa" : `${fresher} không thắng`,
    });
  }
  const ab = d.absences;
  if (ab.home && ab.away && ab.home.lost_minutes_share !== null && ab.away.lost_minutes_share !== null) {
    const diff = ab.home.lost_minutes_share - ab.away.lost_minutes_share;
    if (Math.abs(diff) >= 0.03) {
      const weaker = diff > 0 ? home : away;
      checks.push({
        label: "Lực lượng",
        expected: `${weaker} mất nhiều phút thi đấu hơn (${pct(Math.max(ab.home.lost_minutes_share, ab.away.lost_minutes_share), 1)})`,
        actual: hg === ag ? "Hòa" : `${hg > ag ? home : away} thắng`,
      });
    }
  }
  const disc = d.discipline;
  if (disc.referee && disc.referee.yellow_pg !== null) {
    const yh = a.stats.find((s) => s.label === "Thẻ vàng");
    if (yh) {
      checks.push({
        label: `Trọng tài ${disc.referee.name}`,
        expected: `Trung bình ${disc.referee.yellow_pg.toFixed(2)} thẻ vàng/trận`,
        actual: `${Number(yh.home) + Number(yh.away)} thẻ vàng`,
      });
    }
  }
  return checks;
}

export function ActualPanel({
  data,
  theme,
  prediction,
  isLoadingPrediction = false,
}: {
  data: Tv6PrematchResponse;
  theme: Tv6Theme;
  prediction?: PredictionRow | null;
  isLoadingPrediction?: boolean;
}) {
  const a = data.actual;
  if (!a) return null;
  const c = teamColors(theme);
  const checks = buildChecks(data);
  const pHomePct = prediction ? Math.round(prediction.p_home * 100) : null;
  const pDrawPct = prediction ? Math.round(prediction.p_draw * 100) : null;
  const pAwayPct = prediction ? Math.round(prediction.p_away * 100) : null;

  return (
    <section className="dash-card border-info-border" aria-label="Kiểm chứng sau trận">
      <div className="dash-card-header bg-info-bg/30">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ClipboardCheck size={15} className="text-info-ink" />
            <h2 className="dash-card-title">Kiểm chứng sau trận</h2>
          </div>
          <p className="dash-card-subtitle max-w-[68ch]">
            Các bảng bên dưới chỉ dùng dữ liệu trước ngày thi đấu, đúng như nhà phân tích nhìn thấy trước trận. Phần này đặt cạnh dự báo của mô hình và diễn biến thật.
          </p>
        </div>
      </div>

      <div className="dash-card-body space-y-6">
        {/* Dự báo mô hình trước trận vs Thực tế */}
        {prediction ? (
          <div className="rounded-xl border border-hairline bg-subtle/60 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-ink-muted">
                <Target size={14} className="text-info-ink" />
                <span>Dự báo mô hình trước trận vs Thực tế</span>
              </div>
              <Badge
                tone={prediction.correct ? "positive" : prediction.upset ? "warning" : "negative"}
                size="sm"
              >
                {prediction.correct
                  ? "Dự đoán đúng kết quả"
                  : prediction.upset
                    ? "Kết quả bất ngờ (Big Upset)"
                    : "Dự đoán lệch kết quả"}
              </Badge>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div className="rounded-lg border border-hairline bg-surface px-3.5 py-2.5">
                <div className="text-xs text-ink-muted">
                  Xác suất mô hình ({data.match.home_team} / Hòa / {data.match.away_team})
                </div>
                <div className="mt-1 font-mono text-base font-bold tabular-nums text-ink">
                  {pHomePct}% / {pDrawPct}% / {pAwayPct}%
                </div>
              </div>

              <div className="rounded-lg border border-hairline bg-surface px-3.5 py-2.5">
                <div className="text-xs text-ink-muted">Tỷ số mô hình dự đoán</div>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="font-mono text-xl font-bold tabular-nums text-info-ink">
                    {prediction.pred_score_consistent}
                  </span>
                  <span className="text-xs text-ink-muted font-mono tabular-nums">
                    (xG dự kiến {prediction.exp_home_goals.toFixed(2)}–{prediction.exp_away_goals.toFixed(2)})
                  </span>
                </div>
              </div>

              <div className="rounded-lg border border-hairline bg-surface px-3.5 py-2.5">
                <div className="text-xs text-ink-muted">Tỷ số thực tế</div>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="font-mono text-xl font-bold tabular-nums text-ink">
                    {a.score}
                  </span>
                  {a.halftime ? (
                    <span className="text-xs text-ink-muted">(Hiệp 1: {a.halftime})</span>
                  ) : null}
                </div>
              </div>
            </div>
          </div>
        ) : isLoadingPrediction ? (
          <div className="rounded-lg border border-hairline bg-subtle/40 px-3.5 py-2.5 text-xs text-ink-muted">
            Đang tải đối chiếu dự báo mô hình trước trận...
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className="space-y-2">
          <div className="flex items-baseline gap-3">
            <span className="font-mono text-3xl font-bold text-ink">{a.score}</span>
            {a.halftime ? <span className="text-xs text-ink-muted">Hiệp 1: {a.halftime}</span> : null}
            {a.referee ? <span className="text-xs text-ink-muted">· Trọng tài {a.referee}</span> : null}
          </div>
          {a.stats.length ? (
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-hairline text-xs text-ink-muted">
                  <th className="py-1.5 text-left font-medium">Thống kê trận</th>
                  <th className="py-1.5 text-right font-medium">
                    <span className="inline-flex items-center gap-1.5"><TeamDot color={c.home} />{data.match.home_team}</span>
                  </th>
                  <th className="py-1.5 text-right font-medium">
                    <span className="inline-flex items-center gap-1.5"><TeamDot color={c.away} />{data.match.away_team}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {a.stats.map((s) => (
                  <tr key={s.label} className="border-b border-hairline/60 last:border-0">
                    <td className="py-1 text-ink-secondary">{s.label}</td>
                    <td className="py-1 text-right font-mono tabular-nums text-ink">{s.home}</td>
                    <td className="py-1 text-right font-mono tabular-nums text-ink">{s.away}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-xs text-ink-muted">Nguồn hiện tại chỉ có tỷ số (cần clean/matches.csv để có thống kê chi tiết).</p>
          )}
        </div>
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-ink">Tín hiệu trước trận và kết quả thật</h3>
          {checks.length ? (
            <ul className="space-y-2">
              {checks.map((k) => (
                <li key={k.label} className="rounded-lg border border-hairline bg-subtle px-3 py-2 text-xs">
                  <div className="font-semibold text-ink">{k.label}</div>
                  <div className="text-ink-secondary">Trước trận: {k.expected}</div>
                  <div className="text-ink">Thực tế: {k.actual}</div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-ink-muted">Không có tín hiệu trước trận nào đủ rõ để đối chiếu.</p>
          )}
          <p className="text-xs text-ink-muted">
            Một trận đơn lẻ không đủ đánh giá độ ổn định của tín hiệu trước trận. Hãy xem nhiều trận để thấy xu hướng.
          </p>
        </div>
        </div>
      </div>
    </section>
  );
}
