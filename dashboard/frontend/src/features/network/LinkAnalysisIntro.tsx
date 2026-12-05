"use client";

import { ArrowDown } from "lucide-react";
import { ClubCrest } from "@/components/ui/ClubCrest";
import type { AudienceMode } from "@/stores/useDashboardStore";
import type { RivalryRow } from "@/types/forecast";

export const LINK_CHAPTERS = [
  { id: "la-data", title: "Dữ liệu phân tích" },
  { id: "la-structure", title: "Tổng quan mạng lưới" },
  { id: "la-seasons", title: "Đội dẫn đầu từng mùa giải" },
  { id: "la-highlights", title: "Các điểm nổi bật" },
  { id: "la-results", title: "Kết quả và so sánh với Elo" },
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
            {nMatches.toLocaleString("vi-VN")} trận đấu cung cấp những thông tin gì về {nTeams} CLB Ngoại hạng Anh?
          </h2>
          <p className="text-sm text-ink-secondary leading-relaxed max-w-4xl">
            Mỗi CLB được biểu diễn là một nút, mỗi trận đấu là một liên kết từ đội thua sang đội thắng. Chỉ dựa trên kết
            quả đối đầu, không sử dụng bảng điểm, mạng lưới vẫn xác định được các đội mạnh, những cặp đối đầu có kết quả
            nghiêng hẳn về một phía, cũng như các giai đoạn của giải đấu.
          </p>
          {isExpert ? (
            <p className="text-xs text-ink-muted leading-relaxed max-w-4xl">
              Đồ thị có hướng từ đội thua sang đội thắng; trọng số mỗi trận phụ thuộc hiệu số (thắng cách biệt từ 3 bàn nhận
              toàn bộ, hòa chia đều). PageRank của một đội cao khi đội đó thắng các đội có PageRank cao, và được chuẩn hóa
              để giá trị trung bình mỗi CLB bằng 1. Cộng đồng được xác định bằng thuật toán Louvain.
            </p>
          ) : null}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          <Highlight
            value={`${nSeasons} mùa`}
            label={`${nMatches.toLocaleString("vi-VN")} trận đấu của ${nTeams} CLB; ${densityPct} số cặp CLB đã từng đối đầu.`}
          />
          <Highlight
            value={`${championsTop}/${fullSeasons}`}
            label="Số mùa giải đủ trận mà đội vô địch đồng thời đứng đầu mạng lưới, dù mạng lưới không sử dụng điểm số."
          />
          {topRivalry ? (
            <Highlight
              value={`${topRivalry.wins_a}–${topRivalry.draws}–${topRivalry.wins_b}`}
              label={`Thành tích thắng–hòa–thua của ${topRivalry.team_a} trước ${topRivalry.team_b} sau ${topRivalry.meetings} trận: cặp đối đầu chênh lệch nhất.`}
            >
              <ClubCrest teamName={topRivalry.team_a} size="xs" />
            </Highlight>
          ) : null}
          <Highlight
            value={eloGapPct === null ? "–" : eloGapPct <= 0 ? "Tốt hơn Elo" : `${eloGapPct.toFixed(1)}%`}
            label={
              eloGapPct === null
                ? "Chưa có kết quả so sánh với Elo."
                : eloGapPct <= 0
                  ? "Khi chỉ dùng mạng lưới, mô hình dự đoán tốt hơn so với khi chỉ dùng Elo của nhóm."
                  : "Chênh lệch sai số dự đoán giữa mạng lưới và Elo của nhóm, ở mức rất nhỏ."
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
