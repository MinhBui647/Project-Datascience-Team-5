"use client";

import { ClubCrest } from "@/components/ui/ClubCrest";
import type { AudienceMode } from "@/stores/useDashboardStore";
import type { NotableSeasonRow } from "@/types/forecast";

const GROUPS: Array<{
  kind: NotableSeasonRow["kind"];
  title: string;
  note: string;
}> = [
  {
    kind: "champion_not_top",
    title: "Vô địch nhưng không đứng đầu mạng lưới",
    note: "Mạng lưới tính cả cách biệt tỷ số và sức mạnh đối thủ, nên một đội ít điểm hơn vẫn có thể đứng đầu.",
  },
  {
    kind: "pagerank_higher",
    title: "Mạng lưới đánh giá cao hơn BXH",
    note: "Có thể do đội thi đấu tốt trước các đối thủ mạnh, hoặc thường chỉ để thua với cách biệt nhỏ.",
  },
  {
    kind: "pagerank_lower",
    title: "Mạng lưới đánh giá thấp hơn BXH",
    note: "Có thể do điểm số chủ yếu đến từ các trận gặp đội yếu, hoặc thường chỉ thắng với cách biệt nhỏ.",
  },
];

export function NotableSeasonsPanel({
  rows,
  fullSeasons,
  championsTop,
  selectedSeason,
  highlightClubId,
  onPick,
  audienceMode,
}: {
  rows: NotableSeasonRow[];
  fullSeasons: number;
  championsTop: number;
  selectedSeason: string;
  highlightClubId: string | null;
  onPick: (season: string, clubId: string) => void;
  audienceMode: AudienceMode;
}) {
  const isExpert = audienceMode === "expert";
  if (rows.length === 0) return null;
  const championMisses = rows.filter((r) => r.kind === "champion_not_top");
  const worstChampionRank = Math.max(1, ...championMisses.map((r) => r.rank_pagerank));

  return (
    <div className="dash-card">
      <div className="dash-card-header">
        <div>
          <h3 className="dash-card-title">Những mùa giải đáng chú ý</h3>
          <p className="dash-card-subtitle">
            Chọn một dòng để hiển thị mùa đó trên biểu đồ bên cạnh
          </p>
        </div>
      </div>
      <div className="dash-card-body space-y-4">
        {fullSeasons > 0 ? (
          <p className="text-xs text-ink-secondary leading-relaxed">
            Đội vô địch đứng đầu mạng lưới ở{" "}
            <strong className="text-ink font-mono">
              {championsTop}/{fullSeasons}
            </strong>{" "}
            mùa đủ trận
            {championMisses.length > 0 ? ` và chưa lần nào xếp dưới hạng ${worstChampionRank}` : ""}. Các trường
            hợp chênh lệch hiếm khi xảy ra, vì vậy mỗi trường hợp đều đáng được phân tích kỹ.
          </p>
        ) : null}

        {GROUPS.map((g) => {
          const items = rows.filter((r) => r.kind === g.kind);
          if (items.length === 0) return null;
          return (
            <div key={g.kind} className="space-y-1.5">
              <div>
                <div className="text-xs font-semibold text-ink">{g.title}</div>
                <div className="text-[11px] text-ink-muted">{g.note}</div>
              </div>
              <ul className="space-y-1">
                {items.map((r) => {
                  const active = r.season === selectedSeason && r.club_id === highlightClubId;
                  return (
                    <li key={`${r.kind}-${r.season}-${r.club_id}`}>
                      <button
                        type="button"
                        onClick={() => onPick(r.season, r.club_id)}
                        aria-pressed={active}
                        className={`w-full flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs cursor-pointer ${
                          active
                            ? "border-info-border bg-info-bg text-ink"
                            : "border-hairline bg-subtle/60 text-ink-secondary hover:text-ink"
                        }`}
                      >
                        <span className="w-14 shrink-0 font-mono text-ink-muted">{r.season}</span>
                        <ClubCrest teamName={r.team} size="xs" />
                        <span className="flex-1 truncate font-medium">{r.team}</span>
                        <span className="shrink-0 font-mono tabular-nums">
                          BXH #{r.rank_points} · {isExpert ? "PR" : "mạng"} #{r.rank_pagerank}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}

        <p className="text-[11px] text-ink-muted leading-relaxed">
          Đây là gợi ý để phân tích thêm, chưa phải kết luận: để xác định nguyên nhân chênh lệch, cần đối chiếu lịch thi
          đấu và tỷ số của đội trong mùa giải đó.
        </p>
      </div>
    </div>
  );
}
