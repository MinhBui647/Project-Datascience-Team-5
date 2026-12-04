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
import type { MetaResponse } from "@/types/forecast";
import { ClubComparisonPanel } from "./ClubComparisonPanel";
import { SeasonRaceChart } from "./SeasonRaceChart";
import { StandingsTable } from "./StandingsTable";
import { HistoricalEdaCharts } from "./HistoricalEdaCharts";
import { TacticalMapPanel } from "./TacticalMapPanel";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { SeasonEdaStory } from "./SeasonEdaStory";
import { ClubPossessionEda } from "./ClubPossessionEda";
import { ScoreDistributionEda } from "./ScoreDistributionEda";
import { SeasonSimulationPanel } from "@/features/system/SeasonSimulationPanel";
import { RankProbabilityHeatmap } from "@/features/system/RankProbabilityHeatmap";
import { TrueStrengthPanel } from "@/features/system/TrueStrengthPanel";
import { ScheduleDifficultyPanel } from "@/features/system/ScheduleDifficultyPanel";
import { StyleProfilePanel } from "@/features/system/StyleProfilePanel";
import type { EdaVenue } from "@/types/eda";

export function LeagueOverviewView({ meta }: { meta?: MetaResponse }) {
  const theme = useDashboardStore((s) => s.theme);
  const audienceMode = useDashboardStore((s) => s.audienceMode);
  const season = useDashboardStore((s) => s.season);
  const selectedClub = useDashboardStore((s) => s.selectedClub);
  const setSelectedClub = useDashboardStore((s) => s.setSelectedClub);
  const predictWithClub = useDashboardStore((s) => s.predictWithClub);
  const setLabSubTab = useDashboardStore((s) => s.setLabSubTab);
  const [venue, setVenue] = useState<EdaVenue>("all");
  const [systemView, setSystemView] = useState<"sim" | "strength_schedule" | "style">("sim");
  const [bottomView, setBottomView] = useState<"tactical" | "compare">("tactical");

  const seasonSimQuery = useQuery({
    queryKey: ["system", "season-simulation"],
    queryFn: () => forecastApi.getSystemSeasonSimulation(),
    enabled: systemView === "sim",
    staleTime: 60_000,
  });

  const clubIntelQuery = useQuery({
    queryKey: ["system", "club-intel"],
    queryFn: () => forecastApi.getSystemClubIntel(),
    enabled: systemView === "strength_schedule" || systemView === "style",
    staleTime: 60_000,
  });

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

  const explorerQuery = useQuery({
    queryKey: ["eda-explorer", season, selectedClub, venue],
    queryFn: () => forecastApi.getEdaExplorer({ season, team: selectedClub, venue }),
    placeholderData: keepPreviousData,
    enabled: Boolean(season && selectedClub),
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
  const seasonRange = meta?.first_season && meta?.latest_season
    ? `${meta.first_season} – ${meta.latest_season}`
    : "Đang tải phạm vi dữ liệu";

  return (
    <div className="space-y-5">
      <PageHeader
        title={`Toàn cảnh Mùa giải ${data.season} & Hồ sơ CLB`}
        description="Khám phá nhịp ghi bàn, lợi thế sân nhà và phong cách CLB, rồi đặt các phát hiện vào bối cảnh đường đua mùa giải."
        badges={<Badge tone="positive">Mùa {data.season}</Badge>}
      />

      <nav aria-label="Khám phá EDA trong Tab 2" className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-hairline pb-3 text-xs">
        <button
          type="button"
          onClick={() => setLabSubTab("quality")}
          title="Mở EDA & Kiểm định dữ liệu"
          className="inline-flex cursor-pointer items-center rounded-md border border-positive-border bg-positive-bg px-3 py-1.5 font-semibold text-positive-ink transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-4"
        >
          Khám phá EDA
        </button>
        <a href="#eda-seasons" className="text-positive-ink underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4">Xu hướng mùa giải</a>
        <a href="#eda-scores" className="text-ink-secondary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4">Bản đồ tỷ số</a>
        <a href="#eda-club" className="text-ink-secondary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4">Kiểm soát bóng &amp; cơ hội</a>
        <a href="#eda-advanced" onClick={() => setBottomView("compare")} className="text-ink-secondary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4">So sánh CLB</a>
      </nav>

      <RuledKpiStrip
        items={[
          {
            label: `Số trận (${data.season})`,
            value: data.kpis.matches_played,
            sublabel: explorerQuery.data?.seasons.find(s => s.season === data.season)?.complete ? "Mùa đủ trận để đối chiếu" : "Mẫu trận hiện có trong mùa",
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
            label: totalSeasons ? `Toàn mẫu ${totalSeasons} mùa` : "Toàn bộ dữ liệu",
            value: edaQuery.data
              ? edaQuery.data.total_matches.toLocaleString()
              : meta ? meta.total_matches.toLocaleString() : "—",
            sublabel: edaQuery.data
              ? `H ${edaQuery.data.overall_home_pct}% · D ${edaQuery.data.overall_draw_pct}% · A ${edaQuery.data.overall_away_pct}%`
              : seasonRange,
            tone: "default",
          },
        ]}
      />

      {explorerQuery.isError ? <ErrorBanner message={(explorerQuery.error as Error).message} onRetry={() => explorerQuery.refetch()} /> : null}
      {explorerQuery.isLoading ? <LoadingSkeleton rows={2} /> : null}
      {explorerQuery.data ? <div aria-busy={explorerQuery.isFetching} className="space-y-5">
        {explorerQuery.isPlaceholderData ? <p className="text-xs text-ink-muted" role="status">Đang cập nhật biểu đồ theo bộ lọc…</p> : null}
        <SeasonEdaStory eda={explorerQuery.data} selectedSeason={data.season} theme={theme} />
        <ScoreDistributionEda data={explorerQuery.data} theme={theme} />
      </div> : null}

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

      <section id="system-modules" className="space-y-4 scroll-mt-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
            Hệ thống Phân tích Mùa giải &amp; CLB (6 Mô-đun)
          </span>
          <div className="max-w-[calc(100vw-3rem)] overflow-x-auto">
            <SegmentedControl<"sim" | "strength_schedule" | "style">
              ariaLabel="Chọn góc nhìn Hệ thống Phân tích Mùa giải & CLB"
              value={systemView}
              onChange={setSystemView}
              options={[
                { value: "sim", label: "Mô phỏng BXH & Nhiệt 20×20" },
                { value: "strength_schedule", label: "Sức mạnh thật & Lịch 5 trận" },
                { value: "style", label: "Hồ sơ phong cách (Trục 1)" },
              ]}
            />
          </div>
        </div>

        {systemView === "sim" ? (
          <div className="space-y-5">
            <SeasonSimulationPanel
              data={seasonSimQuery.data}
              isLoading={seasonSimQuery.isLoading && !seasonSimQuery.data}
              error={seasonSimQuery.error}
              onRetry={() => void seasonSimQuery.refetch()}
              selectedClub={selectedClub}
              onSelectClub={setSelectedClub}
            />
            <RankProbabilityHeatmap
              data={seasonSimQuery.data}
              isLoading={seasonSimQuery.isLoading && !seasonSimQuery.data}
              error={seasonSimQuery.error}
              onRetry={() => void seasonSimQuery.refetch()}
              selectedClub={selectedClub}
              onSelectClub={setSelectedClub}
            />
          </div>
        ) : null}

        {systemView === "strength_schedule" ? (
          <div className="space-y-5">
            <TrueStrengthPanel
              data={clubIntelQuery.data}
              isLoading={clubIntelQuery.isLoading && !clubIntelQuery.data}
              error={clubIntelQuery.error}
              onRetry={() => void clubIntelQuery.refetch()}
              selectedClub={selectedClub}
              onSelectClub={setSelectedClub}
            />
            <ScheduleDifficultyPanel
              data={clubIntelQuery.data}
              isLoading={clubIntelQuery.isLoading && !clubIntelQuery.data}
              error={clubIntelQuery.error}
              onRetry={() => void clubIntelQuery.refetch()}
              selectedClub={selectedClub}
              onSelectClub={setSelectedClub}
            />
          </div>
        ) : null}

        {systemView === "style" ? (
          <StyleProfilePanel
            data={clubIntelQuery.data}
            isLoading={clubIntelQuery.isLoading && !clubIntelQuery.data}
            error={clubIntelQuery.error}
            onRetry={() => void clubIntelQuery.refetch()}
            selectedClub={selectedClub}
            onSelectClub={setSelectedClub}
          />
        ) : null}
      </section>

      <HistoricalEdaCharts
        clubDetail={clubQuery.data}
        theme={theme}
        audienceMode={audienceMode}
        onPredictClub={(team, opp) => predictWithClub(team, opp, data.season)}
      />

      {explorerQuery.data ? <div aria-busy={explorerQuery.isFetching}>
        {explorerQuery.isPlaceholderData ? <p className="mb-2 text-xs text-ink-muted" role="status">Đang cập nhật hồ sơ theo CLB, mùa và sân đã chọn…</p> : null}
        <ClubPossessionEda data={explorerQuery.data} venue={venue} onVenueChange={setVenue} teams={data.standings.map(row => row.team_name)} onTeamChange={setSelectedClub} theme={theme} audienceMode={audienceMode} />
      </div> : null}

      {meta ? (
        <section id="eda-advanced" className="space-y-3 scroll-mt-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted">Phân tích nâng cao theo CLB</span>
            <SegmentedControl
              ariaLabel="Chọn góc nhìn phân tích nâng cao CLB"
              value={bottomView}
              onChange={setBottomView}
              options={[
                { value: "tactical", label: "Bản đồ Chiến thuật 20 CLB" },
                { value: "compare", label: "So sánh CLB & EDA đa mùa" },
              ]}
            />
          </div>
          {bottomView === "tactical" ? <>
            {tacticalMapQuery.isError ? <ErrorBanner message={(tacticalMapQuery.error as Error).message} onRetry={() => tacticalMapQuery.refetch()} /> : null}
            <TacticalMapPanel
              data={tacticalMapQuery.data}
              isLoading={tacticalMapQuery.isLoading && !tacticalMapQuery.data}
              selectedClub={selectedClub}
              onSelectClub={setSelectedClub}
              theme={theme}
              audienceMode={audienceMode}
            />
          </> : <ClubComparisonPanel seasons={meta.seasons} clubs={meta.clubs} theme={theme} audienceMode={audienceMode} />}
        </section>
      ) : null}
    </div>
  );
}
