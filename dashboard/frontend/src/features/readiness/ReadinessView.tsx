"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronDown, FileSearch, RefreshCw, ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorBanner } from "@/components/ui/ErrorBanner";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import { forecastApi } from "@/lib/api";
import { useDashboardStore } from "@/stores/useDashboardStore";
import { IssuesBoardTable } from "./IssuesBoardTable";
import { ModuleStatusGrid } from "./ModuleStatusGrid";
import { ReadinessEvidenceCharts } from "./ReadinessEvidenceCharts";
import {
  ReadinessFileHashesPanel,
  ReadinessGateBanner,
} from "./ReadinessGateBanner";

function getHeaderVerdictLabel(verdict: string, isExpert: boolean): string {
  if (isExpert) return verdict;
  const normalized = verdict.trim().toUpperCase();
  if (normalized === "PASS") return "Dữ liệu đạt chuẩn hoàn toàn";
  if (normalized === "PASS_WITH_WARNINGS") {
    return "Hệ thống sẵn sàng (kèm 3 lưu ý phạm vi)";
  }
  return "Phát hiện lỗi chặn dữ liệu";
}

export function ReadinessView() {
  const theme = useDashboardStore((s) => s.theme);
  const audienceMode = useDashboardStore((s) => s.audienceMode);
  const setActiveTab = useDashboardStore((s) => s.setActiveTab);
  const isExpert = audienceMode === "expert";

  const summaryQuery = useQuery({
    queryKey: ["readiness-summary"],
    queryFn: () => forecastApi.getReadinessSummary(),
  });

  const issuesQuery = useQuery({
    queryKey: ["readiness-issues"],
    queryFn: () => forecastApi.getReadinessIssues(),
  });

  const evidenceQuery = useQuery({
    queryKey: ["readiness-evidence"],
    queryFn: () => forecastApi.getReadinessEvidence(),
  });

  const refetchAll = () => {
    void summaryQuery.refetch();
    void issuesQuery.refetch();
    void evidenceQuery.refetch();
  };

  const isFetchingAny =
    summaryQuery.isFetching ||
    issuesQuery.isFetching ||
    evidenceQuery.isFetching;

  const headerNode = (
    <PageHeader
      title="Cổng Kiểm định Dữ liệu (Readiness Gate)"
      description={
        isExpert
          ? "Kiểm toán chất lượng đầu vào, tính toàn vẹn SHA-256 trên 12 tệp đầu ra, điều kiện phát hành 6 mô-đun và bằng chứng kiểm định thống kê."
          : "Kiểm tra nhanh độ sẵn sàng dữ liệu, 6 tính năng trên web và các lưu ý phạm vi trước khi sử dụng."
      }
      badges={
        summaryQuery.data?.available ? (
          <Badge
            tone={
              summaryQuery.data.verdict === "PASS"
                ? "positive"
                : summaryQuery.data.verdict === "PASS_WITH_WARNINGS"
                  ? "warning"
                  : "negative"
            }
            className="whitespace-normal text-left"
          >
            <ShieldCheck size={12} className="shrink-0" />
            {getHeaderVerdictLabel(summaryQuery.data.verdict, isExpert)}
          </Badge>
        ) : undefined
      }
      rightSlot={
        <button
          type="button"
          onClick={refetchAll}
          disabled={isFetchingAny}
          className="inline-flex items-center gap-1.5 rounded-lg border border-hairline-strong bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:bg-elevated disabled:opacity-60 cursor-pointer transition-colors"
        >
          <RefreshCw
            size={13}
            className={isFetchingAny ? "animate-spin" : undefined}
          />
          <span>Làm mới</span>
        </button>
      }
    />
  );

  if (summaryQuery.isLoading) {
    return (
      <div className="space-y-6">
        {headerNode}
        <LoadingSkeleton variant="overview" />
      </div>
    );
  }

  if (summaryQuery.isError) {
    const errMsg =
      summaryQuery.error instanceof Error
        ? summaryQuery.error.message
        : "Đã xảy ra lỗi khi truy vấn /api/v1/readiness/summary.";
    return (
      <div className="space-y-6">
        {headerNode}
        <ErrorBanner
          title="Không thể tải dữ liệu Cổng Kiểm định"
          message={errMsg}
          onRetry={refetchAll}
        />
      </div>
    );
  }

  const summary = summaryQuery.data;
  if (!summary || !summary.available) {
    return (
      <div className="space-y-6">
        {headerNode}
        <div className="dash-card">
          <EmptyState
            title="Chưa có báo cáo Cổng Kiểm định Dữ liệu"
            description="Hãy chạy lệnh `python run_all.py` ở thư mục gốc của dự án để khởi tạo các báo cáo kiểm định (readiness_report.json, issues.csv, feature_registry.csv), sau đó tải lại."
            resetLabel="Kiểm tra lại"
            onReset={refetchAll}
          />
        </div>
      </div>
    );
  }

  const tier2Content = (
    <>
      {/* Issues Board Table */}
      {issuesQuery.isLoading ? (
        <LoadingSkeleton rows={2} />
      ) : issuesQuery.isError ? (
        <ErrorBanner
          title="Không thể tải bảng vấn đề kiểm định (Issues Board)"
          message={
            issuesQuery.error instanceof Error
              ? issuesQuery.error.message
              : "Lỗi truy vấn /api/v1/readiness/issues."
          }
          onRetry={() => void issuesQuery.refetch()}
        />
      ) : issuesQuery.data && issuesQuery.data.available ? (
        <IssuesBoardTable issues={issuesQuery.data} />
      ) : null}

      {/* Scientific Evidence Charts */}
      {evidenceQuery.isLoading ? (
        <LoadingSkeleton variant="overview" />
      ) : evidenceQuery.isError ? (
        <ErrorBanner
          title="Không thể tải biểu đồ bằng chứng kiểm định"
          message={
            evidenceQuery.error instanceof Error
              ? evidenceQuery.error.message
              : "Lỗi truy vấn /api/v1/readiness/evidence."
          }
          onRetry={() => void evidenceQuery.refetch()}
        />
      ) : evidenceQuery.data && evidenceQuery.data.available ? (
        <ReadinessEvidenceCharts
          evidence={evidenceQuery.data}
          theme={theme}
          audienceMode={audienceMode}
        />
      ) : null}
    </>
  );

  return (
    <div className="space-y-7">
      {headerNode}

      {/* Tầng 1: Executive Summary */}
      <ReadinessGateBanner summary={summary} />

      <ModuleStatusGrid
        modules={summary.modules}
        onNavigateTab={setActiveTab}
      />

      {/* Tầng 2: Technical Audit Details */}
      {isExpert ? (
        tier2Content
      ) : (
        <details className="dash-card group">
          <summary className="flex items-center justify-between gap-3 px-5 py-3.5 cursor-pointer select-none list-none hover:bg-subtle/60 transition-colors">
            <div className="flex items-center gap-2.5 min-w-0">
              <FileSearch size={16} className="text-ink-muted shrink-0" />
              <span className="text-xs sm:text-sm font-semibold text-ink">
                Xem chi tiết kiểm toán kỹ thuật KHDL (SHA-256, Bảng Issues
                TV1–TV7, Kiểm định I1–I13 &amp; PSI)
              </span>
            </div>
            <ChevronDown
              size={15}
              className="text-ink-muted shrink-0 transition-transform duration-150 group-open:rotate-180"
            />
          </summary>
          <div className="border-t border-hairline p-4 sm:p-5 space-y-6">
            <ReadinessFileHashesPanel summary={summary} />
            {tier2Content}
          </div>
        </details>
      )}
    </div>
  );
}
