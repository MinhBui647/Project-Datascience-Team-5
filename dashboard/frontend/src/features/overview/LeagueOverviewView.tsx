"use client";

import { useEffect } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ArrowRight, CalendarClock } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { ErrorBanner } from "@/components/ui/ErrorBanner";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import { RuledKpiStrip } from "@/components/ui/RuledKpiStrip";
import { ScheduleDifficultyPanel } from "@/features/system/ScheduleDifficultyPanel";
import { StyleProfilePanel } from "@/features/system/StyleProfilePanel";
import { TrueStrengthPanel } from "@/features/system/TrueStrengthPanel";
import { forecastApi } from "@/lib/api";
import { formatVerdictLabel } from "@/lib/formatters";
import { useDashboardStore } from "@/stores/useDashboardStore";
import type { MetaResponse } from "@/types/forecast";
import { HistoricalEdaCharts } from "./HistoricalEdaCharts";
import { SeasonOutcomePanel } from "./SeasonOutcomePanel";
import { SeasonRaceChart } from "./SeasonRaceChart";
import { StandingsTable } from "./StandingsTable";

export function LeagueOverviewView({ meta }: { meta?: MetaResponse }) {
  const theme = useDashboardStore((s) => s.theme);
  const audienceMode = useDashboardStore((s) => s.audienceMode);
  const season = useDashboardStore((s) => s.season);
  const selectedClub = useDashboardStore((s) => s.selectedClub);
  const setSelectedClub = useDashboardStore((s) => s.setSelectedClub);
  const clubProfileOpen = useDashboardStore((s) => s.clubProfileOpen);
  const setClubProfileOpen = useDashboardStore((s) => s.setClubProfileOpen);
  const predictWithClub = useDashboardStore((s) => s.predictWithClub);

  const isExpert = audienceMode === "expert";
  const isLatestSeason = Boolean(
    meta?.latest_season && season === meta.latest_season,
  );

  const overviewQuery = useQuery({
    queryKey: ["league-overview", season],
    queryFn: () => forecastApi.getLeagueOverview(season),
    placeholderData: keepPreviousData,
  });

  const seasonSimQuery = useQuery({
    queryKey: ["system", "season-simulation"],
    queryFn: () => forecastApi.getSystemSeasonSimulation(),
    enabled: !clubProfileOpen && isLatestSeason,
    staleTime: 60_000,
  });

  const clubIntelQuery = useQuery({
    queryKey: ["system", "club-intel"],
    queryFn: () => forecastApi.getSystemClubIntel(),
    enabled: clubProfileOpen && isLatestSeason,
    staleTime: 60_000,
  });

  const clubQuery = useQuery({
    queryKey: ["club-detail", selectedClub, season],
    queryFn: () => forecastApi.getClubDetail(selectedClub, season),
    enabled: Boolean(selectedClub) && clubProfileOpen,
  });

  useEffect(() => {
    if (
      clubProfileOpen ||
      overviewQuery.isPlaceholderData ||
      (season && overviewQuery.data?.season !== season)
    ) {
      return;
    }
    const standings = overviewQuery.data?.standings;
    if (!standings?.length) return;
    if (!standings.some((s) => s.team_name === selectedClub)) {
      setSelectedClub(standings[0]!.team_name);
    }
  }, [clubProfileOpen, overviewQuery.isPlaceholderData, overviewQuery.data, season, selectedClub, setSelectedClub]);

  if (overviewQuery.isLoading && !overviewQuery.data) {
    return <LoadingSkeleton variant="overview" />;
  }
  if (overviewQuery.isError && !overviewQuery.data) {
    return (
      <ErrorBanner
        message={(overviewQuery.error as Error).message}
        onRetry={() => overviewQuery.refetch()}
      />
    );
  }

  const data = overviewQuery.data;
  if (!data) return null;

  const latestMatchDate = meta?.latest_match_date ?? null;

  const nextOpponent =
    clubIntelQuery.data?.schedule_rows
      .find((r) => r.team === selectedClub)
      ?.opponents[0]?.opponent ??
    clubQuery.data?.match_log[0]?.opponent ??
    data.standings.find((r) => r.team_name !== selectedClub)?.team_name ??
    (selectedClub === "Arsenal" ? "Manchester City" : "Arsenal");

  return (
    <div className="space-y-5">
      <PageHeader
        title={
          clubProfileOpen
            ? `Hồ sơ CLB: ${selectedClub} (${data.season})`
            : `Đua vô địch & Hồ sơ CLB (${data.season})`
        }
        description={
          clubProfileOpen
            ? "Tổng hợp thực lực thật, phong cách thi đấu, độ khó 5 vòng tới và lịch sử sức mạnh Elo qua các mùa."
            : "Theo dõi bảng xếp hạng, đường đua điểm số và xác suất vô địch, Top 4, trụ hạng cuối mùa."
        }
        badges={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="positive">Mùa {data.season}</Badge>
            {latestMatchDate ? (
              <span className="inline-flex items-center gap-1.5 text-xs text-ink-muted tabular-nums">
                <CalendarClock size={13} className="shrink-0" />
                Dữ liệu trận đấu mới nhất:{" "}
                <strong className="font-mono text-ink-secondary">{latestMatchDate}</strong>
              </span>
            ) : null}
          </div>
        }
      />

      {!clubProfileOpen ? (
        <div className="space-y-5">
          <RuledKpiStrip
            items={[
              {
                label: `Số trận (${data.season})`,
                value: data.kpis.matches_played.toLocaleString("vi-VN"),
                sublabel: `Chủ thắng ${data.kpis.home_win_pct.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}% · Khách thắng ${data.kpis.away_win_pct.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%`,
                tone: "emerald",
              },
              {
                label: "Bàn thắng TB / trận",
                value: data.kpis.avg_goals_per_match.toLocaleString("vi-VN", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                }),
                sublabel: `Chủ thắng ${data.kpis.home_win_pct.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}% · Hòa ${data.kpis.draw_pct.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%`,
                tone: "violet",
              },
              {
                label: "Đội dẫn đầu",
                value: data.kpis.leader_team,
                sublabel: `${data.kpis.leader_pts.toLocaleString("vi-VN")} điểm`,
                tone: "amber",
              },
            ]}
          />

          <StandingsTable
            season={data.season}
            rows={data.standings}
            selectedClub={selectedClub}
            onSelectClub={setSelectedClub}
            onPredictClub={(team, opp) => predictWithClub(team, opp, data.season)}
            audienceMode={audienceMode}
          />

          <SeasonRaceChart
            season={data.season}
            standings={data.standings}
            trajectories={data.trajectories}
            selectedClub={selectedClub}
            onSelectClub={setSelectedClub}
            theme={theme}
            audienceMode={audienceMode}
          />

          {isLatestSeason ? (
            <SeasonOutcomePanel
              data={seasonSimQuery.data}
              isLoading={seasonSimQuery.isLoading && !seasonSimQuery.data}
              error={seasonSimQuery.error}
              onRetry={() => void seasonSimQuery.refetch()}
              selectedClub={selectedClub}
              onSelectClub={setSelectedClub}
              latestMatchDate={latestMatchDate}
            />
          ) : (
            <div className="dash-card p-5 text-xs text-ink-secondary flex flex-wrap items-center justify-between gap-2">
              <span>
                Mô phỏng xác suất kết thúc mùa giải (Monte Carlo 20.000 lượt) chỉ áp dụng cho mùa đang diễn ra (
                <strong className="font-mono text-ink">{meta?.latest_season}</strong>). Mùa{" "}
                <strong className="font-mono text-ink">{data.season}</strong> đã kết thúc ở bảng xếp hạng phía trên.
              </span>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          <div className="lab-sticky-subbar rounded-xl border border-hairline bg-surface/95 backdrop-blur px-4 py-2.5 shadow-sm flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <label htmlFor="s14-club-select" className="text-xs font-semibold text-ink">
                Hồ sơ CLB đang xem
              </label>
              <select
                id="s14-club-select"
                aria-label="Hồ sơ CLB đang xem"
                value={selectedClub}
                onChange={(e) => setSelectedClub(e.target.value)}
                className="min-h-[44px] md:min-h-[32px] rounded-lg border border-hairline-strong bg-subtle px-3 py-1.5 text-xs font-semibold text-ink outline-none focus:border-positive-mark cursor-pointer"
              >
                {!data.standings.some((row) => row.team_name === selectedClub) ? (
                  <option value={selectedClub}>{selectedClub} · CLB lịch sử</option>
                ) : null}
                {data.standings.map((row) => (
                  <option key={row.team_name} value={row.team_name}>
                    #{row.rank} {row.team_name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setClubProfileOpen(false)}
                className="inline-flex min-h-[44px] md:min-h-[32px] items-center gap-1.5 rounded-lg border border-hairline-strong bg-subtle px-3 py-1.5 text-xs font-semibold text-ink hover:bg-elevated cursor-pointer"
              >
                ← Quay lại Bảng xếp hạng
              </button>
              <button
                type="button"
                onClick={() => predictWithClub(selectedClub, nextOpponent, data.season)}
                className="inline-flex min-h-[44px] md:min-h-[32px] items-center gap-1.5 rounded-lg border border-positive-border bg-positive-bg px-3 py-1.5 text-xs font-semibold text-positive-ink hover:opacity-90 cursor-pointer"
              >
                Dự đoán trận tới của CLB này <ArrowRight size={13} />
              </button>
            </div>
          </div>

          {isLatestSeason ? (
            <>
              {clubIntelQuery.data?.available ? (
                <div
                  role="status"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-hairline bg-subtle/60 px-4 py-2.5 text-xs text-ink-secondary"
                >
                  <div className="flex items-center gap-2">
                    <CalendarClock size={15} className="shrink-0 text-info-mark" />
                    <span>
                      Phân tích thực lực &amp; phong cách CLB đồng bộ theo dữ liệu giải đấu
                      {latestMatchDate ? (
                        <>
                          {" "}tính đến <strong className="font-mono text-ink">{latestMatchDate}</strong>
                        </>
                      ) : null}
                      {isExpert && clubIntelQuery.data.generated_at ? (
                        <span className="text-ink-muted"> · Xuất lúc {clubIntelQuery.data.generated_at}</span>
                      ) : null}
                    </span>
                  </div>
                  {clubIntelQuery.data.readiness_verdict ? (
                    <Badge
                      tone={clubIntelQuery.data.readiness_verdict === "PASS" ? "positive" : "warning"}
                      size="sm"
                    >
                      {formatVerdictLabel(clubIntelQuery.data.readiness_verdict, isExpert)}
                    </Badge>
                  ) : null}
                </div>
              ) : null}

              {/* Block 1: Thực lực thật vs May mắn & Phong cách thi đấu */}
              <div className="space-y-5">
                <TrueStrengthPanel
                  data={clubIntelQuery.data}
                  isLoading={clubIntelQuery.isLoading && !clubIntelQuery.data}
                  error={clubIntelQuery.error}
                  onRetry={() => void clubIntelQuery.refetch()}
                  selectedClub={selectedClub}
                  onSelectClub={setSelectedClub}
                />

                <StyleProfilePanel
                  data={clubIntelQuery.data}
                  isLoading={clubIntelQuery.isLoading && !clubIntelQuery.data}
                  error={clubIntelQuery.error}
                  onRetry={() => void clubIntelQuery.refetch()}
                  selectedClub={selectedClub}
                  onSelectClub={setSelectedClub}
                />
              </div>

              {/* Block 2: Độ khó lịch 5 vòng sắp tới */}
              <ScheduleDifficultyPanel
                data={clubIntelQuery.data}
                isLoading={clubIntelQuery.isLoading && !clubIntelQuery.data}
                error={clubIntelQuery.error}
                onRetry={() => void clubIntelQuery.refetch()}
                selectedClub={selectedClub}
                onSelectClub={setSelectedClub}
              />
            </>
          ) : (
            <div
              role="status"
              className="rounded-xl border border-hairline bg-subtle/60 px-4 py-3 text-xs text-ink-secondary flex flex-wrap items-center justify-between gap-2"
            >
              <span>
                3 bảng phân tích hiện tại (Thực lực thật, Phong cách thi đấu &amp; Độ khó lịch 5 vòng tới) chỉ áp dụng cho mùa đang diễn ra (
                <strong className="font-mono text-ink">{meta?.latest_season}</strong>). Bên dưới là lịch sử Elo và hiệu suất đầy đủ của{" "}
                <strong className="text-ink">{selectedClub}</strong> trong mùa{" "}
                <strong className="font-mono text-ink">{data.season}</strong>.
              </span>
            </div>
          )}

          {/* Block 3: Lịch sử sức mạnh Elo 27 mùa & So sánh đa CLB hợp nhất */}
          {clubQuery.isError && !clubQuery.data ? (
            <ErrorBanner
              message={(clubQuery.error as Error).message}
              onRetry={() => void clubQuery.refetch()}
            />
          ) : clubQuery.isLoading && !clubQuery.data ? (
            <LoadingSkeleton variant="overview" />
          ) : (
            <HistoricalEdaCharts
              clubDetail={clubQuery.data}
              seasons={meta?.seasons}
              clubs={meta?.clubs}
              theme={theme}
              audienceMode={audienceMode}
              onPredictClub={(team, opp) => predictWithClub(team, opp, data.season)}
            />
          )}
        </div>
      )}
    </div>
  );
}
