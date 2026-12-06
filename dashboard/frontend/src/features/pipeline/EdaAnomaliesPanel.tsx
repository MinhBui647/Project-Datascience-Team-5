"use client";

import { AlertTriangle, CheckCircle2, ChevronDown, Info, MinusCircle } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import type { EdaAnomaly, EdaDiagnosticsResponse } from "@/types/eda";

const number = (value: number) => value.toLocaleString("vi-VN");
const LABELS: Record<string, string> = {
  possession_source: "Hai số đọc kiểm soát bóng đã có ghi chú đối chiếu",
  possession_range: "Tỷ lệ kiểm soát bóng có hợp lý không?",
  shots: "Sút trúng đích có vượt tổng số cú sút không?",
  shot_components: "Cú sút trong và ngoài vòng cấm có vượt tổng không?",
  zero_shot_components: "Số 0 ở thống kê cú sút có đáng ngờ không?",
  negative: "Có chỉ số nào bị ghi thành số âm không?",
  duplicate: "Có dòng dữ liệu nào bị trùng mã trận không?",
  attendance: "Bao nhiêu trận dùng số khán giả được điền bổ sung?",
};
const RULES: Record<string, string> = {
  possession_source: "Xem lại hai trường hợp mùa 2013/14 và 2015/16 đã được đối chiếu trong báo cáo.",
  possession_range: "Mỗi đội trong khoảng 10–100%; tổng hai đội được lệch tối đa 1 điểm phần trăm so với 100%.",
  shots: "Số cú sút trúng đích không được lớn hơn tổng số cú sút của cùng đội.",
  shot_components: "Tìm trường hợp số cú sút trong + ngoài vòng cấm lớn hơn tổng số cú sút.",
  zero_shot_components: "Tìm trường hợp cả hai thành phần bằng 0, trong khi tổng số cú sút vẫn lớn hơn 0.",
  negative: "Kiểm tra bàn thắng, tổng số cú sút và xG của hai đội có giá trị nhỏ hơn 0.",
  duplicate: "Mỗi mã trận chỉ nên xuất hiện một lần; đếm mọi dòng thuộc mã bị trùng.",
  attendance: "Nhận diện các giá trị có cờ đánh dấu đã được điền bổ sung trong quá trình xử lý.",
};
const dateLabel = (value: string) => value.replace(/^(\d{4})-(\d{2})-(\d{2}).*$/, "$3/$2/$1");

function CheckRow({ row, total, expert }: { row: EdaAnomaly; total: number; expert: boolean }) {
  const checked = row.n_checked ?? 0;
  const warning = row.count > 0 && row.severity === "warning";
  const information = row.count > 0 && !warning;
  const Icon = warning ? AlertTriangle : information ? Info : checked ? CheckCircle2 : MinusCircle;
  const unit = row.key === "duplicate" ? "dòng" : "trận";
  const tone = warning ? "warning" : information ? "info" : checked ? "positive" : "neutral";
  return <details className="group/check border-b border-hairline last:border-b-0">
    <summary className="grid min-h-[44px] cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-2 px-4 py-4 focus-visible:outline-2 focus-visible:outline-offset-[-2px] sm:px-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(8rem,0.45fr)_minmax(0,1fr)_auto] [&::-webkit-details-marker]:hidden">
      <div className="flex min-w-0 items-start gap-2.5">
        <Icon size={16} className={`mt-0.5 shrink-0 ${warning ? "text-warning-ink" : information ? "text-info-ink" : checked ? "text-positive-ink" : "text-ink-muted"}`} aria-hidden="true" />
        <div><h4 className="text-sm font-medium leading-snug text-ink">{LABELS[row.key] ?? row.label}</h4><p className="mt-1.5 max-w-[68ch] text-xs leading-relaxed text-ink-muted">{RULES[row.key] ?? row.rule ?? row.description}</p></div>
      </div>
      <div className="col-start-1 pl-[26px] lg:col-start-auto lg:pl-0">
        <Badge tone={tone}>{row.count ? `${number(row.count)} ${unit} ${warning ? "cần đối chiếu" : "có lưu ý"}` : checked ? "Không phát hiện" : "Chưa áp dụng"}</Badge>
        <p className="mt-1.5 text-xs text-ink-muted">{number(checked)} / {number(total)} {unit} có thể kiểm tra</p>
      </div>
      <p className="col-start-1 max-w-[68ch] pl-[26px] text-xs leading-relaxed text-ink-secondary lg:col-start-auto lg:pl-0">{row.count ? row.handling : checked ? row.impact : row.key === "possession_source" ? "Không có trận thuộc hai ghi chú lịch sử trong phạm vi đang chọn." : "Thiếu chỉ số cần thiết để áp dụng quy tắc; chưa thể đưa ra kết luận."}</p>
      <ChevronDown size={16} className="col-start-2 row-start-1 mt-0.5 shrink-0 text-ink-muted transition-transform group-open/check:rotate-180 motion-reduce:transition-none lg:col-start-auto lg:row-start-auto" aria-hidden="true" />
    </summary>
    <div className="space-y-4 border-t border-hairline bg-subtle/40 px-4 py-4 sm:px-5 sm:pl-[51px]">
      {row.rule ? <p className="max-w-[68ch] text-xs leading-relaxed text-ink-secondary"><strong className="text-ink">Điều kiện tính: </strong>{row.rule}</p> : null}
      <div className="grid gap-4 text-xs leading-relaxed sm:grid-cols-2">
        <div><p className="max-w-[68ch] font-semibold text-ink">Vì sao cần kiểm tra?</p><p className="mt-1 max-w-[68ch] text-ink-secondary">{row.impact || row.description}</p></div>
        <div><p className="max-w-[68ch] font-semibold text-ink">Dashboard đang xử lý thế nào?</p><p className="mt-1 max-w-[68ch] text-ink-secondary">{row.handling || "Các dòng được giữ nguyên; mục này không tự động sửa dữ liệu."}</p></div>
      </div>
      {row.samples.length ? <div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs"><h5 className="font-semibold text-ink">Số liệu cụ thể cần xem lại</h5><span className="font-mono tabular-nums text-ink-muted">Hiển thị {row.samples.length} / {number(row.count)} {unit}</span></div>
        <ol className="divide-y divide-hairline">
          {row.samples.map((sample, index) => <li key={`${sample.match_id}-${index}`} className="py-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1"><p className="max-w-[68ch] text-xs font-medium text-ink">{sample.home_team} — {sample.away_team}</p><time dateTime={sample.date} className="font-mono text-xs tabular-nums text-ink-muted">{dateLabel(sample.date)}</time></div>
            {sample.evidence?.length ? <ul className="mt-2 max-w-[68ch] space-y-1 text-xs leading-relaxed text-ink-secondary">{sample.evidence.map((evidence, evidenceIndex) => <li key={`${evidenceIndex}-${evidence}`} className="border-l-2 border-warning-border pl-2.5">{evidence}</li>)}</ul> : <p className="mt-2 max-w-[68ch] text-xs text-ink-muted">API chưa cung cấp số liệu đối chiếu cho dòng này.</p>}
            {expert ? <p className="mt-1.5 max-w-[68ch] break-all font-mono text-xs text-ink-muted">{sample.match_id}</p> : null}
          </li>)}
        </ol>
        {row.samples.length < row.count ? <p className="mt-2 max-w-[68ch] text-xs text-ink-muted">Đây là các ví dụ đầu tiên theo ngày trận đấu, chưa phải danh sách đầy đủ.</p> : null}
      </div> : <p className="max-w-[68ch] text-xs leading-relaxed text-ink-muted">{checked ? `Không có dòng nào khớp điều kiện trên trong ${number(checked)} ${unit} có thể kiểm tra.` : "Không có dữ liệu phù hợp để chạy kiểm tra này trong phạm vi đang chọn."}</p>}
    </div>
  </details>;
}

export function EdaAnomaliesPanel({ data, isExpert, embedded = false }: { data: EdaDiagnosticsResponse; isExpert: boolean; embedded?: boolean }) {
  const checks = data.anomalies.filter((row) => row.key !== "goal_burst");
  const warnings = checks.filter((row) => row.count > 0 && row.severity === "warning");
  const applicable = checks.filter((row) => (row.n_checked ?? 0) > 0);
  const notApplicable = checks.length - applicable.length;
  const findings = checks.filter((row) => row.count > 0);
  const sorted = [...checks].sort((a, b) => Number(b.count > 0) - Number(a.count > 0) || Number(b.severity === "warning") - Number(a.severity === "warning") || Number((b.n_checked ?? 0) > 0) - Number((a.n_checked ?? 0) > 0));
  return <section className={embedded ? "overflow-hidden" : "dash-card overflow-hidden"} aria-label="Kiểm tra tính nhất quán của số liệu">
    <div className="dash-card-header flex-wrap gap-3">
      <div><h3 className="dash-card-title">Kiểm tra tính nhất quán của số liệu</h3><p className="dash-card-subtitle">Mỗi dòng cho biết điều kiện kiểm tra, số dữ liệu kiểm tra được và cách dashboard xử lý kết quả.</p></div>
      <Badge tone="neutral">{data.season === "all" ? "Toàn bộ lịch sử" : `Mùa ${data.season}`} · {number(data.n_matches)} trận</Badge>
    </div>
    <div className="border-b border-hairline px-4 py-3 text-xs leading-relaxed text-ink-secondary sm:px-5">
      <p className="max-w-[68ch]">{warnings.length ? <><strong className="text-warning-ink">{warnings.length} quy tắc phát hiện số liệu cần đối chiếu.</strong> Mở dòng tương ứng để xem giá trị cụ thể và trận liên quan.</> : applicable.length ? <><strong className="text-ink">Chưa phát hiện mâu thuẫn theo các quy tắc đang áp dụng.</strong> Kết quả này chưa xác nhận toàn bộ dữ liệu là chính xác.</> : "Chưa có dữ liệu phù hợp để áp dụng các quy tắc trong phạm vi đang chọn."}</p>
      <p className="mt-1 max-w-[68ch] text-ink-muted">{applicable.length} / {checks.length} quy tắc có dữ liệu để kiểm tra{notApplicable ? `; ${notApplicable} chưa áp dụng trong phạm vi này` : ""}.{findings.some((row) => row.key === "attendance") ? " Số khán giả được điền bổ sung được ghi riêng như một lưu ý về nguồn dữ liệu." : ""}</p>
    </div>
    <div className="hidden grid-cols-[minmax(0,1.25fr)_minmax(8rem,0.45fr)_minmax(0,1fr)_auto] gap-4 border-b border-hairline bg-subtle px-5 py-2.5 text-xs font-semibold text-ink-secondary lg:grid"><span>Kiểm tra điều gì?</span><span>Kết quả / Số có thể kiểm tra</span><span>Ý nghĩa với phân tích</span><span className="w-4" /></div>
    {sorted.map((row) => <CheckRow key={`${data.season}-${row.key}`} row={row} total={data.n_matches} expert={isExpert} />)}
    <div className="border-t border-hairline px-4 py-3 sm:px-5"><p className="max-w-[68ch] text-xs leading-relaxed text-ink-muted">Một trận có thể xuất hiện ở nhiều quy tắc, nên không cộng các dòng để tính tổng trận lỗi. Dữ liệu thiếu không được tính là đã vượt qua kiểm tra. Các cảnh báo giữa nguồn cần được đối chiếu trước khi kết luận số liệu sai.</p></div>
  </section>;
}
