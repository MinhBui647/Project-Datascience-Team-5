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
    "Giải đấu có lên xuống hạng: đội mới lên chỉ có ít trận với các đội còn lại, nên sức mạnh mạng lưới của họ ở đầu mùa còn dao động. Mùa đang đá dở cũng vậy, vì chưa đủ trận để thứ hạng ổn định.",
    isExpert
      ? `Độ khớp với BXH không đều giữa các mùa (mùa thấp nhất ${spearmanMin.toFixed(3)}), và Spearman chỉ đo thứ tự, không đo khoảng cách sức mạnh giữa các đội.`
      : `Độ khớp với BXH không đều giữa các mùa (mùa thấp nhất ${spearmanMin.toFixed(2)} trên thang 0–1).`,
    isExpert
      ? "Các tham số (cắt hiệu số ở 3 bàn, cửa sổ 3 năm, nửa đời 365 ngày, hệ số giảm chấn PageRank) do nhóm tự chọn theo ý nghĩa bóng đá, chưa được tinh chỉnh và chưa kiểm tra độ nhạy của kết luận theo các tham số này."
      : "Một số lựa chọn khi tính (thắng cách 3 bàn coi như thắng đậm tối đa, chỉ xét 3 năm gần nhất) do nhóm tự đặt, chưa thử hết các phương án khác.",
    "Các nhóm (cộng đồng) tìm được chỉ phản ánh thời kỳ các đội cùng đá Ngoại hạng Anh, nên không dùng để dự đoán.",
  ];

  const lessons: string[] = [
    "Kết quả âm vẫn có giá trị: nó gạt bỏ một hướng đi dựa trên bằng chứng, giữ mô hình gọn, và trả lời được câu hỏi vì sao không dùng.",
    "Mạng lưới chỉ dùng \"ai thắng ai\" mà vẫn xếp hạng gần đúng BXH và đi cùng nhịp với Elo. Hai cách đo dựng theo hai lối khác nhau mà cùng chỉ một hướng, nên có thêm cơ sở để tin vào Elo.",
    "Mọi thứ rút ra được từ kết quả các trận đã đá gần như đã có trong Elo và phong độ. Muốn dự đoán tốt hơn cần thông tin nằm ngoài tỷ số, ví dụ đội hình ra sân, chấn thương hay lịch thi đấu dày.",
    isExpert
      ? "Đặc trưng đồ thị cho mỗi trận chỉ dùng các trận trước ngày thi đấu; việc không rò rỉ dữ liệu tương lai được kiểm tra bằng kiểm thử tự động (--selftest và tests/), nên kết luận không bị thổi phồng."
      : "Mỗi trận chỉ được tính từ các trận đã đá trước đó, và điều này được kiểm tra tự động, nên kết quả không bị \"nhìn trộm\" tương lai.",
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
            Bài học rút ra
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
