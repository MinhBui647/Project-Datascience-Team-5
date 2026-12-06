"use client";

import { useEffect, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { AlertTriangle, CalendarClock } from "lucide-react";
import { forecastApi } from "@/lib/api";
import { formatVerdictLabel } from "@/lib/formatters";
import { useDashboardStore, type OverviewSubTab } from "@/stores/useDashboardStore";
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

export type { OverviewSubTab };

function formatReadinessShort(verdict: string | null | undefined, isExpert: boolean): string {
  return formatVerdictLabel(verdict, isExpert);
}

export function LeagueOverviewView({ meta }: { meta?: MetaResponse }) {
  const theme = useDashboardStore((s) => s.theme);
  const audienceMode = useDashboardStore((s) => s.audienceMode);
  const season = useDashboardStore((s) => s.season);
  const selectedClub = useDashboardStore((s) => s.selectedClub);
  const setSelectedClub = useDashboardStore((s) => s.setSelectedClub);
  const overviewTab = useDashboardStore((s) => s.overviewSub);
  const setOverviewTab = useDashboardStore((s) => s.setOverviewSub);
  const predictWithClub = useDashboardStore((s) => s.predictWithClub);
  const setActiveTab = useDashboardStore((s) => s.setActiveTab);
  const setLabSubTab = useDashboardStore((s) => s.setLabSubTab);
  const [venue, setVenue] = useState<EdaVenue>("all");
  const [bottomView, setBottomView] = useState<"tactical" | "compare">("tactical");

  const isExpert = audienceMode === "expert";

  const seasonSimQuery = useQuery({
    queryKey: ["system", "season-simulation"],
    queryFn: () => forecastApi.getSystemSeasonSimulation(),
    enabled: overviewTab === "race_sim",
    staleTime: 60_000,
  });

  const clubIntelQuery = useQuery({
    queryKey: ["system", "club-intel"],
    queryFn: () => forecastApi.getSystemClubIntel(),
    enabled: overviewTab === "club_strength",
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
    enabled: Boolean(season || meta?.latest_season) && overviewTab === "club_strength",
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
    enabled: Boolean(selectedClub) && overviewTab === "club_strength",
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
  const latestMatchDate = meta?.latest_match_date ?? null;
  const simAsOf = seasonSimQuery.data?.data_as_of ?? null;
  const simDateMismatch = Boolean(simAsOf && latestMatchDate && simAsOf !== latestMatchDate);

  return (
    <div className="space-y-5">
      <PageHeader
        title={`Toàn cảnh Mùa giải ${data.season} & Hồ sơ CLB`}
        description="Khám phá nhịp ghi bàn, lợi thế sân nhà và phong cách CLB, rồi đặt các phát hiện vào bối cảnh đường đua mùa giải."
        badges={<Badge tone="positive">Mùa {data.season}</Badge>}
      />

      <nav aria-label="Khám phá EDA trong Tab 2" className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-hairline pb-3 text-xs">
        <button
          type="button"
          onClick={() => setLabSubTab("quality")}
          title="Mở EDA & Kiểm định dữ liệu"
          className="inline-flex min-h-[44px] md:min-h-[30px] cursor-pointer items-center rounded-md border border-positive-border bg-positive-bg px-3 py-1.5 font-semibold text-positive-ink transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-4"
        >
          Khám phá EDA
        </button>
        <a
          href="#eda-seasons"
          onClick={() => setOverviewTab("eda_history")}
          className="inline-flex min-h-[44px] md:min-h-[28px] items-center px-1.5 text-positive-ink underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4"
        >
          Xu hướng mùa giải
        </a>
        <a
          href="#eda-scores"
          onClick={() => setOverviewTab("eda_history")}
          className="inline-flex min-h-[44px] md:min-h-[28px] items-center px-1.5 text-ink-secondary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4"
        >
          Bản đồ tỷ số
        </a>
        <a
          href="#eda-club"
          onClick={() => setOverviewTab("club_strength")}
          className="inline-flex min-h-[44px] md:min-h-[28px] items-center px-1.5 text-ink-secondary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4"
        >
          Kiểm soát bóng &amp; cơ hội
        </a>
        <a
          href="#eda-advanced"
          onClick={() => {
            setOverviewTab("club_strength");
            setBottomView("compare");
          }}
          className="inline-flex min-h-[44px] md:min-h-[28px] items-center px-1.5 text-ink-secondary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4"
        >
          So sánh CLB
        </a>
      </nav>

      <RuledKpiStrip
        items={[
          {
            label: `Số trận (${data.season})`,
            value: data.kpis.matches_played.toLocaleString("vi-VN"),
            sublabel: explorerQuery.data?.seasons.find(s => s.season === data.season)?.complete ? "Mùa đủ trận để đối chiếu" : "Mẫu trận hiện có trong mùa",
            tone: "emerald",
          },
          {
            label: "Bàn thắng TB / trận",
            value: data.kpis.avg_goals_per_match.toLocaleString("vi-VN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
            sublabel: `Chủ thắng ${data.kpis.home_win_pct.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}% · Hòa ${data.kpis.draw_pct.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%`,
            tone: "violet",
          },
          {
            label: "Đội dẫn đầu",
            value: data.kpis.leader_team,
            sublabel: `${data.kpis.leader_pts.toLocaleString("vi-VN")} điểm`,
            tone: "amber",
          },
          {
            label: totalSeasons ? `Toàn mẫu ${totalSeasons} mùa` : "Toàn bộ dữ liệu",
            value: edaQuery.data
              ? edaQuery.data.total_matches.toLocaleString("vi-VN")
              : meta ? meta.total_matches.toLocaleString("vi-VN") : "—",
            sublabel: edaQuery.data
              ? `${totalSeasons ?? 27} mùa (gồm mùa đang đá): H ${edaQuery.data.overall_home_pct.toLocaleString("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}% · D ${edaQuery.data.overall_draw_pct.toLocaleString("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}% · A ${edaQuery.data.overall_away_pct.toLocaleString("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`
              : seasonRange,
            tone: "default",
          },
        ]}
      />

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline pb-3">
        <div className="max-w-full overflow-x-auto">
          <SegmentedControl<OverviewSubTab>
            ariaLabel="Chọn phân khu Toàn cảnh Mùa giải"
            value={overviewTab}
            onChange={setOverviewTab}
            options={[
              { value: "race_sim", label: "Đua vô địch & Mô phỏng" },
              { value: "club_strength", label: "Thực lực & Phong cách CLB" },
              { value: "eda_history", label: "Xu hướng EDA 27 mùa" },
            ]}
          />
        </div>
        {latestMatchDate ? (
          <span className="inline-flex items-center gap-1.5 text-xs text-ink-muted tabular-nums">
            <CalendarClock size={13} className="shrink-0" />
            Dữ liệu trận đấu mới nhất: <strong className="font-mono text-ink-secondary">{latestMatchDate}</strong>
          </span>
        ) : null}
      </div>

      {overviewTab === "race_sim" ? (
        <div className="space-y-5">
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

          {seasonSimQuery.data?.available ? (
            <div
              role="status"
              className={
                simDateMismatch
                  ? "flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning-border bg-warning-bg/55 px-4 py-3 text-xs text-warning-ink"
                  : "flex flex-wrap items-center justify-between gap-3 rounded-xl border border-hairline bg-subtle/60 px-4 py-2.5 text-xs text-ink-secondary"
              }
            >
              <div className="flex items-start gap-2.5">
                {simDateMismatch ? (
                  <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                ) : (
                  <CalendarClock size={15} className="shrink-0 mt-0.5 text-positive-mark" />
                )}
                <div>
                  <span className="font-semibold">
                    Mô phỏng tính đến{" "}
                    <span className="font-mono">{simAsOf ?? latestMatchDate ?? "Không rõ"}</span>
                  </span>
                  {simDateMismatch ? (
                    <span className="ml-1.5 opacity-90">
                      · BXH thực tế đến{" "}
                      <strong className="font-mono">{latestMatchDate}</strong> (mô phỏng chưa chạy lại vòng mới nhất).
                    </span>
                  ) : null}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {seasonSimQuery.data.readiness_verdict ? (
                  <Badge
                    tone={simDateMismatch ? "warning" : "neutral"}
                    size="sm"
                  >
                    {formatReadinessShort(seasonSimQuery.data.readiness_verdict, isExpert)}
                  </Badge>
                ) : null}
                <button
                  type="button"
                  onClick={() => setActiveTab("readiness")}
                  className="inline-flex min-h-[44px] md:min-h-[28px] items-center text-xs font-semibold underline-offset-4 hover:underline cursor-pointer"
                >
                  {isExpert ? "Kiểm tra Readiness →" : "Xem chất lượng dữ liệu →"}
                </button>
              </div>
            </div>
          ) : null}

          <SeasonSimulationPanel
            data={seasonSimQuery.data}
            isLoading={seasonSimQuery.isLoading && !seasonSimQuery.data}
            error={seasonSimQuery.error}
            onRetry={() => void seasonSimQuery.refetch()}
            selectedClub={selectedClub}
            onSelectClub={setSelectedClub}
            latestMatchDate={latestMatchDate}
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

      {overviewTab === "club_strength" ? (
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
                {data.standings.map((row) => (
                  <option key={row.team_name} value={row.team_name}>
                    #{row.rank} {row.team_name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => setOverviewTab("race_sim")}
              className="inline-flex min-h-[44px] md:min-h-[32px] items-center gap-1.5 rounded-lg border border-hairline-strong bg-subtle px-3 py-1.5 text-xs font-semibold text-ink hover:bg-elevated cursor-pointer"
            >
              ← Quay lại Bảng xếp hạng
            </button>
          </div>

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
                  {formatReadinessShort(clubIntelQuery.data.readiness_verdict, isExpert)}
                </Badge>
              ) : null}
            </div>
          ) : null}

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

          <StyleProfilePanel
            data={clubIntelQuery.data}
            isLoading={clubIntelQuery.isLoading && !clubIntelQuery.data}
            error={clubIntelQuery.error}
            onRetry={() => void clubIntelQuery.refetch()}
            selectedClub={selectedClub}
            onSelectClub={setSelectedClub}
          />

          <HistoricalEdaCharts
            clubDetail={clubQuery.data}
            theme={theme}
            audienceMode={audienceMode}
            onPredictClub={(team, opp) => predictWithClub(team, opp, data.season)}
          />

          {explorerQuery.isError ? <ErrorBanner message={(explorerQuery.error as Error).message} onRetry={() => explorerQuery.refetch()} /> : null}
          {explorerQuery.isLoading ? <LoadingSkeleton rows={2} /> : null}
          {explorerQuery.data ? <div aria-busy={explorerQuery.isFetching}>
            {explorerQuery.isPlaceholderData ? <p className="mb-2 text-xs text-ink-muted" role="status">Đang cập nhật hồ sơ theo CLB, mùa và sân đã chọn…</p> : null}
            <ClubPossessionEda data={explorerQuery.data} venue={venue} onVenueChange={setVenue} teams={data.standings.map(row => row.team_name)} onTeamChange={setSelectedClub} theme={theme} audienceMode={audienceMode} hideClubSelector />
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
      ) : null}

      {overviewTab === "eda_history" ? (
        <div className="space-y-5">
          {explorerQuery.isError ? <ErrorBanner message={(explorerQuery.error as Error).message} onRetry={() => explorerQuery.refetch()} /> : null}
          {explorerQuery.isLoading ? <LoadingSkeleton rows={2} /> : null}
          {explorerQuery.data ? <div aria-busy={explorerQuery.isFetching} className="space-y-5">
            {explorerQuery.isPlaceholderData ? <p className="text-xs text-ink-muted" role="status">Đang cập nhật biểu đồ theo bộ lọc…</p> : null}
            <SeasonEdaStory eda={explorerQuery.data} selectedSeason={data.season} theme={theme} />
            <ScoreDistributionEda data={explorerQuery.data} theme={theme} />
          </div> : null}
        </div>
      ) : null}
    </div>
  );
}
