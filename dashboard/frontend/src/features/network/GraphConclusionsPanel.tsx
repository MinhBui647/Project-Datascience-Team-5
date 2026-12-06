"use client";

import { AlertTriangle, ListChecks } from "lucide-react";
import type { AudienceMode } from "@/stores/useDashboardStore";
import type { NetworkGraphResponse, NetworkNode, SeasonStoryRow } from "@/types/forecast";

type NetworkSummary = NetworkGraphResponse["summary"];

const TOP_N = 10;

export function GraphConclusionsPanel({
  summary,
  nodes,
  seasons,
  communitiesCount,
  fullSeasons,
  audienceMode,
}: {
  summary: NetworkSummary;
  nodes: NetworkNode[];
  seasons: SeasonStoryRow[];
  communitiesCount: number;
  fullSeasons: number;
  audienceMode: AudienceMode;
}) {
  const isExpert = audienceMode === "expert";
  const densityPct = `${(summary.density * 100).toFixed(0)}%`;

  const full = seasons.filter((s) => s.status === "full");

  const leaderCounts = new Map<string, number>();
  for (const s of full) leaderCounts.set(s.pr_top_team, (leaderCounts.get(s.pr_top_team) ?? 0) + 1);
  const leaders = [...leaderCounts.entries()].sort((a, b) => b[1] - a[1]);

  const allTimeTop = new Set(
    [...nodes].sort((a, b) => b.pagerank_alltime - a.pagerank_alltime).slice(0, TOP_N).map((n) => n.club_id),
  );
  const perSeasonTop = [...nodes].sort((a, b) => b.mean_season_pagerank - a.mean_season_pagerank).slice(0, TOP_N);
  const risers = perSeasonTop.filter((n) => !allTimeTop.has(n.club_id));
  const current = seasons.find((s) => s.status === "in_progress");

  const fmt2 = (v: number) => v.toLocaleString("vi-VN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmt3 = (v: number) => v.toLocaleString("vi-VN", { minimumFractionDigits: 3, maximumFractionDigits: 3 });

  const findings: string[] = [
    `Mật độ ${densityPct} nên phân nhóm yếu${summary.modularity < 0.3 && isExpert ? ` (modularity ${fmt3(summary.modularity)})` : ""}: ${communitiesCount} nhóm chủ yếu theo giai đoạn tham dự.`,
    leaders.length > 0
      ? `${leaders[0]![0]} đứng đầu mạng lưới nhiều mùa nhất (${leaders[0]![1]}/${fullSeasons} mùa đủ trận)${
          leaders[1] ? `, tiếp theo là ${leaders[1][0]} (${leaders[1][1]} mùa)` : ""
        }.`
      : "",
    `Tính trung bình mỗi mùa, ${perSeasonTop[0]?.team ?? ""} dẫn đầu${
      risers.length > 0 ? `; ${risers.map((n) => `${n.team} (${n.seasons_in_league} mùa)`).join(", ")} vào top ${TOP_N} dù ít mùa` : ""
    }.`,
    current && current.spearman !== null
      ? `Mùa ${current.season} (${current.max_played} vòng): ${
          isExpert ? "độ khớp Spearman" : "mức tương đồng thứ hạng"
        } mới ở mức ${fmt2(current.spearman)}, còn biến động.`
      : "",
  ].filter(Boolean);

  const limits: string[] = [
    "Đội mới thăng hạng có ít trận đối đầu nên thứ hạng mạng lưới đầu mùa chưa ổn định.",
    isExpert
      ? "Tham số (cắt 3 bàn, cửa sổ 3 năm, nửa đời 365 ngày) chọn theo ngữ cảnh bóng đá, chưa kiểm tra độ nhạy."
      : "Một số tham số (cắt 3 bàn, cửa sổ 3 năm) chưa được kiểm tra độ nhạy với phương án khác.",
    "Thứ hạng mạng lưới chỉ phản ánh thứ tự, không đo khoảng cách sức mạnh giữa các đội.",
    "Chênh lệch giữa mạng lưới và BXH chỉ là gợi ý phân tích thêm, chưa kết luận nguyên nhân.",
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
        <ol className="dash-card-body space-y-3 text-sm text-ink-secondary leading-relaxed max-w-[68ch]">
          {findings.map((t, i) => (
            <li key={t} className="flex gap-3">
              <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-positive-bg font-mono text-xs font-semibold text-positive-ink">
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
        <ul className="dash-card-body space-y-2.5 text-sm text-ink-secondary leading-relaxed list-disc pl-9 pr-4 max-w-[68ch]">
          {limits.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
