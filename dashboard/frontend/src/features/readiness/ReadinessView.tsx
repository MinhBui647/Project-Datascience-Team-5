"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ChevronDown, RefreshCw } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorBanner } from "@/components/ui/ErrorBanner";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import { forecastApi } from "@/lib/api";
import { useDashboardStore } from "@/stores/useDashboardStore";
import { IssuesBoardTable } from "./IssuesBoardTable";
import { ModuleStatusGrid } from "./ModuleStatusGrid";
import { ReadinessEvidenceCharts, StyleStabilityChart } from "./ReadinessEvidenceCharts";
import {
  formatReadinessTime,
  ReadinessReportDetails,
  ReadinessVerdictBadge,
} from "./ReadinessGateBanner";

function PredictionProgress({ resolved, minimum, publish }: {
  resolved: number;
  minimum: number;
  publish: boolean;
}) {
  return (
    <div className="max-w-lg space-y-2">
      <p className="text-sm text-ink-secondary">
        <strong className="mr-2 text-xl tabular-nums text-ink">{resolved.toLocaleString("vi-VN")}/{minimum.toLocaleString("vi-VN")}</strong>
        dự đoán đã có kết quả
      </p>
      <progress
        className="block h-2 w-full overflow-hidden rounded-full bg-subtle [&::-webkit-progress-bar]:bg-subtle [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-positive-ink [&::-moz-progress-bar]:bg-positive-ink"
        value={Math.min(resolved, minimum)}
        max={minimum}
        aria-label="Số dự đoán đã có kết quả so với ngưỡng công bố"
      />
      <p className="text-sm text-ink-secondary">
        {publish ? "Đủ để công bố tỉ lệ đúng." : `Cần ${minimum.toLocaleString("vi-VN")} để công bố tỉ lệ đúng.`}
      </p>
    </div>
  );
}

export function ReadinessView() {
  const theme = useDashboardStore((s) => s.theme);
  const audienceMode = useDashboardStore((s) => s.audienceMode);
  const setActiveTab = useDashboardStore((s) => s.setActiveTab);
  const [issueSelection, setIssueSelection] = useState<{ code: string } | null>(null);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const showFeatureChart = selectedKey === "style" || selectedKey === "track";

  const summaryQuery = useQuery({
    queryKey: ["readiness-summary"],
    queryFn: () => forecastApi.getReadinessSummary(),
  });
  const summary = summaryQuery.data?.available ? summaryQuery.data : null;

  const issuesQuery = useQuery({
    queryKey: ["readiness-issues"],
    queryFn: () => forecastApi.getReadinessIssues(),
    enabled: summary !== null && (detailsOpen || selectedKey !== null),
  });

  const evidenceQuery = useQuery({
    queryKey: ["readiness-evidence"],
    queryFn: () => forecastApi.getReadinessEvidence(),
    enabled: summary !== null && (detailsOpen || showFeatureChart),
  });

  const refetchAll = () => {
    void summaryQuery.refetch();
    if (summary) {
      if (detailsOpen || selectedKey !== null) void issuesQuery.refetch();
      if (detailsOpen || showFeatureChart) {
        void evidenceQuery.refetch();
      }
    }
  };

  const isFetching = summaryQuery.isFetching || issuesQuery.isFetching || evidenceQuery.isFetching;
  const issues = issuesQuery.data?.available ? issuesQuery.data : null;
  const evidence = evidenceQuery.data?.available ? evidenceQuery.data : null;
  const createdAt = formatReadinessTime(summary?.created_at ?? null);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Chất lượng dữ liệu"
        description={createdAt ? `Báo cáo lập lúc ${createdAt}` : ""}
        badges={summary?.verdict === "FAIL" ? <ReadinessVerdictBadge verdict={summary.verdict} /> : undefined}
        rightSlot={
          summary ? (
            <button
              type="button"
              onClick={refetchAll}
              disabled={isFetching}
              className="inline-flex min-h-[44px] md:min-h-[32px] items-center gap-2 rounded-lg border border-hairline-strong bg-surface px-3 py-2 text-xs font-semibold text-ink transition-colors hover:bg-elevated focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw
                aria-hidden="true"
                size={14}
                className={isFetching ? "motion-safe:animate-spin" : undefined}
              />
              {isFetching ? "Đang tải báo cáo" : "Tải lại báo cáo"}
            </button>
          ) : undefined
        }
      />

      {summaryQuery.isError ? (
        <ErrorBanner
          title="Không thể tải báo cáo"
          message={summary
            ? "Đang hiển thị kết quả tải được trước đó."
            : "Thử tải lại để xem kết quả kiểm tra dữ liệu."}
          onRetry={summary ? undefined : refetchAll}
        />
      ) : null}

      {summaryQuery.isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : !summary ? (
        !summaryQuery.isError ? (
          <EmptyState
            title="Chưa có báo cáo kiểm tra dữ liệu"
            description={audienceMode === "expert"
              ? "Chạy python Readiness/readiness.py từ thư mục gốc, sau đó tải lại báo cáo."
              : "Kết quả sẽ xuất hiện sau khi nhóm dữ liệu chạy kiểm tra."}
            resetLabel="Tải lại báo cáo"
            onReset={refetchAll}
          />
        ) : null
      ) : (
        <>
          {summary.checked_files_count > 0 && !summary.hash_consistent ? (
            <p className="flex items-start gap-2 rounded-lg border border-warning-border bg-warning-bg px-4 py-3 text-sm text-warning-ink">
              <AlertTriangle size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
              Có tệp đầu ra chưa xác nhận khớp với báo cáo.
            </p>
          ) : null}

          <ModuleStatusGrid
            modules={summary.modules}
            selectedKey={selectedKey}
            onSelect={setSelectedKey}
            onNavigateTab={setActiveTab}
            issues={issues?.items}
            onViewIssue={(code) => {
              setIssueSelection({ code });
              setDetailsOpen(true);
            }}
            visualization={
              selectedKey === "style" && evidence?.style_axes.length ? (
                <div className="max-w-2xl"><StyleStabilityChart evidence={evidence} theme={theme} /></div>
              ) : selectedKey === "track" && evidence && evidence.track_gate.min_resolved > 0 ? (
                <PredictionProgress
                  resolved={evidence.track_gate.resolved}
                  minimum={evidence.track_gate.min_resolved}
                  publish={evidence.track_gate.publish}
                />
              ) : undefined
            }
          />

          <details
            className="group rounded-xl border border-hairline bg-surface"
            open={detailsOpen}
            onToggle={(event) => {
              const open = event.currentTarget.open;
              if (open !== detailsOpen) setDetailsOpen(open);
            }}
          >
            <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-4 py-3.5 text-sm font-semibold text-ink transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 [&::-webkit-details-marker]:hidden">
              Chi tiết kiểm tra
              <ChevronDown
                size={16}
                aria-hidden="true"
                className="shrink-0 text-ink-muted motion-safe:transition-transform group-open:rotate-180"
              />
            </summary>
            {detailsOpen ? (
              <div className="space-y-5 border-t border-hairline p-4">
                {issuesQuery.isError ? (
                  <ErrorBanner
                    title="Không thể tải danh sách vấn đề"
                    message={issues ? "Đang hiển thị danh sách tải được trước đó." : "Thử tải lại danh sách."}
                    onRetry={() => void issuesQuery.refetch()}
                  />
                ) : null}
                {issuesQuery.isLoading ? <LoadingSkeleton rows={2} /> : null}
                {issues ? (
                  <IssuesBoardTable issues={issues} modules={summary.modules} issueSelection={issueSelection} />
                ) : issuesQuery.data && !issuesQuery.isError ? (
                  <p className="max-w-[68ch] text-sm text-ink-muted">Chưa có báo cáo về các vấn đề cần xử lý.</p>
                ) : null}
                <ReadinessReportDetails summary={summary} />
                {evidenceQuery.isError ? (
                  <ErrorBanner
                    title="Không thể tải kết quả kiểm định"
                    message={evidence ? "Đang hiển thị kết quả tải được trước đó." : "Thử tải lại kết quả."}
                    onRetry={() => void evidenceQuery.refetch()}
                  />
                ) : null}
                {evidenceQuery.isLoading ? <LoadingSkeleton rows={2} /> : null}
                {evidence ? (
                  <ReadinessEvidenceCharts evidence={evidence} theme={theme} audienceMode={audienceMode} />
                ) : evidenceQuery.data && !evidenceQuery.isError ? (
                  <p className="max-w-[68ch] text-sm text-ink-muted">Chưa có số liệu cho biểu đồ kiểm định.</p>
                ) : null}
              </div>
            ) : null}
          </details>
        </>
      )}
    </div>
  );
}
