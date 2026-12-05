"use client";

import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { forecastApi } from "@/lib/api";
import { useDashboardStore } from "@/stores/useDashboardStore";
import { ErrorBanner } from "@/components/ui/ErrorBanner";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import { RuledKpiStrip } from "@/components/ui/RuledKpiStrip";
import { ClubNetworkGraph } from "./ClubNetworkGraph";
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

export function NetworkView({ meta }: { meta?: MetaResponse }) {
  const theme = useDashboardStore((s) => s.theme);
  const audienceMode = useDashboardStore((s) => s.audienceMode);
  const inspectClubHistory = useDashboardStore((s) => s.inspectClubHistory);
  const inspectMatchup = useDashboardStore((s) => s.inspectMatchup);
  const isExpert = audienceMode === "expert";

  const [season, setSeason] = useState("all");
  const [highlightClubId, setHighlightClubId] = useState<string | null>(null);
  const [minMeetings, setMinMeetings] = useState(14);

  const query = useQuery({
    queryKey: ["network-graph", season, minMeetings],
    queryFn: () => forecastApi.getNetworkGraph(season, minMeetings),
    placeholderData: keepPreviousData,
  });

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

  // The Predict tab only accepts clubs that play in the selected season, so open the pair
  // in the latest season where both clubs were in the league.
  const openPair = (teamA: string, teamB: string) => {
    const seasonsDesc = [...(meta?.seasons ?? [])].sort().reverse();
    const shared = seasonsDesc.find((s) => {
      const teams = meta?.season_teams[s] ?? [];
      return teams.includes(teamA) && teams.includes(teamB);
    });
    if (!shared) return;
    inspectMatchup(teamA, teamB, shared, undefined, {
      tab: "lab",
      subTab: "network",
      label: "Phân tích mạng lưới đối đầu",
    });
  };

  const pickSeason = (s: string, clubId: string) => {
    setSeason(s);
    setHighlightClubId(clubId);
  };
  const selectSeason = (s: string) => {
    setSeason(s);
    setHighlightClubId(null);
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
            Dữ liệu gồm {summary.n_matches.toLocaleString("vi-VN")} trận đấu Ngoại hạng Anh của {summary.n_teams} CLB
            trong {nSeasons} mùa giải. Mỗi mùa có 20 đội, nhưng thành phần thay đổi liên tục do cơ chế lên xuống hạng:
            chỉ một số ít CLB có mặt ở tất cả các mùa, trong khi nhiều CLB chỉ tham dự trong thời gian ngắn. Đặc điểm này
            cần được lưu ý khi phân tích mạng lưới, vì CLB tham dự càng lâu thì càng có nhiều trận đấu và liên kết.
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
            Mạng lưới có mật độ rất cao: {densityPct} số cặp CLB đã từng đối đầu. Các CLB lớn nằm ở trung tâm và có biểu
            tượng lớn nhất, do vừa thi đấu nhiều trận vừa giành chiến thắng trước nhiều đối thủ mạnh. Chọn một CLB trên đồ
            thị để xem các đối thủ mà CLB đó chiếm ưu thế hoặc gặp bất lợi.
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
            Dù không sử dụng điểm số, đội đứng đầu mạng lưới trùng với đội vô địch ở{" "}
            <strong className="text-ink">
              {data.champions_top_pagerank}/{data.full_seasons}
            </strong>{" "}
            mùa giải đủ trận
            {championMisses.length > 0 ? `; ở các mùa còn lại, đội vô địch xếp thứ ${worstChampionRank}` : ""}. Chọn một
            mùa trên dòng thời gian để so sánh thứ hạng mạng lưới với bảng xếp hạng của mùa đó.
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
            highlightClubId={highlightClubId}
            theme={theme}
            audienceMode={audienceMode}
          />
          <NotableSeasonsPanel
            rows={data.notable_seasons}
            fullSeasons={data.full_seasons}
            championsTop={data.champions_top_pagerank}
            selectedSeason={data.selected_season}
            highlightClubId={highlightClubId}
            onPick={pickSeason}
            audienceMode={audienceMode}
          />
        </div>
      </StoryChapter>

      <StoryChapter
        id="la-highlights"
        step={4}
        question="Các điểm nổi bật: cặp đối đầu chênh lệch, cặp cân bằng và các giai đoạn của giải"
        answer={
          <>
            Mạng lưới lưu lại kết quả của từng cặp đối đầu, nhờ đó thể hiện được những thông tin mà bảng xếp hạng hay một
            chỉ số sức mạnh đơn lẻ không phản ánh: cặp nào có kết quả nghiêng hẳn về một phía trong nhiều năm, cặp nào cân
            bằng, và giải đấu được chia thành những giai đoạn nào.
          </>
        }
      >
        <RivalryBalancePanel
          lopsided={data.lopsided_pairs}
          balanced={data.balanced_pairs}
          onOpenPair={meta ? openPair : null}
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
            Tổng hợp các kết quả tính được từ mạng lưới: mức độ khớp giữa thứ hạng mạng lưới và bảng xếp hạng qua từng
            mùa, cùng các nhận xét rút ra từ những phần trên.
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
          championsTop={data.champions_top_pagerank}
          fullSeasons={data.full_seasons}
          lopsided={data.lopsided_pairs[0] ?? null}
          balanced={data.balanced_pairs[0] ?? null}
          audienceMode={audienceMode}
        />
      </StoryChapter>
    </div>
  );
}
