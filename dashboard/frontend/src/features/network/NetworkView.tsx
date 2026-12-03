"use client";

import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { forecastApi } from "@/lib/api";
import { useDashboardStore } from "@/stores/useDashboardStore";
import { ErrorBanner } from "@/components/ui/ErrorBanner";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import { RuledKpiStrip } from "@/components/ui/RuledKpiStrip";
import { ClubNetworkGraph } from "./ClubNetworkGraph";
import { GraphEloOverlapPanel } from "./GraphEloOverlapPanel";
import { H10EvaluationPanel } from "./H10EvaluationPanel";
import { PageRankComparisonChart } from "./PageRankComparisonChart";
import type { MetaResponse } from "@/types/forecast";

export function NetworkView({ meta }: { meta?: MetaResponse }) {
  const theme = useDashboardStore((s) => s.theme);
  const audienceMode = useDashboardStore((s) => s.audienceMode);
  const inspectClubHistory = useDashboardStore((s) => s.inspectClubHistory);
  const isExpert = audienceMode === "expert";

  const [season, setSeason] = useState("all");
  const [minMeetings, setMinMeetings] = useState(14);

  const query = useQuery({
    queryKey: ["network-graph", season, minMeetings],
    queryFn: () => forecastApi.getNetworkGraph(season, minMeetings),
    placeholderData: keepPreviousData,
  });

  if (query.isLoading && !query.data) return <LoadingSkeleton variant="overview" />;
  if (query.isError && !query.data) {
    return (
      <ErrorBanner
        message={(query.error as Error).message}
        onRetry={() => query.refetch()}
      />
    );
  }

  const data = query.data;
  if (!data) return null;

  const totalSeasons = meta?.total_seasons ?? data.available_seasons.length;
  const { summary } = data;
  // Louvain modularity below ~0.3 is conventionally read as weak community structure
  const weakCommunities = summary.modularity < 0.3;

  return (
    <div className="space-y-5">
      <RuledKpiStrip
        items={[
          {
            label: "Quy mô mạng lưới",
            value: `${summary.n_teams} CLB / ${summary.n_edges_undirected} cặp`,
            sublabel: `Từ ${summary.n_matches.toLocaleString("vi-VN")} trận Ngoại hạng Anh`,
            tone: "emerald",
          },
          {
            label: isExpert ? "Mật độ mạng lưới" : "Tỷ lệ cặp đội từng gặp nhau",
            value: isExpert
              ? summary.density.toFixed(4)
              : `${(summary.density * 100).toFixed(1)}%`,
            sublabel: "Gần như cặp nào cũng từng gặp nhau",
            tone: "violet",
          },
          {
            label: isExpert ? "Louvain modularity" : "Mức tách nhóm",
            value: isExpert ? summary.modularity.toFixed(4) : weakCommunities ? "Rất yếu" : "Rõ rệt",
            sublabel: weakCommunities
              ? `${data.communities.length} nhóm, chủ yếu tách theo thời kỳ góp mặt`
              : `${data.communities.length} nhóm`,
            tone: "amber",
          },
          {
            label: isExpert ? "Spearman PageRank – BXH (TB)" : "Độ khớp xếp hạng với BXH",
            value: summary.spearman_mean.toFixed(isExpert ? 4 : 2),
            sublabel: isExpert
              ? `Mùa thấp nhất ${summary.spearman_min.toFixed(3)}`
              : `Thang 0–1, 1 là trùng khớp · mùa thấp nhất ${summary.spearman_min.toFixed(2)}`,
            tone: "default",
          },
        ]}
      />

      <div className="grid grid-cols-1 xl:grid-cols-[1.2fr_1fr] gap-5">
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
        <PageRankComparisonChart
          availableSeasons={data.available_seasons}
          selectedSeason={data.selected_season}
          onSelectSeason={setSeason}
          rows={data.season_comparison}
          spearmanMean={summary.spearman_mean}
          theme={theme}
          audienceMode={audienceMode}
        />
      </div>

      <GraphEloOverlapPanel theme={theme} audienceMode={audienceMode} />

      <H10EvaluationPanel
        rows={data.link_evaluation}
        nMatches={data.link_eval_n_matches}
        theme={theme}
        audienceMode={audienceMode}
      />
    </div>
  );
}
