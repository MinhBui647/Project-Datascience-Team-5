"use client";

import { useEffect } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { forecastApi } from "@/lib/api";
import { useDashboardStore } from "@/stores/useDashboardStore";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { ErrorBanner } from "@/components/ui/ErrorBanner";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import { RuledKpiStrip } from "@/components/ui/RuledKpiStrip";
import type { MetaResponse } from "@/types/forecast";
import { ClubComparisonPanel } from "./ClubComparisonPanel";
import { SeasonRaceChart } from "./SeasonRaceChart";
import { StandingsTable } from "./StandingsTable";
import { HistoricalEdaCharts } from "./HistoricalEdaCharts";

export function LeagueOverviewView({ meta }: { meta?: MetaResponse }) {
  const theme = useDashboardStore((s) => s.theme);
  const audienceMode = useDashboardStore((s) => s.audienceMode);
  const season = useDashboardStore((s) => s.season);
  const selectedClub = useDashboardStore((s) => s.selectedClub);
  const setSelectedClub = useDashboardStore((s) => s.setSelectedClub);
  const predictWithClub = useDashboardStore((s) => s.predictWithClub);

  const overviewQuery = useQuery({
    queryKey: ["league-overview", season],
    queryFn: () => forecastApi.getLeagueOverview(season),
    placeholderData: keepPreviousData,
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

  return (
    <div className="space-y-5">
      <PageHeader
        title={`Toàn cảnh Mùa giải ${data.season} & Hồ sơ CLB`}
        description="Theo dõi đường đua điểm số theo từng vòng, Bảng xếp hạng tích hợp chỉ số sức mạnh và lịch sử 27 mùa Ngoại Hạng Anh."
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
            label: "Toàn mẫu 27 mùa",
            value: edaQuery.data
              ? edaQuery.data.total_matches.toLocaleString()
              : "9,870",
            sublabel: edaQuery.data
              ? `H ${edaQuery.data.overall_home_pct}% · D ${edaQuery.data.overall_draw_pct}% · A ${edaQuery.data.overall_away_pct}%`
              : "2000/01 – 2026/27",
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
        <ClubComparisonPanel
          seasons={meta.seasons}
          clubs={meta.clubs}
          theme={theme}
          audienceMode={audienceMode}
        />
      ) : null}
    </div>
  );
}
