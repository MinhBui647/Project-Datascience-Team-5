"use client";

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
import type { MetaResponse } from "@/types/forecast";

export function AnalyticsLabView({ meta }: { meta?: MetaResponse }) {
  const theme = useDashboardStore((s) => s.theme);
  const audienceMode = useDashboardStore((s) => s.audienceMode);
  const labSubTab = useDashboardStore((s) => s.labSubTab);
  const setLabSubTab = useDashboardStore((s) => s.setLabSubTab);
  const isExpert = audienceMode === "expert";

  const evalQuery = useQuery({
    queryKey: ["evaluation-summary"],
    queryFn: () => forecastApi.getEvaluationSummary(),
    enabled: labSubTab === "network",
  });

  const nTest = meta?.n_test_matches;
  const totalClubs = meta?.total_clubs ?? 46;
  const testBadgeText = nTest ? `${nTest.toLocaleString()} trận kiểm định` : "Tập kiểm định Test";

  return (
    <div className="space-y-5">
      <PageHeader
        title="Độ tin cậy AI & Góc Khoa học Dữ liệu"
        description={
          isExpert
            ? `Kiểm định thực nghiệm mô hình trên ${nTest ? nTest.toLocaleString() : "toàn bộ"} trận Test, kiểm định 9 giả thuyết đặc trưng bóng đá (H1–H8 & H10) và đồ thị ${totalClubs} CLB.`
            : "Kiểm chứng xem AI dự đoán có đáng tin không và yếu tố nào thực sự quyết định thắng thua."
        }
        badges={<Badge tone="info">{testBadgeText}</Badge>}
        rightSlot={
          <SegmentedControl
            ariaLabel="Chọn mục con Độ tin cậy AI"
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
            ]}
          />
        }
      />

      <div key={labSubTab} className="lab-fade-in space-y-5">
        {labSubTab === "performance" ? <EvaluationView meta={meta} /> : null}

        {labSubTab === "diagnostics" ? <DeepDiagnosticsView meta={meta} /> : null}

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
              <strong className="text-ink">Giả thuyết H10 (mạng lưới {totalClubs} CLB):</strong>{" "}
              {isExpert
                ? "Bên dưới: đồ thị đối đầu và PageRank so với BXH (mô tả), mức trùng giữa đặc trưng đồ thị gr_* và elo_diff (r = 0.65–0.94), rồi kết quả kiểm định. Đặc trưng đồ thị không cải thiện log loss nên không đưa vào mô hình cuối."
                : "Bên dưới là bản đồ đối đầu, so sánh sức mạnh mạng lưới với chỉ số Elo và kết quả kiểm chứng. Mạng lưới phản ánh đúng thứ hạng nhưng gần như trùng thông tin với Elo, nên không giúp dự đoán tốt hơn và không được dùng trong mô hình cuối."}
            </div>
            <NetworkView meta={meta} />
          </>
        ) : null}
      </div>
    </div>
  );
}
