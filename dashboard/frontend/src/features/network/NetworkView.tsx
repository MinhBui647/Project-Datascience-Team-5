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
import { LimitsLessonsPanel } from "./LimitsLessonsPanel";
import { LinkAnalysisIntro } from "./LinkAnalysisIntro";
import { NotableSeasonsPanel } from "./NotableSeasonsPanel";
import { PageRankComparisonChart } from "./PageRankComparisonChart";
import { RivalryBalancePanel } from "./RivalryBalancePanel";
import { StoryChapter } from "./StoryChapter";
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
  const densityPct = `${(summary.density * 100).toFixed(0)}%`;

  // Main H10 test: graph features added to the 85-feature Gradient Boosting baseline
  const mainEval =
    data.link_evaluation.find((r) => r.kind === "graph" && r.model === "hgb") ??
    data.link_evaluation.find((r) => r.kind === "graph");
  const h10Helps = mainEval ? mainEval.hi < 0 : null;

  const h4 = evalQuery.data?.hypotheses.find((h) => h.H === "H4");
  const h4Supported = h4 ? h4.verdict === "USEFUL" : null;

  const pickNotable = (s: string, clubId: string) => {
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
      />

      <StoryChapter
        id="la-structure"
        step={1}
        question="Giải đấu có chia phe không?"
        answer={
          weakCommunities ? (
            <>
              Không. {densityPct} số cặp CLB đã từng gặp nhau, nên mạng lưới gần như kín.{" "}
              {isExpert
                ? `Louvain vẫn tách ra ${data.communities.length} cộng đồng nhưng modularity chỉ ${summary.modularity.toFixed(2)}, và các cộng đồng`
                : `Thuật toán tìm nhóm vẫn chia ra ${data.communities.length} nhóm nhưng ranh giới rất mờ, và các nhóm`}{" "}
              chỉ phản ánh thời kỳ các đội cùng có mặt ở Ngoại hạng Anh, không phải “phe” hay lối chơi. Vì vậy cấu
              trúc nhóm không cho thêm thông tin để dự đoán.
            </>
          ) : (
            <>
              Mạng lưới có {data.communities.length} nhóm tách khá rõ. Xem màu viền logo trên đồ thị để biết đội
              nào thuộc nhóm nào.
            </>
          )
        }
      >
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
              value: isExpert ? summary.density.toFixed(4) : `${(summary.density * 100).toFixed(1)}%`,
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
          ]}
        />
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
      </StoryChapter>

      <StoryChapter
        id="la-pagerank"
        step={2}
        question="Mạng lưới xếp hạng các đội có giống BXH không, và lệch nhau khi nào?"
        answer={
          <>
            Rất giống:{" "}
            {isExpert
              ? `Spearman giữa hạng PageRank và hạng BXH trung bình ${summary.spearman_mean.toFixed(3)}.`
              : `độ khớp thứ hạng trung bình ${summary.spearman_mean.toFixed(2)} trên thang 0–1.`}{" "}
            Mạng lưới không hề biết điểm số mà vẫn xếp gần đúng BXH, tức là chỉ cần biết “thắng được ai” đã đủ hình
            dung sức mạnh của một đội. Những chỗ lệch hiếm hoi mới là nơi có chuyện để kể: chọn một dòng ở danh sách
            bên cạnh để xem.
          </>
        }
      >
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
            onPick={pickNotable}
            audienceMode={audienceMode}
          />
        </div>
      </StoryChapter>

      <StoryChapter
        id="la-elo"
        step={3}
        question="Xếp hạng tốt như vậy, sao không giúp dự đoán tốt hơn?"
        answer={
          <>
            Vì mạng lưới đo lại đúng thứ mà Elo đã đo. Cả hai đều tóm tắt chuỗi thắng thua trong quá khứ, nên trước
            mỗi trận chúng lên xuống gần như cùng nhịp. Ngay cả những cặp “khắc tinh” trong lịch sử đối đầu cũng chủ
            yếu là khoảng cách sức mạnh giữa hai đội, điều Elo đã biết.
          </>
        }
      >
        <GraphEloOverlapPanel theme={theme} audienceMode={audienceMode} />
        <RivalryBalancePanel
          lopsided={data.lopsided_pairs}
          balanced={data.balanced_pairs}
          h4Supported={h4Supported}
        />
      </StoryChapter>

      <StoryChapter
        id="la-model"
        step={4}
        question="Vậy có nên đưa đặc trưng mạng lưới vào mô hình không?"
        answer={
          h10Helps === null ? (
            <>Chưa có kết quả kiểm định để trả lời.</>
          ) : h10Helps ? (
            <>
              Có: thêm đặc trưng mạng lưới làm sai số giảm và khoảng tin cậy nằm hẳn về phía tốt hơn.
            </>
          ) : (
            <>
              Không. Thêm các đặc trưng mạng lưới vào bộ đặc trưng gốc thì sai số gần như không đổi
              {isExpert ? " (khoảng tin cậy 95% của chênh lệch log loss không nằm hẳn bên trái 0)" : ""}, nên giả
              thuyết H10 không được ủng hộ và mô hình cuối không dùng chúng. Đây là một kết luận có ích: khâu xây dựng
              mô hình bớt được các đặc trưng thừa và biết rõ vì sao chúng thừa.
            </>
          )
        }
      >
        <H10EvaluationPanel
          rows={data.link_evaluation}
          nMatches={data.link_eval_n_matches}
          theme={theme}
          audienceMode={audienceMode}
        />
      </StoryChapter>

      <StoryChapter
        id="la-limits"
        step={5}
        question="Kết luận này đứng vững đến đâu?"
        answer={
          <>
            Kết luận đúng trong phạm vi dữ liệu Ngoại hạng Anh và cách dựng đồ thị hiện tại. Dưới đây là những điểm cần
            nói rõ khi trình bày, và điều nhóm rút ra được.
          </>
        }
      >
        <LimitsLessonsPanel audienceMode={audienceMode} spearmanMin={summary.spearman_min} />
      </StoryChapter>
    </div>
  );
}
