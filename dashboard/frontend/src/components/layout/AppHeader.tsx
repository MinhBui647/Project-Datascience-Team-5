"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  BookOpen,
  ChevronDown,
  ClipboardCheck,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Sun,
  Trophy,
} from "lucide-react";
import { forecastApi } from "@/lib/api";
import { useDashboardStore, type LabTab } from "@/stores/useDashboardStore";
import type { MetaResponse } from "@/types/forecast";

const TABS: ReadonlyArray<{
  id: LabTab;
  label: string;
  shortLabel: string;
  icon: typeof Sparkles;
}> = [
  { id: "predict", label: "Phân tích & Dự đoán", shortLabel: "Dự đoán", icon: Sparkles },
  { id: "overview", label: "Toàn cảnh mùa giải & CLB", shortLabel: "Giải đấu & CLB", icon: Trophy },
  { id: "readiness", label: "Cổng Kiểm định Dữ liệu", shortLabel: "Readiness", icon: ClipboardCheck },
  { id: "lab", label: "Độ tin cậy AI & Góc KHDL", shortLabel: "Độ tin cậy AI", icon: ShieldCheck },
];

export function AppHeader({
  meta,
  liveNotice,
  onDismissLiveNotice,
  isSyncing = false,
  lastSyncAt,
}: {
  meta?: MetaResponse;
  liveNotice?: string | null;
  onDismissLiveNotice?: () => void;
  isSyncing?: boolean;
  lastSyncAt?: string;
}) {
  const queryClient = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const [refreshFeedback, setRefreshFeedback] = useState<{
    tone: "ok" | "warn" | "err";
    text: string;
  } | null>(null);
  const tabRefs = useRef<Partial<Record<LabTab, HTMLButtonElement | null>>>({});
  const theme = useDashboardStore((s) => s.theme);
  const toggleTheme = useDashboardStore((s) => s.toggleTheme);
  const audienceMode = useDashboardStore((s) => s.audienceMode);
  const toggleAudienceMode = useDashboardStore((s) => s.toggleAudienceMode);
  const activeTab = useDashboardStore((s) => s.activeTab);
  const labSubTab = useDashboardStore((s) => s.labSubTab);
  const setActiveTab = useDashboardStore((s) => s.setActiveTab);
  const season = useDashboardStore((s) => s.season);
  const setSeason = useDashboardStore((s) => s.setSeason);
  const storyOpen = useDashboardStore((s) => s.storyOpen);
  const openStory = useDashboardStore((s) => s.openStory);
  const closeStory = useDashboardStore((s) => s.closeStory);

  const seasons = meta?.seasons ?? (season ? [season] : []);
  const showSeasonSelect = activeTab === "predict" || activeTab === "overview"
    || (activeTab === "lab" && labSubTab === "quality");

  const readinessQuery = useQuery({
    queryKey: ["readiness-summary"],
    queryFn: () => forecastApi.getReadinessSummary(),
    staleTime: 60_000,
  });

  const readinessDotClass = readinessQuery.data?.available
    ? readinessQuery.data.verdict === "PASS"
      ? "bg-positive-mark"
      : readinessQuery.data.verdict === "PASS_WITH_WARNINGS"
        ? "bg-warning-mark"
        : readinessQuery.data.verdict === "FAIL"
          ? "bg-negative-mark"
          : null
    : null;

  useEffect(() => {
    if (!refreshFeedback) return;
    const t = window.setTimeout(() => setRefreshFeedback(null), 5000);
    return () => window.clearTimeout(t);
  }, [refreshFeedback]);

  const handleRefreshData = async () => {
    if (refreshing) return;
    setRefreshing(true);
    setRefreshFeedback(null);
    try {
      const res = await forecastApi.refreshData(false, true);
      await queryClient.invalidateQueries();
      if (res.status === "sync_failed_local_reloaded") {
        setRefreshFeedback({
          tone: "warn",
          text: res.message || `Không kéo được dữ liệu trực tuyến, đã nạp bản cục bộ (${res.latest_match_date}).`,
        });
      } else {
        setRefreshFeedback({
          tone: "ok",
          text:
            res.message ||
            `Đã nạp dữ liệu tới ${res.latest_match_date} (${res.latest_season_matches} trận mùa mới nhất).`,
        });
      }
    } catch (err) {
      setRefreshFeedback({
        tone: "err",
        text: err instanceof Error ? err.message : "Làm mới dữ liệu thất bại.",
      });
    } finally {
      setRefreshing(false);
    }
  };

  const handleTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let nextIdx: number | null = null;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % TABS.length;
    else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + TABS.length) % TABS.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = TABS.length - 1;
    if (nextIdx !== null) {
      e.preventDefault();
      const target = TABS[nextIdx];
      if (target) {
        setActiveTab(target.id);
        tabRefs.current[target.id]?.focus();
      }
    }
  };

  return (
    <header className="lab-header">
      <div className="lab-header-inner">
        <button
          type="button"
          onClick={() => setActiveTab("predict")}
          className="lab-brand cursor-pointer"
        >
          <span className="lab-brand-mark">
            <Activity size={17} strokeWidth={2.4} />
          </span>
          <span>
            EPL Forecast Lab{" "}
            <span className="hidden sm:inline text-xs font-medium text-ink-muted">
              · KHDL Nhóm 5
            </span>
          </span>
        </button>

        <nav className="lab-nav" role="tablist" aria-label="Điều hướng chính">
          {TABS.map((tab, idx) => {
            const Icon = tab.icon;
            const current = activeTab === tab.id;
            const compactLabel =
              tab.id === "readiness"
                ? audienceMode === "expert"
                  ? "Readiness"
                  : "Kiểm định"
                : tab.shortLabel;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[tab.id] = el;
                }}
                id={`tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={current}
                tabIndex={current ? 0 : -1}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                onClick={() => setActiveTab(tab.id)}
                className="lab-nav-btn"
              >
                <Icon size={14} className={current ? "text-positive-ink shrink-0" : "shrink-0"} />
                <span className="hidden 2xl:inline">{tab.label}</span>
                <span className="2xl:hidden">{compactLabel}</span>
                {tab.id === "readiness" && readinessDotClass ? (
                  <span
                    aria-hidden="true"
                    className={`h-2 w-2 rounded-full shrink-0 ${readinessDotClass}`}
                  />
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="lab-header-controls ml-auto flex items-center gap-1.5 2xl:gap-2 shrink-0">
          {showSeasonSelect ? (
            <label className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-hairline bg-surface px-2 2xl:px-2.5 text-xs leading-normal">
              <span className="text-ink-muted hidden md:inline leading-normal">Mùa</span>
              <span className="relative inline-flex items-center">
                <select
                  aria-label="Chọn mùa giải"
                  value={seasons.includes(season) ? season : (seasons[0] ?? "")}
                  onChange={(e) => setSeason(e.target.value)}
                  className="appearance-none bg-transparent pr-4 py-1 font-mono font-semibold text-ink outline-none cursor-pointer leading-normal"
                >
                  {seasons.map((s) => (
                    <option key={s} value={s} className="bg-surface text-ink">
                      {s}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  size={12}
                  aria-hidden="true"
                  className="pointer-events-none absolute right-0 text-ink-muted"
                />
              </span>
            </label>
          ) : (
            <span className="hidden md:inline-flex h-8 items-center rounded-lg border border-hairline bg-subtle px-2.5 text-[11.5px] font-mono text-ink-muted leading-none">
              {meta
                ? `${meta.total_seasons} mùa · ${(meta.n_test_matches ?? 0).toLocaleString()} Test`
                : "Đang tải..."}
            </span>
          )}

          {/* Refresh Data Button */}
          <button
            type="button"
            onClick={() => void handleRefreshData()}
            disabled={refreshing || isSyncing}
            title={
              meta
                ? `Tự động đồng bộ trực tuyến & kiểm tra mỗi 30s · Trận mới nhất: ${meta.latest_match_date}${lastSyncAt ? ` · Kiểm tra lúc: ${lastSyncAt}` : meta.data_mtime ? ` · cập nhật: ${meta.data_mtime}` : ""}`
                : "Nạp lại dữ liệu mới nhất"
            }
            aria-label="Làm mới dữ liệu"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-hairline bg-surface px-2 2xl:px-2.5 text-xs font-medium leading-none text-ink-secondary hover:bg-subtle hover:text-ink disabled:opacity-60 cursor-pointer transition-colors"
          >
            <RefreshCw size={13} className={refreshing || isSyncing ? "animate-spin text-positive-ink" : ""} />
            <span className="hidden 2xl:inline">
              {refreshing || isSyncing ? "Đang nạp" : "Làm mới"}
            </span>
          </button>

          {/* Dual Audience Toggle */}
          <button
            type="button"
            onClick={toggleAudienceMode}
            title="Chuyển ngôn ngữ Phổ thông (dễ hiểu) hoặc Chuyên sâu KHDL (đầy đủ ký hiệu toán học)"
            aria-pressed={audienceMode === "expert"}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2 2xl:px-2.5 text-xs font-medium leading-none cursor-pointer transition-colors ${
              audienceMode === "expert"
                ? "border-info-border bg-info-bg text-info-ink"
                : "border-hairline bg-surface text-ink-secondary hover:bg-subtle hover:text-ink"
            }`}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-current" />
            <span>{audienceMode === "expert" ? "Chuyên sâu" : "Phổ thông"}</span>
          </button>

          {/* Storytelling Mode Button */}
          <button
            type="button"
            onClick={() => (storyOpen ? closeStory() : openStory())}
            aria-pressed={storyOpen}
            aria-label={
              storyOpen
                ? "Đóng chế độ kể chuyện dữ liệu"
                : "Mở chế độ kể chuyện dữ liệu"
            }
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2 2xl:px-2.5 text-xs font-medium leading-none cursor-pointer transition-colors ${
              storyOpen
                ? "border-positive-border bg-positive-bg text-positive-ink"
                : "border-hairline bg-surface text-ink-secondary hover:bg-subtle hover:text-ink"
            }`}
          >
            <BookOpen size={13} />
            <span className="hidden sm:inline">Kể chuyện</span>
          </button>

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "Chuyển sang giao diện Sáng" : "Chuyển sang giao diện Tối"}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-hairline bg-surface px-2 2xl:px-2.5 text-xs font-medium leading-none text-ink hover:bg-subtle cursor-pointer"
          >
            {theme === "dark" ? <Sun size={14} /> : <Moon size={14} />}
            <span className="hidden md:inline">{theme === "dark" ? "Sáng" : "Tối"}</span>
          </button>
        </div>
      </div>
      {refreshFeedback || liveNotice ? (
        <div
          role="status"
          aria-live="polite"
          className={`border-t px-4 sm:px-8 py-1.5 text-xs flex items-center justify-between gap-3 ${
            refreshFeedback?.tone === "err"
              ? "border-negative-border bg-negative-bg/80 text-negative-ink"
              : refreshFeedback?.tone === "warn"
                ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                : "border-positive-border bg-positive-bg/70 text-positive-ink"
          }`}
        >
          <span>{refreshFeedback?.text ?? liveNotice}</span>
          <button
            type="button"
            onClick={() => {
              setRefreshFeedback(null);
              onDismissLiveNotice?.();
            }}
            className="underline opacity-80 hover:opacity-100 cursor-pointer shrink-0"
          >
            Đóng
          </button>
        </div>
      ) : null}
    </header>
  );
}
