"use client";

import { UserMinus } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import type { Tv6AbsencePanel, Tv6TeamAbsence } from "@/types/tv6";
import { num, pct, Stat, TeamHeading, Tv6Card, type Tv6Theme, teamColors } from "./tv6Shared";

const POS_ORDER: Record<string, number> = { GK: 0, DEF: 1, MID: 2, FWD: 3 };
const POS_VI: Record<string, string> = { GK: "Thủ môn", DEF: "Hậu vệ", MID: "Tiền vệ", FWD: "Tiền đạo" };

function TeamAbsence({ data, color }: { data: Tv6TeamAbsence; color: string }) {
  const byLine = new Map<string, number>();
  for (const p of data.players) {
    if (p.status !== "Out" || !p.position) continue;
    byLine.set(p.position, (byLine.get(p.position) ?? 0) + (p.minutes_share5 ?? 0));
  }
  const heaviest = [...byLine.entries()].sort((a, b) => b[1] - a[1])[0];

  return (
    <div className="space-y-3">
      <TeamHeading team={data.team} color={color}>
        <Badge tone={data.n_out ? "negative" : "positive"} size="sm">
          {data.n_out} vắng
        </Badge>
        {data.n_doubtful ? (
          <Badge tone="warning" size="sm">
            {data.n_doubtful} bỏ ngỏ
          </Badge>
        ) : null}
      </TeamHeading>

      <div className="grid grid-cols-2 gap-2">
        <Stat
          label={`% phút thi đấu mất đi (${data.window_matches} trận gần nhất)`}
          value={pct(data.lost_minutes_share, 1)}
          hint="Tổng phút của người chắc chắn vắng ÷ tổng phút của đội"
        />
        <Stat
          label="% phút của người bỏ ngỏ"
          value={pct(data.doubtful_minutes_share, 1)}
          hint={heaviest && heaviest[1] > 0 ? `Tuyến thiệt hại nhất: ${POS_VI[heaviest[0]] ?? heaviest[0]}` : "Có thể vẫn ra sân"}
        />
      </div>

      {data.players.length === 0 ? (
        <div className="rounded-lg border border-hairline bg-subtle px-3 py-3 text-xs text-ink-secondary">
          Không có cầu thủ nào trong danh sách vắng mặt.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-hairline text-left text-[11px] text-ink-muted">
                <th className="py-1.5 pr-2 font-medium">Cầu thủ</th>
                <th className="py-1.5 pr-2 font-medium">Lý do</th>
                <th className="py-1.5 pr-2 font-medium">Phút thi đấu 5 trận gần nhất</th>
                <th className="py-1.5 pr-2 text-right font-medium">Đá chính</th>
                <th className="py-1.5 text-right font-medium">Cả mùa</th>
              </tr>
            </thead>
            <tbody>
              {[...data.players]
                .sort(
                  (a, b) =>
                    Number(a.status !== "Out") - Number(b.status !== "Out") ||
                    (b.minutes_share5 ?? 0) - (a.minutes_share5 ?? 0) ||
                    (POS_ORDER[a.position ?? ""] ?? 9) - (POS_ORDER[b.position ?? ""] ?? 9),
                )
                .map((p) => (
                  <tr key={`${p.name}-${p.reason}`} className="border-b border-hairline/60 last:border-0">
                    <td className="py-1.5 pr-2">
                      <div className="flex items-center gap-1.5">
                        <span className="w-8 shrink-0 font-mono text-[10.5px] text-ink-muted">{p.position ?? "—"}</span>
                        <span className="font-medium text-ink">{p.name}</span>
                        {p.ws_rating !== null ? (
                          <span className="font-mono text-[10.5px] text-ink-muted" title="Điểm trung bình WhoScored trong mùa">
                            {num(p.ws_rating, 2)}
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="py-1.5 pr-2">
                      <Badge tone={p.status === "Out" ? "negative" : "warning"} size="sm">
                        {p.reason}
                      </Badge>
                    </td>
                    <td className="py-1.5 pr-2">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-24 overflow-hidden rounded-full bg-subtle" aria-hidden>
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.min(100, (p.minutes_share5 ?? 0) * 100)}%`,
                              backgroundColor: color,
                              opacity: p.status === "Out" ? 1 : 0.55,
                            }}
                          />
                        </div>
                        <span className="font-mono tabular-nums text-ink-secondary">{pct(p.minutes_share5)}</span>
                      </div>
                    </td>
                    <td className="py-1.5 pr-2 text-right font-mono tabular-nums text-ink-secondary">
                      {p.starts5 ?? "—"}/{data.window_matches}
                    </td>
                    <td className="py-1.5 text-right font-mono tabular-nums text-ink-secondary">
                      {pct(p.minutes_share_season)}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function AbsencePanel({ data, theme }: { data: Tv6AbsencePanel; theme: Tv6Theme }) {
  const c = teamColors(theme);
  const h = data.home?.lost_minutes_share ?? null;
  const a = data.away?.lost_minutes_share ?? null;
  let summary: string | null = null;
  if (data.home && data.away && h !== null && a !== null) {
    const diff = h - a;
    summary =
      Math.abs(diff) < 0.03
        ? "Hai đội mất lượng phút thi đấu gần như nhau: lực lượng không tạo ra chênh lệch đáng kể."
        : `${diff > 0 ? data.home.team : data.away.team} thiệt hại nặng hơn: mất ${pct(Math.max(h, a), 1)} phút thi đấu so với ${pct(Math.min(h, a), 1)} của đối thủ.`;
  }

  return (
    <Tv6Card
      index="3"
      title="Nhân sự vắng mặt"
      question="Đội mất những ai, và họ quan trọng đến mức nào trong các trận gần đây?"
      status={data.status}
      icon={<UserMinus size={15} className="text-negative-ink" />}
    >
      {summary ? <p className="text-sm text-ink">{summary}</p> : null}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {data.home ? <TeamAbsence data={data.home} color={c.home} /> : null}
        {data.away ? <TeamAbsence data={data.away} color={c.away} /> : null}
      </div>
      <p className="text-[11px] text-ink-muted">
        Cầu thủ có 0% phút gần đây đã vắng từ trước, nên việc họ tiếp tục vắng ít làm thay đổi đội hình. Cột “Cả mùa” là phút đã đá
        chia cho số phút tối đa của đội trong mùa.
      </p>
    </Tv6Card>
  );
}
