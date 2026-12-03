"use client";

import { useEffect, useRef, useState } from "react";
import { HelpCircle } from "lucide-react";

export type TermKey =
  | "elo"
  | "xg"
  | "score_matrix"
  | "log_loss"
  | "calibration"
  | "network"
  | "pagerank";

const TERMS: Record<TermKey, { title: string; body: string }> = {
  elo: {
    title: "Chỉ số sức mạnh (Elo)",
    body: "Thước đo sức mạnh dài hạn cập nhật sau mỗi trận (khởi điểm 1500). Thắng đội mạnh trên sân khách được cộng nhiều điểm hơn thắng đội yếu ở sân nhà.",
  },
  xg: {
    title: "Bàn thắng kỳ vọng (xG)",
    body: "Đo chất lượng cơ hội dứt điểm dựa trên vị trí và góc sút. Một đội tạo xG cao nhưng thua trận thường là do kém may mắn hoặc thủ môn đối phương xuất sắc.",
  },
  score_matrix: {
    title: "Bản đồ xác suất tỷ số",
    body: "Ước tính xác suất cho từng tỷ số cụ thể (0–0, 1–0, 2–1...) từ khả năng ghi bàn của hai đội. Dùng để suy ra khả năng trận đấu có nhiều bàn thắng (≥ 3 bàn) và cơ hội giữ sạch lưới.",
  },
  log_loss: {
    title: "Độ chuẩn xác xác suất (Log Loss)",
    body: "Đánh giá AI không chỉ đoán đúng Thắng/Thua mà còn đo độ tự tin hợp lý. Nếu AI tự tin 85% mà thua sốc thì bị phạt điểm rất nặng; số càng thấp càng tốt.",
  },
  calibration: {
    title: "Độ tin cậy xác suất (Calibration)",
    body: "Kiểm tra xem khi AI dự đoán 60% thắng, thực tế có đúng khoảng 6 trên 10 trận đội đó thắng hay không. Đường thực tế càng bám sát đường chéo lý tưởng càng đáng tin.",
  },
  network: {
    title: "Mạng lưới đối đầu các CLB",
    body: "Mỗi CLB là một chấm, đường nối là hai đội đã gặp nhau đủ số trận đang chọn. Chấm càng lớn khi đội thắng được nhiều đối thủ mạnh qua các mùa (PageRank), nên đội trụ hạng lâu và giàu thành tích thường to nhất. Chọn một CLB để xem đội đó lấn lướt hay chịu kém từng đối thủ.",
  },
  pagerank: {
    title: "Sức mạnh mạng lưới (PageRank)",
    body: "Mỗi trận, đội thua \"bầu\" cho đội thắng; được đội mạnh bầu thì điểm cao hơn. Bản dùng để dự đoán chỉ tính từ các trận trước ngày thi đấu trong 3 năm gần nhất. Bản so với BXH ở đây tính trên cả mùa, chỉ để mô tả.",
  },
};

export function TermHelp({ term }: { term: TermKey }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLSpanElement | null>(null);
  const info = TERMS[term];

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onEsc);
    };
  }, [open]);

  return (
    <span ref={rootRef} className="relative inline-flex items-center">
      <button
        type="button"
        aria-label={`Giải thích: ${info.title}`}
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className="inline-flex h-5 w-5 items-center justify-center rounded-full text-ink-muted hover:text-ink hover:bg-subtle cursor-pointer transition-colors"
      >
        <HelpCircle size={13} />
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label={info.title}
          className="absolute left-0 top-6 z-50 w-72 rounded-xl border border-hairline-strong bg-elevated p-3 text-left text-xs shadow-lg"
        >
          <div className="font-semibold text-ink">{info.title}</div>
          <p className="mt-1 text-ink-secondary leading-relaxed">{info.body}</p>
        </div>
      ) : null}
    </span>
  );
}
