"use client";

import { useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { forecastApi } from "@/lib/api";
import { useDashboardStore } from "@/stores/useDashboardStore";
import { ErrorBanner } from "@/components/ui/ErrorBanner";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import { RuledKpiStrip } from "@/components/ui/RuledKpiStrip";
import { ClubNetworkGraph, type GraphLayout } from "./ClubNetworkGraph";
import { DataCoveragePanel } from "./DataCoveragePanel";
import { EraCards } from "./EraCards";
import { GraphConclusionsPanel } from "./GraphConclusionsPanel";
import { LinkAnalysisIntro } from "./LinkAnalysisIntro";
import { NotableSeasonsPanel } from "./NotableSeasonsPanel";
import { PageRankComparisonChart } from "./PageRankComparisonChart";
import { RivalryBalancePanel } from "./RivalryBalancePanel";
import { SeasonTimeline } from "./SeasonTimeline";
import { SpearmanTrendChart } from "./SpearmanTrendChart";
import { StoryChapter } from "./StoryChapter";
import { TopPageRankChart } from "./TopPageRankChart";
import type { MetaResponse } from "@/types/forecast";

const VALID_LAYOUTS = new Set<GraphLayout>(["force", "circular", "focus"]);

export function NetworkView({ meta }: { meta?: MetaResponse }) {
  const theme = useDashboardStore((s) => s.theme);
  const audienceMode = useDashboardStore((s) => s.audienceMode);
  const inspectClubHistory = useDashboardStore((s) => s.inspectClubHistory);
  const networkClub = useDashboardStore((s) => s.networkClub);
  const setNetworkClub = useDashboardStore((s) => s.setNetworkClub);
  const networkView = useDashboardStore((s) => s.networkView);
  const setNetworkView = useDashboardStore((s) => s.setNetworkView);
  const prSeason = useDashboardStore((s) => s.prSeason);
  const setPrSeason = useDashboardStore((s) => s.setPrSeason);
  const isExpert = audienceMode === "expert";

  const [minMeetings, setMinMeetings] = useState(14);
  const resolvedView: GraphLayout = VALID_LAYOUTS.has(networkView as GraphLayout)
    ? (networkView as GraphLayout)
    : "force";

  const query = useQuery({
    queryKey: ["network-graph", prSeason, minMeetings],
    queryFn: () => forecastApi.getNetworkGraph(prSeason, minMeetings),
    placeholderData: keepPreviousData,
  });

  const resolvedClubId = useMemo(() => {
    const nodes = query.data?.nodes;
    if (!networkClub || !nodes) return null;
    const hit = nodes.find(
      (n) => n.club_id === networkClub || n.team.toLowerCase() === networkClub.toLowerCase(),
    );
    return hit?.club_id ?? null;
  }, [networkClub, query.data?.nodes]);

  if (query.isLoading && !query.data) return <LoadingSkeleton variant="overview" />;
  if (query.isError && !query.data) {
    return <ErrorBanner message={(query.error as Error).message} onRetry={() => query.refetch()} />;
  }

  const data = query.data;
  if (!data) return null;

  const totalSeasons = meta?.total_seasons ?? data.available_seasons.length;
  const nSeasons = data.season_story.length || totalSeasons;
  const { summary } = data;
  // Louvain modularity below ~0.3 is conventionally read as weak community structure
  const weakCommunities = summary.modularity < 0.3;
  const densityPct = `${(summary.density * 100).toFixed(0)}%`;

  const latestSeason = data.season_story[data.season_story.length - 1] ?? null;
  const championMisses = data.notable_seasons.filter((r) => r.kind === "champion_not_top");
  const worstChampionRank = Math.max(1, ...championMisses.map((r) => r.rank_pagerank));

  const pickSeason = (s: string, clubId: string) => {
    setPrSeason(s);
    setNetworkClub(clubId);
  };
  const selectSeason = (s: string) => {
    setPrSeason(s);
  };

  return (
    <div className="space-y-10">
      <LinkAnalysisIntro
        audienceMode={audienceMode}
        nTeams={summary.n_teams}
        nMatches={summary.n_matches}
        nSeasons={nSeasons}
        densityPct={densityPct}
        championsTop={data.champions_top_pagerank}
        fullSeasons={data.full_seasons}
        topRivalry={data.lopsided_pairs[0] ?? null}
        spearmanMean={summary.spearman_mean}
        dataCutoff={
          latestSeason
            ? latestSeason.status === "in_progress"
              ? `vòng ${latestSeason.max_played} mùa ${latestSeason.season}`
              : `hết mùa ${latestSeason.season}`
            : null
        }
        dashboardMatches={meta?.total_matches ?? null}
      />

      <StoryChapter
        id="la-data"
        step={1}
        question="Dữ liệu phân tích gồm những gì?"
        answer={
          <>
            {summary.n_matches.toLocaleString("vi-VN")} trận của {summary.n_teams} CLB qua {nSeasons} mùa. Đội trụ hạng lâu có nhiều trận và liên kết hơn.
          </>
        }
      >
        <RuledKpiStrip
          items={[
            {
              label: "Trận đấu",
              value: summary.n_matches.toLocaleString("vi-VN"),
              sublabel: `${nSeasons} mùa giải`,
              tone: "emerald",
            },
            {
              label: "CLB / cặp đã gặp nhau",
              value: `${summary.n_teams} / ${summary.n_edges_undirected}`,
              sublabel: `${densityPct} số cặp có thể có`,
              tone: "violet",
            },
            {
              label: isExpert ? "Louvain modularity" : "Mức tách nhóm",
              value: isExpert ? summary.modularity.toFixed(3) : weakCommunities ? "Rất yếu" : "Rõ rệt",
              sublabel: `${data.communities.length} nhóm${weakCommunities ? ", chủ yếu phân theo giai đoạn tham dự" : ""}`,
              tone: "amber",
            },
          ]}
        />
        <DataCoveragePanel seasons={data.season_story} nodes={data.nodes} theme={theme} />
      </StoryChapter>

      <StoryChapter
        id="la-structure"
        step={2}
        question="Tổng quan mạng lưới đối đầu"
        answer={
          <>
            Mật độ {densityPct} số cặp đã gặp; các CLB trụ hạng lâu ở trung tâm. Chọn một CLB để xem các cặp đối đầu.
          </>
        }
      >
        <ClubNetworkGraph
          nodes={data.nodes}
          edges={data.edges}
          communities={data.communities}
          minMeetings={minMeetings}
          onChangeMinMeetings={setMinMeetings}
          totalSeasons={totalSeasons}
          theme={theme}
          audienceMode={audienceMode}
          selectedClubId={resolvedClubId}
          onSelectClubId={setNetworkClub}
          layout={resolvedView}
          onChangeLayout={setNetworkView}
          onInspectClubHistory={inspectClubHistory}
        />
        <TopPageRankChart nodes={data.nodes} theme={theme} audienceMode={audienceMode} />
      </StoryChapter>

      <StoryChapter
        id="la-seasons"
        step={3}
        question="Đội nào dẫn đầu qua từng mùa giải?"
        answer={
          <>
            Đội vô địch đứng đầu mạng lưới ở{" "}
            <strong className="text-ink">
              {data.champions_top_pagerank}/{data.full_seasons}
            </strong>{" "}
            mùa đủ trận
            {championMisses.length > 0 ? ` (các mùa còn lại đều hạng ${worstChampionRank})` : ""}. Chọn một mùa để xem chi tiết.
          </>
        }
      >
        <SeasonTimeline
          seasons={data.season_story}
          selectedSeason={data.selected_season}
          onPickSeason={pickSeason}
          audienceMode={audienceMode}
        />
        <div className="grid grid-cols-1 xl:grid-cols-[1.4fr_1fr] gap-5 items-start">
          <PageRankComparisonChart
            availableSeasons={data.available_seasons}
            selectedSeason={data.selected_season}
            onSelectSeason={selectSeason}
            rows={data.season_comparison}
            spearmanMean={summary.spearman_mean}
            highlightClubId={resolvedClubId}
            theme={theme}
            audienceMode={audienceMode}
          />
          <NotableSeasonsPanel
            rows={data.notable_seasons}
            fullSeasons={data.full_seasons}
            championsTop={data.champions_top_pagerank}
            selectedSeason={data.selected_season}
            highlightClubId={resolvedClubId}
            onPick={pickSeason}
            audienceMode={audienceMode}
          />
        </div>
      </StoryChapter>

      <StoryChapter
        id="la-highlights"
        step={4}
        question="Cặp đấu chênh lệch nhất & 3 giai đoạn tham dự"
        answer={
          <>
            Tổng hợp các cặp đối đầu chênh lệch nhất, cân bằng nhất và 3 nhóm CLB theo giai đoạn tham dự.
          </>
        }
      >
        <RivalryBalancePanel
          lopsided={data.lopsided_pairs}
          balanced={data.balanced_pairs}
        />
        <EraCards
          communities={data.communities}
          nodes={data.nodes}
          modularity={summary.modularity}
          theme={theme}
          audienceMode={audienceMode}
        />
      </StoryChapter>

      <StoryChapter
        id="la-results"
        step={5}
        question="Kết quả của đồ thị"
        answer={
          <>
            Độ khớp thứ hạng mạng lưới vs BXH qua từng mùa và các giới hạn cần lưu ý.
          </>
        }
      >
        <SpearmanTrendChart
          seasons={data.season_story}
          spearmanMean={summary.spearman_mean}
          theme={theme}
          audienceMode={audienceMode}
        />
        <GraphConclusionsPanel
          summary={summary}
          nodes={data.nodes}
          seasons={data.season_story}
          communitiesCount={data.communities.length}
          fullSeasons={data.full_seasons}
          audienceMode={audienceMode}
        />
      </StoryChapter>
    </div>
  );
}
