"use client";

import { ClubCrest } from "@/components/ui/ClubCrest";
import type { AudienceMode } from "@/stores/useDashboardStore";
import type { SeasonStoryRow } from "@/types/forecast";

export function SeasonTimeline({
  seasons,
  selectedSeason,
  onPickSeason,
  audienceMode,
}: {
  seasons: SeasonStoryRow[];
  selectedSeason: string;
  onPickSeason: (season: string, clubId: string) => void;
  audienceMode: AudienceMode;
}) {
  const isExpert = audienceMode === "expert";
  const networkLabel = isExpert ? "Đứng đầu PageRank" : "Đứng đầu chỉ số vị thế mạng lưới";

  // Summaries use complete seasons only (38 rounds), the same basis as the rest of the page;
  // seasons with missing source matches and the season in progress are shown for reference.
  const finished = seasons.filter((s) => s.status === "full");
  const prTopCounts = new Map<string, { team: string; n: number }>();
  for (const s of finished) {
    const cur = prTopCounts.get(s.pr_top_club_id) ?? { team: s.pr_top_team, n: 0 };
    cur.n += 1;
    prTopCounts.set(s.pr_top_club_id, cur);
  }
  const leaders = [...prTopCounts.values()].sort((a, b) => b.n - a.n);
  const disagreements = finished.filter((s) => s.leader_club_id !== s.pr_top_club_id);

  return (
    <div className="dash-card">
      <div className="dash-card-header">
        <div>
          <h3 className="dash-card-title">Dòng thời gian: đội vô địch và đội đứng đầu mạng lưới</h3>
          <p className="dash-card-subtitle">
            Hàng trên: đội vô địch (mùa đang diễn ra: đội đang dẫn đầu) · Hàng dưới: đội đứng đầu mạng lưới · Viền cam:
            hai đội khác nhau · Chọn một mùa để xem chi tiết bên dưới
          </p>
        </div>
      </div>
      <div className="dash-card-body space-y-4">
        <div className="overflow-x-auto pb-1">
          <div
            className="grid gap-1.5 min-w-max xl:min-w-0"
            style={{ gridTemplateColumns: `repeat(${seasons.length}, minmax(52px, 1fr))` }}
          >
            {seasons.map((s) => {
              const differ = s.leader_club_id !== s.pr_top_club_id;
              const active = s.season === selectedSeason;
              return (
                <button
                  key={s.season}
                  type="button"
                  onClick={() => onPickSeason(s.season, differ ? s.leader_club_id : s.pr_top_club_id)}
                  title={`${s.season}: ${s.status === "in_progress" ? "dẫn đầu" : "vô địch"} ${s.leader_team} · ${networkLabel.toLowerCase()} ${s.pr_top_team}${differ ? ` (đội vô địch xếp #${s.leader_pr_rank} mạng lưới)` : ""}`}
                  aria-pressed={active}
                  className={`min-h-[44px] min-w-[44px] flex flex-col items-center gap-1.5 rounded-lg border px-1 py-2 cursor-pointer ${
                    active
                      ? "border-info-border bg-info-bg"
                      : differ
                        ? "border-warning-border bg-warning-bg"
                        : "border-hairline bg-subtle/60 hover:bg-subtle"
                  } ${s.status === "in_progress" ? "border-dashed" : ""}`}
                >
                  <span className="font-mono text-xs text-ink-muted">{s.season.slice(2)}</span>
                  <ClubCrest teamName={s.leader_team} size="sm" />
                  <ClubCrest teamName={s.pr_top_team} size="sm" />
                  {s.status !== "full" ? (
                    <span className="text-xs text-ink-muted leading-tight whitespace-nowrap">
                      {s.status === "in_progress" ? "đang đá" : "thiếu trận"}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="space-y-1.5 max-w-xs">
            <div className="font-semibold text-ink">Số mùa đứng đầu mạng lưới ({finished.length} mùa đủ trận)</div>
            <ul className="space-y-1">
              {leaders.slice(0, 6).map((l) => (
                <li key={l.team} className="flex items-center gap-2">
                  <ClubCrest teamName={l.team} size="xs" />
                  <span className="flex-1 text-ink-secondary">{l.team}</span>
                  <span className="font-mono tabular-nums text-ink">{l.n}</span>
                </li>
              ))}
            </ul>
          </div>
          <ul className="space-y-2 text-ink-secondary leading-relaxed max-w-[68ch] list-disc pl-5">
            <li>
              Trong {finished.length} mùa đủ trận, đội vô địch và đội đứng đầu{" "}
              {isExpert ? "PageRank" : "chỉ số vị thế mạng lưới"} trùng nhau ở{" "}
              <strong className="text-ink">
                {finished.length - disagreements.length}/{finished.length}
              </strong>{" "}
              mùa.
            </li>
            {disagreements.length > 0 ? (
              <li>
                Các mùa khác nhau:{" "}
                {disagreements.map((s, i) => (
                  <span key={s.season}>
                    {i > 0 ? "; " : ""}
                    {s.season} ({s.leader_team} vô địch, {s.pr_top_team} đứng đầu mạng lưới)
                  </span>
                ))}
                .
              </li>
            ) : null}
            <li>
              Các chu kỳ nổi bật: Manchester United chiếm ưu thế giai đoạn 2000–2013, Chelsea giữa thập niên 2000, và
              Manchester City / Liverpool luân phiên từ cuối thập niên 2010. (Mùa thiếu trận hoặc đang diễn ra chỉ hiển
              thị tham khảo.)
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
