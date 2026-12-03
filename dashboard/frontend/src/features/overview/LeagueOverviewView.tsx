"use client";

import { useEffect, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { forecastApi } from "@/lib/api";
import { useDashboardStore } from "@/stores/useDashboardStore";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { ErrorBanner } from "@/components/ui/ErrorBanner";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import { RuledKpiStrip } from "@/components/ui/RuledKpiStrip";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import type { MetaResponse } from "@/types/forecast";
import { ClubComparisonPanel } from "./ClubComparisonPanel";
import { SeasonRaceChart } from "./SeasonRaceChart";
import { StandingsTable } from "./StandingsTable";
import { HistoricalEdaCharts } from "./HistoricalEdaCharts";
import { TacticalMapPanel } from "./TacticalMapPanel";

export function LeagueOverviewView({ meta }: { meta?: MetaResponse }) {
  const theme = useDashboardStore((s) => s.theme);
  const audienceMode = useDashboardStore((s) => s.audienceMode);
  const season = useDashboardStore((s) => s.season);
  const selectedClub = useDashboardStore((s) => s.selectedClub);
  const setSelectedClub = useDashboardStore((s) => s.setSelectedClub);
  const predictWithClub = useDashboardStore((s) => s.predictWithClub);
  const [bottomView, setBottomView] = useState<"tactical" | "compare">("tactical");

  const overviewQuery = useQuery({
    queryKey: ["league-overview", season],
    queryFn: () => forecastApi.getLeagueOverview(season),
    placeholderData: keepPreviousData,
  });

  const tacticalMapQuery = useQuery({
    queryKey: ["tactical-league-map", season],
    queryFn: () => forecastApi.getLeagueTacticalMap(season),
    placeholderData: keepPreviousData,
    enabled: Boolean(season || meta?.latest_season),
  });

  const edaQuery = useQuery({
    queryKey: ["league-eda"],
    queryFn: () => forecastApi.getEda(),
  });

  useEffect(() => {
    const standings = overviewQuery.data?.standings;
    if (!standings?.length) return;
    if (!standings.some((s) => s.team_name === selectedClub)) {
      setSelectedClub(standings[0]!.team_name);
    }
  }, [overviewQuery.data, selectedClub, setSelectedClub]);

  const clubQuery = useQuery({
    queryKey: ["club-detail", selectedClub, season],
    queryFn: () => forecastApi.getClubDetail(selectedClub, season),
    placeholderData: keepPreviousData,
    enabled: Boolean(selectedClub),
  });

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

  const totalSeasons = edaQuery.data?.total_seasons ?? meta?.total_seasons;
  const seasonRange =
    meta?.first_season && meta?.latest_season
      ? `${meta.first_season} – ${meta.latest_season}`
      : edaQuery.data?.seasons.length
        ? `${edaQuery.data.seasons[0]!.season} – ${edaQuery.data.seasons[edaQuery.data.seasons.length - 1]!.season}`
        : "";

  return (
    <div className="space-y-5">
      <PageHeader
        title={`Toàn cảnh Mùa giải ${data.season} & Hồ sơ CLB`}
        description={`Theo dõi đường đua điểm số theo từng vòng, Bảng xếp hạng tích hợp chỉ số sức mạnh và lịch sử ${totalSeasons ? `${totalSeasons} mùa` : "nhiều mùa"} Ngoại Hạng Anh.`}
        badges={<Badge tone="positive">Mùa {data.season}</Badge>}
      />

      <RuledKpiStrip
        items={[
          {
            label: `Số trận (${data.season})`,
            value: data.kpis.matches_played,
            sublabel: "Dữ liệu sạch đã kiểm định",
            tone: "emerald",
          },
          {
            label: "Bàn thắng TB / trận",
            value: data.kpis.avg_goals_per_match.toFixed(2),
            sublabel: `Chủ thắng ${data.kpis.home_win_pct}% · Hòa ${data.kpis.draw_pct}%`,
            tone: "violet",
          },
          {
            label: "Đội dẫn đầu",
            value: data.kpis.leader_team,
            sublabel: `${data.kpis.leader_pts} điểm`,
            tone: "amber",
          },
          {
            label: totalSeasons ? `Toàn mẫu ${totalSeasons} mùa` : "Toàn mẫu lịch sử",
            value: edaQuery.data
              ? edaQuery.data.total_matches.toLocaleString()
              : meta
                ? meta.total_matches.toLocaleString()
                : "—",
            sublabel: edaQuery.data
              ? `H ${edaQuery.data.overall_home_pct}% · D ${edaQuery.data.overall_draw_pct}% · A ${edaQuery.data.overall_away_pct}%`
              : seasonRange,
            tone: "default",
          },
        ]}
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

      <StandingsTable
        season={data.season}
        rows={data.standings}
        selectedClub={selectedClub}
        onSelectClub={setSelectedClub}
        onPredictClub={(team, opp) => predictWithClub(team, opp, data.season)}
        audienceMode={audienceMode}
      />

      <HistoricalEdaCharts
        eda={edaQuery.data}
        clubDetail={clubQuery.data}
        theme={theme}
        audienceMode={audienceMode}
        onPredictClub={(team, opp) => predictWithClub(team, opp, data.season)}
      />

      {meta ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Phân tích nâng cao theo CLB
            </span>
            <SegmentedControl
              ariaLabel="Chọn góc nhìn phân tích nâng cao CLB"
              value={bottomView}
              onChange={setBottomView}
              options={[
                { value: "tactical", label: "Bản đồ Chiến thuật 20 CLB" },
                { value: "compare", label: "So sánh Phong độ & Elo đa mùa" },
              ]}
            />
          </div>

          {bottomView === "tactical" ? (
            <TacticalMapPanel
              data={tacticalMapQuery.data}
              isLoading={tacticalMapQuery.isLoading && !tacticalMapQuery.data}
              selectedClub={selectedClub}
              onSelectClub={setSelectedClub}
              theme={theme}
              audienceMode={audienceMode}
            />
          ) : (
            <ClubComparisonPanel
              seasons={meta.seasons}
              clubs={meta.clubs}
              theme={theme}
              audienceMode={audienceMode}
            />
          )}
        </div>
      ) : null}
    </div>
  );
}
