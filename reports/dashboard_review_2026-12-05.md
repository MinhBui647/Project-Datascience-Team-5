# Báo cáo Đánh giá Độc lập Dashboard — EPL Forecast Lab (`dashboard/`)

**Ngày đánh giá:** 2026-12-05  
**Đối tượng đánh giá:** `d:\2026.1\KHDL\Project-Datascience-Team-5\dashboard` (*EPL Forecast Lab*, chạy tại `http://localhost:3005`, backend `:8005`)  
**Dashboard tham khảo:** `D:\2026.1\QTDL&TQH\IT5425-Data-Management-Visualization` (*EPL Evidence Desk / PremX*, chạy tại `http://localhost:3000`)  
**Giả định bối cảnh (do các mục đầu vào để trống):**
- `[GIẢ ĐỊNH]` Vai trò của `QTDL&TQH`: **chuẩn chất lượng** về cách tổ chức chữ, giải thích thuật ngữ và kỷ luật phi nhân quả.
- `[GIẢ ĐỊNH]` Mục đích & người dùng chính (suy ra từ [README.md](file:///d:/2026.1/KHDL/Project-Datascience-Team-5/dashboard/README.md)): giúp người xem bóng đá phổ thông tra cứu dự báo trận Ngoại Hạng Anh (2000/01–2026/27) và giúp giảng viên/nhóm KHDL kiểm chứng độ tin cậy mô hình (`M3`, `M4`, `H1–H8 & H10`).

---

## 1. Kết luận nhanh

1. **Quá nhiều chữ không?** **Có ở 4/7 màn hình** (persona mặc định `Phổ thông`). Ngưỡng hiệu chỉnh từ tham khảo là **528 từ** (1,5× median 352 từ của 4 trang chính ở `QTDL&TQH`): `lab&sub=quality` (**1.409 từ**, 28 khối văn xuôi >20 từ), `predict` (**966 từ**; ước lượng ~874 từ nếu trừ `<option>` ẩn và băng chuyền 51 trận), `overview` (**930 từ**) và `lab&sub=performance` (**892 từ**) đều vượt xa chuẩn. Ngược lại, tab `readiness` (**46 từ**) lại **thiếu chữ cần thiết** khi thu gọn hết lý do trạng thái. `[XÁC NHẬN]`
2. **Mức độ "AI slop": Trung bình.** Có **10 phát hiện xác nhận** (2 Cao, 6 Trung bình, 2 Thấp) và **1 mục NGHI NGỜ**. Nặng nhất là sự mâu thuẫn thông điệp ngay đầu trang Dự đoán (*"Trận cân bằng, khó đoán"* cạnh nhãn *"Nghiêng về Arsenal"* và 50%/25%/25%), lỗi câu cứng Calibration (*"60% → ~6/10"* trong khi thực tế cửa chủ nhà ở hai bin kề 60% chỉ đạt 46,5% và 57,1%), và việc lạm dụng nhãn `"AI"` cho mô hình Logistic Regression + mẫu câu `if/else` trong [briefing.ts](file:///d:/2026.1/KHDL/Project-Datascience-Team-5/dashboard/frontend/src/lib/briefing.ts). Tuy nhiên, phần lớn nhận định số liệu được tính thật từ dữ liệu và không có emoji/gradient/glassmorphism. `[XÁC NHẬN]`
3. **Khoảng cách so với `QTDL&TQH`:** Dự án có lợi thế riêng về tương tác dự đoán & What-If cho fan, nhưng thua tham khảo ở 3 điểm cốt lõi: (i) **tiêu đề dài** (7,0–11,0 từ vs 4,9 từ) và thiên về câu hỏi thay vì kết luận một dòng; (ii) **kỷ luật ngôn ngữ** (còn từ nhân quả *"chứng minh"*, *"nhờ"*, khẩu hiệu *"Dứt điểm sát thủ"*, trong khi tham khảo chặn cứng bằng regex); (iii) **hệ thống cảnh báo dữ liệu** (`QTDL&TQH` tách 2 lớp *Bình dân / Kỹ thuật* qua `TermHelp` + `CaveatPill` gọn ở đầu trang; dự án trộn nhiều đoạn giải thích 30–50 từ ngay dưới từng card). `[XÁC NHẬN]`
4. **Độ tin cậy và giới hạn:** Các kết luận về chữ, số liệu, và màn hình đầu (1440×900) là `[XÁC NHẬN]` qua đo DOM và đối chiếu `clean/` + API `:8005`. Phần dưới màn hình đầu của một số tab (`overview`, `lab&sub=diagnostics`, `lab&sub=quality`) chỉ xem được qua số đo DOM và mã nguồn, chưa đọc ảnh cuộn đầy đủ. `[XÁC NHẬN]`

---

## 2. Phạm vi và phương pháp

### Đã kiểm tra
- **Bản render thực tế (viewport 1440×900):**
  - Tham khảo (`http://localhost:3000`): 4 trang chính `/`, `/clubs`, `/health`, `/tong-ket`, cộng `/verify` (chuyển hướng về `/clubs#phan-tich`) và trạng thái mở drawer `Bản tin` (`/?state=story_brief`). Lưu số đo tại `measure_ref.json`.
  - Dự án (`http://localhost:3005`): 7 màn hình ở persona mặc định **`Phổ thông`** (`?tab=predict`, `?tab=overview`, `?tab=readiness`, `?tab=lab&sub=performance`, `?tab=lab&sub=diagnostics`, `?tab=lab&sub=network`, `?tab=lab&sub=quality`), cộng `?tab=predict` ở persona **`Chuyên sâu`** và trạng thái mở `Kể chuyện` bước 1 (`story_mode_step1`). Lưu số đo tại `measure_proj.json`.
- **Ảnh chụp màn hình đã đọc trực tiếp:** `predict` (màn đầu + phần biểu đồ dưới + `Chuyên sâu` + `Kể chuyện`), `overview`, `readiness`, `lab_performance`, `lab_diagnostics`, `lab_network` (màn đầu + phần dưới), `lab_quality`, và tham khảo (`/`, `/clubs`, drawer `Bản tin`).
- **Mã nguồn & dữ liệu gốc:** đối chiếu các file `.tsx/.ts` trong `dashboard/frontend/src/`, service trong `dashboard/backend/app/services/`, [matches.csv](file:///d:/2026.1/KHDL/Project-Datascience-Team-5/clean/matches.csv) (9.920 trận, 27 mùa 2000/01–2026/27, 46 CLB), [predictions_test.csv](file:///d:/2026.1/KHDL/Project-Datascience-Team-5/clean/modeling_outputs/predictions_test.csv) (840 trận Test), [test_metrics.csv](file:///d:/2026.1/KHDL/Project-Datascience-Team-5/clean/modeling_outputs/test_metrics.csv), [hypothesis_tests.csv](file:///d:/2026.1/KHDL/Project-Datascience-Team-5/clean/modeling_outputs/hypothesis_tests.csv) và các API `http://localhost:8005/api/v1/*`.

### Lưu ý phương pháp đo và giới hạn
1. Worker trình duyệt không hỗ trợ `page.evaluate`, nên đoạn JS đo được thực thi bằng truy vấn locator tương đương của Playwright (`innerText`, `allInnerTexts`, `count`) trên `main`.
2. Trên màn hình `predict`, `innerText` của `main` đếm cả danh sách `<option>` của 2 hộp chọn đội (2 khối 29 và 28 từ, bị gộp thành khối 51 từ) và văn bản băng chuyền 51 trận sắp đá (khối 35 từ). Vì vậy bảng A ghi **cả số đo thô** lẫn **số khối văn xuôi >20 từ** (8 khối thay vì 12) và ước lượng số từ sau khi trừ dropdown/băng chuyền (~874 từ). `[SUY LUẬN]`
3. Trang cuộn bên trong container nên ảnh chụp `fullPage` của dự án chỉ lấy được phần viewport đầu; các biểu đồ phía dưới ở `overview`, `lab_diagnostics`, `lab_quality` được kiểm chứng qua số đo DOM và mã nguồn `.tsx`.
4. Trạng thái `git status` của repo dự án: **không sửa bất kỳ file nào** của mã nguồn hai dự án; chỉ tạo báo cáo này và 4 ảnh minh họa trong `reports/dashboard_review_img/`.

### Hồ sơ chuẩn từ `QTDL&TQH` (Bước 1)

Loại `/verify` (chuyển hướng trùng `/clubs#phan-tich`) và trạng thái mở drawer `Bản tin` (`/?state=story_brief` — là điểm yếu về độ dài của chính tham khảo: **798 từ**, **14 khối >20 từ**, 0 biểu đồ, TB tiêu đề **10,8 từ**). Từ 4 route chính của `QTDL&TQH`:

| Route tham khảo | Tổng từ | Khối >20 từ | TB từ tiêu đề | Biểu đồ | Bảng | Từ / biểu đồ *(ước lượng)* |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| `/` (Tổng quan) | 418 | 2 | 5,0 | 8 | 1 | 52,2 |
| `/clubs` (Hồ sơ CLB) | 697 | 1 | 4,0 | 6 | 2 | 116,2 |
| `/health` (Sức khỏe dữ liệu) | 286 | 3 | 4,6 | 2 | 0 | 143,0 |
| `/tong-ket` (Tổng kết mùa) | 118 | 0 | 6,0 | 0 | 0 | — |
| **Trung bình / Trung vị chuẩn** | **379,8 / 352,0** | **1,5 / 1,5** | **4,9 / 4,8** | **4,0 / 4,0** | — | **103,8** *(trung bình 3 trang có chart)* |

- **Ngưỡng hiệu chỉnh cho phần A:** đặt ngưỡng cảnh báo "quá nhiều chữ" = **> 528 từ/trang** (`1,5 × 352`), **> 3 khối >20 từ**, tiêu đề **> 7 từ**. *(Ghi chú: đây là ngưỡng do reviewer đặt căn cứ trên trung vị của `QTDL&TQH`.)*
- **Cách `QTDL&TQH` tổ chức chữ:** Tiêu đề ngắn gọn (4–6 từ), đặt biểu đồ lên đầu, dùng 1 dòng caveat/trạng thái ngắn thay cho đoạn văn giải thích; thuật ngữ khó đưa vào popover `TermHelp` 2 lớp (`plainTitle` + `quickRead` + `technicalNote`) ở [TermHelp.tsx](file:///D:/2026.1/QTDL&TQH/IT5425-Data-Management-Visualization/frontend/src/components/ui/TermHelp.tsx), và dùng `CaveatPill` ở [CaveatPill.tsx](file:///D:/2026.1/QTDL&TQH/IT5425-Data-Management-Visualization/frontend/src/components/ui/CaveatPill.tsx).

![Màn hình chuẩn tham khảo / và màn hình Dự đoán dự án](./dashboard_review_img/ref_home.png)
![Màn hình Dự đoán của dự án ở chế độ Phổ thông](./dashboard_review_img/proj_predict.png)

---

## 3. Kết quả A — Text Density Audit (Có quá nhiều chữ không?)

### Bảng đo theo từng màn hình của dự án

| Màn hình (persona) | Tổng từ | Khối >20 từ *(văn xuôi / thô)* | TB từ tiêu đề | Biểu đồ / Bảng | Từ / biểu đồ *(ước lượng)* | "Thời gian tới ý chính" *(ước lượng)* | Chữ trùng lặp đáng chú ý | Vượt chuẩn (528 từ)? |
| :--- | ---: | ---: | ---: | ---: | ---: | :--- | :--- | :--- |
| `?tab=predict` (`Phổ thông`) | 966 *(~874 sau trừ select/băng chuyền)* | 8 / 12 | 7,0 | 3 / 0 | 322,0 | ~65 từ + 3 dải bộ lọc trước thẻ *Nhận định* | Tiêu đề *Trận cân bằng* cạnh badge *Nghiêng về Arsenal*; 2 thẻ mô hình song song khi mở What-If | **Vượt 1,83×** |
| `?tab=predict` (`Chuyên sâu`) | 1.234 | 8 / 12 | 7,2 | 3 / 0 | 411,3 | ~75 từ + thanh Sandbox trước thẻ *Nhận định* | Có cả 2 thẻ dự đoán (`final_models.joblib` và `SystemPredictionCard`) cùng trang | **Vượt 2,34×** |
| `?tab=overview` (`Phổ thông`) | 930 | 5 / 5 | 7,6 | 2 / 2 | 465,0 | ~35 từ (header + dải 4 KPI) tới BXH | Nhãn ngày *"Dữ liệu tính đến 2026-12-02"* lặp 3 lần liên tiếp ở phần Monte Carlo | **Vượt 1,76×** |
| `?tab=readiness` (`Phổ thông`) | 46 | 0 / 0 | 3,0 | 0 / 0 | — | ~10 từ (2 nhóm *Dùng được 3 / Có điều kiện 3*) | Không có chữ lặp, nhưng **thiếu** lý do vì sao 3 mục bị gắn *Có điều kiện* khi chưa mở | **Thiếu chữ cần** |
| `?tab=lab&sub=performance` | 892 | 7 / 7 | 9,7 | 5 / 3 | 178,4 | ~80 từ (qua hộp *Cổng Kiểm chứng* 15/30) mới tới KPI 840 trận | *"xem độ chính xác trên bộ/tập kiểm định lịch sử ở ngay bên dưới"* lặp 2 lần liền nhau | **Vượt 1,69×** |
| `?tab=lab&sub=diagnostics` | 391 | 0 / 0 | 11,0 | 4 / 0 | 97,8 | ~25 từ (4 KPI Top-50%, Hòa, T*, Bootstrap) | Tiêu đề biểu đồ dài (10–13 từ), không có khối >20 từ | Đạt lượng từ |
| `?tab=lab&sub=network` | 593 | 4 / 4 | 9,5 | 3 / 2 | 197,7 | ~45 từ tới biểu đồ Forest Plot H2–H8 & H10 | Hộp chú thích H1 `-0.0947` nằm trên biểu đồ và lặp lại trong bảng ngay dưới | Vượt nhẹ (1,12×) |
| `?tab=lab&sub=quality` | 1.409 | 28 / 29 | 9,1 | 7 / 0 | 201,3 | ~30 từ tới 4 thẻ câu hỏi EDA đầu trang | 2 câu giải thích *"Khi chỉ số này cao hơn..."* gần như giống hệt nhau (chỉ đổi *cao hơn/thấp hơn*) | **Vượt 2,67×** |

### Chữ CẦN vs Chữ THỪA — Danh sách khối chữ cần xử lý

| Vị trí (`file:dòng`) | Số từ | Phân loại | Lý do & hành động cụ thể |
| :--- | ---: | :--- | :--- |
| `lab&sub=performance` — Mô tả trang + hộp Cổng kiểm chứng ([AnalyticsLabView.tsx:61](file:///d:/2026.1/KHDL/Project-Datascience-Team-5/dashboard/frontend/src/features/lab/AnalyticsLabView.tsx#L61), [TrackRecordGateCard.tsx:372](file:///d:/2026.1/KHDL/Project-Datascience-Team-5/dashboard/frontend/src/features/system/TrackRecordGateCard.tsx#L372)) | 28 + 31 | **Rút gọn** | Lặp ý *"xem độ chính xác… ở ngay bên dưới"* 2 lần. **Bản rút gọn cho dòng dưới thanh tiến độ:** `"Đang tích lũy 15/30 trận live có kết quả trước khi mở công bố tỷ lệ đúng."` (16 từ). |
| `lab&sub=performance` — Giải thích vì sao chọn M3 ([EvaluationView.tsx:97](file:///d:/2026.1/KHDL/Project-Datascience-Team-5/dashboard/frontend/src/features/evaluation/EvaluationView.tsx#L97)) | 52 | **Chuyển thành `TermHelp` / Rút gọn** | Đoạn giải thích chọn M3 trên Dev dài 52 từ chắn giữa KPI và biểu đồ. **Bản rút gọn (20 từ):** `"M3 được chốt trên tập Dev (Log Loss 1,0118) để tránh chọn theo Test; M4 dùng riêng cho ma trận tỷ số."` |
| `overview` — 3 khối ngày Monte Carlo ([LeagueOverviewView.tsx:275](file:///d:/2026.1/KHDL/Project-Datascience-Team-5/dashboard/frontend/src/features/overview/LeagueOverviewView.tsx#L275)) | 28 + 23 + 26 | **Giữ cảnh báo lệch ngày, Xoá lặp** | **Giữ** cảnh báo *"Mô phỏng tính đến 2026-12-02, BXH đến 2026-12-03"* (chữ CẦN về thời điểm cập nhật). Xoá 2 nhãn ngày lặp lại ngay dưới cùng một card. |
| `lab&sub=quality` — 2 đoạn giải thích xanh/tím đối xứng (`EdaFeatureGroups`) | 36 + 36 | **Rút gọn gộp 1 dòng** | Hai đoạn dài 36 từ chỉ khác đúng 1 chữ (*cao hơn / thấp hơn*). **Bản rút gọn (18 từ):** `"Thanh xanh: cùng chiều hiệu số bàn nhà–khách; thanh tím: ngược chiều (chỉ phản ánh xu hướng trong mẫu, không phải mọi trận)."` |
| `lab&sub=quality` — Giải thích phương pháp đếm tương quan ([EdaFeatureGroups.tsx:166](file:///d:/2026.1/KHDL/Project-Datascience-Team-5/dashboard/frontend/src/features/lab/EdaFeatureGroups.tsx#L166)) | 31 | **Chuyển thành tooltip `(?)`** | Chi tiết kỹ thuật *"Nhãn H/D/A và chuỗi W/D/L không được gán mã số thứ tự..."* là chữ CẦN cho KHDL nhưng làm nặng màn hình đọc nhanh → đưa vào popover `?`. |
| `lab&sub=quality` — Các đoạn ghi rõ cỡ mẫu & cảnh báo nhân quả ([EdaHighlights.tsx](file:///d:/2026.1/KHDL/Project-Datascience-Team-5/dashboard/frontend/src/features/lab/EdaHighlights.tsx), [EdaRelationships.tsx](file:///d:/2026.1/KHDL/Project-Datascience-Team-5/dashboard/frontend/src/features/lab/EdaRelationships.tsx)) | 24–50 | **Giữ (rút nhẹ câu thừa)** | Chữ CẦN: *"Chỉ 4.664/9.920 trận có xG; ô trống ≠ 0"*, *"chiếm 21,1% số trận"*, *"chưa cho biết nguyên nhân"*. Không đề xuất xoá các cảnh báo chất lượng dữ liệu này. |
| `predict` — Chú thích 3 gạch đầu dòng chiến thuật ([tactical_service.py:474](file:///d:/2026.1/KHDL/Project-Datascience-Team-5/dashboard/backend/app/services/tactical_service.py#L474)) | 31 + 44 + 46 | **Xoá hoặc rút gọn** | Đọc lại nguyên các điểm `66/100 vs 70/100` đã vẽ ngay trên biểu đồ bướm bên trên → chữ trùng lặp 100% với chart. **Đề xuất:** giữ 1 dòng nhận định H2H (chỉ số này không có trên chart riêng), xoá 2 gạch đầu dòng lặp điểm `/100`. |
| `readiness` — Màn hình Kiểm tra dữ liệu ([ReadinessView.tsx](file:///d:/2026.1/KHDL/Project-Datascience-Team-5/dashboard/frontend/src/features/readiness/ReadinessView.tsx)) | 46 | **Bổ sung chữ CẦN** | Đang ẩn hết lý do của 3 mục *Có điều kiện* (*Sức mạnh đội bóng, Lối chơi, Theo dõi dự đoán*). Nên hiển thị 1 dòng tóm tắt lý do (vd *"15/30 trận đủ ngưỡng công bố"*) cạnh tiêu đề mỗi dòng trước khi bấm mở. |

![Trang EDA & Kiểm định dữ liệu (1.409 từ, 28 khối văn xuôi >20 từ)](./dashboard_review_img/proj_lab_quality.png)

---

## 4. Kết quả B — AI Slop Audit

**Quy tắc đánh giá mức slop tổng thể (đặt trước):** `Cao` nếu ≥ 2 phát hiện mức Cao hoặc ≥ 6 mức Trung bình; `Trung bình` nếu có 1 Cao hoặc ≥ 3 Trung bình; `Thấp` nếu ít hơn.  
**Kết quả đếm:** 2 Cao, 6 Trung bình, 2 Thấp (cùng 1 NGHI NGỜ). Theo quy tắc trên, **mức slop tổng thể thực tế ở ngưỡng Trung bình–Cao**; vì chỉ 2 phát hiện Cao (trong đó 1 nằm trong Story Mode không hiện mặc định, 1 nằm ngay màn hình chính Dự đoán), đánh giá tổng thể là **Trung bình (tiệm cận Cao)**.

### Bảng phát hiện

| ID | Nhóm | Vị trí (trang, thành phần) | Trích nguyên văn / mô tả | Phép thử không qua | Mức độ | Cách sửa cụ thể (kèm câu thay thế số thật) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **B-01** | B2 | `?tab=predict` (`Phổ thông`), thẻ chính ([SystemPredictionCard.tsx:523](file:///d:/2026.1/KHDL/Project-Datascience-Team-5/dashboard/frontend/src/features/system/SystemPredictionCard.tsx#L523), `m4a_match.py:343`) | Tiêu đề lớn: `"Trận cân bằng, khó đoán"`, đặt ngay dưới badge `"Nghiêng về Arsenal"` và thanh xác suất `50% / 25% / 25%` (`p_home=0.4979`). Cùng lúc, khi bật `Chuyên sâu`, khối `final_models.joblib` ngay phía trên ghi `"Arsenal nhỉnh hơn nhờ điểm tựa sân nhà (51.5% thắng)"`. `[XÁC NHẬN]` | **Kiểm chứng** (thông điệp tự mâu thuẫn trong cùng một card) | **Cao** | Đổi nhãn badge theo `conclusion`: khi `confidence < threshold` (hiện badge `"Cân bằng / Dưới ngưỡng chắc"` thay vì `"Nghiêng về Arsenal"`). Với `p_home=49.8%` vs `p_away=25.2%`, câu rõ ràng là: `"Arsenal nhỉnh hơn về xác suất (50% vs 25%) nhưng chưa đạt ngưỡng chắc tay của hệ thống."` |
| **B-02** | B2 | `?tab=lab&sub=performance` ([CalibrationConfusionPanel.tsx:214](file:///d:/2026.1/KHDL/Project-Datascience-Team-5/dashboard/frontend/src/features/evaluation/CalibrationConfusionPanel.tsx#L214)) và `StoryStepper.tsx:126` | `"Khi AI dự báo xác suất 60%, các đội thắng thực tế khoảng 6/10 trận."` `[XÁC NHẬN]` | **Kiểm chứng** + **Hoán đổi** (câu viết cứng, không cập nhật theo số liệu) | **Cao** | Đối chiếu API `/api/v1/evaluation/summary` (`reliability`): ở cửa Chủ nhà (`H`), bin `0.55` (`mean_pred 54.6%`, n=159) thực tế chỉ thắng **46,5%**; bin `0.65` (`mean_pred 65.0%`, n=98) thực tế thắng **57,1%** (đều thấp hơn mức báo ~8 điểm %; chỉ cửa Khách bin `0.55` đạt 58,7%, n=63). **Thay bằng câu tính động từ `reliability`:** `"Sai lệch hiệu chuẩn TB 3,9%: ở ngưỡng dự báo 55–65%, đội chủ nhà thắng thực tế 46,5–57,1% (hơi lạc quan hơn đường chuẩn)."` |
| **B-03** | B4 | Toàn app: Header, `lab`, `predict`, `StoryStepper` ([AppHeader.tsx:30](file:///d:/2026.1/KHDL/Project-Datascience-Team-5/dashboard/frontend/src/components/layout/AppHeader.tsx#L30), [PredictorView.tsx:331](file:///d:/2026.1/KHDL/Project-Datascience-Team-5/dashboard/frontend/src/features/predictor/PredictorView.tsx#L331), [PredictorView.tsx:945](file:///d:/2026.1/KHDL/Project-Datascience-Team-5/dashboard/frontend/src/features/predictor/PredictorView.tsx#L945)) | Gắn nhãn `"AI"` ở ≥25 vị trí (*"Độ tin cậy AI"*, *"Mô hình AI thể thao"*, *"Nhận định nhanh từ AI"*, *"AI tổng hợp..."*). Kiểm tra [final_models.joblib](file:///d:/2026.1/KHDL/Project-Datascience-Team-5/dashboard/backend/app/services/predictor_service.py) và [briefing.ts:35-234](file:///d:/2026.1/KHDL/Project-Datascience-Team-5/dashboard/frontend/src/lib/briefing.ts#L35-L234): mô hình là Logistic Regression + Dixon–Coles Poisson, còn `"Nhận định AI"` là hàm `if/else` ghép chuỗi tĩnh. `[XÁC NHẬN]` | **Hoán đổi** + **Kiểm chứng** (gán nhãn AI phóng đại bản chất thống kê/template) | **Trung bình** | Đổi thành thuật ngữ chính xác: `"Mô hình thống kê"` / `"Độ tin cậy mô hình"` / `"Tóm tắt tự động từ xác suất"`. |
| **B-04** | B1/B2 | `StoryStepper.tsx` — Kịch bản 1 & 2 ([StoryStepper.tsx:86](file:///d:/2026.1/KHDL/Project-Datascience-Team-5/dashboard/frontend/src/components/layout/StoryStepper.tsx#L86), `132`) | `"Kiểm định khoa học (H4 & H10) chứng minh dữ liệu đối đầu & đồ thị mạng lưới trùng lặp với chỉ số sức mạnh Elo"` và `"chứng minh Elo, phong độ 5 trận và xG mới thực sự giúp giảm sai số"`. `[XÁC NHẬN]` | **Kiểm chứng** (trong [hypothesis_tests.csv](file:///d:/2026.1/KHDL/Project-Datascience-Team-5/clean/modeling_outputs/hypothesis_tests.csv), `H4` có verdict `"not enough evidence"`, `delta=+0.0002`, CI `[-0.0010, +0.0015]` — không có kết luận "chứng minh trùng lặp", chỉ là không đủ bằng chứng giảm Log Loss) | **Trung bình** | Sửa theo chuẩn phi nhân quả: `"Kiểm định (H4 & H10) chưa thấy bằng chứng thêm H2H hay đặc trưng mạng lưới giúp giảm Log Loss ngoài Elo và phong độ (H4: Δ=+0,0002; H10: Δ=+0,0008)."` |
| **B-05** | B2 | `StoryStepper.tsx` — Kịch bản 3 bước 4 (`covid_shock`) | `"Khi khán giả trở lại, lợi thế sân nhà phục hồi ổn định"` `[XÁC NHẬN]` | **Kiểm chứng** (tính từ [matches.csv](file:///d:/2026.1/KHDL/Project-Datascience-Team-5/clean/matches.csv): chênh lệch H−A sau COVID là `2021/22: +8,9%`, `2022/23–2023/24` cao hơn, nhưng `2024/25: +6,1%` — thấp thứ 2 trong 27 mùa — không "ổn định") | **Trung bình** | **Câu thay thế:** `"Sau 2020/21 (-2,4%), chênh lệch chủ–khách trở lại dương (+6,1% ở 2024/25; +12,6% ở 2025/26) nhưng vẫn biến động giữa các mùa."` |
| **B-06** | B1/B2 | `StoryStepper.tsx` bước 1 COVID & [briefing.ts:60](file:///d:/2026.1/KHDL/Project-Datascience-Team-5/dashboard/frontend/src/lib/briefing.ts#L60), [124](file:///d:/2026.1/KHDL/Project-Datascience-Team-5/dashboard/frontend/src/lib/briefing.ts#L124) | `"đội chủ nhà mất đi áp lực khán đài — nhiều CLB lớn sa sút bất thường ngay trên sân nhà"`; `"nhờ điểm tựa sân nhà"`; `"ưu thế tâm lý (~+65 điểm sức mạnh quy đổi)"`. `[XÁC NHẬN]` | **Kiểm chứng** (suy diễn nguyên nhân tâm lý từ một hằng số cộng `+65` trong công thức Elo) | **Trung bình** | **Sửa:** `"mùa 2020/21 không khán giả ghi nhận tỷ lệ chủ thắng giảm còn 37,9% so với TB 46,0% các mùa còn lại"`; thay `"ưu thế tâm lý"` bằng `"tham số lợi thế sân nhà mặc định (+65 Elo trong mô hình)"`. |
| **B-07** | B1 | `?tab=predict` — Nhãn chiến thuật ([tactical_service.py:390-406](file:///d:/2026.1/KHDL/Project-Datascience-Team-5/dashboard/backend/app/services/tactical_service.py#L390-L406)) | Các chip kiểu giật tít báo chí: `"MCI: Dứt điểm sát thủ"`, `"ARS: Pháo đài sân nhà"`, `"H2H Mưa bàn thắng"`, `"Chân gỗ / Phung phí"`, `"Yếu bóng vía xa nhà"`. `[XÁC NHẬN]` | **Hoán đổi** + giọng khẩu hiệu | **Trung bình** | Đổi thành nhãn định lượng ngắn gọn kèm ngưỡng: `"Dứt điểm hiệu quả (≥70/100)"`, `"Sân nhà tốt"`, `"H2H ≥3 bàn/trận (TB 3,41)"`. |
| **B-08** | B1/B3 | `?tab=lab&sub=performance` & `diagnostics` — Tiêu đề phụ trợ (`AnalyticsLabView.tsx`, `EvaluationView.tsx`) | Nhiều tiêu đề dài kiểu câu hỏi tiếp thị: `"Xác suất AI báo có đáng tin không?"`, `"Yếu tố bóng đá nào thực sự giúp AI đoán đúng hơn?"`, `"Càng chắc tay, càng ít sai"`. `[XÁC NHẬN]` | **Hoán đổi** (dán sang bất kỳ dashboard dự đoán nào vẫn hợp) | **Thấp** | Đổi thành tiêu đề kết luận mang số: `"Hiệu chuẩn xác suất (ECE TB 3,9%)"`, `"Chỉ Elo (H1), Phong độ (H2), xG (H3) giảm Log Loss"`, `"Top-50% tự tin nhất: đúng 59,3% (so với 48,5% toàn bộ)"`. |
| **B-09** | B1 | `?tab=predict` (`Phổ thông`) — 2 gạch đầu dòng chiến thuật lặp số ([tactical_service.py:474](file:///d:/2026.1/KHDL/Project-Datascience-Team-5/dashboard/backend/app/services/tactical_service.py#L474)) | `"Hai đội có mức áp đảo khá tương đương (Arsenal: 66/100 vs Manchester City: 70/100)..."` nhắc lại đúng cặp số đã hiển thị trên biểu đồ ngang bên trên. `[XÁC NHẬN]` | **Xoá bỏ** (xoá đi không mất thông tin gì ngoài sự lặp lại) | **Thấp** | Xoá 2 gạch đầu dòng đầu, chỉ giữ câu tóm tắt H2H (3,41 bàn/trận, 70% ≥3 bàn) chưa có trên biểu đồ bướm. |
| **B-10** | B2 | `?tab=lab&sub=network` ([PageRankComparisonChart.tsx:112](file:///d:/2026.1/KHDL/Project-Datascience-Team-5/dashboard/frontend/src/features/network/PageRankComparisonChart.tsx#L112)) | `"Độ khớp thứ hạng đạt ~94%: đội mạnh trên bản đồ đối đầu gần như trùng khớp BXH cuối mùa"` — đối chiếu `/api/v1/network/graph`: `spearman_mean = 0.9367` (khớp), nhưng `spearman_min = 0.806`, và ở mùa 2025/26 đang hiển thị ngay bên dưới, Sunderland xếp `#7` BXH nhưng `#13` mạng lưới (lệch 6 bậc). `[XÁC NHẬN]` | **Kiểm chứng** (viết cứng `~94%` không đổi theo mùa đang chọn trong dropdown bên dưới) | **Trung bình** | Hiển thị Spearman thực của mùa đang chọn cạnh câu `TB 27 mùa = 0,94 (thấp nhất 0,81)`. |
| **NGHI NGỜ-01** | B2 | `?tab=predict` — Chỉ số `"Bản lĩnh tâm lý 10 vs 61/100"` ([TacticalMatchupPanel.tsx:70](file:///d:/2026.1/KHDL/Project-Datascience-Team-5/dashboard/frontend/src/features/predictor/TacticalMatchupPanel.tsx#L70)) | Trên màn hình mặc định (`Phổ thông`), tên `"Bản lĩnh tâm lý"` dễ hiểu lầm là chỉ số đo lường tâm lý cầu thủ; thực tế trong code lấy từ tỷ lệ giữ lợi thế dẫn H1 và ngược dòng (`lead_hold_pct`, `comeback_pct`), nhưng người dùng không thấy định nghĩa hoặc số trận mẫu khi chỉ xem bản 7 chiều. `[SUY LUẬN]` | Cần kiểm chứng | **Trung bình** | **Cách kiểm chứng:** kiểm tra số trận Arsenal bị dẫn/dẫn trước ở H1 trong 5 hoặc N trận gần nhất của `tactical_service.py` xem điểm `10/100` có bị méo vì cỡ mẫu nhỏ (1–2 trận) không, và hiện `(n trận)` + đổi tên thành `"Giữ lợi thế & Ngược dòng"`. |

### Chỗ làm tốt — đừng sửa nhầm
- **Không trang trí thừa:** `emoji = 0` trên cả 9 màn hình và toàn bộ mã nguồn `.tsx`; không có `gradient`, `backdrop-blur`, hay biểu đồ radar/donut/gauge vô nghĩa (tên file `MatchupFeatureRadar.tsx` nhưng thực tế vẽ biểu đồ thanh ngang + H2H line — đúng loại). `[XÁC NHẬN]`
- **Khối EDA ở `lab&sub=quality` ([EdaHighlights.tsx](file:///d:/2026.1/KHDL/Project-Datascience-Team-5/dashboard/frontend/src/features/lab/EdaHighlights.tsx)):** Ghi rõ mẫu (`9.120 trận / 24 mùa đủ dữ liệu`), tỷ lệ thiếu (`53,0%`), cảnh báo *"chưa cho biết nguyên nhân"*, và câu *"mùa 2020/21, tỷ lệ thắng của đội khách cao hơn 2,4 điểm phần trăm"* khớp chính xác với `-2,37` điểm % tính từ [matches.csv](file:///d:/2026.1/KHDL/Project-Datascience-Team-5/clean/matches.csv). `[XÁC NHẬN]`
- **Nhận định động theo số thật trong [briefing.ts](file:///d:/2026.1/KHDL/Project-Datascience-Team-5/dashboard/frontend/src/lib/briefing.ts) & số trận Story Mode:** Mọi con số tỷ lệ trong `briefing.ts` lấy trực tiếp từ `PredictResponse`; con số `66.6%` cho `Manchester City vs Tottenham` (`EPL_2024_2025_MCI_TOT`) khớp chính xác `p_home = 0.6662` trong [predictions_test.csv](file:///d:/2026.1/KHDL/Project-Datascience-Team-5/clean/modeling_outputs/predictions_test.csv). `[XÁC NHẬN]`

---

## 5. Kết quả C — So sánh với `QTDL&TQH`

| Tiêu chí | `QTDL&TQH` (bằng chứng) | Dự án (bằng chứng) | Khoảng cách | Hành động đề xuất |
| :--- | :--- | :--- | :--- | :--- |
| **Lượng chữ mỗi trang** | Trung bình **379,8 từ**, trung vị **352 từ** (4 trang chính); `/tong-ket` 118 từ; tối đa `/clubs` 697 từ. Drawer `Bản tin` 798 từ (điểm yếu). `[XÁC NHẬN]` | Trung vị **892 từ** (7 màn hình `Phổ thông`); `lab&sub=quality` **1.409 từ** (28 khối >20t); `predict` **966 từ** (`Chuyên sâu` 1.234 từ). `[XÁC NHẬN]` | **Lớn.** Chữ nhiều gấp **2,5×** theo trung vị, đặc biệt ở sub-tab EDA. | Cắt 30–40% đoạn diễn giải trùng biểu đồ; gộp câu lặp ở `lab&sub=quality`; chuyển chú thích kỹ thuật vào popover. |
| **Chọn loại biểu đồ** | Đường đua tích lũy (`/`, `/clubs`), dot-plot ANOM có dải biên bình thường, scatter outlier, dải T/H/B. Không radar/donut. `[XÁC NHẬN]` | Heatmap 7×7 và 20×20, butterfly 7 chiều (không dùng radar), forest plot CI 95% có tách H1, network graph + scatter PageRank. `[XÁC NHẬN]` | **Nhỏ.** Chọn loại biểu đồ hợp lý ở cả hai. | Giữ loại biểu đồ hiện tại; riêng `lab&sub=quality` nên ẩn bớt câu diễn giải dài dưới mỗi chart. |
| **Viết tiêu đề & insight** | TB **4,9 từ/tiêu đề** (4–6 từ). `/tong-ket` dùng tiêu đề kết luận: *"Manchester City vô địch mùa 2023-2024"*. Bộ lọc `sanitizeNonCausalText` chặn từ nhân quả (`ProtoAnalystTrajectory.tsx:117`). `[XÁC NHẬN]` | TB **7,0–11,0 từ/tiêu đề** (`lab&sub=diagnostics` **11,0 từ**). Nhiều tiêu đề câu hỏi (*"Xác suất AI báo có đáng tin không?"*) và còn từ *"chứng minh"*, *"nhờ"*. `[XÁC NHẬN]` | **Trung bình–Lớn.** Tiêu đề dài hơn 1,5–2× và thiếu kỷ luật phi nhân quả ở Story Mode. | Đổi tiêu đề dạng câu hỏi sang kết luận ngắn ≤7 từ gắn số; rà và thay toàn bộ *"chứng minh" / "nhờ"* bằng *"ghi nhận" / "tương ứng"*. |
| **Thứ bậc thông tin màn đầu (1440×900)** | Header + filter gọn; màn đầu `/` đưa ngay H1, 5 KPI, 3 thẻ *Đáng chú ý* và phần đầu biểu đồ *Đường đua*. `[XÁC NHẬN]` | Trên `predict`, màn đầu bị 4 hàng chọn lọc (Hero + Tâm điểm + Select 2 đội + Băng chuyền 51 trận) chiếm ~55% chiều cao trước khi tới thanh 3 xác suất; biểu đồ nằm dưới fold. `[XÁC NHẬN]` | **Trung bình.** Màn đầu `predict` dành quá nhiều diện tích cho bộ chọn trước khi trả lời câu hỏi chính. | Thu gọn băng chuyền 51 trận thành dropdown/nút mở hoặc đặt xuống dưới card kết quả chính để tỷ số dự đoán + xác suất lên trên fold. |
| **Điều hướng & bộ lọc** | 4 route URL tách biệt (`/`, `/clubs`, `/tong-ket`, `/health`), thanh filter toàn cục đồng bộ URL và có thanh trượt `CursorGuard` theo vòng đấu. `[XÁC NHẬN]` | 1 trang duy nhất đồng bộ URL (`?tab=&sub=`), có 4 tab + 4 sub-tab + persona toggle + Story Mode; chọn mùa ở Header tự ẩn ở các tab không dùng mùa (`readiness`, `lab` trừ `quality` — [AppHeader.tsx:66](file:///d:/2026.1/KHDL/Project-Datascience-Team-5/dashboard/frontend/src/components/layout/AppHeader.tsx#L66)). `[XÁC NHẬN]` | **Nhỏ.** Cả hai đều đồng bộ URL tốt; riêng dự án ẩn bớt bộ lọc không liên quan khá hợp lý. | Giữ cấu trúc URL hiện tại; ở `lab&sub=network` nên đồng bộ dropdown mùa của bảng PageRank với cảnh báo phạm vi rõ ràng. |
| **Màu sắc & độ nhất quán** | Light mặc định, bề mặt phẳng (`#FFFFFF` trên `#F8FAFC`), 1 màu nhấn xanh dương, tín hiệu nhất quán. `[XÁC NHẬN]` | Dark mặc định, bề mặt phẳng (`#0B1118` / `#121923`), 2 màu nhấn chính emerald/violet nhất quán, không gradient/glass. Tuy nhiên định dạng số lúc dùng dấu phẩy (`9,920` ở `overview`), lúc dấu chấm (`9.920` ở `lab&sub=quality`). `[XÁC NHẬN]` | **Nhỏ.** Chỉ lệch chuẩn định dạng số giữa các tab. | Thống nhất `toLocaleString("vi-VN")` trên toàn bộ frontend (số nghìn dùng `.`, thập phân dùng `,`). |
| **Giải thích thuật ngữ & định nghĩa** | `TermHelp` chuẩn hóa 3 lớp (`plainTitle`, `quickRead`, `technicalNote`) qua Radix Popover + `CaveatPill` gắn mã cảnh báo dữ liệu. `[XÁC NHẬN]` | Có `TermHelp` cho 6 khái niệm (`elo`, `xg`, `score_matrix`, `log_loss`, `calibration`, `network`) và nút gạt `Phổ thông | Chuyên sâu`; nhưng thiếu `TermHelp` cho `Monte Carlo`, `ECE`, `PageRank` riêng, `Bản lĩnh tâm lý`. `[XÁC NHẬN]` | **Trung bình.** Dự án hay ở nút gạt persona, nhưng nhiều chỉ số vẫn tự giải thích bằng đoạn văn dài thay vì popover gọn. | Bổ sung `TermHelp` cho chỉ số chiến thuật 7 chiều & hiệu chuẩn, thay các đoạn chú thích 30–50 từ dưới card. |

### Nguyên tắc học được từ `QTDL&TQH`
1. **Một màn hình – một câu trả lời ngay trên fold:** dùng tiêu đề kết luận ngắn (≤6 từ) kèm 1 chỉ số neo thay cho câu hỏi dài.
2. **Tách lớp bằng popover, không trải phẳng văn bản:** giữ màn hình chính dưới ~500 từ, đẩy định nghĩa phương pháp và ngoại lệ dữ liệu vào `TermHelp` / `CaveatPill`.
3. **Kỷ luật phi nhân quả tự động:** không dùng *"chứng minh"*, *"do"*, *"nhờ"* khi dữ liệu chỉ đo tương quan hoặc mô tả nhóm; học mô hình hàm chặn từ nhân quả ở tầng UI.

### Điểm dự án khác tham khảo là hợp lý
- Dự án phục vụ **dự báo trận đấu & mô phỏng What-If** (`?tab=predict`) cho người hâm mộ và kiểm chứng mô hình ML (`?tab=lab`), không phải công cụ báo chí điều tra lịch sử như `QTDL&TQH`. Do đó việc có **nút gạt `Phổ thông | Chuyên sâu`**, **What-If Sandbox**, và **bộ lọc 840 trận Test** là khác biệt đúng mục đích — không cần bắt chước thanh trượt `CursorGuard` toàn cục của tham khảo. `[SUY LUẬN]`

---

## 6. Kiểm tra bổ sung (D)

- **D-1 (Cao) — Ẩn mốc đối chiếu Bookmaker khỏi toàn bộ bảng so sánh hiệu năng:** Trong [evaluation_service.py:72-97](file:///d:/2026.1/KHDL/Project-Datascience-Team-5/dashboard/backend/app/services/evaluation_service.py#L72-L97) và [ModelComparisonChart.tsx:41](file:///d:/2026.1/KHDL/Project-Datascience-Team-5/dashboard/frontend/src/features/evaluation/ModelComparisonChart.tsx#L41), backend và frontend chủ động lọc bỏ `(reference) Bookmaker` và giả thuyết `H9` (*Bookmaker odds as reference*). Đối chiếu [test_metrics.csv](file:///d:/2026.1/KHDL/Project-Datascience-Team-5/clean/modeling_outputs/test_metrics.csv): Bookmaker đạt `Log Loss = 0,9955` (`Acc = 51,4%`), tốt hơn `M4` (`1,0091`, `50,2%`) và `M3` (`1,0118`, `49,6%`). Việc chỉ so với `M0 Frequency` (`1,0854`) khiến người đọc hiểu nhầm mô hình đã vượt mặt bằng thị trường, trong khi thực chất còn thua mốc tham chiếu chuẩn +0,0163 Log Loss. `[XÁC NHẬN]`
- **D-2 (Trung bình) — Mâu thuẫn nhận định khi bật `Chuyên sâu` trên `predict`:** `SystemPredictionCard` (từ module `Training_ML_Hethong`, dùng ngưỡng `confidence`) và thẻ `final_models.joblib` (dùng `briefing.ts`, không có ngưỡng `confidence`) cùng hiển thị trên 1 màn hình với 2 bộ xác suất khác nhau cho `Arsenal vs Man City`: **50% / 25% / 25%** (`p_home=0.4979`) vs **51,5% / 25,7% / 22,8%**. Không có ghi chú giải thích vì sao cùng một cặp đấu lại có 2 bộ xác suất khác nhau. `[XÁC NHẬN]`
- **D-3 (Trung bình) — Giá trị viết cứng `pipelineBaseCount = 840`:** Trong [TrackRecordGateCard.tsx:303](file:///d:/2026.1/KHDL/Project-Datascience-Team-5/dashboard/frontend/src/features/system/TrackRecordGateCard.tsx#L303), biến `pipelineBaseCount = 840` và fallback `live4aCount = 889` bị viết cứng; nếu tập Test cập nhật thêm vòng mới ở `predictions_test.csv`, phép trừ so sánh `889 - 840 = 49` sẽ lệch âm thầm. `[XÁC NHẬN]`
- **D-4 (Thấp) — Hai con số tỷ lệ chủ nhà thắng khác nhau không ghi rõ phạm vi khi đặt cạnh ở hai tab:** `overview` KPI ghi `H 45.6% · D 24.8% · A 29.6%` (tính trên 9.920 trận của 27 mùa, gồm 3 mùa chưa đủ 380 trận), còn `lab&sub=quality` ghi `45,7% / 24,5% / 29,8%` (tính trên 9.120 trận của 24 mùa đủ). Số liệu đều đúng dữ liệu gốc, nhưng `overview` dùng dấu chấm thập phân và không chú thích khác mẫu, dễ gây nghi ngờ lệch số. `[XÁC NHẬN]`

![Story Mode trên tab Dự đoán](./dashboard_review_img/proj_story_mode.png)

---

## 7. Top 5 việc cần sửa trước khi ra mắt

1. **Khắc phục mâu thuẫn nhãn `"Trận cân bằng, khó đoán"` với `"Nghiêng về Arsenal"` trên màn hình Dự đoán (phát hiện B-01, D-2).**
   - *Vấn đề:* Thẻ mặc định vừa kết luận `"Trận cân bằng, khó đoán"` vừa gắn badge xanh `"Nghiêng về Arsenal"`, và khi mở `Chuyên sâu` lại hiện thêm một bộ xác suất thứ hai (51,5% vs 49,8%) không giải thích.
   - *Cách sửa:* Đồng bộ `resolveResultStatus` trong [SystemPredictionCard.tsx](file:///d:/2026.1/KHDL/Project-Datascience-Team-5/dashboard/frontend/src/features/system/SystemPredictionCard.tsx) để không gắn nhãn `"Nghiêng về X"` khi `conclusion === "Trận cân bằng, khó đoán"`; thêm 1 dòng chú thích rõ sự khác biệt giữa 2 bộ suy luận khi ở chế độ `Chuyên sâu`.
   - *Kết quả kỳ vọng:* Người dùng phổ thông không hiểu nhầm kèo dưới ngưỡng tin cậy là kèo chắc.
   - *Độ khó:* **Dễ.**

2. **Sửa câu viết cứng Calibration và hiển thị mốc đối chiếu Bookmaker (phát hiện B-02, D-1).**
   - *Vấn đề:* Câu `"Khi AI dự báo xác suất 60%, các đội thắng thực tế khoảng 6/10 trận"` sai với thực tế cửa Chủ nhà (46,5% ở bin 0.55; 57,1% ở bin 0.65); đồng thời mốc `Bookmaker` (`Log Loss 0,9955`) bị ẩn khỏi bảng so sánh hiệu năng.
   - *Cách sửa:* Tính câu nhận xét Calibration động từ mảng `reliability` trong [CalibrationConfusionPanel.tsx](file:///d:/2026.1/KHDL/Project-Datascience-Team-5/dashboard/frontend/src/features/evaluation/CalibrationConfusionPanel.tsx); khôi phục đường/thanh tham chiếu `(reference) Bookmaker` (dạng đường đứt nét hoặc thanh xám chú thích riêng) để người chấm thấy rõ khoảng cách với thị trường.
   - *Kết quả kỳ vọng:* Minh bạch khoa học dữ liệu, tránh đánh giá quá cao độ hiệu chuẩn và hiệu năng mô hình.
   - *Độ khó:* **Dễ.**

3. **Cắt giảm 30–40% lượng chữ ở `lab&sub=quality` (1.409 từ) và `predict` (966 từ) (Kết quả A, B-09).**
   - *Vấn đề:* Mật độ chữ vượt 1,7–2,7× trung vị tham khảo; `lab&sub=quality` có 28 khối văn xuôi >20 từ; `predict` đẩy thanh xác suất chính xuống gần đáy màn hình đầu do 4 hàng chọn trận phía trên và lặp lại số `/100` ở phần chiến thuật.
   - *Cách sửa:* Rút gọn các đoạn trùng lặp trên `lab&sub=quality` và `lab&sub=performance`, đưa giải thích kỹ thuật dài (>25 từ) vào `TermHelp`; trên `predict`, thu gọn dải 51 trận sắp đá thành nút mở hoặc chuyển xuống dưới card kết quả chính và bỏ 2 gạch đầu dòng lặp điểm `/100`.
   - *Kết quả kỳ vọng:* Đưa kết quả dự đoán lên trọn vẹn trong màn hình đầu (1440×900) và hạ lượng từ các tab chính về gần ngưỡng ≤550–650 từ.
   - *Độ khó:* **Vừa.**

4. **Thay nhãn `"AI"` và rà soát ngôn ngữ nhân quả / khẩu hiệu (phát hiện B-03, B-04, B-05, B-06, B-07).**
   - *Vấn đề:* Gắn nhãn `"AI"` cho Logistic Regression + mẫu câu `if/else`; `StoryStepper` dùng *"chứng minh"* cho giả thuyết `H4` (`not enough evidence`), *"phục hồi ổn định"* cho giai đoạn sau COVID (2024/25 chỉ +6,1%), và gán tâm lý cho hằng số `+65` Elo.
   - *Cách sửa:* Đổi nhãn `"AI"` thành `"Mô hình"` / `"Tóm tắt tự động"`; sửa lại 3 câu Story Mode theo đúng số liệu trong [hypothesis_tests.csv](file:///d:/2026.1/KHDL/Project-Datascience-Team-5/clean/modeling_outputs/hypothesis_tests.csv) và [matches.csv](file:///d:/2026.1/KHDL/Project-Datascience-Team-5/clean/matches.csv); đổi chip *"Dứt điểm sát thủ" / "Bản lĩnh tâm lý"* thành tên chỉ số trung tính.
   - *Kết quả kỳ vọng:* Ngôn ngữ đạt chuẩn trung thực khoa học ngang với `QTDL&TQH`.
   - *Độ khó:* **Dễ.**

5. **Chuẩn hóa tiêu đề kết luận ngắn, định dạng số tiếng Việt và bổ sung lý do tóm tắt ở tab `Kiểm tra dữ liệu` (Kết quả A, B-08, C, D-4).**
   - *Vấn đề:* Tiêu đề trung bình 7–11 từ và nhiều câu hỏi chung chung; `overview` dùng `9,920` còn `lab&sub=quality` dùng `9.920`; tab `readiness` ẩn toàn bộ lý do *Có điều kiện* khiến màn hình chỉ có 46 từ và thiếu thông tin hành động.
   - *Cách sửa:* Rút tiêu đề biểu đồ còn ≤7 từ dạng kết luận gắn số; thống nhất `toLocaleString("vi-VN")` toàn app; thêm 1 dòng tóm tắt trạng thái cho mỗi mục trong `ModuleStatusGrid` của `readiness` (không cần mở accordion vẫn biết vướng ở đâu).
   - *Kết quả kỳ vọng:* Người dùng quét nhanh được kết luận ở mọi tab và đọc số liệu nhất quán giữa các màn hình.
   - *Độ khó:* **Vừa.**
