"use client";

import { useMemo, useState } from "react";
import { Activity, AlertCircle, Filter, RefreshCw, RotateCcw } from "lucide-react";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { cn } from "@/lib/cn";
import type { ReadinessIssueItem, ReadinessIssuesResponse } from "@/types/readiness";

type SeverityFilter = "ALL" | "BLOCK" | "WARN" | "INFO";

const DEFAULT_OWNERS = ["TV1", "TV2", "TV3", "TV4", "TV5", "TV6", "TV7"] as const;

const SEVERITY_OPTIONS: ReadonlyArray<{ value: SeverityFilter; label: string }> = [
  { value: "ALL", label: "Tất cả" },
  { value: "BLOCK", label: "BLOCK" },
  { value: "WARN", label: "WARN" },
  { value: "INFO", label: "INFO" },
];

function getSeverityTone(severity: string): BadgeTone {
  const s = severity.trim().toUpperCase();
  if (s === "BLOCK") return "negative";
  if (s === "WARN") return "warning";
  if (s === "INFO") return "info";
  return "neutral";
}

function getKeyIssueMeta(code: string): {
  tag: string;
  tone: BadgeTone;
  rowCls: string;
} | null {
  const c = code.trim().toUpperCase();
  if (c === "Q8") {
    return {
      tag: "Understat ngừng → FotMob xG",
      tone: "info",
      rowCls: "bg-info-bg/20",
    };
  }
  if (c === "K1") {
    return {
      tag: "Cổng Live 15/30 trận",
      tone: "warning",
      rowCls: "bg-warning-bg/20",
    };
  }
  return null;
}

export function IssuesBoardTable({
  issues,
}: {
  issues: ReadinessIssuesResponse;
}) {
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>("ALL");
  const [ownerFilter, setOwnerFilter] = useState<string>("ALL");
  const [moduleFilter, setModuleFilter] = useState<string>("ALL");

  const ownerOptions = useMemo(() => {
    const merged = new Set<string>(DEFAULT_OWNERS);
    for (const o of issues.owners) {
      if (o.trim()) merged.add(o.trim());
    }
    return Array.from(merged);
  }, [issues.owners]);

  const moduleOptions = useMemo(
    () => issues.modules.filter((m) => m.trim().length > 0),
    [issues.modules],
  );

  const filteredItems = useMemo<ReadinessIssueItem[]>(() => {
    return issues.items.filter((item) => {
      if (
        severityFilter !== "ALL" &&
        item.severity.trim().toUpperCase() !== severityFilter
      ) {
        return false;
      }
      if (
        ownerFilter !== "ALL" &&
        item.owner.trim().toUpperCase() !== ownerFilter.toUpperCase()
      ) {
        return false;
      }
      if (
        moduleFilter !== "ALL" &&
        !item.modules.some(
          (m) => m.trim().toLowerCase() === moduleFilter.toLowerCase(),
        )
      ) {
        return false;
      }
      return true;
    });
  }, [issues.items, severityFilter, ownerFilter, moduleFilter]);

  const q8Item = useMemo(
    () => issues.items.find((it) => it.code.trim().toUpperCase() === "Q8"),
    [issues.items],
  );
  const k1Item = useMemo(
    () => issues.items.find((it) => it.code.trim().toUpperCase() === "K1"),
    [issues.items],
  );

  const hasActiveFilter =
    severityFilter !== "ALL" || ownerFilter !== "ALL" || moduleFilter !== "ALL";

  const resetFilters = () => {
    setSeverityFilter("ALL");
    setOwnerFilter("ALL");
    setModuleFilter("ALL");
  };

  return (
    <section aria-label="Bảng theo dõi vấn đề và điều kiện" className="space-y-4">
      {(q8Item || k1Item) ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {q8Item ? (
            <div className="rounded-xl border border-info-border bg-info-bg/30 px-4 py-3.5 flex items-start gap-3 min-w-0">
              <div className="mt-0.5 shrink-0 rounded-lg border border-info-border bg-surface p-1.5 text-info-ink">
                <RefreshCw size={16} />
              </div>
              <div className="space-y-1 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold text-ink">
                    Q8
                  </span>
                  <Badge size="sm" tone="info">
                    Chuyển nguồn xG có chủ đích
                  </Badge>
                  <span className="text-xs font-semibold text-ink">
                    Understat ngừng từ 11/2026 → dùng FotMob xG
                  </span>
                </div>
                <p className="text-xs text-ink-secondary leading-relaxed break-words [overflow-wrap:anywhere]">
                  {q8Item.detail}
                </p>
              </div>
            </div>
          ) : null}

          {k1Item ? (
            <div className="rounded-xl border border-warning-border bg-warning-bg/30 px-4 py-3.5 flex items-start gap-3 min-w-0">
              <div className="mt-0.5 shrink-0 rounded-lg border border-warning-border bg-surface p-1.5 text-warning-ink">
                <Activity size={16} />
              </div>
              <div className="space-y-1 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold text-ink">
                    K1
                  </span>
                  <Badge size="sm" tone="warning">
                    Cổng kiểm chứng Live
                  </Badge>
                  <span className="text-xs font-semibold text-ink">
                    {k1Item.title}
                  </span>
                </div>
                <p className="text-xs text-ink-secondary leading-relaxed break-words [overflow-wrap:anywhere]">
                  {k1Item.detail} — {k1Item.action}
                </p>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="dash-card overflow-hidden">
        <div className="dash-card-header">
          <div className="min-w-0">
            <h2 className="dash-card-title flex flex-wrap items-center gap-2">
              <AlertCircle size={16} className="text-ink-muted shrink-0" />
              <span>Bảng điều phối vấn đề kiểm định (Issues Board)</span>
              <Badge size="sm" tone="neutral">
                {filteredItems.length} / {issues.items.length} mục
              </Badge>
            </h2>
            <p className="dash-card-subtitle">
              Theo dõi phân công xử lý (TV1–TV7), phạm vi mô-đun ảnh hưởng và
              điều kiện đóng từng cảnh báo.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 max-w-full">
            <SegmentedControl
              ariaLabel="Lọc theo mức độ vấn đề"
              value={severityFilter}
              onChange={setSeverityFilter}
              options={SEVERITY_OPTIONS}
            />

            <label className="inline-flex items-center gap-1.5 text-xs text-ink-muted max-w-full">
              <Filter size={13} className="shrink-0" />
              <span className="sr-only">Lọc theo người phụ trách</span>
              <select
                aria-label="Lọc theo người phụ trách"
                value={ownerFilter}
                onChange={(e) => setOwnerFilter(e.target.value)}
                className="h-8 max-w-full rounded-lg border border-hairline-strong bg-canvas px-2.5 text-xs text-ink focus:outline-none focus:border-positive-border cursor-pointer"
              >
                <option value="ALL">Phụ trách: Tất cả</option>
                {ownerOptions.map((owner) => (
                  <option key={owner} value={owner}>
                    {owner}
                  </option>
                ))}
              </select>
            </label>

            <label className="inline-flex items-center gap-1.5 text-xs text-ink-muted max-w-full">
              <span className="sr-only">Lọc theo mô-đun</span>
              <select
                aria-label="Lọc theo mô-đun"
                value={moduleFilter}
                onChange={(e) => setModuleFilter(e.target.value)}
                className="h-8 max-w-full rounded-lg border border-hairline-strong bg-canvas px-2.5 text-xs text-ink focus:outline-none focus:border-positive-border cursor-pointer"
              >
                <option value="ALL">Mô-đun: Tất cả</option>
                {moduleOptions.map((mod) => (
                  <option key={mod} value={mod}>
                    {mod}
                  </option>
                ))}
              </select>
            </label>

            {hasActiveFilter ? (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 h-8 rounded-lg border border-hairline-strong bg-subtle px-2.5 text-xs font-medium text-ink hover:bg-elevated cursor-pointer"
              >
                <RotateCcw size={12} />
                <span>Đặt lại</span>
              </button>
            ) : null}
          </div>
        </div>

        {filteredItems.length === 0 ? (
          <EmptyState
            title="Không có mục nào khớp bộ lọc"
            description="Thử chọn lại mức độ (BLOCK / WARN / INFO), người phụ trách (TV1–TV7) hoặc mô-đun."
            onReset={resetFilters}
          />
        ) : (
          <>
            {/* Mobile Stacked Card List (< 768px, zero horizontal scroll at 390px) */}
            <div className="md:hidden divide-y divide-hairline">
              {filteredItems.map((item) => {
                const keyMeta = getKeyIssueMeta(item.code);
                return (
                  <article
                    key={`mobile-${item.code}-${item.owner}`}
                    className={cn("p-4 space-y-2.5 min-w-0", keyMeta?.rowCls)}
                  >
                    {/* Dòng 1: Mã + Mức độ + Phụ trách */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-xs font-bold text-ink">
                        {item.code}
                      </span>
                      <Badge size="sm" tone={getSeverityTone(item.severity)}>
                        {item.severity}
                      </Badge>
                      <Badge size="sm" tone="neutral">
                        {item.owner || "—"}
                      </Badge>
                      {item.notify.length > 0 ? (
                        <span className="text-[11px] text-ink-muted">
                          Báo: {item.notify.join(", ")}
                        </span>
                      ) : null}
                    </div>

                    {/* Dòng 2: Tiêu đề + Chi tiết */}
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-semibold text-ink">
                          {item.title}
                        </span>
                        {keyMeta ? (
                          <Badge
                            size="sm"
                            tone={keyMeta.tone}
                            className="whitespace-normal"
                          >
                            {keyMeta.tag}
                          </Badge>
                        ) : null}
                      </div>
                      {item.modules.length > 0 ? (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {item.modules.map((mod) => (
                            <Badge
                              key={`mobile-${item.code}-${mod}`}
                              size="sm"
                              tone="neutral"
                            >
                              {mod}
                            </Badge>
                          ))}
                        </div>
                      ) : null}
                      <p className="text-xs text-ink-secondary leading-relaxed break-words [overflow-wrap:anywhere]">
                        {item.detail}
                      </p>
                    </div>

                    {/* Dòng 3: Hành động & Điều kiện đóng */}
                    <div className="pt-2 border-t border-hairline/60 space-y-1 text-xs min-w-0">
                      <div className="text-ink-secondary leading-relaxed break-words [overflow-wrap:anywhere]">
                        <span className="font-semibold text-ink">
                          Hành động:{" "}
                        </span>
                        {item.action || "—"}
                      </div>
                      <div className="text-[11.5px] text-ink-muted leading-relaxed break-words [overflow-wrap:anywhere]">
                        <span className="font-semibold text-ink-secondary">
                          Đạt khi:{" "}
                        </span>
                        {item.done_when || "—"}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Desktop Fixed-Layout Table (fits 100% inside 1440px without right-edge overflow) */}
            <div className="hidden md:block">
              <table className="w-full table-fixed text-xs">
                <thead>
                  <tr className="border-b border-hairline bg-subtle/50 text-[11px] text-ink-muted">
                    <th className="w-[58px] py-2.5 px-3 text-left font-semibold">
                      Mã
                    </th>
                    <th className="w-[82px] py-2.5 px-2.5 text-left font-semibold">
                      Mức độ
                    </th>
                    <th className="w-[110px] py-2.5 px-2.5 text-left font-semibold">
                      Phụ trách / Báo
                    </th>
                    <th className="w-[115px] py-2.5 px-2.5 text-left font-semibold">
                      Mô-đun
                    </th>
                    <th className="py-2.5 px-3.5 text-left font-semibold">
                      Tiêu đề &amp; Chi tiết
                    </th>
                    <th className="py-2.5 px-3.5 text-left font-semibold">
                      Hành động &amp; Điều kiện đóng
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline/70">
                  {filteredItems.map((item) => {
                    const keyMeta = getKeyIssueMeta(item.code);
                    return (
                      <tr
                        key={`${item.code}-${item.owner}`}
                        className={cn(
                          "align-top transition-colors hover:bg-subtle/40",
                          keyMeta?.rowCls,
                        )}
                      >
                        <td className="py-3 px-3">
                          <span className="font-mono text-xs font-bold text-ink">
                            {item.code}
                          </span>
                        </td>

                        <td className="py-3 px-2.5">
                          <Badge size="sm" tone={getSeverityTone(item.severity)}>
                            {item.severity}
                          </Badge>
                        </td>

                        <td className="py-3 px-2.5 space-y-1">
                          <div>
                            <Badge size="sm" tone="neutral">
                              {item.owner || "—"}
                            </Badge>
                          </div>
                          {item.notify.length > 0 ? (
                            <div className="text-[11px] text-ink-muted break-words">
                              Báo: {item.notify.join(", ")}
                            </div>
                          ) : null}
                        </td>

                        <td className="py-3 px-2.5">
                          <div className="flex flex-wrap gap-1">
                            {item.modules.length > 0 ? (
                              item.modules.map((mod) => (
                                <Badge
                                  key={`${item.code}-${mod}`}
                                  size="sm"
                                  tone="neutral"
                                  className="max-w-full whitespace-normal break-all"
                                >
                                  {mod}
                                </Badge>
                              ))
                            ) : (
                              <span className="text-ink-muted">—</span>
                            )}
                          </div>
                        </td>

                        <td className="py-3 px-3.5 space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-ink">
                              {item.title}
                            </span>
                            {keyMeta ? (
                              <Badge
                                size="sm"
                                tone={keyMeta.tone}
                                className="whitespace-normal"
                              >
                                {keyMeta.tag}
                              </Badge>
                            ) : null}
                          </div>
                          <p className="text-ink-secondary leading-relaxed break-words [overflow-wrap:anywhere]">
                            {item.detail}
                          </p>
                        </td>

                        <td className="py-3 px-3.5 space-y-1.5 min-w-0">
                          <div className="text-ink-secondary leading-relaxed break-words [overflow-wrap:anywhere]">
                            <span className="font-semibold text-ink">
                              Hành động:{" "}
                            </span>
                            {item.action || "—"}
                          </div>
                          <div className="text-[11.5px] text-ink-muted leading-relaxed break-words [overflow-wrap:anywhere]">
                            <span className="font-semibold text-ink-secondary">
                              Đạt khi:{" "}
                            </span>
                            {item.done_when || "—"}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
