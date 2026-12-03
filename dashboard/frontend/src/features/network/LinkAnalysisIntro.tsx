"use client";

import { ArrowDown } from "lucide-react";
import type { AudienceMode } from "@/stores/useDashboardStore";

export const LINK_CHAPTERS = [
  { id: "la-structure", title: "Giải đấu có chia phe không?" },
  { id: "la-pagerank", title: "Mạng lưới và BXH lệch nhau khi nào?" },
  { id: "la-elo", title: "Vì sao mạng lưới không giúp thêm?" },
  { id: "la-model", title: "Có nên đưa vào mô hình không?" },
  { id: "la-limits", title: "Hạn chế và bài học" },
] as const;

const ROLES: Array<{ title: string; body: string }> = [
  {
    title: "Kiểm chứng chéo khái niệm sức mạnh",
    body: "Một thước đo chỉ dựa vào ai thắng ai, không dùng điểm số hay Elo, mà vẫn ra thứ hạng rất gần BXH. Điều đó cho thấy cách nhóm đo sức mạnh là đáng tin.",
  },
  {
    title: "Kiểm định giả thuyết H4 và H10",
    body: "Lịch sử đối đầu và vị trí của đội trong mạng lưới có cho mô hình thêm thông tin gì không, sau khi đã có Elo và phong độ?",
  },
  {
    title: "Gạt bỏ một hướng đi, có bằng chứng",
    body: "Kết quả âm giúp khâu xây dựng mô hình không phải thêm đặc trưng thừa, và giải thích được vì sao chúng thừa.",
  },
];

export function LinkAnalysisIntro({
  audienceMode,
  nTeams,
  nMatches,
}: {
  audienceMode: AudienceMode;
  nTeams: number;
  nMatches: number;
}) {
  const isExpert = audienceMode === "expert";

  const jump = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="dash-card">
      <div className="dash-card-body space-y-5">
        <div className="space-y-2">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-info-ink">Link Analysis</div>
          <h2 className="text-lg font-semibold text-ink leading-snug">
            Biết ai từng thắng ai có giúp đoán trận tiếp theo không?
          </h2>
          <p className="text-sm text-ink-secondary leading-relaxed max-w-4xl">
            <strong className="text-ink">Câu trả lời ngắn: không đáng kể.</strong> Mạng lưới đối đầu xếp hạng các đội
            rất sát BXH, nhưng thông tin đó chỉ số Elo đã có sẵn, nên thêm vào mô hình không làm dự đoán tốt hơn. Các
            bước bên dưới đi lần lượt từ cấu trúc giải đấu đến lý do của kết luận này.
          </p>
          <p className="text-xs text-ink-muted leading-relaxed max-w-4xl">
            {isExpert
              ? `Cách dựng: ${nTeams} CLB là các nút, ${nMatches.toLocaleString("vi-VN")} trận là các cạnh "thua → thắng". Mỗi trận chia phần theo hiệu số (thắng từ 3 bàn nhận trọn, hòa chia đôi), nên PageRank cao khi thắng được các đội có PageRank cao. Khi dùng làm đặc trưng, đồ thị của mỗi trận chỉ gồm các trận trước đó trong 3 năm, trọng số giảm một nửa sau mỗi 365 ngày.`
              : `Cách làm: mỗi CLB là một điểm, mỗi trận là một đường nối. Đội thua "bầu" cho đội thắng, nên một đội được đánh giá cao khi thắng được những đội cũng được đánh giá cao. Dữ liệu gồm ${nMatches.toLocaleString("vi-VN")} trận của ${nTeams} CLB.`}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {ROLES.map((r) => (
            <div key={r.title} className="rounded-xl border border-hairline bg-subtle/60 px-3.5 py-3 space-y-1">
              <div className="text-xs font-semibold text-ink">{r.title}</div>
              <p className="text-xs text-ink-secondary leading-relaxed">{r.body}</p>
            </div>
          ))}
        </div>

        <nav aria-label="Các bước của phần Link Analysis" className="flex flex-wrap gap-2">
          {LINK_CHAPTERS.map((c, i) => (
            <button
              key={c.id}
              type="button"
              onClick={() => jump(c.id)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-subtle px-2.5 py-1.5 text-xs text-ink-secondary hover:text-ink cursor-pointer"
            >
              <span className="font-mono text-info-ink">{i + 1}</span>
              {c.title}
              <ArrowDown size={12} className="text-ink-muted" />
            </button>
          ))}
        </nav>
      </div>
    </div>
  );
}
