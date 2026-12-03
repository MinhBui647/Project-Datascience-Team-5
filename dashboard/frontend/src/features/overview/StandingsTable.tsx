"use client";

import { useMemo, useState } from "react";
import { ArrowUpRight, Search, X } from "lucide-react";
import { ClubCrest } from "@/components/ui/ClubCrest";
import { EmptyState } from "@/components/ui/EmptyState";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import type { AudienceMode } from "@/stores/useDashboardStore";
import type { StandingsRow } from "@/types/forecast";

interface StandingsTableProps {
  season: string;
  rows: StandingsRow[];
  selectedClub: string;
  onSelectClub: (team: string) => void;
  onPredictClub: (team: string, opponent: string) => void;
  audienceMode: AudienceMode;
}

const ZONE_BAR: Record<string, string> = {
  ucl: "bg-positive-mark",
  uel: "bg-info-mark",
  relegation: "bg-negative-mark",
  midtable: "bg-transparent",
};

export function StandingsTable({
  season,
  rows,
  selectedClub,
  onSelectClub,
  onPredictClub,
  audienceMode,
}: StandingsTableProps) {
  const isExpert = audienceMode === "expert";
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState<"rank" | "elo" | "xg5">("rank");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? rows.filter((r) => r.team_name.toLowerCase().includes(q))
      : [...rows];
    if (sortBy === "elo") {
      list.sort((a, b) => (b.elo ?? -1) - (a.elo ?? -1));
    } else if (sortBy === "xg5") {
      list.sort((a, b) => (b.xg5 ?? -1) - (a.xg5 ?? -1));
    } else {
      list.sort((a, b) => a.rank - b.rank);
    }
    return list;
  }, [rows, query, sortBy]);

  const pickOpponent = (team: string) =>
    rows.find((r) => r.team_name !== team)?.team_name ?? "Arsenal";

  return (
    <div className="dash-card">
      <div className="dash-card-header">
        <div>
          <h3 className="dash-card-title">Bảng xếp hạng Ngoại Hạng Anh ({season})</h3>
          <p className="dash-card-subtitle">
            Bấm một dòng để xem Hồ sơ CLB bên dưới, hoặc bấm &ldquo;Dự đoán&rdquo; để dự đoán ngay
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-muted" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm CLB..."
              className="rounded-lg border border-hairline bg-subtle pl-8 pr-7 py-1.5 text-xs text-ink outline-none focus:border-positive-mark"
            />
            {query ? (
              <button
                type="button"
                aria-label="Xóa từ khóa"
                onClick={() => setQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink cursor-pointer"
              >
                <X size={12} />
              </button>
            ) : null}
          </div>

          <SegmentedControl
            ariaLabel="Sắp xếp bảng xếp hạng"
            value={sortBy}
            onChange={setSortBy}
            options={[
              { value: "rank", label: "Hạng" },
              { value: "elo", label: isExpert ? "Elo" : "Sức mạnh" },
              { value: "xg5", label: isExpert ? "xG5" : "Cơ hội xG" },
            ]}
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title={`Không tìm thấy CLB khớp "${query}"`}
          onReset={() => setQuery("")}
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-hairline bg-subtle/60 text-ink-muted text-[11px] uppercase tracking-wider">
                <th className="sticky left-0 z-10 bg-subtle py-2.5 pl-4 pr-2 text-left w-10">#</th>
                <th className="sticky left-10 z-10 bg-subtle py-2.5 px-2 text-left min-w-[118px] sm:min-w-[140px]">
                  CLB
                </th>
                <th className="py-2.5 px-1.5 sm:px-2 text-right" title="Số trận đã đấu">
                  Tr
                </th>
                <th
                  className="hidden lg:table-cell py-2.5 px-2 text-right"
                  title="Số trận thắng"
                >
                  T
                </th>
                <th
                  className="hidden lg:table-cell py-2.5 px-2 text-right"
                  title="Số trận hòa"
                >
                  H
                </th>
                <th
                  className="hidden lg:table-cell py-2.5 px-2 text-right"
                  title="Số trận thua"
                >
                  B
                </th>
                <th
                  className="py-2.5 px-1.5 sm:px-2 text-right"
                  title="Hiệu số bàn thắng - bàn bại"
                >
                  HS
                </th>
                <th className="py-2.5 px-1.5 sm:px-2 text-right">Điểm</th>
                <th
                  className="hidden lg:table-cell py-2.5 px-2 text-right"
                  title="Điểm trung bình mỗi trận (Points Per Game)"
                >
                  PPG
                </th>
                <th className="py-2.5 px-1.5 sm:px-2 text-right">
                  {isExpert ? "Elo" : "Sức mạnh"}
                </th>
                <th
                  className="hidden md:table-cell py-2.5 px-2 text-right"
                  title="Số bàn thắng kỳ vọng trung bình 5 trận gần nhất"
                >
                  xG5
                </th>
                <th className="hidden md:table-cell py-2.5 px-2 text-right">
                  5 trận gần nhất
                </th>
                <th className="py-2.5 pl-1.5 sm:pl-2 pr-3 sm:pr-4 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => {
                const active = r.team_name === selectedClub;
                return (
                  <tr
                    key={r.team_name}
                    onClick={() => onSelectClub(r.team_name)}
                    className={`border-b border-hairline/60 cursor-pointer transition-colors ${
                      active ? "bg-positive-bg/35" : "hover:bg-subtle/60"
                    }`}
                  >
                    <td
                      className={`sticky left-0 z-10 py-2.5 pl-3 pr-2 font-mono font-semibold text-ink-secondary ${
                        active ? "bg-subtle" : "bg-surface"
                      }`}
                    >
                      <span className="inline-flex items-center gap-2">
                        <span
                          className={`w-1 h-4 rounded-full ${ZONE_BAR[r.zone] ?? "bg-transparent"}`}
                        />
                        {r.rank}
                      </span>
                    </td>
                    <td
                      className={`sticky left-10 z-10 py-2.5 px-2 ${
                        active ? "bg-subtle" : "bg-surface"
                      }`}
                    >
                      <span className="inline-flex items-center gap-2 font-semibold text-ink whitespace-nowrap">
                        <ClubCrest
                          teamName={r.team_name}
                          shortCode={r.short_code}
                          logoSlug={r.logo_slug}
                          size="xs"
                        />
                        <span>{r.team_name}</span>
                      </span>
                    </td>
                    <td className="py-2.5 px-1.5 sm:px-2 text-right font-mono text-ink-secondary">{r.played}</td>
                    <td className="hidden lg:table-cell py-2.5 px-2 text-right font-mono text-ink-secondary">{r.won}</td>
                    <td className="hidden lg:table-cell py-2.5 px-2 text-right font-mono text-ink-secondary">{r.drawn}</td>
                    <td className="hidden lg:table-cell py-2.5 px-2 text-right font-mono text-ink-secondary">{r.lost}</td>
                    <td className="py-2.5 px-1.5 sm:px-2 text-right font-mono text-ink-secondary">
                      {r.gd > 0 ? `+${r.gd}` : r.gd}
                    </td>
                    <td className="py-2.5 px-1.5 sm:px-2 text-right font-mono font-bold text-ink">{r.pts}</td>
                    <td className="hidden lg:table-cell py-2.5 px-2 text-right font-mono text-ink-secondary">
                      {r.ppg.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-1.5 sm:px-2 text-right font-mono text-positive-ink font-medium">
                      {r.elo !== null ? r.elo.toFixed(0) : "—"}
                    </td>
                    <td className="hidden md:table-cell py-2.5 px-2 text-right font-mono text-info-ink">
                      {r.xg5 !== null ? r.xg5.toFixed(2) : "—"}
                    </td>
                    <td className="hidden md:table-cell py-2.5 px-2 text-right whitespace-nowrap">
                      <span className="inline-flex items-center gap-1">
                        {r.form5.map((f, i) => (
                          <span
                            key={i}
                            className={`inline-flex h-5 w-5 items-center justify-center rounded text-[10px] font-mono font-bold ${
                              f === "W"
                                ? "bg-positive-bg text-positive-ink border border-positive-border"
                                : f === "D"
                                  ? "bg-warning-bg text-warning-ink border border-warning-border"
                                  : "bg-negative-bg text-negative-ink border border-negative-border"
                            }`}
                          >
                            {f === "W" ? "T" : f === "D" ? "H" : "B"}
                          </span>
                        ))}
                      </span>
                    </td>
                    <td className="py-2.5 pl-1.5 sm:pl-2 pr-3 sm:pr-4 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onPredictClub(r.team_name, pickOpponent(r.team_name));
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-hairline bg-subtle px-2 py-1 text-[11px] font-semibold text-positive-ink hover:border-positive-border hover:bg-positive-bg cursor-pointer whitespace-nowrap"
                      >
                        Dự đoán <ArrowUpRight size={11} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="dash-card-footer">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-1 rounded-full bg-positive-mark" /> Top 4 (UCL)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-1 rounded-full bg-info-mark" /> Top 5–6 (UEL)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-1 rounded-full bg-negative-mark" /> Nhóm xuống hạng
          </span>
        </div>
      </div>
    </div>
  );
}
