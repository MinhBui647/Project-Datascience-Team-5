"use client";

import { ArrowDown } from "lucide-react";
import { ClubCrest } from "@/components/ui/ClubCrest";
import type { AudienceMode } from "@/stores/useDashboardStore";
import type { RivalryRow } from "@/types/forecast";

export const LINK_CHAPTERS = [
  { id: "la-data", title: "Dữ liệu gồm những gì?" },
  { id: "la-structure", title: "Toàn cảnh mạng lưới" },
  { id: "la-seasons", title: "Ai thống trị từng mùa?" },
  { id: "la-highlights", title: "Điểm nổi bật" },
  { id: "la-results", title: "Kết quả tính toán" },
] as const;

function Highlight({ value, label, children }: { value: React.ReactNode; label: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-hairline bg-subtle/60 px-3.5 py-3 space-y-1">
      <div className="flex items-center gap-2 font-mono text-lg font-semibold text-ink tabular-nums">
        {children}
        {value}
      </div>
      <p className="text-xs text-ink-secondary leading-relaxed">{label}</p>
    </div>
  );
}

export function LinkAnalysisIntro({
  audienceMode,
  nTeams,
  nMatches,
  nSeasons,
  densityPct,
  championsTop,
  fullSeasons,
  topRivalry,
  eloGapPct,
}: {
  audienceMode: AudienceMode;
  nTeams: number;
  nMatches: number;
  nSeasons: number;
  densityPct: string;
  championsTop: number;
  fullSeasons: number;
  topRivalry: RivalryRow | null;
  eloGapPct: number | null;
}) {
  const isExpert = audienceMode === "expert";

  const jump = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="dash-card">
      <div className="dash-card-body space-y-5">
        <div className="space-y-2">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-info-ink">
            Link Analysis · Phân tích mạng lưới đối đầu
          </div>
          <h2 className="text-lg font-semibold text-ink leading-snug">
            {nMatches.toLocaleString("vi-VN")} trận đấu kể gì về {nTeams} CLB Ngoại hạng Anh?
          </h2>
          <p className="text-sm text-ink-secondary leading-relaxed max-w-4xl">
            Mỗi CLB là một điểm, mỗi trận là một đường nối, đội thua “bầu” cho đội thắng. Chỉ từ chuyện ai thắng ai, không
            cần bảng điểm, mạng lưới vẫn nhận ra ai là đội mạnh, đội nào là “khắc tinh” của đội nào, và các thời kỳ của giải
            đấu.
          </p>
          {isExpert ? (
            <p className="text-xs text-ink-muted leading-relaxed max-w-4xl">
              Đồ thị có hướng “thua → thắng”, mỗi trận chia phần theo hiệu số (thắng từ 3 bàn nhận trọn, hòa chia đôi).
              PageRank cao khi thắng được các đội có PageRank cao, chuẩn hóa để trung bình mỗi CLB bằng 1. Cộng đồng tìm
              bằng Louvain.
            </p>
          ) : null}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          <Highlight
            value={`${nSeasons} mùa`}
            label={`${nMatches.toLocaleString("vi-VN")} trận, ${nTeams} CLB; ${densityPct} số cặp CLB đã từng gặp nhau.`}
          />
          <Highlight
            value={`${championsTop}/${fullSeasons}`}
            label="mùa đủ trận có đội vô địch cũng đứng đầu mạng lưới, dù mạng lưới không hề biết điểm số."
          />
          {topRivalry ? (
            <Highlight
              value={`${topRivalry.wins_a}–${topRivalry.draws}–${topRivalry.wins_b}`}
              label={`${topRivalry.team_a} gặp ${topRivalry.team_b} sau ${topRivalry.meetings} trận: cặp đối đầu một chiều nhất.`}
            >
              <ClubCrest teamName={topRivalry.team_a} size="xs" />
            </Highlight>
          ) : null}
          <Highlight
            value={eloGapPct === null ? "–" : eloGapPct <= 0 ? "Hơn Elo" : `${eloGapPct.toFixed(1)}%`}
            label={
              eloGapPct === null
                ? "Chưa có kết quả so sánh với Elo."
                : eloGapPct <= 0
                  ? "Chỉ dùng mạng lưới, mô hình dự đoán còn tốt hơn khi chỉ dùng Elo của nhóm."
                  : "Khoảng cách sai số dự đoán giữa mạng lưới và Elo của nhóm: gần như ngang nhau."
            }
          />
        </div>

        <nav aria-label="Các phần của phân tích mạng lưới" className="flex flex-wrap gap-2">
          {LINK_CHAPTERS.map((c, i) => (
            <button
              key={c.id}
              type="button"
              onClick={() => jump(c.id)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-subtle px-2.5 py-1.5 text-xs text-ink-secondary hover:text-ink cursor-pointer"
            >
              <span className="font-mono text-info-ink">{i + 1}</span>
              {c.title}
              <ArrowDown size={12} className="text-ink-muted" />
            </button>
          ))}
        </nav>
      </div>
    </div>
  );
}
