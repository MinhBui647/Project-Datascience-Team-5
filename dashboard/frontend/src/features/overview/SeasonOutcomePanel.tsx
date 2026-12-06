"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Trophy } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { TermHelp } from "@/components/ui/TermHelp";
import { RankProbabilityHeatmap } from "@/features/system/RankProbabilityHeatmap";
import { SeasonSimulationPanel } from "@/features/system/SeasonSimulationPanel";
import { forecastApi } from "@/lib/api";
import { computeDateLagDays, formatDateVi } from "@/lib/formatters";
import { useDashboardStore } from "@/stores/useDashboardStore";
import type { SystemSeasonSimResponse } from "@/types/system";

type OutcomeView = "summary" | "heatmap";

export interface SeasonOutcomePanelProps {
  data?: SystemSeasonSimResponse;
  isLoading?: boolean;
  error?: Error | null;
  onRetry?: () => void;
  selectedClub?: string;
  onSelectClub?: (team: string) => void;
  latestMatchDate?: string | null;
}

export function SeasonOutcomePanel({
  data: propData,
  isLoading: propLoading,
  error: propError,
  onRetry,
  selectedClub: propSelectedClub,
  onSelectClub: propOnSelectClub,
  latestMatchDate,
}: SeasonOutcomePanelProps) {
  const [view, setView] = useState<OutcomeView>("summary");
  const audienceMode = useDashboardStore((s) => s.audienceMode);
  const storeClub = useDashboardStore((s) => s.selectedClub);
  const storeSetClub = useDashboardStore((s) => s.setSelectedClub);
  const openDataQuality = useDashboardStore((s) => s.openDataQuality);

  const selectedClub = propSelectedClub ?? storeClub;
  const onSelectClub = propOnSelectClub ?? storeSetClub;
  const isExpert = audienceMode === "expert";

  const query = useQuery({
    queryKey: ["system", "season-simulation"],
    queryFn: forecastApi.getSystemSeasonSimulation,
    enabled: propData === undefined,
    staleTime: 60_000,
  });

  const data = propData ?? query.data;
  const isLoading = propLoading ?? (propData === undefined && query.isLoading);
  const error = propError ?? (propData === undefined ? query.error : null);
  const handleRetry = onRetry ?? (() => void query.refetch());

  const simAsOf = data?.data_as_of ?? null;
  const simDateMismatch = Boolean(
    simAsOf && latestMatchDate && simAsOf !== latestMatchDate,
  );
  const lagDays =
    simAsOf && latestMatchDate ? computeDateLagDays(simAsOf, latestMatchDate) : 0;

  const simCutoffLabel = simAsOf
    ? simDateMismatch && latestMatchDate
      ? lagDays > 0
        ? `Số liệu mô phỏng tính đến ${formatDateVi(simAsOf)} (chậm ${lagDays} ngày so với BXH ${formatDateVi(latestMatchDate)})`
        : `Số liệu mô phỏng tính đến ${formatDateVi(simAsOf)} (BXH ${formatDateVi(latestMatchDate)})`
      : `Số liệu mô phỏng tính đến ${formatDateVi(simAsOf)}`
    : null;

  return (
    <section className="dash-card" aria-label="Xác suất kết quả cuối mùa">
      <div className="dash-card-header">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Trophy size={16} className="text-positive-mark shrink-0" />
            <h3 className="dash-card-title flex items-center gap-1.5">
              <span>Xác suất kết quả cuối mùa (Monte Carlo)</span>
              <TermHelp term="monte_carlo" />
            </h3>
            {simCutoffLabel ? (
              <Badge
                tone={simDateMismatch ? "warning" : "neutral"}
                size="sm"
                className="text-xs whitespace-normal text-left"
              >
                {simCutoffLabel}
              </Badge>
            ) : null}
            <button
              type="button"
              onClick={() => openDataQuality()}
              className="inline-flex min-h-[44px] md:min-h-[28px] items-center text-xs font-semibold text-info-ink underline-offset-4 hover:underline cursor-pointer"
            >
              {isExpert ? "Xem chất lượng dữ liệu & Readiness →" : "Xem chất lượng dữ liệu →"}
            </button>
          </div>
          <p className="dash-card-subtitle mt-0.5 max-w-[68ch]">
            {data?.available
              ? `Tổng hợp từ ${data.n_sims.toLocaleString("vi-VN")} lượt mô phỏng phần còn lại của mùa giải · Bấm chọn CLB để đồng bộ với Bảng xếp hạng.`
              : "Tổng hợp xác suất vô địch, Top 4, xuống hạng và phân phối thứ hạng cuối mùa."}
          </p>
        </div>

        <div className="max-w-full overflow-x-auto">
          <SegmentedControl<OutcomeView>
            ariaLabel="Chọn góc nhìn xác suất cuối mùa"
            value={view}
            onChange={setView}
            options={[
              { value: "summary", label: "Tóm tắt Vô địch / Top 4 / Trụ hạng" },
              { value: "heatmap", label: "Heatmap vị trí đầy đủ (20×20)" },
            ]}
          />
        </div>
      </div>

      {view === "summary" ? (
        <SeasonSimulationPanel
          embedded
          data={data}
          isLoading={isLoading}
          error={error}
          onRetry={handleRetry}
          selectedClub={selectedClub}
          onSelectClub={onSelectClub}
          latestMatchDate={latestMatchDate}
        />
      ) : (
        <RankProbabilityHeatmap
          embedded
          data={data}
          isLoading={isLoading}
          error={error}
          onRetry={handleRetry}
          selectedClub={selectedClub}
          onSelectClub={onSelectClub}
        />
      )}
    </section>
  );
}
