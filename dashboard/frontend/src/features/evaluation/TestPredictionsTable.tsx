"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Search, X } from "lucide-react";
import { forecastApi } from "@/lib/api";
import { useDashboardStore } from "@/stores/useDashboardStore";
import { Badge } from "@/components/ui/Badge";
import { ClubCrest } from "@/components/ui/ClubCrest";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorBanner } from "@/components/ui/ErrorBanner";

function formatShortDate(dateStr: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr.trim());
  if (match && match[1] && match[2] && match[3]) {
    return `${match[3]}/${match[2]}/${match[1].slice(-2)}`;
  }
  return dateStr;
}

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
            Khám phá {nTest ? `${nTest.toLocaleString("vi-VN")} ` : ""}trận Test &amp; Big Upset
          </h3>
          <p className="dash-card-subtitle">
            {testSeasons.length > 0
              ? `Mùa ${testSeasons[0]} – ${testSeasons[testSeasons.length - 1]} · `
              : ""}
            Bấm &ldquo;Xem chi tiết trận →&rdquo; ở bất kỳ trận nào để xem kiểm chứng và phân tích chi tiết trận đấu
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs w-full xl:w-auto">
          <div className="relative w-full sm:w-44">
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
              className="w-full min-h-[44px] md:min-h-8 rounded-lg border border-hairline bg-subtle pl-8 pr-10 py-1.5 text-xs text-ink outline-none focus:border-positive-mark"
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
                className="absolute right-0 top-1/2 -translate-y-1/2 inline-flex min-h-[44px] min-w-[44px] md:min-h-[28px] md:min-w-[28px] items-center justify-center text-ink-muted hover:text-ink cursor-pointer"
              >
                <X size={13} />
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
            className="max-w-full min-w-0 min-h-[44px] md:min-h-8 flex-1 sm:flex-initial rounded-lg border border-hairline bg-subtle px-2.5 py-1.5 text-xs text-ink outline-none"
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
            className="w-full sm:w-auto max-w-full min-w-0 min-h-[44px] md:min-h-8 rounded-lg border border-hairline bg-subtle px-2.5 py-1.5 text-xs text-ink outline-none"
          >
            <option value="all">Tất cả trận</option>
            <option value="upset">Địa chấn Big Upset (tin ≥ 50% nhưng sai)</option>
            <option value="correct">Mô hình đoán đúng</option>
            <option value="wrong">Mô hình đoán sai</option>
          </select>

          <select
            aria-label="Sắp xếp"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(0);
            }}
            className="w-full sm:w-auto max-w-full min-w-0 min-h-[44px] md:min-h-8 rounded-lg border border-hairline bg-subtle px-2.5 py-1.5 text-xs text-ink outline-none"
          >
            <option value="log_loss_desc">
              {isExpert ? "Log Loss cao nhất" : "Bất ngờ nặng nhất"}
            </option>
            <option value="date_desc">Ngày mới nhất</option>
            <option value="confidence_desc">Mô hình tự tin nhất</option>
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
        <>
          {/* Desktop table: compact padding + wrapped team names + short DD/MM/YY date */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-hairline bg-subtle/60 text-ink-muted text-xs uppercase tracking-wider">
                  <th className="py-2.5 pl-3 pr-1.5 text-left whitespace-nowrap">Ngày</th>
                  <th className="py-2.5 px-1.5 text-left">Cặp đấu</th>
                  <th className="py-2.5 px-1.5 text-right whitespace-nowrap">
                    {isExpert ? "P(H / D / A)" : "Chủ / Hòa / Khách"}
                  </th>
                  <th className="py-2.5 px-1.5 text-center whitespace-nowrap">
                    {isExpert ? "Dự đoán (M3)" : "Dự đoán"}
                  </th>
                  <th className="py-2.5 px-1.5 text-center whitespace-nowrap">Thực tế</th>
                  <th className="py-2.5 px-1.5 text-right whitespace-nowrap">
                    {isExpert ? (
                      <>
                        <span className="normal-case">λ</span> (H–A)
                      </>
                    ) : (
                      "Bàn dự kiến"
                    )}
                  </th>
                  <th className="py-2.5 px-1.5 text-right whitespace-nowrap">
                    {isExpert ? "Log Loss" : "Mức phạt sai"}
                  </th>
                  <th className="py-2.5 pl-1.5 pr-3 text-right whitespace-nowrap">Chi tiết</th>
                </tr>
              </thead>
              <tbody>
                {items.map((r) => (
                  <tr key={r.match_id} className="border-b border-hairline/60 hover:bg-subtle/50">
                    <td
                      title={r.date}
                      className="py-2.5 pl-3 pr-1.5 text-left font-mono tabular-nums text-ink-muted whitespace-nowrap"
                    >
                      {formatShortDate(r.date)}
                    </td>
                    <td className="py-2.5 px-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-medium text-ink">
                        <span className="inline-flex items-center gap-1.5">
                          <ClubCrest teamName={r.home_team} size="xs" />
                          <span>{r.home_team}</span>
                        </span>
                        <span className="text-ink-muted text-xs">vs</span>
                        <span className="inline-flex items-center gap-1.5">
                          <ClubCrest teamName={r.away_team} size="xs" />
                          <span>{r.away_team}</span>
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-1.5 text-right font-mono tabular-nums text-ink-secondary whitespace-nowrap">
                      {(r.p_home * 100).toFixed(0)}% / {(r.p_draw * 100).toFixed(0)}% /{" "}
                      {(r.p_away * 100).toFixed(0)}%
                    </td>
                    <td className="py-2.5 px-1.5 text-center font-mono">
                      <div className="inline-flex flex-col items-center gap-0.5">
                        <Badge tone="neutral" size="sm">
                          {r.pred_result} ({r.pred_score_consistent ?? r.likeliest_score})
                        </Badge>
                        {r.pred_score_consistent && r.likeliest_score !== r.pred_score_consistent ? (
                          <span className="text-xs text-ink-muted font-sans leading-tight">
                            Cao nhất: <span className="font-mono">{r.likeliest_score}</span>
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="py-2.5 px-1.5 text-center font-mono">
                      <Badge
                        size="sm"
                        tone={r.correct ? "positive" : r.upset ? "negative" : "warning"}
                      >
                        {r.true_result} ({r.true_score})
                      </Badge>
                    </td>
                    <td className="py-2.5 px-1.5 text-right font-mono tabular-nums text-ink-muted whitespace-nowrap">
                      {r.exp_home_goals.toFixed(2)} – {r.exp_away_goals.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-1.5 text-right font-mono tabular-nums font-bold text-ink whitespace-nowrap">
                      {r.log_loss.toFixed(3)}
                    </td>
                    <td className="py-2.5 pl-1.5 pr-3 text-right whitespace-nowrap">
                      <Link
                        href={`/?tab=predict&mode=replay&match=${encodeURIComponent(r.match_id)}&season=${encodeURIComponent(r.season)}&home=${encodeURIComponent(r.home_team)}&away=${encodeURIComponent(r.away_team)}`}
                        aria-label={`Xem chi tiết trận ${r.home_team} vs ${r.away_team} (${r.date})`}
                        className="inline-flex items-center justify-center min-h-[44px] md:min-h-[28px] px-3 py-1 rounded-lg border border-hairline bg-subtle text-xs font-semibold text-positive-ink hover:border-positive-border hover:bg-positive-bg whitespace-nowrap transition-colors"
                      >
                        Xem chi tiết trận →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile stacked card list: fits 390px cleanly without horizontal scroll */}
          <div className="md:hidden divide-y divide-hairline">
            {items.map((r) => (
              <div key={r.match_id} className="p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-mono tabular-nums text-ink-muted">
                    <span className="font-semibold text-ink-secondary">{r.season}</span>
                    <span>·</span>
                    <span title={r.date}>{formatShortDate(r.date)}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone="neutral" size="sm">
                      {isExpert ? "M3" : "Dự đoán"}: {r.pred_result} ({r.pred_score_consistent ?? r.likeliest_score})
                    </Badge>
                    <Badge
                      size="sm"
                      tone={r.correct ? "positive" : r.upset ? "negative" : "warning"}
                    >
                      Thực tế: {r.true_result} ({r.true_score})
                    </Badge>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-ink">
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      <ClubCrest teamName={r.home_team} size="xs" />
                      <span className="truncate">{r.home_team}</span>
                    </span>
                    <span className="text-xs font-normal text-ink-muted">vs</span>
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      <ClubCrest teamName={r.away_team} size="xs" />
                      <span className="truncate">{r.away_team}</span>
                    </span>
                  </div>
                  {r.pred_score_consistent && r.likeliest_score !== r.pred_score_consistent ? (
                    <div className="text-xs text-ink-muted">
                      Tỷ số khả dĩ nhất: <span className="font-mono">{r.likeliest_score}</span>
                    </div>
                  ) : null}
                </div>

                <div className="grid grid-cols-3 gap-2 rounded-lg border border-hairline/70 bg-subtle/50 px-2.5 py-2 text-xs">
                  <div className="min-w-0">
                    <div className="text-ink-muted">
                      {isExpert ? "P(H/D/A)" : "Chủ/Hòa/Khách"}
                    </div>
                    <div className="font-mono tabular-nums font-medium text-ink-secondary truncate">
                      {(r.p_home * 100).toFixed(0)}/{(r.p_draw * 100).toFixed(0)}/{(r.p_away * 100).toFixed(0)}%
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-ink-muted">
                      {isExpert ? "λ (H–A)" : "Bàn dự kiến"}
                    </div>
                    <div className="font-mono tabular-nums font-medium text-ink-secondary">
                      {r.exp_home_goals.toFixed(2)}–{r.exp_away_goals.toFixed(2)}
                    </div>
                  </div>
                  <div className="min-w-0 text-right">
                    <div className="text-ink-muted">
                      {isExpert ? "Log Loss" : "Mức phạt sai"}
                    </div>
                    <div className="font-mono tabular-nums font-bold text-ink">
                      {r.log_loss.toFixed(3)}
                    </div>
                  </div>
                </div>

                <div className="flex justify-end">
                  <Link
                    href={`/?tab=predict&mode=replay&match=${encodeURIComponent(r.match_id)}&season=${encodeURIComponent(r.season)}&home=${encodeURIComponent(r.home_team)}&away=${encodeURIComponent(r.away_team)}`}
                    aria-label={`Xem chi tiết trận ${r.home_team} vs ${r.away_team} (${r.date})`}
                    className="inline-flex items-center justify-center min-h-[44px] md:min-h-[28px] px-3 py-1.5 rounded-lg border border-hairline bg-subtle text-xs font-semibold text-positive-ink hover:border-positive-border hover:bg-positive-bg whitespace-nowrap transition-colors"
                  >
                    Xem chi tiết trận →
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <div className="dash-card-footer">
        <span>
          Tổng {(data?.total ?? 0).toLocaleString("vi-VN")} trận · Trang {page + 1} / {totalPages}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={page === 0}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            className="min-h-[44px] min-w-[44px] md:min-h-[30px] rounded border border-hairline bg-surface px-3 py-1 disabled:opacity-40 cursor-pointer"
          >
            Trước
          </button>
          <button
            type="button"
            disabled={page + 1 >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="min-h-[44px] min-w-[44px] md:min-h-[30px] rounded border border-hairline bg-surface px-3 py-1 disabled:opacity-40 cursor-pointer"
          >
            Sau
          </button>
        </div>
      </div>
    </div>
  );
}
