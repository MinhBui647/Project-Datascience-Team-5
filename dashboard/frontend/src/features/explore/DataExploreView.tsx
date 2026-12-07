"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  BarChart3,
  ChevronDown,
  Info,
  RefreshCw,
} from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorBanner } from "@/components/ui/ErrorBanner";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import { RuledKpiStrip } from "@/components/ui/RuledKpiStrip";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { EdaFeatureGroups } from "@/features/lab/EdaFeatureGroups";
import { EdaHighlights } from "@/features/lab/EdaHighlights";
import { EdaRelationships } from "@/features/lab/EdaRelationships";
import { NetworkView } from "@/features/network/NetworkView";
import { ClubPossessionEda } from "@/features/overview/ClubPossessionEda";
import { ScoreDistributionEda } from "@/features/overview/ScoreDistributionEda";
import { SeasonEdaStory } from "@/features/overview/SeasonEdaStory";
import { TacticalMapPanel } from "@/features/overview/TacticalMapPanel";
import { DataQualityView } from "@/features/pipeline/DataQualityView";
import { EdaDataQualityView } from "@/features/pipeline/EdaDataQualityView";
import { IssuesBoardTable } from "@/features/readiness/IssuesBoardTable";
import { ModuleStatusGrid } from "@/features/readiness/ModuleStatusGrid";
import {
  ReadinessEvidenceCharts,
  StyleStabilityChart,
} from "@/features/readiness/ReadinessEvidenceCharts";
import {
  formatReadinessTime,
  ReadinessReportDetails,
  ReadinessVerdictBadge,
} from "@/features/readiness/ReadinessGateBanner";
import { forecastApi } from "@/lib/api";
import {
  useDashboardStore,
  type ExploreSubTab,
} from "@/stores/useDashboardStore";
import type { EdaVenue } from "@/types/eda";
import type { MetaResponse } from "@/types/forecast";

function PredictionProgress({
  resolved,
  minimum,
  publish,
}: {
  resolved: number;
  minimum: number;
  publish: boolean;
}) {
  return (
    <div className="max-w-lg space-y-2">
      <p className="text-sm text-ink-secondary">
        <strong className="mr-2 text-xl tabular-nums text-ink">
          {resolved.toLocaleString("vi-VN")}/{minimum.toLocaleString("vi-VN")}
        </strong>
        dự đoán đã có kết quả
      </p>
      <progress
        className="block h-2 w-full overflow-hidden rounded-full bg-subtle [&::-webkit-progress-bar]:bg-subtle [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-positive-ink [&::-moz-progress-bar]:bg-positive-ink"
        value={Math.min(resolved, minimum)}
        max={minimum}
        aria-label="Số dự đoán đã có kết quả so với ngưỡng công bố"
      />
      <p className="text-sm text-ink-secondary">
        {publish
          ? "Đủ để công bố tỉ lệ đúng."
          : `Cần ${minimum.toLocaleString("vi-VN")} để công bố tỉ lệ đúng.`}
      </p>
    </div>
  );
}

export function DataExploreView({ meta }: { meta?: MetaResponse }) {
  const theme = useDashboardStore((s) => s.theme);
  const audienceMode = useDashboardStore((s) => s.audienceMode);
  const exploreSub = useDashboardStore((s) => s.exploreSub);
  const setExploreSub = useDashboardStore((s) => s.setExploreSub);
  const season = useDashboardStore((s) => s.season);
  const selectedClub = useDashboardStore((s) => s.selectedClub);
  const setSelectedClub = useDashboardStore((s) => s.setSelectedClub);
  const selectedIssueCode = useDashboardStore((s) => s.selectedIssueCode);
  const setSelectedIssueCode = useDashboardStore((s) => s.setSelectedIssueCode);
  const setActiveTab = useDashboardStore((s) => s.setActiveTab);
  const openTrust = useDashboardStore((s) => s.openTrust);

  const isExpert = audienceMode === "expert";
  const isQuality = exploreSub === "quality";

  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [pipelineOpen, setPipelineOpen] = useState(false);
  const [venue, setVenue] = useState<EdaVenue>("all");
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
  const tacticalSeason = season || meta?.latest_season || "";
  const teams = useMemo(
    () =>
      (season ? meta?.season_teams?.[season] : undefined) ??
      meta?.clubs.map((c) => c.team_name) ??
      [],
    [meta, season],
  );
  const validClub = teams.includes(selectedClub)
    ? selectedClub
    : (teams[0] ?? "Arsenal");

  const summaryQuery = useQuery({
    queryKey: ["readiness-summary"],
    queryFn: () => forecastApi.getReadinessSummary(),
    enabled: isQuality,
  });
  const summary = summaryQuery.data?.available ? summaryQuery.data : null;

  const issuesQuery = useQuery({
    queryKey: ["readiness-issues"],
    queryFn: () => forecastApi.getReadinessIssues(),
    enabled: isQuality && summary !== null,
  });

  const evidenceQuery = useQuery({
    queryKey: ["readiness-evidence"],
    queryFn: () => forecastApi.getReadinessEvidence(),
    enabled: isQuality && summary !== null,
  });

  const edaQuery = useQuery({
    queryKey: ["league-eda"],
    queryFn: () => forecastApi.getEda(),
    enabled: isQuality,
  });

  const networkQuery = useQuery({
    queryKey: ["network-graph", "all", 14],
    queryFn: () => forecastApi.getNetworkGraph("all", 14),
    enabled: isQuality,
  });

  const explorerQuery = useQuery({
    queryKey: ["eda-explorer", edaSeason, validClub, venue],
    queryFn: () =>
      forecastApi.getEdaExplorer({
        season: edaSeason,
        team: validClub,
        venue,
      }),
    placeholderData: keepPreviousData,
    enabled: isQuality && Boolean(edaSeason && validClub),
  });

  const tacticalMapQuery = useQuery({
    queryKey: ["tactical-league-map", tacticalSeason],
    queryFn: () => forecastApi.getLeagueTacticalMap(tacticalSeason),
    placeholderData: keepPreviousData,
    enabled: isQuality && Boolean(tacticalSeason),
  });

  const issueSelection = useMemo(
    () => (selectedIssueCode ? { code: selectedIssueCode } : null),
    [selectedIssueCode],
  );

  const refetchReadiness = () => {
    void summaryQuery.refetch();
    if (summary) {
      void issuesQuery.refetch();
      void evidenceQuery.refetch();
    }
  };

  const isFetchingReadiness =
    summaryQuery.isFetching ||
    issuesQuery.isFetching ||
    evidenceQuery.isFetching;
  const issues = issuesQuery.data?.available ? issuesQuery.data : null;
  const evidence = evidenceQuery.data?.available ? evidenceQuery.data : null;
  const createdAt = formatReadinessTime(summary?.created_at ?? null);
  const showFeatureChart = selectedKey === "style" || selectedKey === "track";

  const totalSeasons = edaQuery.data?.total_seasons ?? meta?.total_seasons ?? 27;
  const totalClubs = meta?.total_clubs ?? 46;
  const rawWarehouseCount = summary?.n_matches;
  const validDatasetCount =
    edaQuery.data?.total_matches ?? meta?.total_matches;
  const networkGraphCount = networkQuery.data?.summary.n_matches;
  const scrolledToIssuesRef = useRef(false);

  useEffect(() => {
    if (scrolledToIssuesRef.current || !summary) return;
    if (typeof window === "undefined" || window.location.hash !== "#issues") return;
    const el = document.getElementById("issues");
    if (!el) return;
    scrolledToIssuesRef.current = true;
    el.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [summary]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={
          exploreSub === "network"
            ? "Mạng lưới đối đầu các CLB"
            : "Chất lượng & Khám phá dữ liệu"
        }
        description={
          exploreSub === "network"
            ? `Đồ thị đối đầu ${totalClubs} CLB qua ${totalSeasons} mùa giải Ngoại hạng Anh, xếp hạng PageRank và cấu trúc cụm đối thủ.`
            : "Kiểm định tính sẵn sàng dữ liệu, các lưu ý kỹ thuật và toàn bộ phân tích khám phá lịch sử Ngoại hạng Anh."
        }
        badges={
          <Badge tone="info">
            {exploreSub === "network"
              ? `Đồ thị ${totalClubs} CLB`
              : `${totalSeasons} mùa · ${(validDatasetCount?.toLocaleString("vi-VN") ?? "—")} trận`}
          </Badge>
        }
        rightSlot={
          <div className="max-w-[calc(100vw-3rem)]">
            <SegmentedControl<ExploreSubTab>
              ariaLabel="Chọn mục con Khám phá dữ liệu"
              value={exploreSub}
              onChange={setExploreSub}
              options={[
                { value: "network", label: "Mạng lưới CLB" },
                { value: "quality", label: "Chất lượng & EDA" },
              ]}
            />
          </div>
        }
      />

      <div key={exploreSub} className="lab-fade-in space-y-6">
        {exploreSub === "network" ? <NetworkView meta={meta} /> : null}

        {isQuality ? (
          <>
            {/* Phần A — Chất lượng dữ liệu */}
            <section aria-labelledby="explore-quality-heading" className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline pb-3">
                <div>
                  <h2
                    id="explore-quality-heading"
                    className="text-base font-bold text-ink"
                  >
                    Phần A · Chất lượng & Sẵn sàng dữ liệu
                  </h2>
                  <p className="max-w-[68ch] text-xs text-ink-muted mt-0.5">
                    {createdAt
                      ? `Báo cáo kiểm tra lập lúc ${createdAt} · trạng thái từng tính năng và đối soát tính toàn vẹn.`
                      : "Trạng thái từng tính năng, các vấn đề cần lưu ý và đối soát tính toàn vẹn dữ liệu."}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {summary?.verdict ? (
                    <ReadinessVerdictBadge verdict={summary.verdict} />
                  ) : null}
                  {summary ? (
                    <button
                      type="button"
                      onClick={refetchReadiness}
                      disabled={isFetchingReadiness}
                      className="inline-flex min-h-[44px] md:min-h-[32px] items-center gap-2 rounded-lg border border-hairline-strong bg-surface px-3 py-1.5 text-xs font-semibold text-ink transition-colors hover:bg-elevated focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60 cursor-pointer"
                    >
                      <RefreshCw
                        aria-hidden="true"
                        size={14}
                        className={
                          isFetchingReadiness
                            ? "motion-safe:animate-spin"
                            : undefined
                        }
                      />
                      {isFetchingReadiness
                        ? "Đang tải báo cáo"
                        : "Tải lại báo cáo"}
                    </button>
                  ) : null}
                </div>
              </div>

              {summaryQuery.isError ? (
                <ErrorBanner
                  title="Không thể tải báo cáo"
                  message={
                    summary
                      ? "Đang hiển thị kết quả tải được trước đó."
                      : "Thử tải lại để xem kết quả kiểm tra dữ liệu."
                  }
                  onRetry={summary ? undefined : refetchReadiness}
                />
              ) : null}

              {summaryQuery.isLoading ? (
                <LoadingSkeleton rows={4} />
              ) : !summary ? (
                !summaryQuery.isError ? (
                  <EmptyState
                    title="Chưa có báo cáo kiểm tra dữ liệu"
                    description={
                      isExpert
                        ? "Chạy python Readiness/readiness.py từ thư mục gốc, sau đó tải lại báo cáo."
                        : "Kết quả sẽ xuất hiện sau khi nhóm dữ liệu chạy kiểm tra."
                    }
                    resetLabel="Tải lại báo cáo"
                    onReset={refetchReadiness}
                  />
                ) : null
              ) : (
                <>
                  {summary.checked_files_count > 0 && !summary.hash_consistent ? (
                    <p className="flex items-start gap-2 rounded-lg border border-warning-border bg-warning-bg px-4 py-3 text-sm text-warning-ink">
                      <AlertTriangle
                        size={16}
                        aria-hidden="true"
                        className="mt-0.5 shrink-0"
                      />
                      Có tệp đầu ra chưa xác nhận khớp với báo cáo.
                    </p>
                  ) : null}

                  <ModuleStatusGrid
                    modules={summary.modules}
                    selectedKey={selectedKey}
                    onSelect={setSelectedKey}
                    onNavigateTab={(tab) =>
                      setActiveTab(tab === "lab" ? "trust" : tab)
                    }
                    issues={issues?.items}
                    onViewIssue={(code) => {
                      setSelectedIssueCode(code);
                      document
                        .getElementById("issues")
                        ?.scrollIntoView({ behavior: "smooth", block: "start" });
                    }}
                    visualization={
                      showFeatureChart &&
                      selectedKey === "style" &&
                      evidence?.style_axes.length ? (
                        <div className="max-w-2xl">
                          <StyleStabilityChart
                            evidence={evidence}
                            theme={theme}
                          />
                        </div>
                      ) : selectedKey === "track" &&
                        evidence &&
                        evidence.track_gate.min_resolved > 0 ? (
                        <PredictionProgress
                          resolved={evidence.track_gate.resolved}
                          minimum={evidence.track_gate.min_resolved}
                          publish={evidence.track_gate.publish}
                        />
                      ) : undefined
                    }
                  />
                </>
              )}

              {/* Sample-Count Clarification Banner */}
              <div className="flex items-start gap-2.5 rounded-lg border border-info-border bg-info-bg/50 px-4 py-3 text-xs leading-relaxed text-ink-secondary">
                <Info
                  size={15}
                  aria-hidden="true"
                  className="mt-0.5 shrink-0 text-info-ink"
                />
                <p className="max-w-[68ch]">
                  <strong className="text-ink">Ghi chú phạm vi mẫu:</strong> Kho
                  đối soát thô có{" "}
                  <strong className="font-mono tabular-nums text-ink">
                    {(rawWarehouseCount?.toLocaleString("vi-VN") ?? "—")}
                  </strong>{" "}
                  trận (gồm một số trận chưa chốt/trùng biên), tập hợp lệ{" "}
                  {totalSeasons} mùa giải gồm{" "}
                  <strong className="font-mono tabular-nums text-ink">
                    {(validDatasetCount?.toLocaleString("vi-VN") ?? "—")}
                  </strong>{" "}
                  trận (dùng cho EDA &amp; mô hình), và đồ thị mạng lưới đối
                  đầu dùng{" "}
                  <strong className="font-mono tabular-nums text-ink">
                    {(networkGraphCount?.toLocaleString("vi-VN") ?? "—")}
                  </strong>{" "}
                  trận có đầy đủ cặp định danh.
                </p>
              </div>

              <RuledKpiStrip
                className="lg:grid-cols-3"
                items={[
                  {
                    label: `Toàn mẫu ${totalSeasons} mùa`,
                    value: `${(validDatasetCount?.toLocaleString("vi-VN") ?? "—")} trận`,
                    sublabel: "Tập dữ liệu hợp lệ dùng cho EDA & huấn luyện",
                    tone: "violet",
                  },
                  {
                    label: "Kho đối soát thô",
                    value: `${(rawWarehouseCount?.toLocaleString("vi-VN") ?? "—")} trận`,
                    sublabel: "Bao gồm các bản ghi đối soát ban đầu",
                    tone: "default",
                  },
                  {
                    label: "Đồ thị đối đầu",
                    value: `${(networkGraphCount?.toLocaleString("vi-VN") ?? "—")} trận`,
                    sublabel: `${totalClubs} CLB có đủ cặp định danh`,
                    tone: "emerald",
                  },
                ]}
              />

              <EdaDataQualityView season={edaSeason} />

              {summary ? (
                <section id="issues" className="scroll-mt-6 space-y-5">
                  {issuesQuery.isError ? (
                    <ErrorBanner
                      title="Không thể tải danh sách vấn đề"
                      message={
                        issues
                          ? "Đang hiển thị danh sách tải được trước đó."
                          : "Thử tải lại danh sách."
                      }
                      onRetry={() => void issuesQuery.refetch()}
                    />
                  ) : null}
                  {issuesQuery.isLoading ? (
                    <LoadingSkeleton rows={2} />
                  ) : issues ? (
                    <IssuesBoardTable
                      issues={issues}
                      modules={summary.modules}
                      issueSelection={issueSelection}
                    />
                  ) : issuesQuery.data && !issuesQuery.isError ? (
                    <p className="max-w-[68ch] text-sm text-ink-muted">
                      Chưa có báo cáo về các vấn đề cần xử lý.
                    </p>
                  ) : null}

                  {evidenceQuery.isError ? (
                    <ErrorBanner
                      title="Không thể tải kết quả kiểm định"
                      message={
                        evidence
                          ? "Đang hiển thị kết quả tải được trước đó."
                          : "Thử tải lại kết quả."
                      }
                      onRetry={() => void evidenceQuery.refetch()}
                    />
                  ) : null}
                  {evidenceQuery.isLoading ? (
                    <LoadingSkeleton rows={2} />
                  ) : evidence ? (
                    <ReadinessEvidenceCharts
                      evidence={evidence}
                      theme={theme}
                      audienceMode={audienceMode}
                    />
                  ) : evidenceQuery.data && !evidenceQuery.isError ? (
                    <p className="max-w-[68ch] text-sm text-ink-muted">
                      Chưa có số liệu cho biểu đồ kiểm định.
                    </p>
                  ) : null}

                  <div className="dash-card p-4 sm:p-5">
                    <ReadinessReportDetails summary={summary} />
                  </div>
                </section>
              ) : null}

              <div className="border-t border-hairline pt-4">
                <details
                  className="group rounded-xl border border-hairline bg-surface"
                  open={pipelineOpen}
                  onToggle={(event) => {
                    const open = event.currentTarget.open;
                    if (open !== pipelineOpen) setPipelineOpen(open);
                  }}
                >
                  <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm font-semibold text-ink transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 [&::-webkit-details-marker]:hidden">
                    <span>Quy trình xử lý &amp; kiểm tra tự động (6 bước)</span>
                    <ChevronDown
                      size={16}
                      aria-hidden="true"
                      className="shrink-0 text-ink-muted motion-safe:transition-transform group-open:rotate-180"
                    />
                  </summary>
                  {pipelineOpen ? (
                    <div className="border-t border-hairline p-4">
                      <DataQualityView meta={meta} />
                    </div>
                  ) : null}
                </details>
              </div>
            </section>

            {/* Phần B — Khám phá dữ liệu bóng đá (EDA) */}
            <section
              aria-labelledby="explore-eda-heading"
              className="space-y-5 border-t border-hairline pt-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2
                    id="explore-eda-heading"
                    className="flex items-center gap-2 text-base font-bold text-ink"
                  >
                    <BarChart3
                      size={16}
                      aria-hidden="true"
                      className="text-positive-ink"
                    />
                    Phần B · Khám phá dữ liệu bóng đá (EDA)
                  </h2>
                  <p className="max-w-[68ch] text-xs text-ink-muted mt-0.5">
                    Xu hướng bàn thắng, lợi thế sân nhà, phân phối tỷ số, tương
                    quan 95 chỉ số và bản đồ phong cách CLB.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openTrust()}
                  className="inline-flex min-h-[44px] md:min-h-[32px] items-center rounded-lg border border-hairline bg-surface px-3 py-1.5 text-xs font-medium text-ink-secondary hover:bg-elevated hover:text-ink cursor-pointer"
                >
                  Xem kiểm định độ tin cậy mô hình →
                </button>
              </div>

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
                    {
                      value: "season",
                      label: season ? `Mùa ${season}` : "Mùa đang chọn",
                    },
                  ]}
                />
              </div>

              {explorerQuery.isError ? (
                <ErrorBanner
                  message={(explorerQuery.error as Error).message}
                  onRetry={() => void explorerQuery.refetch()}
                />
              ) : null}
              {explorerQuery.isLoading && !explorerQuery.data ? (
                <LoadingSkeleton rows={3} />
              ) : null}
              {explorerQuery.data ? (
                <div aria-busy={explorerQuery.isFetching} className="space-y-5">
                  {explorerQuery.isPlaceholderData ? (
                    <p className="text-xs text-ink-muted" role="status">
                      Đang cập nhật biểu đồ theo bộ lọc…
                    </p>
                  ) : null}
                  <SeasonEdaStory
                    eda={explorerQuery.data}
                    selectedSeason={season || meta?.latest_season || ""}
                    theme={theme}
                  />
                  <ScoreDistributionEda
                    data={explorerQuery.data}
                    theme={theme}
                  />
                </div>
              ) : null}

              <EdaRelationships season={edaSeason} />
              <EdaFeatureGroups season={edaSeason} />

              {explorerQuery.data ? (
                <ClubPossessionEda
                  data={explorerQuery.data}
                  venue={venue}
                  onVenueChange={setVenue}
                  teams={teams}
                  onTeamChange={setSelectedClub}
                  theme={theme}
                  audienceMode={audienceMode}
                  hideClubSelector={false}
                />
              ) : null}

              {tacticalMapQuery.isError ? (
                <ErrorBanner
                  message={(tacticalMapQuery.error as Error).message}
                  onRetry={() => void tacticalMapQuery.refetch()}
                />
              ) : null}
              <TacticalMapPanel
                data={tacticalMapQuery.data}
                isLoading={tacticalMapQuery.isLoading && !tacticalMapQuery.data}
                selectedClub={validClub}
                onSelectClub={setSelectedClub}
                theme={theme}
                audienceMode={audienceMode}
              />
            </section>
          </>
        ) : null}
      </div>
    </div>
  );
}
