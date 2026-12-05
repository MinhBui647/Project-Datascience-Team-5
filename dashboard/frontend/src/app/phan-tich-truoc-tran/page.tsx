import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import { Tv6PrematchView } from "@/features/tv6/Tv6PrematchView";

export const metadata: Metadata = {
  title: "Phòng phân tích trước trận · EPL Forecast Lab",
  description:
    "Hồ sơ trước trận cho nhà phân tích: phong độ thực chất, cơ hội, nhân sự vắng mặt, lịch và thể lực, đối đầu, kịch bản theo hiệp, kỷ luật.",
};

export default function PrematchAnalystPage() {
  return (
    <Suspense fallback={<div className="p-6"><LoadingSkeleton variant="cards" /></div>}>
      <Tv6PrematchView />
    </Suspense>
  );
}
