"use client";

import { ErrorBanner } from "@/components/ui/ErrorBanner";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import { LineupTacticsPanel } from "@/features/system/LineupTacticsPanel";
import { AbsencePanel } from "@/features/tv6/AbsencePanel";
import { RestPanel } from "@/features/tv6/RestPanel";
import type { PredictMode, ThemeMode } from "@/stores/useDashboardStore";
import type { Tv6PrematchResponse } from "@/types/tv6";

export interface SquadFitnessAccordionProps {
  predictMode: PredictMode;
  isLatestSeason?: boolean;
  homeTeam: string;
  awayTeam: string;
  matchId?: string | null;
  prematchData?: Tv6PrematchResponse;
  prematchLoading?: boolean;
  prematchError?: Error | null;
  onRetryPrematch?: () => void;
  theme: ThemeMode;
}

export function SquadFitnessAccordion({
  predictMode,
  isLatestSeason = true,
  homeTeam,
  awayTeam,
  matchId,
  prematchData,
  prematchLoading = false,
  prematchError = null,
  onRetryPrematch,
  theme,
}: SquadFitnessAccordionProps) {
  const hasTv6Absences = Boolean(prematchData?.absences.status.available);

  return (
    <div className="space-y-5">
      {/* Replay safety (P-02): NEVER mount or query 4b/4c LineupTacticsPanel on historical replay matches */}
      {predictMode === "upcoming" && isLatestSeason ? (
        <LineupTacticsPanel
          homeTeam={homeTeam}
          awayTeam={awayTeam}
          matchId={matchId}
          embedded={true}
          hideAbsences={hasTv6Absences}
        />
      ) : null}

      {prematchError ? (
        <ErrorBanner
          title="Không tải được dữ liệu vắng mặt & thể lực"
          message={prematchError.message || "Lỗi kết nối máy chủ."}
          onRetry={onRetryPrematch}
        />
      ) : prematchLoading && !prematchData ? (
        <LoadingSkeleton variant="cards" rows={2} />
      ) : prematchData ? (
        <div className="space-y-5">
          <AbsencePanel data={prematchData.absences} theme={theme} />
          <RestPanel data={prematchData.rest} theme={theme} />
        </div>
      ) : null}
    </div>
  );
}
