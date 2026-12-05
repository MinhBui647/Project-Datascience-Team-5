"use client";

import { AlertTriangle, ListChecks } from "lucide-react";
import type { AudienceMode } from "@/stores/useDashboardStore";
import type { NetworkGraphResponse, NetworkNode, RivalryRow, SeasonStoryRow } from "@/types/forecast";

type NetworkSummary = NetworkGraphResponse["summary"];

const TOP_N = 10;

export function GraphConclusionsPanel({
  summary,
  nodes,
  seasons,
  communitiesCount,
  championsTop,
  fullSeasons,
  lopsided,
  balanced,
  audienceMode,
}: {
  summary: NetworkSummary;
  nodes: NetworkNode[];
  seasons: SeasonStoryRow[];
  communitiesCount: number;
  championsTop: number;
  fullSeasons: number;
  lopsided: RivalryRow | null;
  balanced: RivalryRow | null;
  audienceMode: AudienceMode;
}) {
  const isExpert = audienceMode === "expert";
  const densityPct = `${(summary.density * 100).toFixed(0)}%`;

  const full = seasons.filter((s) => s.status === "full");
  const championMisses = full.filter((s) => s.leader_club_id !== s.pr_top_club_id);
  const worstChampionRank = Math.max(1, ...championMisses.map((s) => s.leader_pr_rank));

  const leaderCounts = new Map<string, number>();
  for (const s of full) leaderCounts.set(s.pr_top_team, (leaderCounts.get(s.pr_top_team) ?? 0) + 1);
  const leaders = [...leaderCounts.entries()].sort((a, b) => b[1] - a[1]);

  const allTimeTop = new Set(
    [...nodes].sort((a, b) => b.pagerank_alltime - a.pagerank_alltime).slice(0, TOP_N).map((n) => n.club_id),
  );
  const perSeasonTop = [...nodes].sort((a, b) => b.mean_season_pagerank - a.mean_season_pagerank).slice(0, TOP_N);
  const risers = perSeasonTop.filter((n) => !allTimeTop.has(n.club_id));
  const current = seasons.find((s) => s.status === "in_progress");

  const findings: string[] = [
    `Giải đấu gần như là một mạng lưới khép kín: ${densityPct} số cặp CLB đã từng đối đầu${
      summary.modularity < 0.3
        ? `, mức phân nhóm rất yếu${isExpert ? ` (modularity ${summary.modularity.toFixed(3)})` : ""}, và ${communitiesCount} nhóm tìm được chủ yếu phản ánh giai đoạn tham dự của các CLB`
        : ""
    }.`,
    `Không sử dụng điểm số, thứ hạng mạng lưới vẫn khớp với bảng xếp hạng ở mức trung bình ${summary.spearman_mean.toFixed(2)} (thang 0–1). Đội vô địch đứng đầu mạng lưới ở ${championsTop}/${fullSeasons} mùa đủ trận${
      championMisses.length > 0 ? `, các mùa còn lại đội vô địch xếp thứ ${worstChampionRank}` : ""
    }.`,
    leaders.length > 0
      ? `${leaders[0]![0]} đứng đầu mạng lưới nhiều mùa nhất (${leaders[0]![1]}/${fullSeasons} mùa đủ trận)${
          leaders[1] ? `, tiếp theo là ${leaders[1][0]} (${leaders[1][1]} mùa)` : ""
        }.`
      : "",
    `Sức mạnh tính trên toàn giai đoạn chủ yếu phản ánh thời gian tham dự. Khi tính trung bình mỗi mùa, ${perSeasonTop[0]?.team ?? ""} dẫn đầu${
      risers.length > 0 ? `, và ${risers.map((n) => `${n.team} (${n.seasons_in_league} mùa)`).join(", ")} vào top ${TOP_N} dù tham dự ít mùa hơn` : ""
    }.`,
    lopsided
      ? `Cặp đối đầu chênh lệch nhất là ${lopsided.team_a} – ${lopsided.team_b} (${lopsided.wins_a}–${lopsided.draws}–${lopsided.wins_b} sau ${lopsided.meetings} trận)${
          balanced
            ? `; cặp cân bằng nhất là ${balanced.team_a} – ${balanced.team_b} (${balanced.wins_a}–${balanced.draws}–${balanced.wins_b} sau ${balanced.meetings} trận)`
            : ""
        }.`
      : "",
    current && current.spearman !== null
      ? `Mùa ${current.season} mới qua ${current.max_played} vòng, độ khớp với bảng xếp hạng hiện ở mức ${current.spearman.toFixed(2)}; các con số của mùa này sẽ còn thay đổi khi có thêm trận đấu.`
      : "",
  ].filter(Boolean);

  const limits: string[] = [
    "Giải đấu có cơ chế lên xuống hạng: đội mới thăng hạng có ít trận đấu với các đội còn lại, nên sức mạnh mạng lưới của họ ở đầu mùa chưa ổn định.",
    isExpert
      ? "Các tham số (cắt hiệu số ở 3 bàn, cửa sổ 3 năm, nửa đời 365 ngày, hệ số giảm chấn PageRank) do nhóm tự xác định theo ý nghĩa bóng đá và chưa được kiểm tra độ nhạy."
      : "Một số lựa chọn khi tính toán (thắng cách biệt từ 3 bàn được tính như mức tối đa, chỉ xét dữ liệu 3 năm gần nhất) do nhóm tự xác định và chưa được đánh giá với các phương án khác.",
    "Thứ hạng mạng lưới cho biết thứ tự sức mạnh, không cho biết khoảng cách sức mạnh giữa các đội.",
    "Những trường hợp chênh lệch giữa mạng lưới và bảng xếp hạng là gợi ý để phân tích thêm, chưa phải kết luận về nguyên nhân.",
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1.4fr_1fr] gap-5 items-start">
      <div className="dash-card">
        <div className="dash-card-header">
          <h3 className="dash-card-title flex items-center gap-1.5">
            <ListChecks size={15} className="text-positive-ink" />
            Nhận xét và kết luận từ đồ thị
          </h3>
        </div>
        <ol className="dash-card-body space-y-3 text-sm text-ink-secondary leading-relaxed">
          {findings.map((t, i) => (
            <li key={t} className="flex gap-3">
              <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-positive-bg font-mono text-[11px] font-semibold text-positive-ink">
                {i + 1}
              </span>
              <span>{t}</span>
            </li>
          ))}
        </ol>
      </div>
      <div className="dash-card">
        <div className="dash-card-header">
          <h3 className="dash-card-title flex items-center gap-1.5">
            <AlertTriangle size={15} className="text-warning-ink" />
            Lưu ý khi đọc kết quả
          </h3>
        </div>
        <ul className="dash-card-body space-y-2.5 text-sm text-ink-secondary leading-relaxed list-disc pl-9 pr-4">
          {limits.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
