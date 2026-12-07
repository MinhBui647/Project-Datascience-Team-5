"use client";

import { useEffect, useMemo, useRef } from "react";
import { ChevronLeft, ChevronRight, Sparkles, X } from "lucide-react";
import {
  useDashboardStore,
  ZERO_WHAT_IF,
  type ExploreSubTab,
  type LabTab,
  type PredictMode,
  type StoryId,
  type WhatIfState,
} from "@/stores/useDashboardStore";
import { Badge } from "@/components/ui/Badge";
import type { MetaResponse } from "@/types/forecast";

interface StoryStepSpec {
  title: string;
  narration: string;
  tab: LabTab;
  exploreSub?: ExploreSubTab;
  predictMode?: PredictMode;
  clubProfileOpen?: boolean;
  deepDiagnosticsOpen?: boolean;
  season?: string;
  homeTeam?: string;
  awayTeam?: string;
  inspectMatchId?: string | null;
  selectedClub?: string;
  whatIfOpen?: boolean;
  whatIf?: WhatIfState;
  testOutcomeFilter?: string;
}

interface StoryDefinition {
  id: StoryId;
  name: string;
  steps: StoryStepSpec[];
}

function buildStories(meta?: MetaResponse, isExpert = false): StoryDefinition[] {
  const latestSeason = meta?.latest_season || "2026/27";
  const totalSeasons = meta?.total_seasons;
  const nTest = meta?.n_test_matches;
  const testRange =
    meta?.test_seasons && meta.test_seasons.length > 0
      ? `${meta.test_seasons[0]}–${meta.test_seasons[meta.test_seasons.length - 1]}`
      : "tập kiểm định";
  const seasonsTxt = totalSeasons ? `${totalSeasons} mùa giải` : "nhiều mùa giải";
  const testTxt = nTest
    ? `${nTest.toLocaleString("vi-VN")} trận kiểm định thực tế (${testRange})`
    : `tập kiểm định (${testRange})`;

  return [
    {
      id: "title_clash",
      name: "1. Đại chiến ngôi đầu",
      steps: [
        {
          title: "Phân tích Arsenal vs Man City",
          narration:
            "Mô hình tổng hợp sức mạnh tích lũy, phong độ 5 trận và lợi thế sân nhà để đưa ra tỷ lệ Chủ thắng / Hòa / Khách thắng cùng kịch bản tỷ số khả dĩ nhất.",
          tab: "predict",
          predictMode: "upcoming",
          season: latestSeason,
          homeTeam: "Arsenal",
          awayTeam: "Manchester City",
          whatIfOpen: false,
          whatIf: ZERO_WHAT_IF,
        },
        {
          title: "Thử kịch bản What-If: Chủ nhà thăng hoa",
          narration: isExpert
            ? "Khi giả định Arsenal tăng phong độ (+100 Elo, +0.4 xG, +0.5 nhịp ghi bàn), xác suất thắng nhảy vọt — thanh Trước → Sau cho thấy ngay độ nhạy của mô hình."
            : "Khi giả định Arsenal tăng phong độ (+100 sức mạnh, +0.4 bàn kỳ vọng, +0.5 nhịp ghi bàn), xác suất thắng tăng rõ rệt — thanh Trước → Sau thể hiện trực tiếp độ nhạy dự báo.",
          tab: "predict",
          predictMode: "upcoming",
          season: latestSeason,
          homeTeam: "Arsenal",
          awayTeam: "Manchester City",
          whatIfOpen: true,
          whatIf: {
            eloHome: 100,
            eloAway: 0,
            xgHome: 0.4,
            xgAway: 0,
            goalsHome: 0.5,
            goalsAway: 0,
          },
        },
        {
          title: `Đối chiếu trên đường đua mùa ${latestSeason}`,
          narration:
            "Chuyển sang Tab Mùa giải để xem vị trí thực tế của hai đội trên BXH và chuỗi điểm tích lũy qua từng vòng đấu.",
          tab: "overview",
          clubProfileOpen: false,
          season: latestSeason,
          selectedClub: "Arsenal",
        },
        {
          title: "Vì sao lịch sử đối đầu không đủ để đoán thắng thua?",
          narration: isExpert
            ? "Kiểm định (H4 & H10) chưa thấy bằng chứng việc thêm đối đầu H2H hay đặc trưng mạng lưới giúp giảm Log Loss ngoài Elo và phong độ; xem mức thay đổi và khoảng tin cậy trong biểu đồ kiểm định."
            : "Kiểm định thực nghiệm chưa thấy bằng chứng việc thêm lịch sử đối đầu trực tiếp hay mạng lưới đối đầu giúp tăng độ chuẩn xác ngoài sức mạnh tích lũy và phong độ gần đây.",
          tab: "trust",
          deepDiagnosticsOpen: true,
        },
      ],
    },
    {
      id: "big_upset",
      name: "2. Địa chấn Big Upset",
      steps: [
        {
          title: "Lọc các trận Mô hình tự tin nhưng đoán sai",
          narration: `Trên ${testTxt}, bộ lọc 'Big Upset' gom các trận đội được đánh giá thắng ≥ 50% nhưng lại sẩy chân.`,
          tab: "trust",
          deepDiagnosticsOpen: true,
          testOutcomeFilter: "upset",
        },
        {
          title: "Xem chi tiết trận đấu bất ngờ trên màn hình Dự đoán",
          narration:
            "Ví dụ cặp Manchester City vs Tottenham (2024/25): trước giờ bóng lăn Mô hình đánh giá chủ nhà thắng 66.6%, nhưng bóng đá luôn có biến số như thẻ đỏ hay dứt điểm đột biến.",
          tab: "predict",
          predictMode: "replay",
          season: "2024/25",
          homeTeam: "Manchester City",
          awayTeam: "Tottenham",
          inspectMatchId: "EPL_2024_2025_MCI_TOT",
          whatIfOpen: false,
          whatIf: ZERO_WHAT_IF,
        },
        {
          title: "Kiểm tra độ trung thực của xác suất Mô hình",
          narration: isExpert
            ? "Biểu đồ Calibration cho thấy sai lệch hiệu chuẩn TB 3,9%; ở ngưỡng dự báo 55–65%, chủ nhà thắng thực tế 46,5–57,1% (hơi thấp hơn mức dự báo)."
            : "Biểu đồ kiểm định độ tự tin cho thấy sai lệch trung bình 3,9%; ở nhóm dự báo 55–65%, tỷ lệ thắng thực tế là 46,5–57,1% (hơi thấp hơn mức dự báo).",
          tab: "trust",
          deepDiagnosticsOpen: false,
          testOutcomeFilter: "all",
        },
        {
          title: "Chỉ giữ các yếu tố thật sự có ích",
          narration: isExpert
            ? "Kiểm định 9 giả thuyết cho thấy chỉ Elo (H1), phong độ 5 trận (H2) và xG (H3) giảm Log Loss có ý nghĩa thống kê; các nhóm còn lại được loại để mô hình gọn và tránh rò rỉ tương lai."
            : "Kiểm định 9 yếu tố cho thấy chỉ sức mạnh dài hạn, phong độ 5 trận và chất lượng cơ hội ghi bàn giúp tăng độ chuẩn xác rõ rệt; các yếu tố dư thừa được loại bỏ để mô hình gọn nhẹ.",
          tab: "trust",
          deepDiagnosticsOpen: true,
        },
      ],
    },
    {
      id: "covid_shock",
      name: "3. Mùa COVID 2020/21",
      steps: [
        {
          title: "Bối cảnh mùa giải không khán giả (2020/21)",
          narration:
            "Mùa 2020/21 phần lớn trận đá không khán giả ghi nhận tỷ lệ chủ nhà thắng giảm còn 37,9% (so với TB 46,0% các mùa còn lại).",
          tab: "overview",
          clubProfileOpen: false,
          season: "2020/21",
          selectedClub: "Liverpool",
        },
        {
          title: `Dấu ấn -2.4% trên biểu đồ ${seasonsTxt}`,
          narration: `Nhìn xuống biểu đồ ${seasonsTxt}: 2020/21 là mùa duy nhất trong lịch sử EPL cột lợi thế sân nhà (Chủ thắng % – Khách thắng %) rơi xuống mức âm.`,
          tab: "overview",
          clubProfileOpen: false,
          season: "2020/21",
          selectedClub: "Manchester City",
        },
        {
          title: "Từ phát hiện dữ liệu thành yếu tố mô hình",
          narration: isExpert
            ? "Phát hiện này thúc đẩy nhóm kiểm định 9 giả thuyết đặc trưng bóng đá: giả thuyết biến động lợi thế sân nhà (H5) không đạt ý nghĩa thống kê, trong khi Elo (H1), Phong độ 5 trận (H2) và xG (H3) mới là 3 động lực giá trị nhất."
            : "Phát hiện này thúc đẩy nhóm kiểm định 9 yếu tố bóng đá: biến động lợi thế sân nhà theo mùa không đủ ổn định để cải thiện dự báo, trong khi sức mạnh dài hạn, phong độ 5 trận và chất lượng cơ hội ghi bàn mới là 3 động lực giá trị nhất.",
          tab: "trust",
          deepDiagnosticsOpen: true,
        },
        {
          title: `Quay lại mùa hiện tại ${latestSeason}`,
          narration:
            "Sau mùa 2020/21 (-2,4%), chênh lệch chủ–khách trở lại dương (+6,1% ở 2024/25; +12,6% ở 2025/26) nhưng vẫn biến động qua từng mùa.",
          tab: "predict",
          predictMode: "upcoming",
          season: latestSeason,
          homeTeam: "Liverpool",
          awayTeam: "Chelsea",
          whatIfOpen: false,
          whatIf: ZERO_WHAT_IF,
        },
      ],
    },
  ];
}

export function StoryStepper({ meta }: { meta?: MetaResponse }) {
  const storyOpen = useDashboardStore((s) => s.storyOpen);
  const storyId = useDashboardStore((s) => s.storyId);
  const storyStep = useDashboardStore((s) => s.storyStep);
  const audienceMode = useDashboardStore((s) => s.audienceMode);
  const setStoryContext = useDashboardStore((s) => s.setStoryContext);
  const closeStory = useDashboardStore((s) => s.closeStory);

  const isExpert = audienceMode === "expert";
  const stories = useMemo(() => buildStories(meta, isExpert), [meta, isExpert]);
  const storiesRef = useRef(stories);
  useEffect(() => {
    storiesRef.current = stories;
  }, [stories]);
  const activeStory = stories.find((s) => s.id === storyId) ?? stories[0]!;
  const safeStep = Math.max(0, Math.min(storyStep, activeStory.steps.length - 1));
  const stepData = activeStory.steps[safeStep]!;

  const applyStep = (nextStoryId: StoryId, nextIndex: number) => {
    const story = stories.find((s) => s.id === nextStoryId) ?? stories[0]!;
    const idx = Math.max(0, Math.min(nextIndex, story.steps.length - 1));
    setStoryContext({
      storyId: story.id,
      storyStep: idx,
    });
  };

  // Sync dashboard context whenever story opens or user steps through it (without clobbering manual edits on meta/audience change)
  useEffect(() => {
    if (!storyOpen) return;
    const currentStories = storiesRef.current;
    const story = currentStories.find((s) => s.id === storyId) ?? currentStories[0]!;
    const idx = Math.max(0, Math.min(storyStep, story.steps.length - 1));
    const st = story.steps[idx];
    if (!st) return;
    setStoryContext({
      activeTab: st.tab,
      predictMode: st.predictMode ?? "upcoming",
      clubProfileOpen: st.clubProfileOpen ?? false,
      deepDiagnosticsOpen: st.deepDiagnosticsOpen ?? false,
      inspectMatchId: st.inspectMatchId ?? null,
      returnContext: null,
      whatIfOpen: st.whatIfOpen ?? false,
      whatIf: st.whatIf ?? ZERO_WHAT_IF,
      ...(st.exploreSub ? { exploreSub: st.exploreSub } : {}),
      ...(st.season ? { season: st.season } : {}),
      ...(st.homeTeam ? { homeTeam: st.homeTeam } : {}),
      ...(st.awayTeam ? { awayTeam: st.awayTeam } : {}),
      ...(st.selectedClub ? { selectedClub: st.selectedClub } : {}),
      ...(st.testOutcomeFilter ? { testOutcomeFilter: st.testOutcomeFilter } : {}),
    });
  }, [storyOpen, storyId, storyStep, setStoryContext]);

  if (!storyOpen) return null;

  return (
    <div className="border-b border-positive-border bg-positive-bg/50">
      <div className="lab-shell-container py-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-positive-ink mr-1">
              <Sparkles size={13} /> Kể chuyện dữ liệu:
            </span>
            {stories.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => applyStep(s.id, 0)}
                className={`inline-flex min-h-[44px] min-w-[44px] md:min-h-8 items-center rounded-lg border px-3 py-1 text-xs font-medium cursor-pointer transition-colors ${
                  s.id === activeStory.id
                    ? "border-positive-border bg-surface text-ink font-semibold"
                    : "border-transparent bg-surface/50 text-ink-muted hover:text-ink"
                }`}
              >
                {s.name}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="positive">
              Bước {safeStep + 1} / {activeStory.steps.length}
            </Badge>
            <button
              type="button"
              disabled={safeStep === 0}
              onClick={() => applyStep(activeStory.id, safeStep - 1)}
              className="inline-flex min-h-[44px] min-w-[44px] md:min-h-8 items-center justify-center gap-1 rounded-lg border border-hairline bg-surface px-3 py-1 text-xs font-medium text-ink disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft size={13} /> Trước
            </button>
            <button
              type="button"
              disabled={safeStep >= activeStory.steps.length - 1}
              onClick={() => applyStep(activeStory.id, safeStep + 1)}
              className="inline-flex min-h-[44px] min-w-[44px] md:min-h-8 items-center justify-center gap-1 rounded-lg border border-positive-border bg-positive-bg px-3 py-1 text-xs font-semibold text-positive-ink disabled:opacity-40 cursor-pointer"
            >
              Tiếp <ChevronRight size={13} />
            </button>
            <button
              type="button"
              aria-label="Đóng chế độ kể chuyện"
              onClick={closeStory}
              className="inline-flex min-h-[44px] min-w-[44px] md:min-h-8 md:min-w-8 md:h-8 md:w-8 items-center justify-center rounded-lg border border-hairline bg-surface text-ink-muted hover:text-ink cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-hairline bg-surface px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="text-xs font-bold text-ink">{stepData.title}</div>
            <p className="text-xs text-ink-secondary mt-0.5 leading-relaxed">
              {stepData.narration}
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {activeStory.steps.map((_, idx) => (
              <button
                key={idx}
                type="button"
                aria-label={`Đi tới bước ${idx + 1}`}
                onClick={() => applyStep(activeStory.id, idx)}
                className="inline-flex min-h-[44px] min-w-[44px] md:min-h-[28px] md:min-w-[28px] items-center justify-center cursor-pointer"
              >
                <span
                  className={`h-2 rounded-full transition-all ${
                    idx === safeStep
                      ? "w-6 bg-positive-mark"
                      : "w-2 bg-border-strong hover:bg-ink-muted"
                  }`}
                />
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
