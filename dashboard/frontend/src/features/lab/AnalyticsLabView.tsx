"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { forecastApi } from "@/lib/api";
import { useDashboardStore } from "@/stores/useDashboardStore";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { EvaluationView } from "@/features/evaluation/EvaluationView";
import { DeepDiagnosticsView } from "@/features/evaluation/DeepDiagnosticsView";
import { HypothesisForestChart } from "@/features/evaluation/HypothesisForestChart";
import { NetworkView } from "@/features/network/NetworkView";
import { EdaDataQualityView } from "@/features/pipeline/EdaDataQualityView";
import { DataQualityView } from "@/features/pipeline/DataQualityView";
import { EdaFeatureGroups } from "./EdaFeatureGroups";
import { EdaHighlights } from "./EdaHighlights";
import { EdaRelationships } from "./EdaRelationships";
import { TrackRecordGateCard } from "@/features/system/TrackRecordGateCard";
import type { MetaResponse } from "@/types/forecast";

export function AnalyticsLabView({ meta }: { meta?: MetaResponse }) {
  const theme = useDashboardStore((s) => s.theme);
  const audienceMode = useDashboardStore((s) => s.audienceMode);
  const labSubTab = useDashboardStore((s) => s.labSubTab);
  const setLabSubTab = useDashboardStore((s) => s.setLabSubTab);
  const season = useDashboardStore((s) => s.season);
  const isExpert = audienceMode === "expert";
  const [showPipeline, setShowPipeline] = useState(false);
  const [edaScope, setEdaScope] = useState<"all" | "season">("all");
  const [trackedSeason, setTrackedSeason] = useState(season);
  // Switch from full history to season view when user explicitly picks another season.
  if (trackedSeason !== season) {
    setTrackedSeason(season);
    if (trackedSeason !== "" && season !== "") {
      setEdaScope("season");
    }
  }
  const edaSeason = edaScope === "all" ? "all" : season;

  const evalQuery = useQuery({
    queryKey: ["evaluation-summary"],
    queryFn: () => forecastApi.getEvaluationSummary(),
    enabled: labSubTab === "network",
  });

  const nTest = meta?.n_test_matches;
  const totalClubs = meta?.total_clubs ?? 46;
  const testBadgeText = nTest ? `${nTest.toLocaleString("vi-VN")} trận kiểm định` : "Tập kiểm định Test";

  return (
    <div className="space-y-5">
      <PageHeader
        title={labSubTab === "quality" ? "Khám phá dữ liệu Ngoại hạng Anh" : "Độ tin cậy Mô hình & Góc KHDL"}
        description={
          labSubTab === "quality"
            ? "Khám phá xu hướng, mối liên hệ dữ liệu và độ phủ các chỉ số qua các mùa."
            : labSubTab === "performance"
              ? isExpert
                ? `Theo dõi cổng kiểm chứng thực chiến sau khóa cổng và bộ kiểm định chuẩn Pipeline (${nTest ? nTest.toLocaleString("vi-VN") : "toàn bộ"} trận Test — 1 nguồn KPI & Calibration chính thức, kèm tùy chọn đối chiếu Live 4a).`
                : "Theo dõi cổng kiểm chứng thực tế và hiệu năng trên tập kiểm định lịch sử."
              : isExpert
                ? `Kiểm định thực nghiệm mô hình trên ${nTest ? nTest.toLocaleString("vi-VN") : "toàn bộ"} trận Test, kiểm định 9 giả thuyết đặc trưng bóng đá (H1–H8 & H10) và đồ thị ${totalClubs} CLB.`
                : "Kiểm chứng độ tin cậy của mô hình dự đoán và các yếu tố gắn với kết quả trận đấu."
        }
        badges={<Badge tone="info">{labSubTab === "quality" ? "Phân tích dữ liệu" : testBadgeText}</Badge>}
        rightSlot={
          <div className="max-w-[calc(100vw-3rem)]">
          <SegmentedControl
            ariaLabel="Chọn mục con Độ tin cậy Mô hình"
            value={labSubTab}
            onChange={setLabSubTab}
            options={[
              { value: "performance", label: "Hiệu năng & Địa chấn" },
              {
                value: "diagnostics",
                label: isExpert ? "Chẩn đoán sâu & Bất định" : "Phân tích sâu & Độ tự tin",
              },
              {
                value: "network",
                label: isExpert ? "Giả thuyết & Mạng lưới" : "Yếu tố quyết định & Bản đồ",
              },
              { value: "quality", label: "EDA & Kiểm định dữ liệu" },
            ]}
          />
          </div>
        }
      />

      <div key={labSubTab} className="lab-fade-in space-y-5">
        {labSubTab === "performance" ? (
          <>
            <TrackRecordGateCard pipelineBaseCount={nTest} />
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-4">
              <div>
                <h2 className="text-sm font-bold text-ink">
                  {isExpert
                    ? `Bộ kiểm định chuẩn Pipeline (${nTest ? `${nTest.toLocaleString("vi-VN")} trận Test` : "Tập Test"})`
                    : `Độ chính xác trên tập kiểm thử lịch sử (${nTest ? `${nTest.toLocaleString("vi-VN")} trận` : "Tập Test"})`}
                </h2>
                <p className="text-xs text-ink-muted">
                  {isExpert
                    ? "1 nguồn KPI hiệu năng, biểu đồ Calibration và danh sách trận kiểm định chính thức của hệ thống."
                    : "1 bộ KPI hiệu năng, biểu đồ hiệu chỉnh và từng trận kiểm thử lịch sử của mô hình."}
                </p>
              </div>
              <Badge tone="neutral" size="sm">
                {isExpert ? "Nguồn kiểm định chuẩn" : "Kiểm định lịch sử"}
              </Badge>
            </div>
            <EvaluationView meta={meta} />
          </>
        ) : null}

        {labSubTab === "diagnostics" ? <DeepDiagnosticsView meta={meta} /> : null}

        {labSubTab === "quality" ? (
          <>
            <EdaHighlights />
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-hairline bg-surface px-4 py-2.5">
              <span className="text-xs font-medium text-ink-secondary">
                Phạm vi cho các biểu đồ chi tiết bên dưới
              </span>
              <SegmentedControl<"all" | "season">
                ariaLabel="Chọn phạm vi lịch sử hoặc mùa giải"
                value={edaScope}
                onChange={setEdaScope}
                options={[
                  { value: "all", label: "Toàn bộ lịch sử" },
                  { value: "season", label: season ? `Mùa ${season}` : "Mùa đang chọn" },
                ]}
              />
            </div>
            <EdaRelationships season={edaSeason} />
            <EdaDataQualityView season={edaSeason} />
            <EdaFeatureGroups season={edaSeason} />
            <div className="border-t border-hairline pt-4">
              <button type="button" aria-expanded={showPipeline} onClick={() => setShowPipeline((show) => !show)} className="text-xs font-medium text-ink-secondary hover:text-ink">
                {showPipeline ? "Thu gọn" : "Xem"} quy trình xử lý & kiểm tra tự động
              </button>
              {showPipeline ? <div className="mt-4"><DataQualityView meta={meta} /></div> : null}
            </div>
          </>
        ) : null}

        {labSubTab === "network" ? (
          <>
            {evalQuery.data ? (
              <HypothesisForestChart
                hypotheses={evalQuery.data.hypotheses}
                theme={theme}
                audienceMode={audienceMode}
              />
            ) : null}
            <div className="rounded-xl border border-hairline bg-subtle/70 px-4 py-2.5 text-xs text-ink-secondary leading-relaxed">
              <strong className="text-ink">Giả thuyết H10 (Mạng lưới {totalClubs} CLB):</strong>{" "}
              {isExpert
                ? `Đồ thị đối đầu ${totalClubs} CLB dưới đây minh họa trực quan cho H10 — cho thấy độ trung tâm mạng lưới phản chiếu sát Elo (r = 0,65–0,94) nên được chủ động loại khỏi mô hình cuối để tránh dư thừa đặc trưng.`
                : `Bản đồ ${totalClubs} CLB dưới đây minh họa cho Giả thuyết H10: độ trung tâm mạng lưới phản chiếu sát sức mạnh Elo (r = 0,65–0,94) nên được chủ động loại khỏi mô hình cuối để tránh trùng lặp.`}
            </div>
            <NetworkView meta={meta} />
          </>
        ) : null}
      </div>
    </div>
  );
}
