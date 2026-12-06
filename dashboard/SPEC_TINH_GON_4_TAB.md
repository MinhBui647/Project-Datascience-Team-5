# Đặc tả Kỹ thuật Tái cấu trúc Tinh gọn 4 Tab — EPL Forecast Lab

> **Trạng thái:** Bản đặc tả kỹ thuật chờ duyệt (chưa sửa mã nguồn `.ts`/`.tsx`/`.css`)  
> **Nhánh cơ sở đối chiếu:** `test-ui` (sau commit `b463c76` — đã hoàn tất kiểm toán giao diện `P-01`–`P-12`)  
> **Nguyên tắc cốt lõi:** *Một câu hỏi người dùng chỉ có một nơi trả lời đầy đủ · Giữ nguyên dự đoán tỷ số, EDA & Mạng lưới đối đầu · Không đổi mô hình ML, dữ liệu gốc hay backend API (giữ nguyên proxy `/api/v1/*` và `/api/tv6/*`).*

---

## 1. Tổng quan Kiến trúc Điều hướng Mới (Trước → Sau)

### 1.1. Bảng ánh xạ 4 Tab chính

| Thứ tự | ID Tab (`LabTab`) | Tên hiển thị (`shortLabel` / `label`) | Câu hỏi chính của người dùng | Gom từ các màn hình cũ | Có tab con không? |
|---:|---|---|---|---|---|
| **1** | `predict` | **Dự đoán** (`Dự đoán trận đấu`) | *Trận này ai thắng, tỷ số nào, vì sao, trước trận hai đội thế nào?* | `/?tab=predict` + toàn bộ trang `/phan-tich-truoc-tran` (`S01`–`S12`) | **Không** *(chỉ có công tắc chế độ `Sắp đấu / Cặp đội` ↔ `Xem lại trận cũ` trong bộ chọn)* |
| **2** | `overview` *(hiển thị: Mùa giải)* | **Mùa giải** (`Đua vô địch & Hồ sơ CLB`) | *Ai đua vô địch/Top 4/trụ hạng, và từng CLB mạnh/đá thế nào?* | `/?tab=overview` (`race_sim` + `club_strength`, trừ các khối EDA lịch sử 27 mùa chuyển sang Tab 4) | **Không** *(bấm tên CLB mở ngăn kéo/khung Hồ sơ CLB `?tab=overview&club=...`)* |
| **3** | `trust` | **Độ tin cậy** (`Độ tin cậy mô hình`) | *Hệ thống dự báo đáng tin đến đâu, từng đúng/sai thế nào?* | Banner & lưới trạng thái của `/?tab=readiness` + `lab › performance` + `lab › diagnostics` (`S16`, `S18`, `S19`) | **Không** *(tầng chuyên sâu mở theo chế độ `Chuyên sâu` hoặc `<details>`)* |
| **4** | `explore` | **Khám phá dữ liệu** (`Mạng lưới & Chất lượng dữ liệu`) | *Dữ liệu có sạch không, lịch sử EPL & mạng lưới 46 CLB trông thế nào?* | `lab › network` + `lab › quality` + `overview › eda_history` + phần chi tiết dữ liệu của `readiness` (`IssuesBoardTable`, `ReadinessEvidenceCharts`, `ReadinessReportDetails`) | **Có — duy nhất 2 tab con:**<br>1. `network` (`Mạng lưới CLB`)<br>2. `quality` (`Chất lượng & EDA`) |

### 1.2. Đối chiếu chỉ số kiến trúc thực tế (trên mã nguồn thật)

| Chỉ số | Trước (hiện trạng `test-ui`) | Sau (theo đặc tả này) |
|---|---:|---:|
| Route trang độc lập (`src/app/**/page.tsx`) | **2** (`/` và `/phan-tich-truoc-tran`) | **1** (`/` — `/phan-tich-truoc-tran` chỉ còn redirect 307/replace sang `/`) |
| Số tab chính trên `AppHeader` | **4** (`predict`, `overview`, `readiness`, `lab`) | **4** (`predict`, `overview`, `trust`, `explore`) |
| Số thanh tab con (`SegmentedControl` điều hướng cấp 2) | **3 nơi / 10 tab con** (`overview`: 3, `lab`: 4, `/phan-tich-truoc-tran`: 3) | **1 nơi / 2 tab con** (chỉ trong `explore`: `network` & `quality`) |
| Khối hiển thị ngay trên màn `Dự đoán` (`Phổ thông`) | **7–8 khối** trên `predict` + **8 khối** ở trang riêng | **4 phần gọn** (Bộ chọn, Kết quả + Top 3 tỷ số, Vì sao, nút Thử giả định) + **4 nhóm `<details>` gập sẵn** |
| Nơi trả lời *"Có đáng tin không?"* | **3 nơi** (`readiness`, `TrackRecordGateCard`, `lab › performance/diagnostics`) | **1 nơi duy nhất** (Tab `Độ tin cậy`) |
| Nơi trả lời *"Chất lượng dữ liệu & EDA"* | **3 nơi** (`readiness › Chi tiết`, `overview › eda_history`, `lab › quality`) | **1 nơi duy nhất** (`Khám phá dữ liệu › Chất lượng & EDA`) |

---

## 2. Quy tắc Tương thích Ngược URL & Redirect (`100%` Link cũ vẫn chạy)

### 2.1. Chuyển hướng trang `/phan-tich-truoc-tran` (`src/app/phan-tich-truoc-tran/page.tsx`)
Thay vì render `Tv6PrematchView` độc lập, `PrematchAnalystPage` trở thành Server Component dùng `redirect()` của `next/navigation` để bảo toàn mọi bookmark và link chia sẻ cũ:

| URL cũ đến `/phan-tich-truoc-tran` | URL đích sau redirect | Trạng thái UI mở ra |
|---|---|---|
| `/phan-tich-truoc-tran?tab=played&match=EPL_2024_2025_ARS_WHU` *(hoặc `mode=verify`)* | `/?tab=predict&mode=replay&match=EPL_2024_2025_ARS_WHU` | Tab `Dự đoán` ở chế độ **Xem lại trận cũ**, nạp đúng trận `ARS 0-1 WHU` + hiện `ActualPanel` |
| `/phan-tich-truoc-tran?mode=upcoming&match=EPL_...` *(hoặc chỉ `?match=...` của trận sắp đá)* | `/?tab=predict&match=EPL_...` | Tab `Dự đoán` ở chế độ **Sắp đấu**, chọn đúng cặp trận |
| `/phan-tich-truoc-tran?home=Arsenal&away=Manchester+City` *(hoặc `mode=pair`)* | `/?tab=predict&home=Arsenal&away=Manchester+City` | Tab `Dự đoán` ở chế độ **Cặp đấu**, chọn đúng `Arsenal vs Manchester City` |
| `/phan-tich-truoc-tran` *(không query)* | `/?tab=predict` | Tab `Dự đoán` mặc định |

### 2.2. Chuẩn hóa Query Params cũ trong `src/app/page.tsx` (`applySearch`)
Khi người dùng mở link cũ có `tab=lab`, `tab=readiness`, hoặc `sub=...` cũ, hàm `applySearch` tự động ánh xạ sang state mới và `replaceState` sang URL chuẩn mới:

| Query cũ trên `/` | Ánh xạ sang State mới | URL chuẩn hóa sau hydrate |
|---|---|---|
| `?tab=lab` hoặc `?tab=lab&sub=performance` | `activeTab = "trust"` | `/?tab=trust&...` |
| `?tab=lab&sub=diagnostics` | `activeTab = "trust"`, tự mở tầng chẩn đoán sâu (hoặc cuộn tới `#deep-diagnostics`) | `/?tab=trust&...` |
| `?tab=lab&sub=network&club=CHE&view=focus&pr_season=2015/16` | `activeTab = "explore"`, `exploreSub = "network"`, giữ nguyên `networkClub`, `networkView`, `prSeason` | `/?tab=explore&sub=network&club=CHE&view=focus&pr_season=2015/16` |
| `?tab=lab&sub=quality` | `activeTab = "explore"`, `exploreSub = "quality"` | `/?tab=explore&sub=quality&...` |
| `?tab=readiness` | `activeTab = "trust"` *(nếu có `issue=` hoặc `#issues` thì sang `activeTab = "explore", exploreSub = "quality"`)* | `/?tab=trust&...` |
| `?tab=overview&sub=race_sim` | `activeTab = "overview"`, `clubProfileOpen = false` | `/?tab=overview&season=...` |
| `?tab=overview&sub=club_strength&club=Arsenal` | `activeTab = "overview"`, `selectedClub = "Arsenal"`, `clubProfileOpen = true` | `/?tab=overview&club=Arsenal&season=...` |
| `?tab=overview&sub=eda_history` | `activeTab = "explore"`, `exploreSub = "quality"` | `/?tab=explore&sub=quality&...` |
| `?tab=predict&season=2024/25&home=...&away=...&match=EPL_2024_2025_...` | `activeTab = "predict"`, nếu `match` thuộc mùa/trận đã đá thì bật `predictMode = "replay"` | `/?tab=predict&mode=replay&match=...` |

---

## 3. Cập nhật Store Zustand (`src/stores/useDashboardStore.ts`)

```ts
export type LabTab = "predict" | "overview" | "trust" | "explore";
export type ExploreSubTab = "network" | "quality";
export type PredictMode = "upcoming" | "replay";
```

- **State giữ nguyên:** `theme`, `audienceMode`, `season`, `selectedClub`, `networkClub`, `networkView`, `prSeason`, `homeTeam`, `awayTeam`, `inspectMatchId`, `returnContext`, `whatIfOpen`, `whatIf`, `testOutcomeFilter`, `storyOpen`, `storyId`, `storyStep`.
- **State thay thế / bổ sung:**
  - Thay `labSubTab: LabSubTab` bằng `exploreSub: ExploreSubTab` (mặc định `"network"` hoặc `"quality"` — đề xuất mặc định `"quality"` khi đi từ kiểm tra dữ liệu, `"network"` khi bấm trực tiếp tab `Khám phá dữ liệu`).
  - Thay `overviewSub: OverviewSubTab` bằng `clubProfileOpen: boolean` (mặc định `false`; khi bấm vào 1 CLB trong BXH hoặc link tên CLB từ `Dự đoán`, đặt `activeTab: "overview", selectedClub: team, clubProfileOpen: true`).
  - Thêm `predictMode: PredictMode` (`"upcoming"` mặc định | `"replay"` khi xem lại trận đã đá).
- **Cập nhật `StoryStepper.tsx`:**
  - Kịch bản 1 · Bước 4/4, Kịch bản 2 · Bước 1, 3, 4, Kịch bản 3 · Bước 3/4: đổi `tab: "lab"` → `tab: "trust"`.
  - Kịch bản 2 · Bước 2/4 (`EPL_2024_2025_MCI_TOT`): đặt `tab: "predict", predictMode: "replay", inspectMatchId: "EPL_2024_2025_MCI_TOT"` (hợp nhất hoàn toàn với chế độ xem lại trận cũ trên Tab `Dự đoán`).

---

## 4. Đặc tả Chi tiết Từng Tab & Mapping Component

### 4.1. TAB 1 — `Dự đoán` (`src/features/predictor/PredictorView.tsx`)

**Thứ tự từ trên xuống & quy tắc hiển thị:**

1. **Vùng 1 — Bộ chọn cặp đấu & Chế độ xem (`PredictSelectorCard`):**
   - `SegmentedControl` 2 chế độ ở góc trên thẻ:
     - **`Dự đoán trước trận`** (`predictMode = "upcoming"`): giữ dropdown `Chọn nhanh từ 51 trận sắp đá` (đưa 4 trận cầu tâm điểm lên nhóm `<optgroup label="Trận cầu tâm điểm">` đầu tiên thay vì tách thành 2 khối riêng) + 2 select `Đội chủ nhà` / `Đội khách` + nút đảo sân `⇄`.
     - **`Xem lại trận đã đá`** (`predictMode = "replay"`): hiển thị dropdown `120+ trận đã đá` (từ `tv6Api.getFixtures().recent_played` + fallback `inspectMatchId` từ bảng 840 trận Test).
   - **Xóa** link `"Phân tích sâu trước trận →"` (vì toàn bộ nội dung trang đó đã nằm ngay trong 4 nhóm gập bên dưới).

2. **Vùng 2 — Khối Kết quả duy nhất (`UnifiedPredictionHero` — hợp nhất `SystemPredictionCard` + chế độ Replay + chế độ What-If):**
   - **Trường hợp A (`predictMode === "upcoming"` và `!whatIfDirty`):**
     - Hiển thị kết quả chính thức `4a` (`Nhận định chính từ hệ thống`): câu kết luận lớn, badge mức áp đảo, thanh xác suất 3 kết quả (`Chủ thắng / Hòa / Khách thắng`), **Tỷ số đại diện kết quả (`1 - 0`)** và **3 tỷ số khả dĩ nhất** (đồng bộ 1 chữ số thập phân). Ở chế độ `Chuyên sâu`, hiện thêm `λ` bàn thắng kỳ vọng (`1.68 – 1.13`), `ρ = -0.0351`, và metadata `variant/sha256`.
   - **Trường hợp B (`predictMode === "upcoming"` và `whatIfOpen` / `whatIfDirty`):**
     - Khi người dùng bấm nút **`"Thử giả định"`** (Vùng 4) và kéo thanh trượt, **chính khối kết quả này** chuyển sang hiển thị trực tiếp con số `Trước → Sau` từ `forecastApi.predict` (kèm badge màu hổ phách `"Đang xem kịch bản giả định — bấm Đặt lại gốc để về dự báo chính thức"`), thay vì sinh thêm một card `"Mô hình suy luận tương tác"` thứ hai gây mâu thuẫn số liệu.
   - **Trường hợp C (`predictMode === "replay"` — xem lại trận đã đá):**
     - Không gọi `4a` (tránh lỗi *"Chưa có nhận định"*); lấy dự đoán trước trận từ `forecastApi.getPredictions` (`81% / 15% / 5%`, tỷ số dự đoán `2-0`, `xG dự kiến`) đặt cạnh **Tỷ số thực tế (`0-1`)** và badge `Dự đoán đúng / Kết quả bất ngờ (Big Upset)`.

3. **Vùng 3 — `"Vì sao"` (`key_factors` + Độ tin cậy lịch sử):**
   - Tách phần `key_factors` (3 thanh yếu tố tác động chính + câu `Trong lịch sử 671 trận cùng mức tự tin...`) của `SystemPredictionCard` thành khối gọn ngay dưới Kết quả. Ở chế độ `replay`, hiển thị khối `Tín hiệu trước trận và kết quả thật` (từ `ActualPanel`).

4. **Vùng 4 — Cụm điều khiển `"Thử giả định"` (`WhatIfDrawerInline`):**
   - Đặt ngay cạnh/dưới góc phải Khối kết quả (chỉ hiện ở `predictMode === "upcoming"`). Mặc định thu gọn thành 1 nút `"Thử giả định (What-If)"`; bấm vào xổ ra 3 kịch bản nhanh + 6 thanh trượt + nút `"Đặt lại gốc"`.

5. **Vùng 5 — Bốn nhóm `<details>` gập sẵn ở `Phổ thông` (tự động `open` khi `audienceMode === "expert"`):**
   - *Cơ chế tải dữ liệu tiết kiệm:* Chỉ kích hoạt `tv6Api.getPrematch(...)` khi `audienceMode === "expert"`, hoặc `predictMode === "replay"`, hoặc khi người dùng mở bất kỳ nhóm nào trong các nhóm (5b, 5c, 5d).
   - **Nhóm 5a — `Ma trận tỷ số đầy đủ (7×7)`:**
     - Dùng lại `ScoreMatrixHeatmap.tsx` (bỏ lặp lại dải Top 3 đã đưa lên Vùng 2, hoặc giữ Top 6 bên trong ma trận; thêm 4 chỉ số dẫn xuất từ phân phối tỷ số: `≥3 bàn`, `2 đội cùng ghi bàn`, `Giữ sạch lưới nhà/khách`).
   - **Nhóm 5b — `So sánh hai đội (Phong độ · Cơ hội · Chiến thuật)` (`TeamComparisonAccordion.tsx` mới):**
     - Gộp phần thanh so sánh của `MatchupFeatureRadar.tsx` (7 chỉ số **5 trận** đầu vào mô hình), `TacticalMatchupPanel.tsx` (7 trục chiến thuật 0–100), `FormPanel.tsx` và `ChancesPanel.tsx` (phân tích **10 trận** xG bóng sống/bóng chết).
     - **Quy tắc chống mâu thuẫn số liệu:** Chia rõ 2 phân đoạn có tiêu đề ghi rõ cửa sổ mẫu (`"Đầu vào mô hình (5 trận gần nhất)"` vs `"Phân tích chuyên sâu (10 trận · Bóng sống & Bóng chết)"`), loại bỏ các hàng trùng lặp nguyên xi.
   - **Nhóm 5c — `Đội hình, Vắng mặt & Thể lực` (`SquadFitnessAccordion.tsx` mới):**
     - Gộp `LineupTacticsPanel.tsx` (`4b` đội hình 11 cầu thủ & `4c` sơ đồ chiến thuật), `AbsencePanel.tsx` (`% phút mất 5G`) và `RestPanel.tsx` (ngày nghỉ, mật độ 14/21 ngày). Loại bỏ bảng vắng mặt trùng lặp giữa `LineupTacticsPanel` và `AbsencePanel` (ưu tiên bảng có `% phút mất 5G` của `AbsencePanel` khi có dữ liệu lịch đấu, fallback về danh sách vắng mặt của `4b`).
   - **Nhóm 5d — `Đối đầu & Diễn biến theo hiệp` (`H2HTimelineAccordion.tsx` mới):**
     - Gộp `H2HPanel.tsx` (bỏ khối H2H trùng trong `MatchupFeatureRadar`, chỉ giữ biểu đồ cột hiệu số H2H nếu cần + scatter xG H2H + HLV gặp HLV + sơ đồ quen dùng), `HalftimePanel.tsx` (kịch bản dẫn/hòa/thua H1 trên 2 mùa gần nhất — bỏ phần H1 trùng trong `TacticalMatchupPanel` để hết lệch `63%` vs `87%`), và `DisciplinePanel.tsx` (thẻ phạt & trọng tài).

6. **Vùng 6 — `ActualPanel` (`Kiểm chứng diễn biến thực tế sau trận`):**
   - Chỉ render khi `predictMode === "replay"` và trận đấu có `data.actual` (hiển thị thống kê trận thật: sút, xG Understat, phạt góc, lỗi, thẻ vàng/đỏ).

---

### 4.2. TAB 2 — `Mùa giải` (`src/features/overview/LeagueOverviewView.tsx`)

- **Xóa bỏ:** Thanh 5 nút tag EDA đầu trang (`Khám phá EDA`, `Xu hướng mùa giải`...) và thanh `SegmentedControl` 3 sub-tab cũ (`race_sim` / `club_strength` / `eda_history`).
- **Màn hình chính của Tab `Mùa giải` (`!clubProfileOpen`):**
  1. **Dải KPI mùa giải (`RuledKpiStrip`):** Giữ 3 KPI của mùa đang chọn (`Số trận`, `Bàn thắng TB/trận`, `Đội dẫn đầu`) — bỏ KPI thứ 4 (`Toàn mẫu 27 mùa: 9.920`) chuyển sang Tab `Khám phá dữ liệu`.
  2. **Bảng xếp hạng & Đường đua điểm số:**
     - `StandingsTable.tsx` (giữ nguyên Elo, xG5, 5 trận gần nhất và nút `Dự đoán` ngay trong bảng; bấm vào tên CLB hoặc dòng CLB sẽ đặt `selectedClub` và mở Hồ sơ CLB `clubProfileOpen = true`, cập nhật URL `/?tab=overview&club=Arsenal`).
     - `SeasonRaceChart.tsx` (chuỗi điểm/Elo/hiệu số qua từng vòng).
  3. **Khối Xác suất cuối mùa hợp nhất (`SeasonOutcomePanel` — gộp `SeasonSimulationPanel` + `RankProbabilityHeatmap`):**
     - Đặt trong **1 `dash-card` duy nhất** kèm badge ngày chốt mô phỏng (`02/12/2026` vs BXH `03/12/2026`), có `SegmentedControl` chuyển đổi tại chỗ giữa 2 góc nhìn:
       - **`Tóm tắt Vô địch / Top 4 / Trụ hạng`** (`SeasonSimulationPanel` bảng 20 đội + P10–P90).
       - **`Heatmap vị trí đầy đủ (20×20)`** (`RankProbabilityHeatmap`).
- **Ngăn kéo / Khung `Hồ sơ CLB` (`ClubProfileDrawerOrView` khi `clubProfileOpen === true` / `?tab=overview&club=...`):**
  - Có thanh ghim trên cùng: Dropdown chọn nhanh 20 CLB + nút `"← Quay lại Bảng xếp hạng"` + nút `"Dự đoán trận tới của CLB này →"`.
  - Gồm 3 khối cô đọng:
    1. **Thực lực thật vs May mắn & Phong cách thi đấu:** Gộp phần tóm tắt CLB đang chọn của `TrueStrengthPanel.tsx` (Hạng BXH vs Hạng thực lực thật + Dumbbell 20 CLB gập/mở) với `StyleProfilePanel.tsx` (trục `Trực diện ↔ Kiểm soát`, 13 chỉ số Z-score, đội tương đồng lịch sử).
    2. **Độ khó lịch 5 vòng sắp tới:** `ScheduleDifficultyPanel.tsx` (tự focus vào `selectedClub`).
    3. **Lịch sử sức mạnh Elo 27 mùa & So sánh đa CLB hợp nhất:** Tích hợp chế độ `"So sánh thêm tối đa 3 CLB"` của `ClubComparisonPanel.tsx` thẳng vào header của `HistoricalEdaCharts.tsx` (mặc định vẽ đường Elo 27 mùa của `selectedClub`; khi người dùng chọn thêm 1–3 CLB đối chiếu thì vẽ chồng lên chính biểu đồ đó, xóa khối `ClubComparisonPanel` đứng riêng ở đáy trang).

---

### 4.3. TAB 3 — `Độ tin cậy` (`src/features/evaluation/ModelTrustView.tsx` mới)

Gom toàn bộ câu trả lời cho *"Mô hình có đáng tin không?"* về một màn hình phẳng (không có sub-tab):

1. **Vùng 1 — Một Banner Kết luận & Cổng kiểm chứng duy nhất (`UnifiedTrustBanner.tsx`):**
   - Hợp nhất `ReadinessVerdictBadge` + `ModuleStatusGrid` (rút gọn dạng 6 chip trạng thái tính năng từ `ReadinessView`) + `TrackRecordGateCard` (`15/30` trận thực chiến đã có kết quả).
   - Hiển thị **1 kết luận tổng quát dễ đọc ngay dòng đầu**:
     - Nếu `verdict === "PASS"` và `resolved >= 30`: `"Đáng tin · Đủ kiểm chứng thực tế & dữ liệu đạt chuẩn"`
     - Hiện trạng (`PASS_WITH_WARNINGS`, `15/30` trận): `"Dùng tốt với lưu ý nhỏ · Kiểm định lịch sử 840 trận đạt 49,6% (thực chiến mới đang tích lũy 15/30 trận)"`
     - Kèm 1 link phụ duy nhất `"Xem chi tiết chất lượng dữ liệu & 7 lưu ý kỹ thuật →"` trỏ sang `/?tab=explore&sub=quality`.
2. **Vùng 2 — Hiệu năng cốt lõi (hiển thị cho cả `Phổ thông` và `Chuyên sâu`):**
   - Dải 4 KPI kiểm thử lịch sử `840` trận (`Tỷ lệ đoán đúng 49.6%`, `M4 tỷ số`, `Sai số bàn thắng`, `Tỷ lệ đoán trúng tỷ số 11.9%`).
   - `ModelComparisonChart.tsx` (`So sánh mô hình M0–M7 & Tỷ lệ tham chiếu thị trường`).
   - Hàng đôi (`grid-cols-1 xl:grid-cols-2`):
     - **Reliability Diagram** (tách riêng nửa biểu đồ hiệu chuẩn từ `CalibrationConfusionPanel.tsx`).
     - **Độ chính xác trượt 38 trận** (tách riêng nửa biểu đồ trượt từ `RollingGoalsPanel.tsx`) + bảng gọn `Độ ổn định qua 3 mùa Test`.
3. **Vùng 3 — Chẩn đoán Chuyên sâu (`audienceMode === "expert"` mở sẵn; ở `"Phổ thông"` gập gọn dưới 1 `<details>` `"Xem chẩn đoán chuyên sâu & danh sách 840 trận kiểm thử"`):**
   - **Confusion Matrix & Precision/Recall/F1** (nửa thứ hai tách từ `CalibrationConfusionPanel.tsx`) + **Bàn thắng TB: Dự đoán vs Thực tế** (nửa thứ hai tách từ `RollingGoalsPanel.tsx`).
   - `HypothesisForestChart.tsx` (kiểm định 9 giả thuyết `H1–H8 & H10`).
   - `SelectivePredictionChart.tsx` (Top-50% tự tin đạt `59.3%`) & `SlicedPerformanceChart.tsx` (hiệu năng theo giai đoạn vòng đấu & nhóm đội).
   - `PostProcessingChart.tsx` (`w_draw*`, `T*`) & `SignificanceDriftPanel.tsx` (trôi phân phối trượt 50 trận & Paired Bootstrap).
   - Card thu gọn `Live 4a (889 trận)` (từ `TrackRecordGateCard`).
   - `TestPredictionsTable.tsx` (`Khám phá 840 trận Test & Big Upset` — nút `"Xem chi tiết trận →"` điều hướng thẳng về `/?tab=predict&mode=replay&match=...`).

---

### 4.4. TAB 4 — `Khám phá dữ liệu` (`src/features/explore/DataExploreView.tsx` mới)

Đây là **tab duy nhất trên toàn sản phẩm có `SegmentedControl` 2 tab con**:

1. **Tab con 1 — `Mạng lưới CLB` (`?tab=explore&sub=network`):**
   - Giữ nguyên **100%** `NetworkView.tsx` (`ClubNetworkGraph` 46 CLB, `TopPageRankChart`, `SeasonTimeline`, `PageRankComparisonChart`, `NotableSeasonsPanel`, `RivalryBalancePanel`, `EraCards`, `SpearmanTrendChart`, `GraphConclusionsPanel`, cùng đồng bộ URL `club`, `view`, `pr_season`).
2. **Tab con 2 — `Chất lượng & EDA` (`?tab=explore&sub=quality`):**
   - **Phần A — Chất lượng dữ liệu (1 nhà duy nhất cho dữ liệu):**
     - Gộp `EdaDataQualityView.tsx` (4 KPI độ phủ + `Bản đồ độ phủ chỉ số theo mùa` + `EdaAnomaliesPanel`) với phần chi tiết kỹ thuật chuyển từ `ReadinessView.tsx` sang (`IssuesBoardTable.tsx` — bảng 7 vấn đề dữ liệu có bộ lọc, `ReadinessEvidenceCharts.tsx` — PSI & độ ổn định trục, và `ReadinessReportDetails` — đối chiếu `12/12` SHA-256 + `DataQualityView` quy trình xử lý gập gọn).
     - Bổ sung 1 dòng chú thích rõ sự khác biệt mẫu trận (`9.970` trận thô trong kho đối soát vs `9.920` trận hợp lệ 27 mùa vs `9.870` trận đồ thị) để xóa mâu thuẫn số đếm.
   - **Phần B — Khám phá dữ liệu bóng đá (EDA — giữ đủ 100% nội dung EDA theo yêu cầu):**
     - `EdaHighlights.tsx` (4 điểm nhấn lịch sử EPL) + bộ chọn phạm vi `Toàn bộ lịch sử` / `Mùa đang chọn`.
     - `SeasonEdaStory.tsx` (`Mùa nào có nhiều bàn thắng hơn?`, `Sân nhà có còn là lợi thế?`) & `ScoreDistributionEda.tsx` (`Phân phối tỷ số & tổng bàn`) — chuyển nguyên vẹn từ `overview › eda_history` cũ sang đây.
     - `EdaRelationships.tsx` (`Elo càng chênh, tỷ lệ thắng càng tách` & `Phong độ khi khống chế Elo`) + `EdaFeatureGroups.tsx` (`Chỉ số liên hệ với hiệu số bàn` & `EdaFeatureCatalogue` 95 trường).
     - Góc EDA theo CLB (`ClubPossessionEda.tsx` & `TacticalMapPanel.tsx` đặt trong nhóm khám phá lối chơi giải đấu, không làm nặng Hồ sơ CLB ở Tab 2).

---

## 5. Bảng Mapping Từng File trong `dashboard/frontend/src/`

| Nhóm | Đường dẫn File | Hành động | Mô tả thay đổi cụ thể |
|---|---|---|---|
| **Routing & Shell** | `src/app/phan-tich-truoc-tran/page.tsx` | **Sửa (Redirect)** | Thay render `Tv6PrematchView` bằng `redirect()` bảo toàn `match`, `home`, `away`, `tab=played` → `/?tab=predict&...` |
| | `src/app/page.tsx` | **Sửa** | Cập nhật `VALID_TABS` (`predict`, `overview`, `trust`, `explore`), thêm bộ ánh xạ tương thích ngược cho `tab=lab`, `tab=readiness`, `sub=eda_history`, `sub=club_strength`, `mode=replay` |
| | `src/stores/useDashboardStore.ts` | **Sửa** | Cập nhật `LabTab`, thêm `exploreSub`, `predictMode`, `clubProfileOpen`; giữ nguyên `persist` cho `theme` & `audienceMode` |
| | `src/components/layout/AppHeader.tsx` | **Sửa** | Đổi 4 nhãn tab thành `Dự đoán`, `Mùa giải`, `Độ tin cậy`, `Khám phá dữ liệu`; hiển thị chọn mùa ở `predict`, `overview` và `explore (quality)` |
| | `src/components/layout/StoryStepper.tsx` | **Sửa** | Cập nhật đích điều hướng 3 kịch bản sang `trust` và `predict (mode=replay)` |
| **Tab 1: Dự đoán** | `src/features/predictor/PredictorView.tsx` | **Sửa lớn** | Bố cục 6 vùng: Bộ chọn (Sắp đấu / Xem lại trận cũ), Khối kết quả hợp nhất + What-If tại chỗ, Vì sao (`key_factors`), nút Thử giả định, 4 `<details>` gập sẵn (mở ở `Chuyên sâu`), `ActualPanel` khi replay |
| | `src/features/system/SystemPredictionCard.tsx` | **Tách/Sửa** | Tách phần chọn 51 trận vào Vùng 1, phần Kết quả + Top 3 tỷ số vào Vùng 2 (nhận override khi `whatIfDirty`), phần `key_factors` vào Vùng 3 |
| | `src/features/predictor/TeamComparisonAccordion.tsx` | **Tạo mới** | Gộp thanh so sánh 5 trận (`MatchupFeatureRadar`), 7 trục (`TacticalMatchupPanel`), `FormPanel` & `ChancesPanel` (10 trận) với nhãn cửa sổ mẫu rõ ràng |
| | `src/features/predictor/SquadFitnessAccordion.tsx` | **Tạo mới** | Gộp `LineupTacticsPanel` (`4b/4c`), `AbsencePanel`, `RestPanel` (khử trùng danh sách vắng mặt) |
| | `src/features/predictor/H2HTimelineAccordion.tsx` | **Tạo mới** | Gộp `H2HPanel`, `HalftimePanel`, `DisciplinePanel` (khử trùng H2H & H1 hold rate với `predict`) |
| | `src/features/tv6/{Form,Chances,Absence,Rest,H2H,Halftime,Discipline,Actual}Panel.tsx` | **Giữ nguyên** | Tái sử dụng trực tiếp bên trong các accordion của Tab `Dự đoán` |
| | `src/features/tv6/Tv6PrematchView.tsx` | **Ngừng mount** | Logic fetch `tv6Api.getFixtures` / `tv6Api.getPrematch` chuyển sang hook `usePrematchData` dùng trong `PredictorView` |
| **Tab 2: Mùa giải** | `src/features/overview/LeagueOverviewView.tsx` | **Sửa lớn** | Bỏ 5 tag EDA & 3 sub-tab; gộp `SeasonSimulationPanel` + `RankProbabilityHeatmap` bằng 1 toggle; mở Hồ sơ CLB theo `clubProfileOpen` (`?tab=overview&club=...`) |
| | `src/features/overview/HistoricalEdaCharts.tsx` | **Sửa** | Tích hợp chế độ `"So sánh tối đa 4 CLB"` (từ `ClubComparisonPanel`) ngay trên biểu đồ lịch sử Elo |
| | `src/features/overview/StandingsTable.tsx` | **Sửa nhẹ** | Bấm dòng/tên CLB mở Hồ sơ CLB ngay trong Tab `Mùa giải` (`?tab=overview&club=...`); gỡ các nút nhảy thừa sang `readiness` |
| **Tab 3: Độ tin cậy** | `src/features/evaluation/ModelTrustView.tsx` | **Tạo mới** | View chính của Tab `Độ tin cậy`: Banner cổng hợp nhất + phần Phổ thông (`ModelComparison`, `Reliability`, `Rolling`) + phần Chuyên sâu/gập (`Confusion`, `Forest`, `Selective`, `Sliced`, `PostProcessing`, `Drift`, `TestPredictionsTable`) |
| | `src/features/evaluation/UnifiedTrustBanner.tsx` | **Tạo mới** | Gộp `ReadinessVerdictBadge` + 6 chip `ModuleStatusGrid` + `TrackRecordGateCard` (`15/30`) với 1 câu kết luận ngắn |
| | `src/features/evaluation/CalibrationConfusionPanel.tsx` | **Sửa nhẹ** | Thêm prop `mode?: "both" \| "reliability-only" \| "confusion-only"` để tách Reliability lên tầng trên và Confusion Matrix xuống tầng `Chuyên sâu` |
| | `src/features/evaluation/RollingGoalsPanel.tsx` | **Sửa nhẹ** | Thêm prop `mode?: "both" \| "rolling-only" \| "goals-only"` để tách Độ chính xác trượt lên tầng trên và Bàn thắng TB xuống tầng `Chuyên sâu` |
| | `src/features/evaluation/TestPredictionsTable.tsx` | **Sửa nhẹ** | Đổi link `"Xem chi tiết trận →"` trỏ thẳng tới `/?tab=predict&mode=replay&match=...` (không đi vòng qua `/phan-tich-truoc-tran`) |
| **Tab 4: Khám phá** | `src/features/explore/DataExploreView.tsx` | **Tạo mới** | View chính của Tab `Khám phá dữ liệu` với `SegmentedControl` 2 tab con: `network` (`NetworkView`) và `quality` (Chất lượng dữ liệu + toàn bộ EDA) |
| | `src/features/network/NetworkView.tsx` | **Giữ nguyên** | Giữ nguyên 100% đồ thị 46 CLB, PageRank, Louvain và đồng bộ URL |
| | `src/features/readiness/{IssuesBoardTable,ReadinessEvidenceCharts,ReadinessGateBanner}.tsx` | **Giữ & Tái gắn** | Chuyển vào phân khu `Chất lượng` trong `DataExploreView` |
| **Backend & Proxy** | `src/app/api/[...path]/route.ts`, `src/app/api/tv6/[...path]/route.ts`, `dashboard/backend/**` | **Giữ nguyên 100%** | Không thay đổi bất kỳ route proxy, schema hay logic backend/ML nào |

---

## 6. Thứ tự Thực hiện 4 Pha & Kiểm thử Nghiệm thu

### Thứ tự triển khai (mỗi pha build được độc lập, không làm gãy ứng dụng giữa chừng)
1. **Pha 1 — Khung điều hướng, Redirect URL & Tab `Dự đoán` (thay đổi lớn nhất):**
   - Cập nhật `useDashboardStore.ts`, `AppHeader.tsx`, `page.tsx` (kèm bộ chuyển đổi query cũ `lab`/`readiness`/`overview`), và redirect `/phan-tich-truoc-tran/page.tsx`.
   - Tái cấu trúc `PredictorView.tsx` (6 vùng, nối What-If vào Khối kết quả, chế độ `replay` với `ActualPanel`, 4 `<details>` gộp `tv6` lazy-load).
2. **Pha 2 — Tab `Độ tin cậy` (`ModelTrustView`):**
   - Tạo `UnifiedTrustBanner.tsx`, tách prop hiển thị cho `CalibrationConfusionPanel` & `RollingGoalsPanel`, phân tầng `Phổ thông` vs `Chuyên sâu`, nối `"Xem chi tiết trận →"` của `TestPredictionsTable` về `/?tab=predict&mode=replay&match=...`.
3. **Pha 3 — Tab `Mùa giải` (`LeagueOverviewView`):**
   - Gộp `SeasonSimulationPanel` + `RankProbabilityHeatmap` bằng 1 toggle, chuyển Hồ sơ CLB sang chế độ xem theo `?tab=overview&club=...`, tích hợp so sánh 4 đội vào biểu đồ lịch sử Elo.
4. **Pha 4 — Tab `Khám phá dữ liệu` (`DataExploreView`) & Kiểm toán hoàn thiện:**
   - Dựng 2 tab con (`Mạng lưới CLB` & `Chất lượng & EDA`), chuyển `IssuesBoardTable`, `ReadinessEvidenceCharts`, `SeasonEdaStory`, `ScoreDistributionEda` vào đúng nhà `Chất lượng & EDA`, cập nhật `StoryStepper.tsx`.
   - Chạy lại bộ kiểm chứng tự động (`tsc --noEmit`, `eslint`, `next build`, kiểm tra tương phản WCAG, chữ `≥ 12px`, vùng bấm `44×44px` trên `390px`, `0px` tràn ngang qua 6 độ rộng và kiểm tra toàn bộ link cũ redirect đúng).
