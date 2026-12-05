"use client";

import { Gavel } from "lucide-react";
import type { Tv6DisciplinePanel, Tv6TeamDiscipline } from "@/types/tv6";
import { num, pct, TeamDot, Tv6Card, type Tv6Theme, teamColors } from "./tv6Shared";

type Key = "fouls_pg" | "fouls_against_pg" | "yellow_pg" | "red_pg";
const ROWS: Array<[Key, string, number]> = [
  ["fouls_pg", "Phạm lỗi / trận", 1],
  ["fouls_against_pg", "Bị phạm lỗi / trận", 1],
  ["yellow_pg", "Thẻ vàng / trận", 2],
  ["red_pg", "Thẻ đỏ / trận", 2],
];

function Delta({ v, avg, k }: { v: number | null; avg: number | null; k: Key }) {
  // Thẻ đỏ quá hiếm (TB < 0,1/trận): 0 hay 1 thẻ trong 10 trận đã lệch hàng trăm %, so % dễ gây hiểu sai.
  if (k === "red_pg") return null;
  if (v === null || avg === null || avg === 0) return null;
  const d = v / avg - 1;
  if (Math.abs(d) < 0.1) return <span className="text-[10.5px] text-ink-muted"> ≈ TB</span>;
  return (
    <span className={`text-[10.5px] ${d > 0 ? "text-warning-ink" : "text-ink-muted"}`}>
      {" "}
      {d > 0 ? "▲" : "▼"} {pct(Math.abs(d))}
    </span>
  );
}

export function DisciplinePanel({ data, theme }: { data: Tv6DisciplinePanel; theme: Tv6Theme }) {
  const c = teamColors(theme);
  const teams: Array<[Tv6TeamDiscipline | null, string]> = [
    [data.home, c.home],
    [data.away, c.away],
  ];
  const lg = data.league;
  const rows = ROWS.filter(([k]) => [data.home, data.away, lg].some((t) => t && t[k] !== null));
  const ref = data.referee;

  return (
    <Tv6Card
      index="7"
      title="Kỷ luật và trọng tài"
      question="Đội có hay phạm lỗi không, trọng tài có rút nhiều thẻ, và chủ nhà có được lợi hơn không?"
      status={data.status}
      icon={<Gavel size={15} className="text-ink-secondary" />}
    >
      {data.scope ? <p className="text-xs text-ink-secondary">{data.scope}. ▲/▼ là chênh lệch so với trung bình giải (thẻ đỏ quá hiếm nên không so %).</p> : null}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-hairline text-[11px] text-ink-muted">
                <th className="py-1.5 pr-2 text-left font-medium">Chỉ số</th>
                {teams.map(([t, color]) =>
                  t ? (
                    <th key={t.team} className="py-1.5 pr-2 text-right font-medium">
                      <span className="inline-flex items-center gap-1.5">
                        <TeamDot color={color} />
                        {t.team}
                      </span>
                    </th>
                  ) : null,
                )}
                <th className="py-1.5 text-right font-medium">TB giải</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([k, label, d]) => (
                <tr key={k} className="border-b border-hairline/60 last:border-0">
                  <td className="py-1.5 pr-2 text-ink-secondary">{label}</td>
                  {teams.map(([t]) =>
                    t ? (
                      <td key={t.team} className="py-1.5 pr-2 text-right font-mono tabular-nums text-ink">
                        {num(t[k], d)}
                        <Delta v={t[k]} avg={lg?.[k] ?? null} k={k} />
                      </td>
                    ) : null,
                  )}
                  <td className="py-1.5 text-right font-mono tabular-nums text-ink-secondary">{num(lg?.[k] ?? null, d)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="rounded-lg border border-hairline bg-subtle px-3 py-2.5 text-xs">
          <div className="font-semibold text-ink">Trọng tài{ref ? `: ${ref.name}` : ""}</div>
          {ref ? (
            <>
              <div className="mt-0.5 text-ink-muted">
                {ref.n} trận bắt chính, mùa {ref.seasons}
              </div>
              <table className="mt-2 w-full">
                <thead>
                  <tr className="text-[11px] text-ink-muted">
                    <th className="py-1 text-left font-medium" />
                    <th className="py-1 text-right font-medium">{ref.name}</th>
                    <th className="py-1 text-right font-medium">TB giải</th>
                  </tr>
                </thead>
                <tbody className="font-mono tabular-nums">
                  <tr>
                    <td className="py-1 font-sans text-ink-secondary">Thẻ vàng / trận (2 đội)</td>
                    <td className="py-1 text-right text-ink">{num(ref.yellow_pg, 2)}</td>
                    <td className="py-1 text-right text-ink-secondary">{num(ref.league_yellow_pg, 2)}</td>
                  </tr>
                  <tr>
                    <td className="py-1 font-sans text-ink-secondary">Thẻ đỏ / trận</td>
                    <td className="py-1 text-right text-ink">{num(ref.red_pg, 2)}</td>
                    <td className="py-1 text-right text-ink-secondary">{num(ref.league_red_pg, 2)}</td>
                  </tr>
                  <tr>
                    <td className="py-1 font-sans text-ink-secondary">Phạm lỗi / trận</td>
                    <td className="py-1 text-right text-ink">{num(ref.fouls_pg, 1)}</td>
                    <td className="py-1 text-right text-ink-secondary">{num(ref.league_fouls_pg, 1)}</td>
                  </tr>
                  <tr>
                    <td className="py-1 font-sans text-ink-secondary">Chủ nhà thắng</td>
                    <td className="py-1 text-right text-ink">{pct(ref.home_win)}</td>
                    <td className="py-1 text-right text-ink-secondary">{pct(ref.league_home_win)}</td>
                  </tr>
                </tbody>
              </table>
              {ref.n < 20 ? <p className="mt-1 text-[11px] text-ink-muted">Dưới 20 trận: chênh lệch có thể chỉ là ngẫu nhiên.</p> : null}
            </>
          ) : (
            <p className="mt-1 text-ink-secondary">{data.referee_note}</p>
          )}
        </div>
      </div>
    </Tv6Card>
  );
}
