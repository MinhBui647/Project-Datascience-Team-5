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
  { id: "la-results", title: "Kết quả của đồ thị" },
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
  spearmanMean,
  dataCutoff,
  dashboardMatches,
}: {
  audienceMode: AudienceMode;
  nTeams: number;
  nMatches: number;
  nSeasons: number;
  densityPct: string;
  championsTop: number;
  fullSeasons: number;
  topRivalry: RivalryRow | null;
  spearmanMean: number;
  /** e.g. "vòng 8 mùa 2026/27": where the network snapshot ends */
  dataCutoff: string | null;
  /** Match count the rest of the dashboard currently uses (meta), to flag a different snapshot */
  dashboardMatches: number | null;
}) {
  const isExpert = audienceMode === "expert";

  const jump = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="dash-card">
      <div className="dash-card-body space-y-5">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-info-ink">
              {isExpert ? "Link Analysis · Phân tích mạng lưới đối đầu" : "Phân tích mạng lưới đối đầu"}
            </span>
            <span className="rounded-md border border-hairline bg-subtle px-2.5 py-0.5 text-xs text-ink-secondary">
              Dữ liệu mạng lưới: {nMatches.toLocaleString("vi-VN")} trận
              {dataCutoff ? `, tính đến ${dataCutoff}` : ""}
            </span>
          </div>
          {dashboardMatches !== null && dashboardMatches !== nMatches ? (
            <p className="rounded-lg border border-warning-border bg-warning-bg px-3 py-2 text-xs text-warning-ink leading-relaxed max-w-[68ch]">
              Các tab khác đang dùng dữ liệu cập nhật đến {dashboardMatches.toLocaleString("vi-VN")} trận. Kết quả
              mạng lưới được giữ theo mốc {nMatches.toLocaleString("vi-VN")} trận để thống nhất với báo cáo của nhóm.
            </p>
          ) : null}
          <h2 className="text-lg font-semibold text-ink leading-snug">
            Mạng lưới đối đầu {nTeams} CLB ({nMatches.toLocaleString("vi-VN")} trận)
          </h2>
          <p className="text-sm text-ink-secondary leading-relaxed max-w-[68ch]">
            Mỗi CLB là một nút, mỗi trận là một liên kết từ đội thua sang đội thắng (không dùng điểm số).
          </p>
          {isExpert ? (
            <details className="text-xs text-ink-muted max-w-[68ch]">
              <summary className="min-h-[44px] md:min-h-[28px] inline-flex items-center cursor-pointer font-medium hover:text-ink">
                Cách tính PageRank &amp; Louvain
              </summary>
              <p className="mt-1 leading-relaxed">
                Đồ thị có hướng từ đội thua sang đội thắng; trọng số phụ thuộc hiệu số (≥3 bàn nhận tối đa, hòa chia đều), chuẩn hóa TB = 1, phân nhóm bằng Louvain.
              </p>
            </details>
          ) : null}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          <Highlight
            value={`${nSeasons} mùa`}
            label={`${nMatches.toLocaleString("vi-VN")} trận · ${nTeams} CLB · ${densityPct} cặp đã gặp`}
          />
          <Highlight
            value={`${championsTop}/${fullSeasons}`}
            label="Mùa đủ trận có đội vô địch đứng đầu mạng lưới"
          />
          {topRivalry ? (
            <Highlight
              value={`${topRivalry.wins_a}–${topRivalry.draws}–${topRivalry.wins_b}`}
              label={`${topRivalry.team_a} vs ${topRivalry.team_b} (${topRivalry.meetings} trận): chênh lệch nhất`}
            >
              <ClubCrest teamName={topRivalry.team_a} size="xs" />
            </Highlight>
          ) : null}
          <Highlight
            value={spearmanMean.toLocaleString("vi-VN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            label={
              isExpert
                ? "Spearman TB mạng lưới vs BXH (thang 0–1)"
                : "Mức tương đồng thứ hạng TB (mạng lưới vs BXH, thang 0–1)"
            }
          />
        </div>

        <nav aria-label="Các phần của phân tích mạng lưới" className="flex flex-wrap gap-2">
          {LINK_CHAPTERS.map((c, i) => (
            <button
              key={c.id}
              type="button"
              onClick={() => jump(c.id)}
              className="inline-flex min-h-[44px] min-w-[44px] md:min-h-[28px] items-center gap-1.5 rounded-lg border border-hairline bg-subtle px-3 py-1.5 text-xs text-ink-secondary hover:text-ink cursor-pointer"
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
