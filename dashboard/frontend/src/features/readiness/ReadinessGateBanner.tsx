import { Badge, type BadgeTone } from "@/components/ui/Badge";
import type { ReadinessSummaryResponse } from "@/types/readiness";

const verdictLabels: Record<string, { label: string; tone: BadgeTone }> = {
  PASS: { label: "Đạt các kiểm tra trong báo cáo", tone: "positive" },
  PASS_WITH_WARNINGS: { label: "Dùng được, có lưu ý", tone: "warning" },
  FAIL: { label: "Chưa đạt", tone: "negative" },
};

const reportTime = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh",
  dateStyle: "short",
  timeStyle: "short",
});

export function formatReadinessTime(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : reportTime.format(date);
}

export function ReadinessVerdictBadge({ verdict }: { verdict: string }) {
  const status = verdictLabels[verdict.trim().toUpperCase()];
  return (
    <Badge tone={status?.tone ?? "neutral"} className="whitespace-normal">
      {status?.label ?? "Chưa xác định"}
    </Badge>
  );
}

export function ReadinessReportDetails({ summary }: { summary: ReadinessSummaryResponse }) {
  return (
    <div className="space-y-4">
      <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <dt className="text-xs text-ink-muted">Số trận đã kiểm tra</dt>
          <dd className="font-mono tabular-nums text-ink">
            {summary.n_matches.toLocaleString("vi-VN")}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-ink-muted">Ngày có kết quả gần nhất</dt>
          <dd className="font-mono tabular-nums text-ink">{summary.latest_played_match ?? "—"}</dd>
        </div>
        <div>
          <dt className="text-xs text-ink-muted">Phiên bản dữ liệu</dt>
          <dd className="break-all font-mono text-ink">{summary.hf_revision ?? "—"}</dd>
          {summary.data_schema_version !== null ? (
            <dd className="mt-1 text-xs text-ink-muted">Phiên bản cấu trúc {summary.data_schema_version}</dd>
          ) : null}
        </div>
        <div>
          <dt className="text-xs text-ink-muted">Cách chia mùa</dt>
          <dd className="text-ink">
            Huấn luyện {summary.splits.train ?? "—"} · Phát triển {summary.splits.dev ?? "—"} ·
            Kiểm thử từ {summary.splits.test_from ?? "—"}
          </dd>
        </div>
      </dl>
      {summary.note ? <p className="max-w-[68ch] text-xs text-ink-muted leading-relaxed">{summary.note}</p> : null}

      <section aria-labelledby="readiness-output-files" className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="readiness-output-files" className="text-sm font-semibold text-ink">Tệp đầu ra</h2>
          {summary.checked_files_count > 0 ? (
            <Badge tone={summary.hash_consistent ? "positive" : "warning"} size="sm" className="tabular-nums">
              {summary.matched_files_count}/{summary.checked_files_count} tệp khớp
            </Badge>
          ) : null}
        </div>
        {summary.features_sha256 ? (
          <p className="max-w-[68ch] text-xs text-ink-muted">
            SHA-256 tham chiếu <code className="break-all text-ink">{summary.features_sha256}</code>
          </p>
        ) : null}
        {summary.file_hashes.some((item) => item.is_history && item.latest_generated_at) ? (
          <p className="max-w-[68ch] text-xs text-ink-muted">Với các tệp lịch sử có thời điểm tạo, chỉ đối chiếu lần tạo gần nhất.</p>
        ) : null}
        {summary.file_hashes.length === 0 ? (
          <p className="max-w-[68ch] text-sm text-ink-muted">Chưa có tệp đầu ra để đối chiếu.</p>
        ) : (
          <div
            className="overflow-x-auto focus-visible:outline-2 focus-visible:outline-offset-2"
            role="region"
            aria-label="Bảng đối chiếu tệp"
            tabIndex={0}
          >
            <table className="w-full border-y border-hairline text-xs">
              <caption className="sr-only">Đối chiếu mã SHA-256 của dữ liệu dùng để tạo tệp đầu ra</caption>
              <thead className="border-b border-hairline bg-subtle/50 text-ink-muted">
                <tr>
                  <th scope="col" className="px-2 py-2 text-left font-semibold">Tên tệp</th>
                  <th scope="col" className="px-2 py-2 text-right font-semibold">Số dòng</th>
                  <th scope="col" className="px-2 py-2 text-left font-semibold">Tạo đầu ra</th>
                  <th scope="col" className="px-2 py-2 text-left font-semibold">SHA-256</th>
                  <th scope="col" className="px-2 py-2 text-right font-semibold">Đối chiếu</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {summary.file_hashes.map((item) => (
                  <tr key={item.file}>
                    <th scope="row" className="px-2 py-2 text-left font-mono font-medium text-ink">
                      {item.file}
                    </th>
                    <td className="px-2 py-2 text-right font-mono tabular-nums text-ink">
                      {item.rows.toLocaleString("vi-VN")}
                    </td>
                    <td className="whitespace-nowrap px-2 py-2 font-mono tabular-nums text-ink">
                      {formatReadinessTime(item.latest_generated_at) ?? "—"}
                    </td>
                    <td className="min-w-36 break-all px-2 py-2 font-mono text-ink">
                      {item.sha256 ?? "—"}
                    </td>
                    <td className="px-2 py-2 text-right">
                      <Badge size="sm" tone={item.matches_report ? "positive" : "warning"}>
                        {item.matches_report ? "Khớp" : item.sha256 && summary.features_sha256
                          ? "Chưa khớp"
                          : "Thiếu mã"}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
