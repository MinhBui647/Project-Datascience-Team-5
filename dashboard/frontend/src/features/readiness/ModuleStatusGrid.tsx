"use client";

import type { ReactNode } from "react";
import { ArrowRight, Check, ChevronDown, CircleHelp, TriangleAlert, X } from "lucide-react";
import { useDashboardStore } from "@/stores/useDashboardStore";
import type { ReadinessIssueItem, ReadinessModuleItem } from "@/types/readiness";

const TARGET_TAB_LABEL: Record<ReadinessModuleItem["target_tab"], string> = {
  predict: "Xem dự đoán",
  overview: "Xem tổng quan",
  lab: "Xem đánh giá dự đoán",
};

const MODULE_NAMES: Record<string, string> = {
  strength: "Sức mạnh đội bóng",
  style: "Lối chơi",
  schedule: "Độ khó lịch đấu",
  track: "Theo dõi dự đoán",
};

export function formatModuleName(module: ReadinessModuleItem): string {
  return MODULE_NAMES[module.key] ?? module.name.replace(/^\d+[a-z]?\.\s*/i, "");
}

const STATUS_GROUPS = [
  { code: "NOT_READY", label: "Chưa dùng được", icon: X, tone: "bg-negative-bg text-negative-ink" },
  { code: "READY", label: "Dùng được", icon: Check, tone: "bg-positive-bg text-positive-ink" },
  { code: "READY_WITH_CONDITIONS", label: "Có điều kiện", icon: TriangleAlert, tone: "bg-warning-bg text-warning-ink" },
  { code: "UNKNOWN", label: "Chưa xác định", icon: CircleHelp, tone: "bg-subtle text-ink-secondary" },
] as const;

function formatModuleReason(reason: string): string {
  if (reason.includes("(train_from)")) {
    return "Một số chỉ số chỉ dùng được từ mùa đầu tiên có đủ dữ liệu.";
  }
  if (reason.includes("dữ liệu bị chặn ở lớp toàn vẹn")) {
    return "Dữ liệu chưa qua kiểm tra tính toàn vẹn.";
  }
  if (reason.startsWith("không trục phong cách nào ổn định")) {
    return "Chỉ hiện từng chỉ số vì chưa có trục lối chơi nào ổn định.";
  }
  const styleAxes = /^chỉ ((?:trục \d+(?:, )?)+) ổn định giữa hai nửa dữ liệu/.exec(reason);
  if (styleAxes) {
    return `Chỉ hiện ${styleAxes[1]} và các chỉ số riêng lẻ vì các trục còn lại thiếu ổn định.`;
  }
  const trackCounts = /(\d+) dự đoán đã có kết quả \(cần (\d+)\)/.exec(reason);
  if (trackCounts) {
    return `Có ${trackCounts[1]}/${trackCounts[2]} dự đoán đã có kết quả. Chưa đủ để công bố tỉ lệ đúng.`;
  }
  const text = reason.trim();
  return text ? text.charAt(0).toLocaleUpperCase("vi-VN") + text.slice(1) : "";
}

function getRelatedIssue(
  module: ReadinessModuleItem,
  issues: ReadinessIssueItem[],
): ReadinessIssueItem | undefined {
  const explicitCodes = new Set(module.issue_codes.map((code) => code.trim().toUpperCase()));
  const related = issues.filter((issue) =>
    issue.code.trim() && (
      explicitCodes.has(issue.code.trim().toUpperCase()) || issue.modules.includes(module.key)
    ),
  );
  const explicit = related.find((issue) => explicitCodes.has(issue.code.trim().toUpperCase()));
  const status = module.status.trim().toUpperCase();
  if (status === "READY") return explicit;

  const specific = related.find((issue) => issue.modules.length === 1);
  const summaryCode = status === "NOT_READY" ? "W1" : "W2";
  const summary = related.find((issue) => issue.code.trim().toUpperCase() === summaryCode);
  return specific ?? summary ?? explicit ?? related[0];
}

const ACTION_CLASS = "inline-flex min-h-[44px] md:min-h-9 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold text-ink-secondary hover:bg-elevated hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink cursor-pointer";

export function ModuleStatusGrid({
  modules,
  selectedKey,
  onSelect,
  onNavigateTab,
  onViewIssue,
  issues = [],
  visualization,
}: {
  modules: ReadinessModuleItem[];
  selectedKey: string | null;
  onSelect: (key: string | null) => void;
  onNavigateTab: (tab: ReadinessModuleItem["target_tab"]) => void;
  onViewIssue: (code: string) => void;
  issues?: ReadinessIssueItem[];
  visualization?: ReactNode;
}) {
  const setLabSubTab = useDashboardStore((s) => s.setLabSubTab);
  const groups = STATUS_GROUPS.map((status) => ({
    ...status,
    modules: modules.filter((module) => {
      const code = module.status.trim().toUpperCase();
      return status.code === "UNKNOWN"
        ? !STATUS_GROUPS.some((group) => group.code === code && group.code !== "UNKNOWN")
        : code === status.code;
    }),
  })).filter((group) => group.modules.length > 0);
  const selected = modules.find((module) => module.key === selectedKey);
  const selectedIssue = selected && getRelatedIssue(selected, issues);
  const reasons = selected ? [...new Set(selected.reasons.map(formatModuleReason).filter(Boolean))] : [];

  if (groups.length === 0) return <p className="text-sm text-ink-muted">Chưa có trạng thái tính năng.</p>;

  return (
    <section aria-label="Trạng thái tính năng" className="dash-card">
      <div className="grid gap-3 p-3 sm:grid-cols-[repeat(auto-fit,minmax(215px,1fr))] sm:p-4">
        {groups.map(({ code, label, icon: Icon, tone, modules: features }) => (
          <section key={code} aria-label={label} className={`rounded-lg p-3 sm:p-4 ${tone}`}>
            <div className="mb-3 flex items-center gap-2">
              <Icon size={18} aria-hidden="true" />
              <h2 className="text-sm font-semibold">{label}</h2>
              <span className="ml-auto font-mono text-2xl font-semibold leading-none tabular-nums">{features.length}</span>
            </div>
            <ul className="space-y-1.5">
              {features.map((module) => {
                const isSelected = selectedKey === module.key;
                const summaryReason = module.reasons
                  .map(formatModuleReason)
                  .find(Boolean);
                return (
                  <li key={module.key}>
                    <button
                      type="button"
                      aria-label={`${formatModuleName(module)}, ${label}`}
                      aria-expanded={isSelected}
                      aria-controls={isSelected ? "readiness-feature-detail" : undefined}
                      onClick={() => onSelect(isSelected ? null : module.key)}
                      className={`flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-md border px-3 py-2 text-left text-sm font-medium text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${isSelected ? "border-current bg-elevated" : "border-hairline bg-surface hover:bg-elevated"}`}
                    >
                      <span className="min-w-0">
                        <span className="block">{formatModuleName(module)}</span>
                        {summaryReason ? (
                          <span className="mt-0.5 block text-xs font-normal leading-snug text-ink-secondary">
                            {summaryReason}
                          </span>
                        ) : null}
                      </span>
                      <ChevronDown size={15} className={isSelected ? "shrink-0 rotate-180" : "shrink-0"} aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      {selected ? (
        <section id="readiness-feature-detail" aria-labelledby="readiness-selected-feature" className="space-y-3 border-t border-hairline p-4 sm:p-5">
          <h2 id="readiness-selected-feature" className="text-base font-semibold text-ink">{formatModuleName(selected)}</h2>
          {visualization ?? (
            reasons.length > 0 ? (
              <div className="max-w-[68ch] space-y-1 text-sm text-ink-secondary leading-relaxed">
                {reasons.map((reason) => <p key={reason}>{reason}</p>)}
              </div>
            ) : null
          )}
          <div className="flex flex-wrap gap-2">
            {selectedIssue ? (
              <button type="button" className={ACTION_CLASS} onClick={() => onViewIssue(selectedIssue.code)}>Xem vấn đề</button>
            ) : null}
            <button
              type="button"
              className={ACTION_CLASS}
              onClick={() => selected.target_tab === "lab" ? setLabSubTab("performance") : onNavigateTab(selected.target_tab)}
            >
              {TARGET_TAB_LABEL[selected.target_tab]}
              <ArrowRight aria-hidden="true" size={13} />
            </button>
          </div>
        </section>
      ) : null}
    </section>
  );
}
