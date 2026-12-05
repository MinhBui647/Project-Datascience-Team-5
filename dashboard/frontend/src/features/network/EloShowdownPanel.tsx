"use client";

import { TermHelp } from "@/components/ui/TermHelp";
import type { AudienceMode } from "@/stores/useDashboardStore";
import type { LinkEvalRow } from "@/types/forecast";

const METHOD_ROWS: Array<{ label: string; elo: string; network: string }> = [
  {
    label: "Dữ liệu đầu vào",
    elo: "Kết quả và tỷ số các trận đã đá",
    network: "Kết quả và tỷ số các trận đã đá",
  },
  {
    label: "Cách tính",
    elo: "Sau mỗi trận, cộng hoặc trừ điểm theo kết quả so với kỳ vọng (K = 20, đội nhà +65 điểm)",
    network: "Nhìn cả mạng lưới ai thắng ai: thắng đội mạnh được tính nhiều hơn thắng đội yếu",
  },
  {
    label: "Nhớ quá khứ",
    elo: "Cộng dồn từng trận, giữ 80% điểm khi sang mùa mới",
    network: "Dựng lại mạng lưới trước mỗi trận từ 3 năm gần nhất, trận cũ nhẹ dần",
  },
  {
    label: "Kết quả cho ra",
    elo: "Một con số sức mạnh cho mỗi đội",
    network: "Thứ hạng sức mạnh, cộng thêm ai là khắc tinh của ai, các thời kỳ, và đội mạnh nhờ thắng được ai",
  },
];

function findRow(rows: LinkEvalRow[], needle: string): LinkEvalRow | undefined {
  return rows.find((r) => r.kind === "ref" && r.model === "hgb" && r.config.toLowerCase().includes(needle));
}

export function EloShowdownPanel({
  rows,
  nMatches,
  audienceMode,
}: {
  rows: LinkEvalRow[];
  nMatches: number | null;
  audienceMode: AudienceMode;
}) {
  const isExpert = audienceMode === "expert";
  const elo = findRow(rows, "elo");
  const graph = findRow(rows, "đồ thị");
  const full = rows.find((r) => r.kind === "graph" && r.model === "hgb");
  const fullBase = full?.base_log_loss ?? null;
  if (!elo || !graph) return null;

  const gap = graph.log_loss - elo.log_loss;
  const gapPct = (Math.abs(gap) / elo.log_loss) * 100;
  const graphAhead = gap < 0;

  const cards: Array<{ title: string; sub: string; value: number; tone: string }> = [
    {
      title: "Elo của nhóm",
      sub: isExpert ? "1 cột elo_diff" : "chỉ dùng chênh lệch Elo",
      value: elo.log_loss,
      tone: "border-hairline",
    },
    {
      title: "Mạng lưới đối đầu",
      sub: isExpert ? "5 cột gr_*" : "chỉ dùng 5 chỉ số mạng lưới",
      value: graph.log_loss,
      tone: "border-info-border",
    },
  ];

  return (
    <div className="dash-card">
      <div className="dash-card-header">
        <div>
          <h3 className="dash-card-title flex items-center gap-1.5">
            <span>Link Analysis đọ với Elo của nhóm</span>
            <TermHelp term="log_loss" />
          </h3>
          <p className="dash-card-subtitle">
            Cùng một mô hình Gradient Boosting, chỉ khác đầu vào
            {nMatches ? ` · kiểm thử trên ${nMatches.toLocaleString("vi-VN")} trận` : ""} · sai số càng thấp càng tốt
          </p>
        </div>
      </div>
      <div className="dash-card-body space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-[1fr_1fr_1.2fr] gap-3">
          {cards.map((c) => (
            <div key={c.title} className={`rounded-xl border ${c.tone} bg-subtle/60 px-4 py-3 space-y-1`}>
              <div className="text-xs font-semibold text-ink">{c.title}</div>
              <div className="text-[11px] text-ink-muted">{c.sub}</div>
              <div className="font-mono text-2xl font-semibold tabular-nums text-ink">{c.value.toFixed(4)}</div>
              <div className="text-[11px] text-ink-muted">{isExpert ? "log loss" : "sai số dự đoán"}</div>
            </div>
          ))}
          <div className="rounded-xl border border-hairline bg-subtle/60 px-4 py-3 space-y-1.5">
            <div className="text-xs font-semibold text-ink">Khoảng cách</div>
            <div className="font-mono text-2xl font-semibold tabular-nums text-ink">
              {gap >= 0 ? "+" : ""}
              {gap.toFixed(4)}
            </div>
            <p className="text-[11px] text-ink-secondary leading-relaxed">
              {graphAhead
                ? `Mạng lưới tốt hơn Elo ${gapPct.toFixed(1)}%.`
                : `Mạng lưới chỉ kém Elo ${gapPct.toFixed(1)}% sai số.`}
              {fullBase !== null
                ? ` Để so sánh: mô hình đầy đủ ${isExpert ? "85 đặc trưng" : "của nhóm"} đạt ${fullBase.toFixed(4)}.`
                : ""}
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-hairline text-ink-muted">
                <th className="py-2 pr-3 text-left font-medium w-32" />
                <th className="py-2 pr-3 text-left font-medium">Elo của nhóm</th>
                <th className="py-2 text-left font-medium">Mạng lưới đối đầu</th>
              </tr>
            </thead>
            <tbody>
              {METHOD_ROWS.map((r) => (
                <tr key={r.label} className="border-b border-hairline/50 align-top">
                  <td className="py-2 pr-3 font-medium text-ink">{r.label}</td>
                  <td className="py-2 pr-3 text-ink-secondary leading-relaxed">{r.elo}</td>
                  <td className="py-2 text-ink-secondary leading-relaxed">{r.network}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="text-sm text-ink-secondary leading-relaxed">
          Hai cách tính khác hẳn nhau: Elo cập nhật dần sau từng trận theo các tham số chọn sẵn, còn mạng lưới nhìn toàn
          bộ cấu trúc ai thắng ai. Vậy mà{" "}
          {graphAhead ? (
            <>mạng lưới dự đoán còn tốt hơn Elo.</>
          ) : (
            <>
              mạng lưới đạt độ chính xác chỉ kém Elo{" "}
              <strong className="text-ink">{gapPct.toFixed(1)}%</strong>, trong khi còn cho biết thêm những điều một con
              số Elo không thể hiện: đội nào là khắc tinh của đội nào, các thời kỳ của giải, và một đội mạnh là nhờ thắng
              được ai.
            </>
          )}{" "}
          Hai phương pháp độc lập mà cho kết quả gần nhau thì độ tin cậy của cả hai đều được củng cố.
        </p>
        {isExpert ? (
          <p className="text-[11px] text-ink-muted leading-relaxed">
            Hai con số là log loss của từng cấu hình trên cùng tập kiểm thử; khoảng cách giữa riêng hai cấu hình này chưa
            được kiểm định thống kê theo cặp.
          </p>
        ) : null}
      </div>
    </div>
  );
}
