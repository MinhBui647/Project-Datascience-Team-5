"use client";

import { ErrorBanner } from "@/components/ui/ErrorBanner";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import { ChancesPanel } from "@/features/tv6/ChancesPanel";
import { FormPanel } from "@/features/tv6/FormPanel";
import type { AudienceMode, ThemeMode } from "@/stores/useDashboardStore";
import type {
  FeatureComparisonItem,
  H2HSummary,
  TacticalMatchupResponse,
} from "@/types/forecast";
import type { Tv6PrematchResponse } from "@/types/tv6";
import { MatchupFeatureRadar } from "./MatchupFeatureRadar";
import { TacticalMatchupPanel } from "./TacticalMatchupPanel";

export interface TeamComparisonAccordionProps {
  homeTeam: string;
  awayTeam: string;
  homeShort: string;
  awayShort: string;
  features: FeatureComparisonItem[];
  h2h: H2HSummary;
  snapshotDate?: string | null;
  predictionMode?: string;
  tacticalData?: TacticalMatchupResponse;
  tacticalLoading?: boolean;
  prematchData?: Tv6PrematchResponse;
  prematchLoading?: boolean;
  prematchError?: Error | null;
  onRetryPrematch?: () => void;
  theme: ThemeMode;
  audienceMode: AudienceMode;
}

export function TeamComparisonAccordion({
  homeTeam,
  awayTeam,
  homeShort,
  awayShort,
  features,
  h2h,
  snapshotDate,
  predictionMode,
  tacticalData,
  tacticalLoading = false,
  prematchData,
  prematchLoading = false,
  prematchError = null,
  onRetryPrematch,
  theme,
  audienceMode,
}: TeamComparisonAccordionProps) {
  return (
    <div className="space-y-6">
      {/* Segment 1: Model 5-match feature inputs */}
      <section className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
            Đầu vào mô hình (5 trận gần nhất)
          </h4>
          <span className="text-xs text-ink-muted">
            {homeTeam} vs {awayTeam}
          </span>
        </div>
        <MatchupFeatureRadar
          homeTeam={homeTeam}
          awayTeam={awayTeam}
          homeShort={homeShort}
          awayShort={awayShort}
          features={features}
          h2h={h2h}
          theme={theme}
          audienceMode={audienceMode}
          snapshotDate={snapshotDate}
          predictionMode={predictionMode}
          hideH2H={true}
        />
      </section>

      {/* Segment 2: 7-axis tactical profile (0-100) */}
      <section className="space-y-2.5">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
          Chỉ số chiến thuật tổng hợp (0–100)
        </h4>
        <TacticalMatchupPanel
          data={tacticalData}
          isLoading={tacticalLoading}
          theme={theme}
          audienceMode={audienceMode}
          hideHalftimeResilience={true}
        />
      </section>

      {/* Segment 3: 10-match deep form & chance quality */}
      <section className="space-y-3">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
          Phân tích chuyên sâu (10 trận · Bóng sống &amp; Bóng chết)
        </h4>

        {prematchError ? (
          <ErrorBanner
            title="Không tải được phân tích 10 trận (Phong độ & Cơ hội)"
            message={prematchError.message || "Lỗi kết nối máy chủ."}
            onRetry={onRetryPrematch}
          />
        ) : prematchLoading && !prematchData ? (
          <LoadingSkeleton variant="cards" rows={2} />
        ) : prematchData ? (
          <div className="space-y-5">
            <FormPanel data={prematchData.form} theme={theme} />
            <ChancesPanel
              data={prematchData.chances}
              theme={theme}
              home={prematchData.match.home_team}
              away={prematchData.match.away_team}
            />
          </div>
        ) : null}
      </section>
    </div>
  );
}
