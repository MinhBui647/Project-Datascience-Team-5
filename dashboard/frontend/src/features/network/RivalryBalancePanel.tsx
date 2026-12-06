"use client";

import { ClubCrest } from "@/components/ui/ClubCrest";
import type { RivalryRow } from "@/types/forecast";

function RivalryList({ title, note, rows }: { title: string; note: string; rows: RivalryRow[] }) {
  return (
    <div className="space-y-2">
      <div className="max-w-[68ch]">
        <div className="text-xs font-semibold text-ink">{title}</div>
        <div className="text-xs text-ink-muted">{note}</div>
      </div>
      <ul className="space-y-1.5">
        {rows.map((r) => (
          <li
            key={`${r.club_id_a}-${r.club_id_b}`}
            className="rounded-lg border border-hairline bg-subtle/60 px-2.5 py-2 space-y-1.5"
          >
            <div className="flex items-center gap-2 text-xs">
              <ClubCrest teamName={r.team_a} size="xs" />
              <span className="font-medium text-ink truncate">{r.team_a}</span>
              <span className="font-mono tabular-nums text-ink-secondary shrink-0">
                {r.wins_a}–{r.draws}–{r.wins_b}
              </span>
              <span className="font-medium text-ink truncate">{r.team_b}</span>
              <ClubCrest teamName={r.team_b} size="xs" />
              <span className="ml-auto shrink-0 font-mono text-xs text-ink-muted">{r.meetings} trận</span>
            </div>
            <div
              className="h-1.5 rounded-full bg-hairline overflow-hidden"
              title={`${r.team_a} giành ${(r.points_share_a * 100).toFixed(0)}% số điểm của các trận đối đầu`}
            >
              <div
                className="h-full rounded-full bg-info-mark"
                style={{ width: `${Math.min(100, r.points_share_a * 100)}%` }}
              />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function RivalryBalancePanel({
  lopsided,
  balanced,
}: {
  lopsided: RivalryRow[];
  balanced: RivalryRow[];
}) {
  if (lopsided.length === 0 && balanced.length === 0) return null;

  return (
    <div className="dash-card">
      <div className="dash-card-header">
        <div>
          <h3 className="dash-card-title">Các cặp đối đầu chênh lệch và cân bằng nhất</h3>
          <p className="dash-card-subtitle">
            Các cặp đã gặp nhau từ 20 trận · thắng–hòa–thua tính theo đội bên trái · thanh màu: tỷ lệ điểm đội bên trái
            giành được
          </p>
        </div>
      </div>
      <div className="dash-card-body space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <RivalryList
            title="Chênh lệch nhất"
            note="Đều là đội thuộc nhóm đầu gặp đội yếu hơn rõ rệt"
            rows={lopsided}
          />
          <RivalryList
            title="Cân bằng nhất"
            note="Hai đội có thực lực tương đương qua nhiều năm"
            rows={balanced}
          />
        </div>
        <p className="text-sm text-ink-secondary leading-relaxed max-w-[68ch]">
          Các cặp đối đầu chênh lệch đều là đội thuộc nhóm đầu gặp đội yếu hơn rõ rệt, và mức chênh lệch đó duy trì ổn
          định qua nhiều mùa. Ngược lại, các cặp cân bằng nhất là những đội có thực lực tương đương
          {balanced[0]
            ? `, tiêu biểu là ${balanced[0].team_a} và ${balanced[0].team_b} với thành tích ${balanced[0].wins_a}–${balanced[0].draws}–${balanced[0].wins_b} sau ${balanced[0].meetings} lần đối đầu`
            : ""}
          .
        </p>
      </div>
    </div>
  );
}
