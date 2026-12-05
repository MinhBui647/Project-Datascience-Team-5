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
import { EloShowdownPanel } from "./EloShowdownPanel";
import { EraCards } from "./EraCards";
import { GraphEloOverlapPanel } from "./GraphEloOverlapPanel";
import { H10EvaluationPanel } from "./H10EvaluationPanel";
import { LimitsLessonsPanel } from "./LimitsLessonsPanel";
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
  const isExpert = audienceMode === "expert";

  const [season, setSeason] = useState("all");
  const [highlightClubId, setHighlightClubId] = useState<string | null>(null);
  const [minMeetings, setMinMeetings] = useState(14);

  const query = useQuery({
    queryKey: ["network-graph", season, minMeetings],
    queryFn: () => forecastApi.getNetworkGraph(season, minMeetings),
    placeholderData: keepPreviousData,
  });

  // Same query key as the evaluation views, so this is normally served from cache
  const evalQuery = useQuery({
    queryKey: ["evaluation-summary"],
    queryFn: () => forecastApi.getEvaluationSummary(),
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

  // H10 main test: graph features added to the 85-feature Gradient Boosting baseline
  const mainEval =
    data.link_evaluation.find((r) => r.kind === "graph" && r.model === "hgb") ??
    data.link_evaluation.find((r) => r.kind === "graph");
  const h10Helps = mainEval ? mainEval.hi < 0 : null;

  const h4 = evalQuery.data?.hypotheses.find((h) => h.H === "H4");
  const h4Supported = h4 ? h4.verdict === "USEFUL" : null;

  // Network-only vs Elo-only reference runs (same model, same test matches)
  const eloRow = data.link_evaluation.find(
    (r) => r.kind === "ref" && r.model === "hgb" && r.config.toLowerCase().includes("elo"),
  );
  const graphRow = data.link_evaluation.find(
    (r) => r.kind === "ref" && r.model === "hgb" && r.config.toLowerCase().includes("đồ thị"),
  );
  const eloGapPct = eloRow && graphRow ? ((graphRow.log_loss - eloRow.log_loss) / eloRow.log_loss) * 100 : null;

  const championMisses = data.notable_seasons.filter((r) => r.kind === "champion_not_top");
  const worstChampionRank = Math.max(1, ...championMisses.map((r) => r.rank_pagerank));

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
        eloGapPct={eloGapPct}
      />

      <StoryChapter
        id="la-data"
        step={1}
        question="Dữ liệu gồm những gì?"
        answer={
          <>
            {summary.n_matches.toLocaleString("vi-VN")} trận Ngoại hạng Anh của {summary.n_teams} CLB, trải qua{" "}
            {nSeasons} mùa. Mùa nào cũng có 20 đội, nhưng thành phần thay đổi liên tục vì lên xuống hạng: chỉ một nhóm
            nhỏ có mặt từ đầu đến cuối, còn nhiều đội chỉ ghé qua vài mùa. Điều này cần nhớ khi đọc mạng lưới, vì đội ở
            lâu thì có nhiều trận và nhiều đường nối hơn.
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
              sublabel: `${data.communities.length} nhóm${weakCommunities ? ", chủ yếu tách theo thời kỳ góp mặt" : ""}`,
              tone: "amber",
            },
          ]}
        />
        <DataCoveragePanel seasons={data.season_story} nodes={data.nodes} theme={theme} />
      </StoryChapter>

      <StoryChapter
        id="la-structure"
        step={2}
        question="Toàn cảnh mạng lưới trông như thế nào?"
        answer={
          <>
            Gần như kín: {densityPct} số cặp CLB đã từng gặp nhau. Các CLB lớn nằm ở trung tâm với logo to nhất, vì vừa
            đá nhiều trận vừa thắng được nhiều đội mạnh. Bấm vào một CLB trên đồ thị để xem đội đó lấn lướt hay chịu kém
            những ai.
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
        question="Ai thống trị từng mùa?"
        answer={
          <>
            Mạng lưới không biết điểm số, nhưng đội đứng đầu mạng lưới cũng là đội vô địch ở{" "}
            <strong className="text-ink">
              {data.champions_top_pagerank}/{data.full_seasons}
            </strong>{" "}
            mùa đủ trận
            {championMisses.length > 0 ? `, và những mùa còn lại đội vô địch cũng chỉ xếp thứ ${worstChampionRank}` : ""}.
            Bấm vào một mùa trên dòng thời gian để so thứ hạng mạng lưới với BXH của mùa đó.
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
        question="Điểm nổi bật: khắc tinh, đối thủ ngang tài và các thời kỳ"
        answer={
          <>
            Mạng lưới giữ lại từng cặp đối đầu, nên thấy được những điều bảng điểm hay một chỉ số sức mạnh không cho thấy:
            cặp nào một chiều suốt nhiều năm, cặp nào ngang tài ngang sức, và giải đấu chia thành những thời kỳ nào.
          </>
        }
      >
        <RivalryBalancePanel
          lopsided={data.lopsided_pairs}
          balanced={data.balanced_pairs}
          h4Supported={h4Supported}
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
        question="Kết quả tính toán: mạng lưới có lép vế so với Elo?"
        answer={
          <>
            {eloGapPct !== null && eloGapPct <= 1 ? "Không lép vế. " : ""}
            Chỉ dựa vào chuyện ai thắng ai, mạng lưới xếp hạng sát BXH qua từng mùa
            {isExpert ? ` (Spearman trung bình ${summary.spearman_mean.toFixed(3)})` : ""}
            {eloGapPct !== null
              ? eloGapPct <= 0
                ? " và dự đoán kết quả trận còn tốt hơn Elo của nhóm"
                : ` và dự đoán kết quả trận gần ngang Elo của nhóm (sai số chỉ cao hơn ${eloGapPct.toFixed(1)}%)`
              : ""}
            . Hai cách tính khác nhau mà đi cùng nhịp, nên kết quả của cả hai đều đáng tin hơn.
            {h10Helps === false
              ? " Khi đặt cả hai vào cùng một mô hình thì phần cải thiện thêm không rõ ràng, vì chúng cùng đo sức mạnh từ kết quả các trận."
              : ""}
          </>
        }
      >
        <SpearmanTrendChart
          seasons={data.season_story}
          spearmanMean={summary.spearman_mean}
          theme={theme}
          audienceMode={audienceMode}
        />
        <EloShowdownPanel rows={data.link_evaluation} nMatches={data.link_eval_n_matches} audienceMode={audienceMode} />
        <GraphEloOverlapPanel theme={theme} audienceMode={audienceMode} />
        <H10EvaluationPanel
          rows={data.link_evaluation}
          nMatches={data.link_eval_n_matches}
          theme={theme}
          audienceMode={audienceMode}
        />
        <LimitsLessonsPanel audienceMode={audienceMode} spearmanMin={summary.spearman_min} />
      </StoryChapter>
    </div>
  );
}
