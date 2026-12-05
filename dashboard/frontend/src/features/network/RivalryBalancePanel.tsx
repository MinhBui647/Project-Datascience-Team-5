"use client";

import { ClubCrest } from "@/components/ui/ClubCrest";
import type { RivalryRow } from "@/types/forecast";

function RivalryList({ title, note, rows }: { title: string; note: string; rows: RivalryRow[] }) {
  return (
    <div className="space-y-2">
      <div>
        <div className="text-xs font-semibold text-ink">{title}</div>
        <div className="text-[11px] text-ink-muted">{note}</div>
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
              <span className="ml-auto shrink-0 font-mono text-[11px] text-ink-muted">{r.meetings} trận</span>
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
  h4Supported,
}: {
  lopsided: RivalryRow[];
  balanced: RivalryRow[];
  h4Supported: boolean | null;
}) {
  if (lopsided.length === 0 && balanced.length === 0) return null;

  return (
    <div className="dash-card">
      <div className="dash-card-header">
        <div>
          <h3 className="dash-card-title">“Khắc tinh” có thật không?</h3>
          <p className="dash-card-subtitle">
            Các cặp gặp nhau từ 20 trận · thắng–hòa–thua tính theo đội bên trái · thanh xanh: tỷ lệ điểm đội bên trái
            giành được
          </p>
        </div>
      </div>
      <div className="dash-card-body space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <RivalryList
            title="Một chiều nhất"
            note="Đều là một đội nhóm đầu gặp một đội yếu hơn hẳn"
            rows={lopsided}
          />
          <RivalryList
            title="Cân bằng nhất"
            note="Hai đội có sức mạnh tương đương qua nhiều năm"
            rows={balanced}
          />
        </div>
        <p className="text-sm text-ink-secondary leading-relaxed">
          Các cặp một chiều đều là một đội nhóm đầu gặp một đội yếu hơn hẳn, và sự chênh lệch đó lặp lại bền bỉ qua
          nhiều mùa. Đây là loại thông tin mạng lưới nhìn thấy trực tiếp, còn một con số Elo thì không thể hiện. Khi đưa
          vào dự đoán, phần lớn khác biệt này đã được phản ánh qua sức mạnh hai đội
          {h4Supported === false
            ? ": giả thuyết H4 (đối đầu trực tiếp giúp dự đoán tốt hơn sau khi đã có Elo và phong độ) không được ủng hộ."
            : h4Supported === true
              ? ", dù giả thuyết H4 vẫn ghi nhận một mức cải thiện nhỏ."
              : "."}
        </p>
      </div>
    </div>
  );
}
