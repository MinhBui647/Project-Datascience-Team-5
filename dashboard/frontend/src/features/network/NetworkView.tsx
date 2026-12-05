"use client";

import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { forecastApi } from "@/lib/api";
import { useDashboardStore } from "@/stores/useDashboardStore";
import { ErrorBanner } from "@/components/ui/ErrorBanner";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import { RuledKpiStrip } from "@/components/ui/RuledKpiStrip";
import { ClubNetworkGraph } from "./ClubNetworkGraph";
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

  return (
    <div className="space-y-5">
      <RuledKpiStrip
        items={[
          {
            label: "Quy mô bản đồ đối đầu",
            value: `${data.summary.n_teams} CLB / ${data.summary.n_edges_undirected} cặp`,
            sublabel: `Tổng hợp từ ${data.summary.n_matches.toLocaleString("vi-VN")} trận EPL`,
            tone: "emerald",
          },
          {
            label: isExpert ? "Mật độ mạng lưới" : "Tỷ lệ cặp từng gặp nhau",
            value: isExpert
              ? data.summary.density.toFixed(4)
              : `${(data.summary.density * 100).toFixed(1)}%`,
            sublabel: `Đồ thị đối đầu dày đặc qua ${totalSeasons} mùa`,
            tone: "violet",
          },
          {
            label: isExpert ? "Louvain Modularity" : "Phân nhóm CLB",
            value: isExpert ? data.summary.modularity.toFixed(4) : `${data.summary.communities.length} nhóm`,
            sublabel: "Chia theo thâm niên trụ lại Ngoại Hạng Anh",
            tone: "amber",
          },
          {
            label: isExpert ? "Spearman PageRank vs BXH" : "Độ khớp sức mạnh vs BXH",
            value: isExpert
              ? data.summary.spearman_mean.toFixed(4)
              : `${(data.summary.spearman_mean * 100).toFixed(1)}%`,
            sublabel: `Thấp nhất theo mùa: ${data.summary.spearman_min.toFixed(3)}`,
            tone: "default",
          },
        ]}
      />

      <div className="grid grid-cols-1 xl:grid-cols-[1.2fr_1fr] gap-5">
        <ClubNetworkGraph
          nodes={data.nodes}
          edges={data.edges}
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
          linkEvaluation={data.link_evaluation}
          theme={theme}
          audienceMode={audienceMode}
        />
      </div>
    </div>
  );
}
