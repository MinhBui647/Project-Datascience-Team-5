"use client";

import { AlertTriangle, Lightbulb } from "lucide-react";
import type { AudienceMode } from "@/stores/useDashboardStore";

export function LimitsLessonsPanel({
  audienceMode,
  spearmanMin,
}: {
  audienceMode: AudienceMode;
  spearmanMin: number;
}) {
  const isExpert = audienceMode === "expert";

  const limits: string[] = [
    "Giải đấu có cơ chế lên xuống hạng: đội mới thăng hạng có ít trận đấu với các đội còn lại, nên sức mạnh mạng lưới của họ ở đầu mùa chưa ổn định. Mùa giải đang diễn ra cũng tương tự, vì chưa đủ số trận để thứ hạng ổn định.",
    isExpert
      ? `Độ khớp với BXH không đều giữa các mùa (mùa thấp nhất ${spearmanMin.toFixed(3)}), và Spearman chỉ đo thứ tự, không đo khoảng cách sức mạnh giữa các đội.`
      : `Độ khớp với BXH không đều giữa các mùa (mùa thấp nhất ${spearmanMin.toFixed(2)} trên thang 0–1).`,
    isExpert
      ? "Các tham số (cắt hiệu số ở 3 bàn, cửa sổ 3 năm, nửa đời 365 ngày, hệ số giảm chấn PageRank) do nhóm tự chọn theo ý nghĩa bóng đá, chưa được tinh chỉnh và chưa kiểm tra độ nhạy của kết luận theo các tham số này."
      : "Một số lựa chọn khi tính toán (thắng cách biệt từ 3 bàn được tính như mức tối đa, chỉ xét dữ liệu 3 năm gần nhất) do nhóm tự xác định và chưa được đánh giá với các phương án khác.",
    "Các nhóm (cộng đồng) tìm được chủ yếu phản ánh giai đoạn các đội cùng thi đấu ở Ngoại hạng Anh, nên không được sử dụng cho mục đích dự đoán.",
  ];

  const lessons: string[] = [
    "Chỉ dựa trên kết quả đối đầu, mạng lưới cho thứ hạng sát với bảng xếp hạng và dự đoán gần tương đương Elo của nhóm: một phương pháp độc lập xác nhận lại kết quả của Elo.",
    "Mạng lưới cung cấp những thông tin mà Elo không có: các cặp đối đầu chênh lệch, các giai đoạn của giải và những đối thủ mà một đội đã đánh bại.",
    "Khi kết hợp với Elo trong cùng một mô hình, mức cải thiện thêm không rõ rệt. Để nâng cao độ chính xác, cần bổ sung thông tin ngoài tỷ số, chẳng hạn đội hình ra sân, chấn thương hoặc lịch thi đấu dày đặc.",
    isExpert
      ? "Đặc trưng đồ thị cho mỗi trận chỉ dùng các trận trước ngày thi đấu; việc không rò rỉ dữ liệu tương lai được kiểm tra bằng kiểm thử tự động (--selftest và tests/), nên kết luận không bị thổi phồng."
      : "Mỗi trận chỉ được tính từ các trận đã diễn ra trước đó và điều này được kiểm tra tự động, nên kết quả không sử dụng thông tin của tương lai.",
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <div className="dash-card">
        <div className="dash-card-header">
          <h3 className="dash-card-title flex items-center gap-1.5">
            <AlertTriangle size={15} className="text-warning-ink" />
            Hạn chế cần biết
          </h3>
        </div>
        <ul className="dash-card-body space-y-2.5 text-sm text-ink-secondary leading-relaxed list-disc pl-9 pr-4">
          {limits.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </div>
      <div className="dash-card">
        <div className="dash-card-header">
          <h3 className="dash-card-title flex items-center gap-1.5">
            <Lightbulb size={15} className="text-positive-ink" />
            Nhận xét và kết luận
          </h3>
        </div>
        <ul className="dash-card-body space-y-2.5 text-sm text-ink-secondary leading-relaxed list-disc pl-9 pr-4">
          {lessons.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
