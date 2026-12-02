"use client";

import type { KeyboardEvent } from "react";
import {
  Activity,
  BookOpen,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  Trophy,
} from "lucide-react";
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
  { id: "lab", label: "Độ tin cậy AI & Góc KHDL", shortLabel: "Độ tin cậy AI", icon: ShieldCheck },
];

export function AppHeader({ meta }: { meta?: MetaResponse }) {
  const theme = useDashboardStore((s) => s.theme);
  const toggleTheme = useDashboardStore((s) => s.toggleTheme);
  const audienceMode = useDashboardStore((s) => s.audienceMode);
  const toggleAudienceMode = useDashboardStore((s) => s.toggleAudienceMode);
  const activeTab = useDashboardStore((s) => s.activeTab);
  const setActiveTab = useDashboardStore((s) => s.setActiveTab);
  const season = useDashboardStore((s) => s.season);
  const setSeason = useDashboardStore((s) => s.setSeason);
  const storyOpen = useDashboardStore((s) => s.storyOpen);
  const openStory = useDashboardStore((s) => s.openStory);
  const closeStory = useDashboardStore((s) => s.closeStory);

  const seasons = meta?.seasons ?? ["2026/27", "2025/26", "2024/25"];
  const showSeasonSelect = activeTab === "predict" || activeTab === "overview";

  const handleTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let nextIdx: number | null = null;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % TABS.length;
    else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + TABS.length) % TABS.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = TABS.length - 1;
    if (nextIdx !== null) {
      e.preventDefault();
      const target = TABS[nextIdx];
      if (target) setActiveTab(target.id);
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
            return (
              <button
                key={tab.id}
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
                <span className="hidden xl:inline">{tab.label}</span>
                <span className="xl:hidden">{tab.shortLabel}</span>
              </button>
            );
          })}
        </nav>

        <div className="lab-header-controls ml-auto flex items-center gap-2 shrink-0">
          {showSeasonSelect ? (
            <label className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-hairline bg-surface px-2.5 text-xs leading-none">
              <span className="text-ink-muted hidden md:inline leading-none">Mùa</span>
              <select
                aria-label="Chọn mùa giải"
                value={seasons.includes(season) ? season : seasons[0]}
                onChange={(e) => setSeason(e.target.value)}
                className="h-full bg-transparent font-mono font-semibold text-ink outline-none cursor-pointer leading-none"
              >
                {seasons.map((s) => (
                  <option key={s} value={s} className="bg-surface text-ink">
                    {s}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <span className="hidden md:inline-flex h-8 items-center rounded-lg border border-hairline bg-subtle px-2.5 text-[11.5px] font-mono text-ink-muted leading-none">
              27 mùa · 840 Test
            </span>
          )}

          {/* Dual Audience Toggle */}
          <button
            type="button"
            onClick={toggleAudienceMode}
            title="Chuyển ngôn ngữ Phổ thông (dễ hiểu) hoặc Chuyên sâu KHDL (đầy đủ ký hiệu toán học)"
            aria-pressed={audienceMode === "expert"}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium leading-none cursor-pointer transition-colors ${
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
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium leading-none cursor-pointer transition-colors ${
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
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-hairline bg-surface px-2.5 text-xs font-medium leading-none text-ink hover:bg-subtle cursor-pointer"
          >
            {theme === "dark" ? <Sun size={14} /> : <Moon size={14} />}
            <span className="hidden md:inline">{theme === "dark" ? "Sáng" : "Tối"}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
