"use client";

import { useEffect, useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { sanitizeAudienceText } from "@/lib/formatters";
import { useDashboardStore } from "@/stores/useDashboardStore";
import type { ReadinessIssueItem, ReadinessIssuesResponse, ReadinessModuleItem } from "@/types/readiness";
import { formatModuleName } from "./ModuleStatusGrid";

const SEVERITY: Record<string, { label: string; tone: BadgeTone }> = {
  BLOCK: { label: "Chặn sử dụng", tone: "negative" },
  WARN: { label: "Cảnh báo", tone: "warning" },
  INFO: { label: "Lưu ý", tone: "info" },
};

const ISSUE_TITLES: Record<string, string> = {
  Q8: "Thay nguồn dữ liệu bàn thắng kỳ vọng",
  S1: "Một số chỉ số thay đổi giữa các giai đoạn",
  W1: "Tính năng chưa dùng được",
  W2: "Điều kiện sử dụng tính năng",
};

type IssueSelection = { code: string } | null;
type Filters = { severity: string; owner: string; module: string };

const DEFAULT_FILTERS: Filters = { severity: "", owner: "", module: "" };
const SELECT_CLASS = "min-h-[44px] md:min-h-9 rounded-lg border border-hairline-strong bg-canvas px-2.5 text-xs text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";
const ALL_MODULES = "all";

function issueId(prefix: string, code: string): string {
  return `${prefix}-${encodeURIComponent(code.trim().toUpperCase())}`;
}

function IssueDetails({ issue, isExpert }: { issue: ReadinessIssueItem; isExpert: boolean }) {
  const entries = [
    ["Chi tiết", sanitizeAudienceText(issue.detail, isExpert)],
    ["Cách xử lý", sanitizeAudienceText(issue.action, isExpert)],
    ["Phụ trách", issue.owner],
    ["Cần báo cho", issue.notify.join(", ")],
    ["Bằng chứng", sanitizeAudienceText(issue.evidence, isExpert)],
    ["Hoàn tất khi", sanitizeAudienceText(issue.done_when, isExpert)],
    ...(isExpert ? [["Mã vấn đề", issue.code]] : []),
  ].filter(([, value]) => value);

  return entries.length > 0 ? (
    <dl className="grid max-w-[68ch] gap-x-4 gap-y-1 px-4 pb-4 text-xs leading-relaxed sm:grid-cols-[7rem_minmax(0,1fr)] sm:px-5">
      {entries.map(([label, value]) => (
        <div className="contents" key={label}>
          <dt className="font-medium text-ink">{label}</dt>
          <dd className="mb-1 text-ink-secondary [overflow-wrap:anywhere] sm:mb-0">{value}</dd>
        </div>
      ))}
    </dl>
  ) : (
    <p className="max-w-[68ch] px-4 pb-4 text-xs text-ink-muted sm:px-5">Báo cáo chưa có chi tiết cho mục này.</p>
  );
}

export function IssuesBoardTable({
  issues,
  modules = [],
  issueSelection = null,
}: {
  issues: ReadinessIssuesResponse;
  modules?: ReadinessModuleItem[];
  issueSelection?: IssueSelection;
}) {
  const isExpert = useDashboardStore((s) => s.audienceMode === "expert");
  const listId = useId();
  const [filterState, setFilterState] = useState({ selection: issueSelection, values: DEFAULT_FILTERS });
  // Following a link opens the selected issue even when the previous filters excluded it.
  const filters = filterState.selection === issueSelection ? filterState.values : DEFAULT_FILTERS;

  const moduleNames = new Map(modules.map((module) => [module.key, formatModuleName(module)]));
  const moduleLabel = (key: string) =>
    key === ALL_MODULES ? "Tất cả tính năng" : moduleNames.get(key) ?? key;

  const filteredItems = issues.items.filter((item) =>
    (!filters.severity || item.severity.trim().toUpperCase() === filters.severity)
    && (!filters.owner || item.owner === filters.owner)
    && (!filters.module || item.modules.includes(filters.module)
      || (filters.module !== ALL_MODULES && item.modules.includes(ALL_MODULES))),
  );
  const hasActiveFilter = Object.values(filters).some(Boolean);

  function setFilter(key: keyof Filters, value: string) {
    setFilterState({ selection: issueSelection, values: { ...filters, [key]: value } });
  }

  function resetFilters() {
    setFilterState({ selection: issueSelection, values: DEFAULT_FILTERS });
  }

  useEffect(() => {
    if (!issueSelection) return;
    const details = document.getElementById(issueId(listId, issueSelection.code));
    if (details instanceof HTMLDetailsElement) {
      details.open = true;
      details.querySelector("summary")?.focus({ preventScroll: true });
      details.scrollIntoView({ block: "nearest" });
    }
  }, [issueSelection, listId]);

  return (
    <section aria-labelledby="readiness-issues-heading" className="space-y-3">
      <h2 id="readiness-issues-heading" className="text-base font-bold text-ink">
        Vấn đề cần xử lý
      </h2>
      {issues.items.length === 0 ? (
        <p className="text-sm text-ink-muted">Chưa ghi nhận vấn đề.</p>
      ) : (
        <div className="dash-card">
          <div className="flex flex-wrap items-end gap-x-3 gap-y-2 border-b border-hairline px-4 py-3 sm:px-5">
            <label className="grid min-w-0 gap-1 text-xs text-ink-muted">
              Mức độ
              <select value={filters.severity} onChange={(event) => setFilter("severity", event.target.value)} className={SELECT_CLASS}>
                <option value="">Tất cả</option>
                {Object.entries(SEVERITY).map(([code, { label }]) => (
                  <option key={code} value={code}>{label}</option>
                ))}
              </select>
            </label>
            {issues.owners.length > 0 ? (
              <label className="grid min-w-0 gap-1 text-xs text-ink-muted">
                Phụ trách
                <select value={filters.owner} onChange={(event) => setFilter("owner", event.target.value)} className={SELECT_CLASS}>
                  <option value="">Tất cả</option>
                  {issues.owners.map((owner) => (
                    <option key={owner} value={owner}>{owner}</option>
                  ))}
                </select>
              </label>
            ) : null}
            {issues.modules.length > 0 ? (
              <label className="grid min-w-0 max-w-full gap-1 text-xs text-ink-muted">
                Tính năng
                <select value={filters.module} onChange={(event) => setFilter("module", event.target.value)} className={SELECT_CLASS}>
                  <option value="">Tất cả</option>
                  {issues.modules.map((module) => (
                    <option key={module} value={module}>{moduleLabel(module)}</option>
                  ))}
                </select>
              </label>
            ) : null}
            {hasActiveFilter ? (
              <button
                type="button"
                onClick={resetFilters}
                className="min-h-[44px] md:min-h-9 cursor-pointer rounded-md px-2.5 text-xs font-semibold text-ink-secondary hover:bg-elevated focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
              >
                Đặt lại bộ lọc
              </button>
            ) : null}
          </div>
          {filteredItems.length === 0 ? (
            <EmptyState
              title="Không có mục khớp bộ lọc"
              description="Thay đổi hoặc đặt lại bộ lọc để xem các vấn đề khác."
              onReset={resetFilters}
            />
          ) : (
            <ul className="divide-y divide-hairline">
              {filteredItems.map((item) => {
                const code = item.code.trim().toUpperCase();
                const severity = SEVERITY[item.severity.trim().toUpperCase()];
                const title = ISSUE_TITLES[code] ?? item.title;
                const impactedModules = item.modules.includes(ALL_MODULES)
                  ? moduleLabel(ALL_MODULES)
                  : item.modules.map(moduleLabel).join(", ");
                return (
                  <li key={code}>
                    <details id={issueId(listId, code)} className="group scroll-mt-32">
                      <summary className="flex min-h-[44px] cursor-pointer list-none items-start gap-2.5 px-4 py-3 hover:bg-subtle focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink sm:px-5 [&::-webkit-details-marker]:hidden">
                        <span className="block min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="min-w-0 text-sm font-semibold text-ink [overflow-wrap:anywhere]">
                              {title || item.code || "Vấn đề chưa có tiêu đề"}
                            </span>
                            <Badge size="sm" tone={severity?.tone ?? "neutral"}>
                              {severity?.label ?? "Chưa rõ mức độ"}
                            </Badge>
                          </span>
                          {impactedModules ? (
                            <span className="mt-1 block text-xs text-ink-muted [overflow-wrap:anywhere]">
                              Ảnh hưởng đến {impactedModules}
                            </span>
                          ) : null}
                        </span>
                        <ChevronDown aria-hidden="true" size={16} className="mt-0.5 shrink-0 text-ink-muted group-open:rotate-180" />
                      </summary>
                      <IssueDetails issue={item} isExpert={isExpert} />
                    </details>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
