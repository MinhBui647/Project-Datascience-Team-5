"use client";

import { Timer } from "lucide-react";
import type { Tv6HalftimePanel, Tv6TeamHalftime } from "@/types/tv6";
import { pct, resultColors, Stat, TeamHeading, Tv6Card, type Tv6Theme, teamColors } from "./tv6Shared";

function Cell({ v, league, color, n }: { v: number | null; league: number | null; color: string; n: number }) {
  const diff = v !== null && league !== null ? v - league : null;
  return (
    <td className="px-1 py-1">
      <div
        className="rounded-md px-2 py-1.5 text-center"
        style={{ backgroundColor: v !== null ? `color-mix(in srgb, ${color} ${Math.round(8 + v * 55)}%, transparent)` : undefined }}
      >
        <div className="font-mono text-sm font-bold tabular-nums text-ink">{n ? pct(v) : "—"}</div>
        <div className="font-mono text-[10px] tabular-nums text-ink-muted">
          giải {pct(league)}
          {diff !== null && n >= 3 && Math.abs(diff) >= 0.1 ? (
            <span className={diff > 0 ? "text-ink" : "text-ink-secondary"}> ({diff > 0 ? "+" : "−"}{pct(Math.abs(diff))})</span>
          ) : null}
        </div>
      </div>
    </td>
  );
}

function TeamHalftime({ data, color, theme, leagueShare }: { data: Tv6TeamHalftime; color: string; theme: Tv6Theme; leagueShare: number | null }) {
  const rc = resultColors(theme);
  return (
    <div className="space-y-3">
      <TeamHeading team={data.team} color={color}>
        <span className="text-[11px] text-ink-muted">{data.n} trận</span>
      </TeamHeading>
      <table className="w-full text-xs">
        <thead>
          <tr className="text-[11px] text-ink-muted">
            <th className="py-1 text-left font-medium">Sau hiệp 1</th>
            <th className="py-1 font-medium">Thắng</th>
            <th className="py-1 font-medium">Hòa</th>
            <th className="py-1 font-medium">Thua</th>
          </tr>
        </thead>
        <tbody>
          {data.rows.map((r) => (
            <tr key={r.state}>
              <td className="py-1 pr-2 text-ink-secondary">
                {r.label.replace(" sau hiệp 1", "")} <span className="font-mono text-[10.5px] text-ink-muted">({r.n})</span>
              </td>
              <Cell v={r.win} league={r.league_win} color={rc.W} n={r.n} />
              <Cell v={r.draw} league={r.league_draw} color={rc.D} n={r.n} />
              <Cell v={r.loss} league={r.league_loss} color={rc.L} n={r.n} />
            </tr>
          ))}
        </tbody>
      </table>
      <div className="grid grid-cols-2 gap-2">
        <Stat label="Bàn thắng ghi ở hiệp 2" value={pct(data.second_half_goal_share)} hint={`Giải: ${pct(leagueShare)}`} />
        <Stat label="Bàn thua ở hiệp 2" value={pct(data.second_half_conceded_share)} hint={`Giải: ${pct(leagueShare)}`} />
      </div>
    </div>
  );
}

export function HalftimePanel({ data, theme }: { data: Tv6HalftimePanel; theme: Tv6Theme }) {
  const c = teamColors(theme);
  return (
    <Tv6Card
      index="6"
      title="Kịch bản theo hiệp"
      question="Khi dẫn hoặc bị dẫn sau hiệp 1, đội này thường kết thúc trận thế nào?"
      status={data.status}
      icon={<Timer size={15} className="text-warning-ink" />}
    >
      <p className="text-xs text-ink-secondary">
        Mùa {data.seasons.join(" và ")}. Mỗi ô là tỷ lệ kết quả cuối trận theo tình huống sau hiệp 1, kèm mức trung bình của cả giải.
        Ô ít trận (số trong ngoặc nhỏ) chỉ nên xem là tham khảo.
      </p>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {data.home ? <TeamHalftime data={data.home} color={c.home} theme={theme} leagueShare={data.league_second_half_share} /> : null}
        {data.away ? <TeamHalftime data={data.away} color={c.away} theme={theme} leagueShare={data.league_second_half_share} /> : null}
      </div>
    </Tv6Card>
  );
}
