"use client";

import { useEffect, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Search, X } from "lucide-react";
import { forecastApi } from "@/lib/api";
import { useDashboardStore } from "@/stores/useDashboardStore";
import { Badge } from "@/components/ui/Badge";
import { ClubCrest } from "@/components/ui/ClubCrest";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorBanner } from "@/components/ui/ErrorBanner";

export function TestPredictionsTable({
  testSeasons,
  nTest,
}: {
  testSeasons: string[];
  nTest?: number;
}) {
  const audienceMode = useDashboardStore((s) => s.audienceMode);
  const outcome = useDashboardStore((s) => s.testOutcomeFilter);
  const setOutcome = useDashboardStore((s) => s.setTestOutcomeFilter);
  const inspectMatchup = useDashboardStore((s) => s.inspectMatchup);

  const isExpert = audienceMode === "expert";
  const [season, setSeason] = useState("all");
  const [team, setTeam] = useState("");
  const [debouncedTeam, setDebouncedTeam] = useState("");
  const [sort, setSort] = useState("log_loss_desc");
  const [pagination, setPagination] = useState({ outcome, page: 0 });
  // A global outcome change can come from Story Mode as well as this table.
  // Adjust during render so the new filter never requests the previous page.
  if (pagination.outcome !== outcome) {
    setPagination({ outcome, page: 0 });
  }
  const page = pagination.outcome === outcome ? pagination.page : 0;
  const setPage = (next: number | ((currentPage: number) => number)) => {
    setPagination((current) => ({
      outcome,
      page: typeof next === "function"
        ? next(current.outcome === outcome ? current.page : 0)
        : next,
    }));
  };
  const limit = 15;

  useEffect(() => {
    if (!team) {
      return;
    }
    const t = window.setTimeout(() => setDebouncedTeam(team), 250);
    return () => window.clearTimeout(t);
  }, [team]);

  const query = useQuery({
    queryKey: ["test-predictions", season, debouncedTeam, outcome, sort, page],
    queryFn: () =>
      forecastApi.getPredictions({
        season,
        team: debouncedTeam,
        outcome,
        sort,
        limit,
        offset: page * limit,
      }),
    placeholderData: keepPreviousData,
  });

  const data = query.data;
  const items = data?.items ?? [];
  const totalPages = data ? Math.max(1, Math.ceil(data.total / limit)) : 1;
  const safePage = Math.min(page, Math.max(0, totalPages - 1));

  // Ignore the previous query's placeholder count while a new page loads.
  // If fresh results shrink, retry the last available page before committing UI.
  if (data && !query.isPlaceholderData && page !== safePage) {
    setPagination({ outcome, page: safePage });
  }

  const resetFilters = () => {
    setSeason("all");
    setTeam("");
    setDebouncedTeam("");
    setOutcome("all");
    setSort("log_loss_desc");
    setPage(0);
  };

  return (
    <div className="dash-card">
      <div className="dash-card-header">
        <div>
          <h3 className="dash-card-title">
            Khám phá {nTest ? `${nTest.toLocaleString()} ` : ""}trận thực tế
            {testSeasons.length > 0
              ? ` (${testSeasons[0]} – ${testSeasons[testSeasons.length - 1]})`
              : ""}{" "}
            &amp; Địa chấn Big Upset
          </h3>
          <p className="dash-card-subtitle">
            Bấm &ldquo;Mổ xẻ →&rdquo; ở bất kỳ trận nào để xem phân tích chi tiết tại màn hình Dự đoán
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="relative">
            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-muted" />
            <input
              type="text"
              value={team}
              onChange={(e) => {
                setTeam(e.target.value);
                if (!e.target.value) setDebouncedTeam("");
                setPage(0);
              }}
              placeholder="Lọc tên CLB..."
              className="rounded-lg border border-hairline bg-subtle pl-8 pr-7 py-1.5 text-xs text-ink outline-none focus:border-positive-mark"
            />
            {team ? (
              <button
                type="button"
                aria-label="Xóa tên CLB"
                onClick={() => {
                  setTeam("");
                  setDebouncedTeam("");
                  setPage(0);
                }}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink cursor-pointer"
              >
                <X size={12} />
              </button>
            ) : null}
          </div>

          <select
            aria-label="Lọc mùa Test"
            value={season}
            onChange={(e) => {
              setSeason(e.target.value);
              setPage(0);
            }}
            className="rounded-lg border border-hairline bg-subtle px-2.5 py-1.5 text-ink outline-none"
          >
            <option value="all">Tất cả mùa Test</option>
            {testSeasons.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            aria-label="Lọc kết quả dự đoán"
            value={outcome}
            onChange={(e) => {
              setOutcome(e.target.value);
              setPage(0);
            }}
            className="rounded-lg border border-hairline bg-subtle px-2.5 py-1.5 text-ink outline-none"
          >
            <option value="all">Tất cả trận</option>
            <option value="upset">Địa chấn Big Upset (tin ≥ 50% nhưng sai)</option>
            <option value="correct">AI đoán đúng</option>
            <option value="wrong">AI đoán sai</option>
          </select>

          <select
            aria-label="Sắp xếp"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(0);
            }}
            className="rounded-lg border border-hairline bg-subtle px-2.5 py-1.5 text-ink outline-none"
          >
            <option value="log_loss_desc">
              {isExpert ? "Log Loss cao nhất" : "Bất ngờ nặng nhất"}
            </option>
            <option value="date_desc">Ngày mới nhất</option>
            <option value="confidence_desc">AI tự tin nhất</option>
          </select>
        </div>
      </div>

      {query.isError ? (
        <div className="p-4">
          <ErrorBanner
            message={(query.error as Error).message}
            onRetry={() => query.refetch()}
          />
        </div>
      ) : items.length === 0 && !query.isLoading ? (
        <EmptyState
          title="Không có trận nào khớp bộ lọc hiện tại"
          onReset={resetFilters}
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-hairline bg-subtle/60 text-ink-muted text-[11px] uppercase tracking-wider">
                <th className="py-2.5 px-3 text-left">Ngày</th>
                <th className="py-2.5 px-2 text-left">Cặp đấu</th>
                <th className="py-2.5 px-2 text-right">P(H / D / A)</th>
                <th className="py-2.5 px-2 text-center">Dự đoán (M3)</th>
                <th className="py-2.5 px-2 text-center">Thực tế</th>
                <th className="py-2.5 px-2 text-right">
                  {isExpert ? (
                    <>
                      <span className="normal-case">λ</span> (H–A)
                    </>
                  ) : (
                    "Bàn dự kiến"
                  )}
                </th>
                <th className="py-2.5 px-2 text-right">
                  {isExpert ? "Log Loss" : "Mức phạt sai"}
                </th>
                <th className="py-2.5 px-3 text-right">Mổ xẻ</th>
              </tr>
            </thead>
            <tbody>
              {items.map((r) => (
                <tr key={r.match_id} className="border-b border-hairline/60 hover:bg-subtle/50">
                  <td className="py-2.5 px-3 font-mono text-ink-muted whitespace-nowrap">
                    {r.date}
                  </td>
                  <td className="py-2.5 px-2">
                    <div className="flex items-center gap-2 font-medium text-ink whitespace-nowrap">
                      <ClubCrest teamName={r.home_team} size="xs" />
                      <span>{r.home_team}</span>
                      <span className="text-ink-muted">vs</span>
                      <ClubCrest teamName={r.away_team} size="xs" />
                      <span>{r.away_team}</span>
                    </div>
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono text-ink-secondary whitespace-nowrap">
                    {(r.p_home * 100).toFixed(0)}% / {(r.p_draw * 100).toFixed(0)}% /{" "}
                    {(r.p_away * 100).toFixed(0)}%
                  </td>
                  <td className="py-2.5 px-2 text-center font-mono">
                    <div className="inline-flex flex-col items-center gap-0.5">
                      <Badge tone="neutral" size="sm">
                        {r.pred_result} ({r.pred_score_consistent ?? r.likeliest_score})
                      </Badge>
                      {r.pred_score_consistent && r.likeliest_score !== r.pred_score_consistent ? (
                        <span className="text-[10px] text-ink-muted font-sans whitespace-nowrap">
                          Tỷ số cao nhất: <span className="font-mono">{r.likeliest_score}</span>
                        </span>
                      ) : null}
                    </div>
                  </td>
                  <td className="py-2.5 px-2 text-center font-mono">
                    <Badge
                      size="sm"
                      tone={r.correct ? "positive" : r.upset ? "negative" : "warning"}
                    >
                      {r.true_result} ({r.true_score})
                    </Badge>
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono text-ink-muted whitespace-nowrap">
                    {r.exp_home_goals.toFixed(2)} – {r.exp_away_goals.toFixed(2)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono font-bold text-ink">
                    {r.log_loss.toFixed(3)}
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        inspectMatchup(r.home_team, r.away_team, r.season, r.match_id, {
                          tab: "lab",
                          subTab: "performance",
                          label: nTest ? `${nTest.toLocaleString()} trận Test` : "tập Test",
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-hairline bg-subtle px-2 py-1 text-[11px] font-semibold text-positive-ink hover:border-positive-border hover:bg-positive-bg cursor-pointer whitespace-nowrap"
                    >
                      Mổ xẻ <ArrowUpRight size={11} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="dash-card-footer">
        <span>
          Tổng {data?.total ?? 0} trận · Trang {page + 1} / {totalPages}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={page === 0}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            className="rounded border border-hairline bg-surface px-2.5 py-1 disabled:opacity-40 cursor-pointer"
          >
            Trước
          </button>
          <button
            type="button"
            disabled={page + 1 >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="rounded border border-hairline bg-surface px-2.5 py-1 disabled:opacity-40 cursor-pointer"
          >
            Sau
          </button>
        </div>
      </div>
    </div>
  );
}
