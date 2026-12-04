"use client";

import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Database,
  FileCheck2,
  GitCommit,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { RuledKpiStrip, type RuledKpiItem } from "@/components/ui/RuledKpiStrip";
import { cn } from "@/lib/cn";
import type { ReadinessSummaryResponse } from "@/types/readiness";

function getVerdictMeta(verdict: string): {
  tone: BadgeTone;
  label: string;
  headline: string;
  summary: string;
  containerCls: string;
  Icon: typeof CheckCircle2;
} {
  const normalized = verdict.trim().toUpperCase();
  if (normalized === "PASS") {
    return {
      tone: "positive",
      label: "PASS",
      headline: "Đạt chuẩn kiểm định dữ liệu",
      summary:
        "Toàn bộ kiểm tra tính toàn vẹn, phân tách dữ liệu và độ sẵn sàng mô-đun đều đạt ngưỡng phát hành.",
      containerCls: "border-positive-border bg-positive-bg/35",
      Icon: CheckCircle2,
    };
  }
  if (normalized === "PASS_WITH_WARNINGS") {
    return {
      tone: "warning",
      label: "PASS_WITH_WARNINGS",
      headline: "Đạt kiểm định kèm điều kiện hiển thị",
      summary:
        "Không có lỗi chặn luồng, nhưng một số mô-đun và đặc trưng cần gắn điều kiện phạm vi khi hiển thị cho người dùng.",
      containerCls: "border-warning-border bg-warning-bg/30",
      Icon: AlertTriangle,
    };
  }
  return {
    tone: "negative",
    label: normalized || "UNAVAILABLE",
    headline: "Chưa đạt cổng kiểm định",
    summary:
      "Tồn tại vấn đề chặn luồng hoặc dữ liệu chưa đồng bộ. Cần xử lý các mục BLOCK trước khi phát hành.",
    containerCls: "border-negative-border bg-negative-bg/35",
    Icon: XCircle,
  };
}

function formatCreatedAt(value: string | null): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString("vi-VN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function shortenHash(sha: string | null, len = 12): string {
  if (!sha) return "—";
  return sha.length > len ? `${sha.slice(0, len)}…` : sha;
}

export function ReadinessGateBanner({
  summary,
}: {
  summary: ReadinessSummaryResponse;
}) {
  const verdictMeta = getVerdictMeta(summary.verdict);
  const VerdictIcon = verdictMeta.Icon;

  const totalModules = summary.modules.length;
  const readyCount = summary.modules.filter((m) => m.status === "READY").length;
  const conditionalCount = summary.modules.filter(
    (m) => m.status === "READY_WITH_CONDITIONS",
  ).length;

  const kpiItems: RuledKpiItem[] = [
    {
      label: "Số trận kiểm định",
      value: summary.n_matches.toLocaleString("vi-VN"),
      sublabel:
        summary.data_schema_version !== null
          ? `Schema dữ liệu v${summary.data_schema_version}`
          : "Tổng số trận lịch sử EPL",
      tone: "default",
    },
    {
      label: "Trận mới nhất",
      value: summary.latest_played_match ?? "—",
      sublabel: summary.splits.test_from
        ? `Tập kiểm thử từ mùa ${summary.splits.test_from}`
        : "Mốc trận đã đấu gần nhất",
      tone: "violet",
    },
    {
      label: "Mô-đun sẵn sàng",
      value: `${readyCount} / ${totalModules}`,
      sublabel:
        conditionalCount > 0
          ? `${conditionalCount} mô-đun mở kèm điều kiện`
          : "Tất cả mô-đun đều READY",
      tone: readyCount === totalModules && totalModules > 0 ? "emerald" : "amber",
    },
    {
      label: "Hash Integrity",
      value: `${summary.matched_files_count} / ${summary.checked_files_count}`,
      sublabel: summary.features_sha256
        ? `features_sha256: ${shortenHash(summary.features_sha256, 12)}`
        : "Chưa có mã SHA-256 tham chiếu",
      tone: summary.hash_consistent ? "emerald" : "rose",
      extra: (
        <Badge size="sm" tone={summary.hash_consistent ? "positive" : "negative"}>
          {summary.hash_consistent ? "Khớp 100%" : "Có lệch"}
        </Badge>
      ),
    },
  ];

  return (
    <section aria-label="Tổng quan cổng kiểm định" className="space-y-4">
      <div
        className={cn(
          "rounded-xl border px-5 py-4 sm:px-6 sm:py-5 space-y-3",
          verdictMeta.containerCls,
        )}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="mt-0.5 shrink-0 rounded-lg border border-hairline-strong bg-surface/90 p-2 text-ink">
              <VerdictIcon size={20} />
            </div>
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold tracking-tight text-ink">
                  {verdictMeta.headline}
                </h2>
                <Badge tone={verdictMeta.tone}>{verdictMeta.label}</Badge>
                <Badge
                  tone={summary.hash_consistent ? "positive" : "negative"}
                  size="sm"
                >
                  <ShieldCheck size={11} />
                  {summary.hash_consistent
                    ? "Toàn vẹn SHA-256"
                    : "Chưa đồng nhất SHA-256"}
                </Badge>
              </div>
              <p className="text-xs sm:text-sm text-ink-secondary leading-relaxed">
                {verdictMeta.summary}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-1 border-t border-hairline text-xs text-ink-muted">
          <span className="inline-flex items-center gap-1.5">
            <Database size={13} />
            <span>Tạo báo cáo:</span>
            <strong className="font-mono text-ink-secondary">
              {formatCreatedAt(summary.created_at)}
            </strong>
          </span>

          <span
            className="inline-flex items-center gap-1.5"
            title={summary.hf_revision ?? undefined}
          >
            <GitCommit size={13} />
            <span>HF Revision:</span>
            <strong className="font-mono text-ink-secondary">
              {shortenHash(summary.hf_revision, 10)}
            </strong>
          </span>

          <span className="inline-flex flex-wrap items-center gap-1.5">
            <span>Phân tách mùa:</span>
            <span className="font-mono text-ink-secondary">
              Train {summary.splits.train ?? "—"} · Dev{" "}
              {summary.splits.dev ?? "—"} · Test từ{" "}
              {summary.splits.test_from ?? "—"}
            </span>
          </span>
        </div>

        {summary.note ? (
          <p className="text-[11.5px] text-ink-muted leading-relaxed">
            Ghi chú phân tách: {summary.note}
          </p>
        ) : null}
      </div>

      <RuledKpiStrip items={kpiItems} />

      <details className="dash-card group">
        <summary className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 cursor-pointer select-none list-none hover:bg-subtle/60 transition-colors">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileCheck2 size={16} className="text-ink-muted shrink-0" />
            <span className="text-xs sm:text-sm font-semibold text-ink">
              Đối chiếu nhanh tính toàn vẹn {summary.file_hashes.length} tệp CSV
              đầu ra (features_sha256)
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Badge
              size="sm"
              tone={summary.hash_consistent ? "positive" : "warning"}
            >
              {summary.matched_files_count}/{summary.checked_files_count} tệp
              khớp báo cáo
            </Badge>
            <ChevronDown
              size={15}
              className="text-ink-muted transition-transform duration-150 group-open:rotate-180"
            />
          </div>
        </summary>

        <div className="border-t border-hairline overflow-x-auto">
          {summary.file_hashes.length === 0 ? (
            <div className="px-5 py-4 text-xs text-ink-muted">
              Chưa tìm thấy tệp CSV nào trong thư mục đầu ra để đối chiếu mã
              băm.
            </div>
          ) : (
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-hairline bg-subtle/50 text-[11px] text-ink-muted">
                  <th className="py-2.5 px-4 text-left font-semibold">
                    Tên tệp CSV
                  </th>
                  <th className="py-2.5 px-4 text-right font-semibold">
                    Số dòng
                  </th>
                  <th className="py-2.5 px-4 text-left font-semibold">
                    Cập nhật gần nhất
                  </th>
                  <th className="py-2.5 px-4 text-left font-semibold">
                    SHA-256 rút gọn
                  </th>
                  <th className="py-2.5 px-4 text-right font-semibold">
                    Đối chiếu
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline/60">
                {summary.file_hashes.map((item) => (
                  <tr
                    key={item.file}
                    className="hover:bg-subtle/40 transition-colors"
                  >
                    <td className="py-2 px-4 font-mono text-ink font-medium whitespace-nowrap">
                      <span className="inline-flex items-center gap-2">
                        <span>{item.file}</span>
                        {item.is_history ? (
                          <Badge size="sm" tone="info">
                            history
                          </Badge>
                        ) : null}
                      </span>
                    </td>
                    <td className="py-2 px-4 text-right font-mono tabular-nums text-ink-secondary">
                      {item.rows.toLocaleString("vi-VN")}
                    </td>
                    <td className="py-2 px-4 font-mono text-ink-muted whitespace-nowrap">
                      {formatCreatedAt(item.latest_generated_at)}
                    </td>
                    <td
                      className="py-2 px-4 font-mono text-ink-secondary whitespace-nowrap"
                      title={item.sha256 ?? undefined}
                    >
                      {shortenHash(item.sha256, 14)}
                    </td>
                    <td className="py-2 px-4 text-right whitespace-nowrap">
                      <Badge
                        size="sm"
                        tone={item.matches_report ? "positive" : "negative"}
                      >
                        {item.matches_report ? "Khớp" : "Lệch"}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </details>
    </section>
  );
}
