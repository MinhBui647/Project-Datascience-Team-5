# Thiết kế EDA thành cổng kiểm định dữ liệu trước khi huấn luyện (Data Readiness Gate)

> Bài toán: dự đoán xác suất **thắng / hòa / thua (H/D/A)** và **tỉ số** các trận Ngoại hạng Anh.
> Tài liệu này trả lời câu hỏi: *EDA có thể gửi cho khâu Training ML một báo cáo đánh giá dữ liệu đủ toàn vẹn, đủ chất lượng và đủ ảnh hưởng để đưa vào mô hình hay không?* — và mô tả cách nâng cấp dự án để làm được điều đó.
>
> Đi kèm: [DANH_GIA_QUY_TRINH_DATA_SCIENCE.md](DANH_GIA_QUY_TRINH_DATA_SCIENCE.md) (đánh giá theo quy trình IBM). Thiết kế ở đây chính là phần **Data understanding ⇄ Data preparation** của quy trình đó, được biến thành một cổng tự động. EDA nằm giữa hai đầu: **phía trên là TV2 (Tích hợp & làm sạch)**, phía dưới là TV7 (Training). Mục 6 mô tả liên kết hai chiều với TV2.
>
> Số liệu trong tài liệu được tính lại ngày 26/11/2026 trên `data/clean/features.csv` bản local (9.870 trận, đến 27/10/2026). Các **ngưỡng** là đề xuất của nhóm, cần thống nhất trước khi chốt.

---

## 1. Trả lời ngắn

**Làm được, và nên làm.** Trong các công ty, đây là một bước chuẩn có tên *data validation* / *data contract* / *feature readiness review* (ví dụ TensorFlow Data Validation, Great Expectations, quy trình duyệt đặc trưng trong feature store). Ý tưởng:

1. EDA không chỉ viết báo cáo cho người đọc, mà còn xuất **hai file máy đọc được**:
   - `readiness_report.json` — kết luận cho cả bộ dữ liệu: **PASS / PASS_WITH_WARNINGS / FAIL**, kèm danh sách lỗi chặn và cảnh báo.
   - `feature_registry.csv` — mỗi đặc trưng một dòng, trạng thái **approved / conditional / rejected**, kèm số đo và lý do.
2. Khâu Training ML **bắt buộc đọc hai file này**: nếu kết luận là FAIL, hoặc mã băm dữ liệu không khớp, thì không huấn luyện; chỉ dùng các đặc trưng *approved* (và *conditional* nếu đáp ứng điều kiện kèm theo).
3. Trước mỗi lần dự đoán trận sắp đá, một **cổng phục vụ** (serving gate) kiểm tra lại dữ liệu của vòng đấu đó rồi mới cho ra `predictions.csv`.

Như vậy câu "dữ liệu nào ảnh hưởng lớn, có tính chất đặc thù, đủ toàn vẹn, đủ điều kiện để đưa vào model" có câu trả lời **bằng số, có ngưỡng, kiểm tra lại được**, chứ không còn nằm trong văn bản mô tả.

---

## 2. Hiện trạng: đã có gì, thiếu gì

### 2.1 Những gì đã có (và rất tốt)

| Khâu | Đã có | Dẫn chứng |
|---|---|---|
| Tích hợp (Người 2) | 124/124 kiểm tra QA cấp bảng, kiểm tra rò rỉ thời gian khi dựng 98 đặc trưng, `source_manifest.json` ghi revision + SHA256 | `data/clean/qa_report.json`, `features.py` |
| EDA (Người 4) | 253 kiểm tra chất lượng, 644 dòng lỗi chi tiết theo trận, danh mục 87 đặc trưng có tỉ lệ thiếu, mùa hợp lệ đầu/cuối, Spearman với H và hiệu số, khuyến nghị giữ/bỏ; 9 giả thuyết H1–H9; tự tính lại một số đặc trưng từ lịch sử để đối chiếu | `EDA/reports/eda_matches_features/data_quality_checks.csv`, `data_issues.csv`, `feature_candidates.csv`, `hypotheses.csv`, `audit.py::_prior_observed_features` |
| Training (Người 7) | Kiểm định H1–H9 bằng rolling-origin + bootstrap, mốc so sánh nhà cái | `Training ML/hypothesis_tests.csv` |

### 2.2 Những chỗ đứt giữa TV2, EDA và Training

| # | Vấn đề | Hậu quả |
|---|---|---|
| G1 | Kết luận của EDA là **văn bản tiếng Việt** (`decision_vi`: "Ưu tiên elo_diff làm biến sức mạnh đại diện…"), máy không đọc được | Training không thể dùng tự động; Training tự chọn lại đặc trưng |
| G2 | Training **không đọc bất kỳ file nào của EDA** | Hai khâu có thể mâu thuẫn mà không ai biết |
| G3 | Training tự lọc "rò rỉ" bằng tương quan với hiệu số bàn thắng `> 0,55` (`LEAK_THRESHOLD`) | Tương quan cao **không phải** dấu hiệu rò rỉ; rò rỉ là chuyện *thời điểm có dữ liệu*. Một đặc trưng hợp lệ và mạnh (ví dụ kèo) có thể bị loại nhầm, còn một đặc trưng rò rỉ có tương quan 0,3 thì lọt qua |
| G4 | Giả thuyết H1–H9 được **viết ở EDA, kiểm định ở Training** | Việc chọn đặc trưng nằm rải rác; không có một nơi ra quyết định |
| G5 | EDA gắn với bản dữ liệu cũ: `analysis_metadata.json` ghi SHA của bản 9.870 trận; với `features.csv` mới (thêm `*_window_n5`, `*_xg_n5`…) `run_eda.py` dừng ở `KeyError 'window_n5'` | Không có cơ chế phát hiện "báo cáo EDA không khớp dữ liệu đang train" |
| G6 | Không có kiểm tra lúc dự đoán trận sắp đá | Ví dụ thật: Understat dừng cập nhật từ 31/10, xG của các trận sau đó bị thiếu, nhưng không khâu nào chặn hay cảnh báo |
| G7 | Giữa TV2 và EDA chưa có hợp đồng máy đọc được: EDA tự viết lại mô tả cột (`TEAM_SPECS`) dù TV2 đã có `DATA_DICTIONARY.md`; mỗi bên giữ ngưỡng kiểm tra riêng | TV2 thêm cột là EDA hỏng (`KeyError`); ngưỡng hai bên có thể lệch nhau |
| G8 | EDA phát hiện lỗi (`data_issues.csv`, 644 dòng) nhưng không có sổ theo dõi để TV2 nhận, sửa và EDA xác nhận lại | Ví dụ 163 trận lệch số cú sút giữa FotMob và Football-Data vẫn chưa có quy tắc xử lý |
| G9 | Chưa có phân tích chuyên cho **mục tiêu tỉ số** (phân phối bàn thắng, quá phân tán, tương quan bàn thắng hai đội, hòa 0-0) dưới dạng điều kiện để chọn họ mô hình | Lựa chọn Poisson / Dixon–Coles chưa được biện minh từ dữ liệu trong báo cáo |

---

## 3. Kiến trúc đề xuất

```mermaid
flowchart LR
    T2[TV2 run_prepare.py<br/>integrate → clean → features → validate] --> A[data/clean/<br/>matches.csv, features.csv<br/>source_manifest.json, qa_report.json<br/>feature_spec.csv, source_freshness.json<br/>cleaning_log.csv]
    DC[config/data_contract.json<br/>miền giá trị, schema] --> T2
    DC --> B
    A --> B[EDA<br/>run_eda.py --readiness]
    C[config/splits.json<br/>config/readiness.json] --> B
    B -- data_requests.csv<br/>lỗi / yêu cầu đặc trưng --> T2
    B --> D[readiness_report.json<br/>PASS / WARN / FAIL]
    B --> E[feature_registry.csv<br/>approved / conditional / rejected]
    B --> F[report.md / report.html<br/>Data Readiness Summary]
    D --> G{train.py<br/>cổng huấn luyện}
    E --> G
    G -- FAIL hoặc SHA lệch --> X[Dừng, báo lỗi]
    G -- PASS --> H[model.joblib<br/>MODEL_CARD.md]
    H --> I{predict.py<br/>cổng phục vụ}
    E --> I
    A --> I
    I --> J[predictions.csv<br/>+ data_quality_flag]
    J --> K[Dashboard]
    J --> L[Monitoring sau vòng đấu]
    L -. drift / suy giảm .-> B
```

Nguyên tắc phân vai:

| Khâu | Chịu trách nhiệm | Không làm |
|---|---|---|
| Tích hợp & làm sạch (Người 2) | Dữ liệu **đúng** (khóa, định dạng, kết quả khớp tỉ số, không rò rỉ khi dựng); **nơi duy nhất tính đặc trưng**; công bố hợp đồng dữ liệu (`feature_spec.csv`, `source_freshness.json`); xử lý yêu cầu từ EDA | Không quyết định đặc trưng nào vào mô hình |
| **EDA (Người 4)** | Dữ liệu **đủ tốt và có ích** cho bài toán: toàn vẹn, ổn định, ảnh hưởng, không dư thừa; ra `feature_registry` | Không đụng tập test; không chọn họ mô hình cuối |
| Training (Người 7) | Chọn họ mô hình và siêu tham số **trong** tập đặc trưng đã duyệt; đánh giá một lần trên test | Không tự thêm đặc trưng ngoài registry (muốn thêm thì gửi yêu cầu cho EDA) |
| Evaluation (Người 8) | Kiểm tra độc lập: registry có tuân thủ ngưỡng không, test có bị chạm không | |

---

## 4. Bộ tiêu chí của cổng

Mỗi tiêu chí có **mức độ**:
- **BLOCK** — sai là cả bộ dữ liệu FAIL, không được huấn luyện.
- **GATE** — quyết định trạng thái của từng đặc trưng.
- **WARN** — ghi vào báo cáo, không chặn.

Tất cả số đo lấy trên **train + dev** (các mùa ≤ 2023/24, theo `config/splits.json`). **Tập test (từ 2024/25) không được EDA dùng để chọn đặc trưng** — chỉ được dùng để *báo cáo* tỉ lệ thiếu và độ trôi (vì đó là tính chất dữ liệu, không phải hiệu năng).

### Lớp 1 — Toàn vẹn bộ dữ liệu (BLOCK)

| Mã | Tiêu chí | Ngưỡng đề xuất | Hiện trạng |
|---|---|---|---|
| D1 | `features.csv` khớp `source_manifest.json` (SHA256) và khớp số dòng với `matches.csv` | bằng nhau | đạt (9.870 = 9.870) |
| D2 | QA của khâu tích hợp | `failed == []` | đạt 124/124 |
| D3 | Khóa trận duy nhất, không trùng (ngày, nhà, khách), đội nhà ≠ đội khách | 0 vi phạm | đạt |
| D4 | Nhãn đúng: `result` khớp `home_goals`/`away_goals`, trận đã đá có tỉ số, trận sắp đá không có tỉ số | 0 vi phạm | đạt |
| D5 | Độ phủ mùa: mỗi mùa đủ 380 trận, trừ các mùa đã khai báo thiếu | chỉ các mùa trong danh sách ngoại lệ | 2003/04 và 2004/05 có 335 trận (đã khai báo) |
| D6 | Schema: mọi cột trong `features.csv` đều có mô tả trong danh mục đặc trưng | 0 cột lạ | **chưa đạt**: `*_window_n5`, `*_xg_n5`, `*_fm_n5`… chưa có mô tả (chính là lỗi `KeyError`) |
| D7 | Đối chiếu tính lại: EDA tự tính lại các đặc trưng lõi từ lịch sử trận (đã có ở `audit.py`) và so với `features.csv` | lệch ≤ 1e-6 với ≥ 99,9 % dòng | đã có code, cần đưa thành kiểm tra BLOCK |

> Sửa D6 tận gốc: `DATA_DICTIONARY.md` của TV2 **đã mô tả đủ** 11 cột mới (`home_window_n5`, `home_xg_n5`…), chỉ là EDA không đọc nó mà tự viết lại mô tả trong `TEAM_SPECS`. TV2 xuất thêm bản máy đọc được `feature_spec.csv`, EDA đọc file này thay cho mô tả viết tay (mục 6.2). Cột nào có trong `features.csv` mà không có trong spec thì **báo FAIL D6 có tên cột**, thay vì ném `KeyError`.

### Lớp 2 — Hợp lệ về thời gian / chống rò rỉ (BLOCK cho từng đặc trưng)

| Mã | Tiêu chí | Cách kiểm tra |
|---|---|---|
| T1 | Đặc trưng chỉ dùng thông tin **trước giờ bóng lăn** | Bảng `availability` trong registry: `pre_match` / `post_match` / `unknown`. Mọi đặc trưng không phải `pre_match` → *rejected* |
| T2 | Đặc trưng có thể **tính được cho trận sắp đá** | Thử tính cho một trận giả định ở vòng tới (hoặc trận `upcoming` thật). Không tính được → *rejected* cho mô hình phục vụ |
| T3 | Kèo nhà cái có **thời điểm thu thập** | Chưa có timestamp → kèo chỉ được dùng làm **mốc so sánh**, không làm đặc trưng (đúng như H9 đang ghi) |
| T4 | Kiểm tra hoán vị: xáo trộn nhãn trong train, mô hình đơn giản trên đặc trưng đó không được tốt hơn tần suất nhãn | Nếu vẫn tốt hơn → nghi rò rỉ cấu trúc |

**Bỏ bộ lọc `LEAK_THRESHOLD = 0,55` trong notebook** (xem G3). Thay bằng T1–T4: rò rỉ được xác định bằng *nguồn gốc và thời điểm*, không phải bằng độ mạnh tương quan.

### Lớp 3 — Chất lượng từng đặc trưng (GATE)

| Mã | Tiêu chí | Ngưỡng đề xuất |
|---|---|---|
| Q1 | Tỉ lệ thiếu trên **cửa sổ huấn luyện** | ≤ 5 %: đạt · 5–30 %: *conditional* (cần cờ thiếu + cách điền) · > 30 %: chỉ *conditional* cho mô hình dùng cửa sổ ngắn hơn, nếu không thì *rejected* |
| Q2 | Tỉ lệ thiếu **lúc phục vụ** (mùa hiện tại, vòng tới) | phải 0 % với đặc trưng *approved*; nếu không → chuyển mô hình dự phòng (mục 7) |
| Q3 | Thiếu có cấu trúc: thiếu theo mùa / theo nguồn, không ngẫu nhiên | Báo mùa hợp lệ đầu tiên; đề xuất cửa sổ huấn luyện tương ứng |
| Q4 | Miền giá trị hợp lệ (ví dụ kiểm soát bóng 0–100, số bàn ≥ 0) và ngoại lai | ≤ 0,5 % dòng ngoài miền sau khi làm sạch |
| Q5 | Đủ cỡ mẫu | ≥ 2.000 trận hợp lệ trong train + dev |
| Q6 | Độ tươi của nguồn (cho mùa hiện tại) | Ngày dữ liệu mới nhất của nguồn cách hôm nay ≤ 7 ngày |
| Q7 | Cửa sổ chưa đủ: số trận thực có trong cửa sổ 5 trận (`*_window_n5`, `*_xg_n5`) | Báo tỉ lệ dòng có cửa sổ < 5; nếu > 10 % → bắt buộc đưa cột đếm vào mô hình hoặc lọc |

**Ví dụ thật cho thấy vì sao cần Q1–Q3:**

| Đặc trưng | Thiếu toàn bộ | Thiếu ở train (2000–2021) | Thiếu ở test (≥ 2024) |
|---|---|---|---|
| `elo_diff` | 0,0 % | 0,0 % | 0,0 % |
| `diff_points5` | 0,4 % | 0,4 % | 0,0 % |
| `position_diff` | 2,8 % | 2,7 % | 3,6 % |
| `h2h_home_points` | 8,1 % | 9,0 % | 1,7 % |
| `odds_home_prob` | 7,7 % | 9,2 % | 0,0 % |
| `diff_possession5` | 38,7 % | 46,2 % | 0,2 % |
| `diff_xg5` | 53,3 % | **63,5 %** | 0,2 % |
| `diff_big_chances5` | 60,9 % | 72,7 % | 0,2 % |
| `diff_xgot5` | 76,3 % | **91,0 %** | 0,5 % |

Đây là **thiếu có cấu trúc**: xG (Understat) chỉ có từ khoảng 2014/15, FotMob còn muộn hơn. Nếu điền giá trị trung bình rồi huấn luyện trên cả 2000–2021, mô hình học rằng "xG = trung bình" trong 2/3 dữ liệu, còn ở test thì xG gần như luôn có — phân phối train và test khác hẳn nhau. Cổng phải buộc chọn một trong hai: (a) mô hình có xG chỉ huấn luyện từ mùa xG đầy đủ, hoặc (b) dùng cờ thiếu và kiểm chứng lại. H3 trong `hypothesis_tests.csv` đã được đánh giá trên các mùa 2015→2023, đúng hướng (a).

Cũng ví dụ thật cho Q2/Q6: ở mùa 2026/27, `away_xg_n5` có giá trị nhỏ nhất là 0 (có đội không có trận nào có xG trong 5 trận gần nhất) và Understat dừng ở 31/10. Cổng phục vụ phải bắt được trường hợp này.

### Lớp 4 — Ổn định theo thời gian (GATE / WARN)

| Mã | Tiêu chí | Ngưỡng đề xuất |
|---|---|---|
| S1 | PSI (Population Stability Index) giữa train và dev/test, và giữa train và mùa hiện tại | < 0,10: ổn định · 0,10–0,25: WARN · > 0,25: *conditional*, phải giải thích |
| S2 | Quan hệ đặc trưng → nhãn ổn định: Spearman với hiệu số tính theo từng mùa, không đổi dấu | đổi dấu ở > 20 % số mùa → WARN |
| S3 | Thay đổi chế độ (regime) của nhãn | Báo cáo, đề xuất biến thời kỳ hoặc trọng số mẫu |

Hiện trạng: PSI train → test của `elo_diff` 0,014; `diff_points5` 0,017; `diff_ppg` 0,014; `diff_possession5` 0,011; `diff_xg5` 0,003. Tất cả < 0,10, tức là **ổn định**.

Ví dụ S3 thật: tỉ lệ đội nhà thắng mùa 2020/21 (sân không khán giả do COVID) là **37,9 %**, so với trung bình **45,7 %** ở các mùa khác. Đây là điểm cần ghi rõ trong báo cáo, vì nó làm lệch ước lượng lợi thế sân nhà (H5).

### Lớp 5 — Mức ảnh hưởng (GATE, phần cốt lõi của "dữ liệu nào có tầm ảnh hưởng lớn")

Đánh giá theo **hai mục tiêu** của bài toán, vì một đặc trưng có thể giúp dự đoán H/D/A nhưng không giúp dự đoán số bàn, và ngược lại:

| Mục tiêu | Mô hình sàng lọc (nhẹ, cố định) | Thước đo |
|---|---|---|
| H/D/A | Logistic đa lớp | log loss (chính), RPS, Brier |
| Tỉ số | Hai hồi quy Poisson cho `home_goals`, `away_goals` | Poisson deviance; log loss của tỉ số đúng |

Quy trình ba bước:

1. **Sàng lọc đơn biến** (rẻ, chỉ để xếp hạng): Spearman với hiệu số và với H, mutual information với H/D/A, tỉ lệ H/D/A theo 5 nhóm phân vị. Không dùng bước này để loại, chỉ để ưu tiên.
2. **Đóng góp có điều kiện** (quyết định): thêm nhóm đặc trưng vào mô hình nền, đo Δ log loss bằng **rolling-origin** trên các mùa dev (mỗi fold train các mùa trước, đánh giá mùa sau), khoảng tin cậy 95 % bằng **bootstrap theo vòng đấu**. Mô hình nền đi theo thứ tự lồng nhau: tần suất → + Elo → + phong độ → + xG → + nhóm khác. Đây chính là cách H1–H9 đang được làm, chỉ là **chuyển về EDA và ghi kết quả vào registry**.
3. **Quyết định trạng thái** theo bảng:

| Điều kiện | Trạng thái |
|---|---|
| Δ log loss < 0 **và** cận trên CI < 0 (H/D/A hoặc Poisson deviance) | **approved** |
| Δ < 0 nhưng CI chứa 0, **hoặc** đạt nhưng vướng điều kiện ở Lớp 3/4 | **conditional** (ghi rõ điều kiện) |
| Δ ≥ 0 | **rejected** (vẫn được trình bày như một phát hiện mô tả) |
| Vi phạm Lớp 2 | **rejected**, bất kể Δ |

Áp dụng lên kết quả đã có (`Training ML/hypothesis_tests.csv`, đánh giá 2015→2023, khoảng 3.400 trận):

| Giả thuyết | Nhóm đặc trưng | Δ log loss | CI 95 % | Trạng thái đề xuất |
|---|---|---|---|---|
| H1 | `elo_diff` | −0,0947 | [−0,1079; −0,0818] | **approved** — ảnh hưởng lớn nhất |
| H2 | phong độ điểm, bàn thắng/thua 5 trận | −0,0015 | [−0,0028; −0,0001] | **approved** |
| H3 | `diff_xg5`, `diff_xga5` | −0,0032 | [−0,0059; −0,0003] | **conditional** — chỉ với cửa sổ có xG (Lớp 3) và nguồn còn tươi |
| H4 | đối đầu (H2H) | +0,0002 | [−0,0010; +0,0015] | **rejected** |
| H5 | lợi thế sân theo thời kỳ | −0,0007 | [−0,0022; +0,0009] | **conditional** — chưa đủ bằng chứng; theo dõi |
| H6 | phong độ đúng sân | +0,0007 | [−0,0005; +0,0018] | **rejected** |
| H7 | khoảng nghỉ | +0,0004 | [−0,0011; +0,0019] | **rejected** |
| H8 | chỉ số FotMob | +0,0002 | [−0,0036; +0,0044] | **rejected** |
| H9 | kèo nhà cái | (nhà cái tốt hơn mô hình 0,018) | | **mốc so sánh**, không làm đặc trưng cho tới khi có timestamp (T3) |

Lưu ý quan trọng:
- Hai cột `diff_ppg` và `position_diff` đang nằm trong bộ 6 cột của mô hình M3 nhưng **chưa có giả thuyết nào kiểm định riêng**. Registry sẽ buộc chúng đi qua bước 2.
- Cần thêm cột Δ cho **mục tiêu tỉ số** (Poisson deviance). Ví dụ xG có thể giúp dự đoán số bàn nhiều hơn giúp dự đoán H/D/A; hiện xG vào mô hình M3 gián tiếp qua `lam_diff` từ mô hình Poisson.
- Khi kiểm định nhiều nhóm, nên kiểm soát so sánh bội (ví dụ Holm–Bonferroni) hoặc ít nhất ghi rõ số lần thử trong báo cáo.

### Lớp 6 — Dư thừa (GATE)

| Mã | Tiêu chí | Ngưỡng đề xuất |
|---|---|---|
| R1 | Cụm tương quan Spearman \|ρ\| ≥ 0,90 | Mỗi cụm chỉ một đại diện *approved*; các cột còn lại `redundant_of = <đại diện>` |
| R2 | VIF trong bộ đặc trưng đã duyệt | > 10 → WARN |
| R3 | Biến đổi xác định của nhau | Chỉ giữ một. Ví dụ đã có trong EDA: `elo_home_win_prob` là hàm đơn điệu của `elo_diff`; `home_elo`, `away_elo`, `elo_diff` không đưa cả ba |

### Lớp 7 — Tính chất đặc thù của mục tiêu (WARN, nhưng quyết định họ mô hình)

Đây là phần trả lời "dữ liệu có tính chất đặc thù gì", và mỗi phát hiện kéo theo một quyết định mô hình:

| Mã | Tính chất | Số đo hiện tại | Hệ quả cho mô hình |
|---|---|---|---|
| Y1 | Phân bố nhãn | H 45,6 % · D 24,8 % · A 29,6 % | Hòa khó đoán nhất; báo recall theo lớp, không chỉ accuracy |
| Y2 | Trung bình bàn thắng | nhà 1,534 · khách 1,185 | Lợi thế sân nhà rõ, cần tham số sân nhà |
| Y3 | Quá phân tán (phương sai / trung bình) | nhà 1,10 · khách 1,12 | Gần Poisson, hơi quá phân tán; Poisson dùng được, có thể thử nhị thức âm |
| Y4 | Tương quan bàn thắng hai đội | −0,083 | Không độc lập hẳn → có cơ sở cho Dixon–Coles (ρ ước lượng −0,035 trong `run_info.json`) |
| Y5 | Tỉ số thấp so với Poisson độc lập | 0-0: thực tế 7,4 % vs Poisson 6,6 % · 1-1: 11,0 % vs 12,0 % | Hiệu chỉnh tỉ số thấp kiểu Dixon–Coles là hợp lý |
| Y6 | Đuôi phân bố | 3,7 % trận có đội ghi ≥ 5 bàn; 1,1 % ≥ 6 bàn | Lưới tỉ số khi tính xác suất phải đủ rộng (đề xuất 0–10) để tổng xác suất ≈ 1 |
| Y7 | Thay đổi chế độ | Đội nhà thắng 37,9 % mùa 2020/21 vs 45,7 % các mùa khác | Biến thời kỳ / trọng số giảm dần cho mùa cũ |

---

## 5. Hợp đồng đầu ra (EDA → Training)

### 5.1 `readiness_report.json`

```json
{
  "schema_version": 1,
  "created_at": "2026-11-26T10:00:00+07:00",
  "verdict": "PASS_WITH_WARNINGS",
  "inputs": {
    "hf_revision": "1274d8e…",
    "features_sha256": "…",
    "matches_sha256": "…",
    "splits_config_sha256": "…",
    "readiness_config_sha256": "…"
  },
  "splits": {"train": "2000/01-2021/22", "dev": "2022/23-2023/24", "test_from": "2024/25"},
  "blocking": [],
  "warnings": [
    {"code": "D5", "detail": "2003/04, 2004/05: 335 trận (đã khai báo)"},
    {"code": "Q6", "feature_group": "xg", "detail": "Understat: dữ liệu mới nhất 31/10, quá 7 ngày"},
    {"code": "Y7", "detail": "2020/21 tỉ lệ đội nhà thắng 37,9 %"}
  ],
  "targets": {
    "label_share": {"H": 0.456, "D": 0.248, "A": 0.296},
    "goals_dispersion": {"home": 1.10, "away": 1.12},
    "goals_corr": -0.083,
    "score_grid_max": 10
  },
  "feature_sets": {
    "hda_core":   ["elo_diff", "diff_points5", "diff_goals_for5", "diff_goals_against5"],
    "goals_core": ["elo_diff", "home_goals_for5", "home_goals_against5", "away_goals_for5", "away_goals_against5"],
    "conditional": {"diff_xg5": "train_from>=2014/15 AND source_fresh", "diff_xga5": "…"}
  },
  "registry": "feature_registry.csv"
}
```

(Các danh sách trong `feature_sets` ở đây là ví dụ minh họa theo kết quả H1–H3. Danh sách thật do code sinh ra.)

### 5.2 `feature_registry.csv`

| Cột | Ý nghĩa |
|---|---|
| `feature`, `group` | tên cột, nhóm (Elo, phong độ, xG, FotMob, H2H, kèo, lịch) |
| `target_scope` | `hda` / `goals` / `both` |
| `status` | `approved` / `conditional` / `rejected` |
| `condition` | điều kiện kèm theo nếu *conditional* (ví dụ `train_from>=2014/15`) |
| `reason_codes` | các mã tiêu chí làm ra quyết định, ví dụ `Q1;H3` |
| `availability` | `pre_match` / `post_match` / `unknown` |
| `missing_train`, `missing_dev`, `missing_current` | tỉ lệ thiếu |
| `first_valid_season` | mùa đầu tiên có dữ liệu ổn định |
| `psi_train_dev`, `psi_train_current` | độ trôi |
| `spearman_gd`, `mi_hda` | sàng lọc đơn biến |
| `delta_ll_hda`, `ci_low_hda`, `ci_high_hda` | đóng góp cho H/D/A |
| `delta_dev_goals`, `ci_low_goals`, `ci_high_goals` | đóng góp cho số bàn |
| `redundant_of` | đại diện trong cụm tương quan, nếu có |
| `source`, `source_last_date` | nguồn và ngày mới nhất (cho Q6) |

### 5.3 Báo cáo cho người đọc

Thêm vào đầu `report.md` / `report.html` một trang **"Data Readiness Summary"**:
1. Kết luận PASS / WARN / FAIL và bản dữ liệu (revision, số trận, ngày).
2. Lỗi chặn (nếu có) và cảnh báo.
3. Bảng đặc trưng *approved* xếp theo mức đóng góp, kèm biểu đồ Δ log loss có thanh CI.
4. Các tính chất đặc thù Y1–Y7 và quyết định mô hình đi kèm.
5. Thay đổi so với lần chạy trước (đặc trưng nào đổi trạng thái, vì sao).

---

## 6. Liên kết hai chiều với TV2 (Tích hợp & làm sạch dữ liệu)

Cổng EDA chỉ đáng tin khi đầu vào từ TV2 có **hợp đồng rõ ràng**, và khi lỗi EDA phát hiện được **sửa ở đúng nơi sinh ra nó** (khâu làm sạch), thay vì vá ở EDA hay trong notebook. Trong quy trình IBM, đây là mũi tên hai chiều *Data understanding ⇄ Data preparation*.

### 6.1 Phân định: TV2 lo "đúng", EDA lo "đủ tốt và có ích"

Hiện hai khâu kiểm tra trùng nhau một phần (124 kiểm tra QA của TV2 và 253 kiểm tra của EDA), và mỗi bên giữ ngưỡng riêng. Ví dụ, miền giá trị kiểm soát bóng `[10, 90]` nằm trong `RANGES` của `clean.py`, còn EDA tự kiểm tra lại theo cách khác. Đề xuất phân công từng loại kiểm tra:

| Loại kiểm tra | Chủ sở hữu | Bên còn lại làm gì |
|---|---|---|
| Khóa, trùng lặp, định dạng ngày/giờ, kết quả khớp tỉ số (D3, D4) | **TV2** (`validate.py`) | EDA chỉ đọc `qa_report.json` (D2), không tính lại |
| Miền giá trị, quy tắc làm sạch R1–R12 | **TV2** (`clean.py`) | EDA đọc `cleaning_log.csv` để biết giá trị nào đã bị xóa hoặc điền (Q4) |
| Rò rỉ khi dựng đặc trưng | **TV2** (`features.py::leakage_check`, hiện kiểm 5 ngày ngẫu nhiên) | EDA **kiểm tra độc lập** bằng cách tự tính lại (D7, `audit.py`) trên nhiều dòng hơn. Hai người cùng xác nhận một điều quan trọng, theo nguyên tắc *two-person rule* |
| Tỉ lệ thiếu tổng thể | **TV2** (`features_report.json::missing_rate_played`) | EDA tách theo train/dev/test/mùa hiện tại (Q1–Q3) |
| Độ tươi của nguồn | **TV2** (biết lần kéo dữ liệu cuối) | EDA dùng để quyết định Q6 |
| Thiếu có cấu trúc, ổn định, ảnh hưởng, dư thừa, tính chất mục tiêu (Lớp 3–7) | **EDA** | TV2 nhận yêu cầu sửa hoặc thêm đặc trưng |

Để hai bên không giữ hai bộ ngưỡng, đưa các miền giá trị ra **một file chung** `config/data_contract.json`. `clean.py` đọc file này thay cho `RANGES` viết cứng, và EDA dùng chính file đó cho Q4.

```json
// config/data_contract.json (trích) — JSON để không cần cài thêm thư viện
{
  "schema_version": 1,
  "ranges": { "home_possession": [10, 90], "home_pass_accuracy": [0, 100], "...": "57 cột" },
  "fotmob_min_season_coverage": 0.5,
  "known_short_seasons": ["2003/04", "2004/05"],
  "freshness_max_lag_days": 7
}
```

Hướng dẫn và code sẵn cho phần việc của TV2: [GIAO_CONG_VIEC_THANH_VIEN_2.md](GIAO_CONG_VIEC_THANH_VIEN_2.md). Phần của TV4 (cổng EDA, `readiness.py`): [GIAO_CONG_VIEC_THANH_VIEN_4.md](GIAO_CONG_VIEC_THANH_VIEN_4.md).

### 6.2 Chiều xuôi: TV2 công bố gì cho EDA

| File | Trạng thái | Việc TV2 cần làm |
|---|---|---|
| `matches.csv`, `features.csv` | đã có | giữ nguyên |
| `source_manifest.json` | đã có, nhưng chỉ ghi SHA của **file đầu vào** (29 file lịch sử, 85 file crawler) | thêm khối `outputs` ghi SHA256 và số dòng của `matches.csv`, `features.csv`. EDA dùng để kiểm tra D1, Training dùng để kiểm tra lại lần nữa |
| `qa_report.json` | đã có | thêm `schema_version` |
| `features_report.json` | đã có (`missing_rate_played`, `leakage_check_dates`) | thêm số dòng đã kiểm tra rò rỉ |
| `cleaning_log.csv` | đã có, 2.063 dòng (R12: 1.602 · R9: 441 · R6: 10 · R7: 6 · R3: 2 · R11: 2) | thêm cột `action` (`nulled` / `imputed` / `corrected` / `dropped_row`) để EDA phân biệt giá trị đo thật với giá trị điền. Ví dụ 441 dòng R9 điền khán giả bằng 0 mùa COVID là giá trị **điền**, không phải phép đo |
| **`feature_spec.csv`** | **mới**: nội dung đã có trong `DATA_DICTIONARY.md` (sinh từ `data_dictionary.py::FEATURE_COLUMNS`) | xuất thêm bản CSV với các cột `feature, dtype, definition, valid_range, availability (pre_match/post_match), first_valid_season, null_policy, source, added_in_schema` |
| **`source_freshness.json`** | **mới** | mỗi nguồn ghi ngày trận mới nhất có dữ liệu và số dòng kéo được ở lần chạy cuối. Ví dụ hiện tại: `understat: 2026-10-31` |
| `CHANGELOG_SCHEMA.md` | **mới** | ghi mỗi lần thêm, đổi tên hoặc đổi định nghĩa cột, kèm `schema_version` |

`feature_spec.csv` là liên kết quan trọng nhất. Nó giải quyết tận gốc lỗi `KeyError 'window_n5'`: TV2 thêm cột thì cập nhật spec, EDA đọc spec, nên không còn hai nơi định nghĩa cùng một cột.

### 6.3 Chiều ngược: EDA gửi gì cho TV2

Hiện EDA ghi `data_issues.csv` (644 dòng) nhưng không có cơ chế để TV2 nhận, xử lý và báo đã sửa. Đề xuất chuyển thành **sổ yêu cầu** `docs/data_requests.csv`, mỗi vấn đề một dòng, không phải mỗi trận một dòng:

| Cột | Ý nghĩa |
|---|---|
| `request_id` | DR-001, DR-002… |
| `type` | `data_bug` (lỗi dữ liệu) / `rule_change` (sửa quy tắc làm sạch) / `feature_request` (thêm đặc trưng) / `doc_gap` (thiếu mô tả) |
| `check_code` | mã tiêu chí phát hiện ra (D6, Q4, Q6…) |
| `severity` | BLOCK / WARN |
| `columns`, `n_rows`, `evidence` | cột bị ảnh hưởng, số dòng, đường dẫn tới danh sách trận trong `data_issues.csv` |
| `proposed_action` | đề xuất của EDA |
| `owner`, `status` | TV2; `open` → `accepted` / `wontfix` (kèm lý do) → `fixed` |
| `fixed_in_revision` | revision dữ liệu có bản sửa. Lần chạy EDA sau **tự kiểm tra lại**: nếu lỗi vẫn còn thì mở lại yêu cầu |

Quy tắc xử lý:
- Yêu cầu **BLOCK** phải được xử lý trước lần huấn luyện tiếp theo, vì cổng sẽ không cho train.
- Yêu cầu **WARN** được xử lý trong đợt làm việc kế tiếp, hoặc đánh `wontfix` kèm lý do ghi vào `DATA_DICTIONARY.md`.
- TV2 **không sửa dữ liệu bằng tay**. Mọi bản sửa đi qua một quy tắc trong `clean.py` (có mã R…) để ghi vào `cleaning_log.csv`, chạy lại được và kiểm tra được.

**Vòng phản hồi đã từng chạy (bằng chứng quy trình đang sống):** EDA phát hiện kiểm soát bóng 3 % / 97 % ở trận NEW–TOT và TV2 thêm miền `[10, 90]` (R3); EDA phát hiện số liệu FotMob lác đác ở các mùa cũ và TV2 thêm R12; EDA báo `rest_days` bị hiểu nhầm. Cái còn thiếu chỉ là ghi lại thành sổ có trạng thái.

**Các yêu cầu cần mở ngay từ số liệu hiện tại:**

| ID | Loại | Mức | Nội dung | Đề xuất |
|---|---|---|---|---|
| DR-001 | `doc_gap` | BLOCK | 11 cột mới (`*_window_n5`, `*_xg_n5`, `*_fm_n5`…) có trong `DATA_DICTIONARY.md` nhưng EDA không đọc được | xuất `feature_spec.csv` (6.2) |
| DR-002 | `rule_change` | WARN | 163 trận (81 phía nhà, 82 phía khách) có tổng cú sút trong + ngoài vòng cấm (FotMob) lớn hơn tổng cú sút (Football-Data). Chưa quy tắc nào xử lý | xác định đây là khác định nghĩa giữa hai nguồn hay lỗi; thêm R13 hoặc ghi chú trong từ điển |
| DR-003 | `data_bug` | WARN | Understat không có dữ liệu sau 31/10 | ghi vào `source_freshness.json`; phối hợp TV1 sửa crawler |
| DR-004 | `rule_change` | WARN | 20 + 20 trận có `rest_days` > 30 ngày (gián đoạn giữa mùa) | thêm cờ `long_break` hoặc giới hạn định nghĩa; liên quan H7 |
| DR-005 | `feature_request` | WARN | xG thiếu 63,5 % ở train do có cấu trúc | thêm cờ `xg_available` (= `*_xg_n5 > 0`) trong `features.py` để mô hình phân biệt "thiếu" với "bằng 0" |
| DR-006 | `feature_request` | WARN | mùa COVID 2020/21 lệch lợi thế sân nhà (Y7) | thêm cột `no_crowd` (đã có sẵn cơ sở từ R9) |
| DR-007 | `feature_request` | WARN | kèo chưa có thời điểm thu thập (T3) | TV1/TV2 ghi `odds_collected_at` cho mùa hiện tại |

### 6.4 Quy tắc chung cho đặc trưng mới

1. Đặc trưng chỉ được **tính ở một nơi**: `features.py` của TV2. EDA và notebook không tự tạo đặc trưng đầu vào. Đầu ra của mô hình con như `lam_diff` (từ Poisson) là phần của mô hình, vẫn do TV7 tính.
2. Quy trình: EDA mở `feature_request` → TV2 cài vào `features.py`, chạy kiểm tra rò rỉ, cập nhật `feature_spec.csv` và tăng `schema_version` → EDA đánh giá theo Lớp 1–7 → registry quyết định trạng thái.
3. Đặc trưng bị *rejected* vẫn được giữ trong `features.csv` (để tái lập và trình bày), chỉ không vào mô hình.

### 6.5 Thứ tự chạy và hai cổng nối tiếp

```text
run_prepare.py (TV2)
  └─ validate.py  ── FAIL ──► dừng, không chạy EDA         (cổng "đúng")
        │ PASS
        ▼
run_eda.py --readiness (EDA)
  ├─ BLOCK do dữ liệu ──► tự ghi data_requests.csv cho TV2, dừng
  └─ PASS / WARN ──► readiness_report.json + feature_registry.csv   (cổng "đủ tốt")
        ▼
train.py → predict.py (TV7)
```

Khi `schema_version` trong `feature_spec.csv` khác với phiên bản mà registry đang dùng, Training từ chối chạy. Như vậy TV2 thêm cột mới thì EDA bắt buộc phải duyệt lại trước khi cột đó ảnh hưởng tới mô hình.

### 6.6 Kiểm thử hợp đồng giữa TV2 và EDA

| Kịch bản | Kết quả mong đợi |
|---|---|
| TV2 thêm một cột vào `features.csv` mà không thêm vào `feature_spec.csv` | EDA FAIL D6, thông báo nêu tên cột |
| `features.csv` bị sửa sau khi `run_prepare.py` chạy | SHA không khớp `source_manifest.json::outputs`, EDA FAIL D1 |
| `validate.py` có một kiểm tra trượt | EDA không chạy, `run_all.py` dừng ở bước TV2 |
| TV2 đánh DR-002 là `fixed`, nhưng dữ liệu mới vẫn còn lỗi | EDA mở lại DR-002 và ghi số dòng còn lỗi |
| Understat cũ quá 7 ngày theo `source_freshness.json` | Registry chuyển nhóm xG sang trạng thái tạm tắt; `predict.py` dùng mô hình dự phòng |

---

## 7. Phía Training và phía dự đoán phải sửa gì

### 7.1 Cổng huấn luyện trong `train.py` (tách từ notebook)

```python
import hashlib, json
import pandas as pd

def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()

rep = json.load(open(EDA_OUT / "readiness_report.json", encoding="utf-8"))
if rep["verdict"] == "FAIL":
    raise SystemExit(f"Dữ liệu chưa đạt: {rep['blocking']}")
if rep["inputs"]["features_sha256"] != sha256(FEATURES_CSV):
    raise SystemExit("Báo cáo EDA không khớp features.csv đang dùng: chạy lại EDA trước.")

reg = pd.read_csv(EDA_OUT / "feature_registry.csv")
approved = reg[reg.status.eq("approved")]
FEATS_HDA   = approved[approved.target_scope.isin(["hda", "both"])].feature.tolist()
FEATS_GOALS = approved[approved.target_scope.isin(["goals", "both"])].feature.tolist()
# conditional: chỉ dùng khi điều kiện trong cột `condition` được thỏa (ví dụ cắt cửa sổ train)
```

Các thay đổi đi kèm:
- Xóa `LEAK_THRESHOLD` và bộ lọc tương quan với hiệu số (G3).
- Các ô kiểm định H1–H9 chuyển sang EDA. Training chỉ giữ so sánh **họ mô hình** (LR, Poisson, Dixon–Coles, blend) và chọn bằng dev, rồi đánh giá **một lần** trên test.
- `MODEL_CARD.md` ghi `features_sha256`, phiên bản registry và danh sách đặc trưng đã dùng.

### 7.2 Cổng phục vụ trong `predict.py` (để sản phẩm dùng được ngay)

Trước khi ghi `predictions.csv` cho vòng tới:

| Kiểm tra | Hành động nếu trượt |
|---|---|
| Mọi đặc trưng *approved* của trận không thiếu (Q2) | Dùng **mô hình dự phòng** chỉ trên các đặc trưng có đủ (ví dụ Elo + phong độ) |
| Nguồn của đặc trưng *conditional* còn tươi (Q6), ví dụ Understat ≤ 7 ngày | Tắt nhóm đó, dùng mô hình không xG |
| Cửa sổ phong độ đủ (`*_window_n5 = 5`, `*_xg_n5 = 5`) (Q7) | Gắn cờ độ tin cậy thấp |
| Giá trị đặc trưng nằm trong miền của train (PSI vòng hiện tại, khoảng min–max) | Gắn cờ `out_of_distribution` |

`predictions.csv` thêm cột `data_quality_flag` (`ok` / `fallback_model` / `low_confidence`) và `model_variant` để dashboard hiển thị cho người dùng.

Mô hình dự phòng nên được huấn luyện sẵn cùng lúc với mô hình chính; khi đó lỗi Understat như hiện nay không làm dừng sản phẩm.

### 7.3 Phản hồi ngược về EDA

Sau mỗi vòng đấu, monitoring tính log loss thực tế và PSI của vòng vừa qua. Nếu log loss xấu hơn mức dev quá ngưỡng (ví dụ +0,03 trên 3 vòng liên tiếp) hoặc PSI > 0,25 → chạy lại EDA readiness, xem lại registry, rồi mới retrain. Đây là vòng **Feedback** trong quy trình IBM.

---

## 8. Chống rò rỉ do chọn đặc trưng (bắt buộc đọc)

Khi EDA chọn đặc trưng dựa trên hiệu năng, có nguy cơ "chọn theo test", làm kết quả test đẹp hơn thực tế. Quy tắc:

1. Một file `config/splits.json` duy nhất, EDA và Training cùng đọc. Không khâu nào tự định nghĩa ranh giới train/dev/test.
2. EDA chỉ tính Δ log loss trên **train + dev**. Các số đo trên test chỉ là tính chất dữ liệu (tỉ lệ thiếu, PSI), không dùng để chọn.
3. Ngưỡng trong `config/readiness.json` được **chốt trước** khi chạy, có ghi vào git; thay ngưỡng phải có commit và lý do.
4. Registry ghi SHA của cả hai file cấu hình, để người chấm kiểm tra lại được.

---

## 9. Kế hoạch triển khai

### 9.1 File cần thêm / sửa

| File | Việc | Người |
|---|---|---|
| `config/splits.json`, `config/readiness.json` | ranh giới mùa; mọi ngưỡng ở mục 4 | 4 + 7 thống nhất |
| `config/data_contract.json` (mới) | miền giá trị, ngưỡng R12, mùa thiếu đã biết; `clean.py` và EDA cùng đọc | 2 + 4 thống nhất |
| `Data integration and preprocessing/clean.py` | đọc `RANGES` từ `data_contract.json`; `cleaning_log.csv` thêm cột `action`; thêm quy tắc theo DR-002, DR-004 | 2 |
| `Data integration and preprocessing/data_dictionary.py` | xuất thêm `feature_spec.csv` từ `FEATURE_COLUMNS` | 2 |
| `Data integration and preprocessing/update_current_season.py` | ghi `source_freshness.json`; thêm khối `outputs` (SHA, số dòng) vào `source_manifest.json` | 2 |
| `Data integration and preprocessing/features.py` | cài các yêu cầu đặc trưng DR-005, DR-006; tăng `schema_version` | 2 |
| `docs/CHANGELOG_SCHEMA.md` (mới) | lịch sử thay đổi cột | 2 |
| `docs/data_requests.csv` (mới) | sổ yêu cầu EDA → TV2 (mục 6.3), DR-001…DR-007 đã có câu trả lời của TV2 | 4 mở yêu cầu, 2 xử lý |
| `EDA/reports/eda_matches_features/feature_catalog.py` | đọc mô tả từ `feature_spec.csv` thay cho `TEAM_SPECS`; cột lạ → báo FAIL D6 thay vì `KeyError` | 4 |
| `EDA/reports/eda_matches_features/run_eda.py` | đọc dữ liệu từ `EPL_DATA_DIR` (mặc định `data/clean`) thay vì `EDA/clean`; thêm cờ `--readiness` | 4 |
| `EDA/reports/eda_matches_features/readiness.py` (mới) | các hàm theo lớp: `check_integrity`, `check_temporal`, `check_quality`, `check_stability`, `score_influence`, `check_redundancy`, `profile_targets`, `build_registry`, `write_report` | 4 |
| `EDA/tests/test_readiness.py` (mới) | dữ liệu giả: cột rò rỉ phải bị *rejected*, cột thiếu 60 % phải *conditional*, SHA lệch phải FAIL | 4 + 8 |
| `Training ML/train.py`, `predict.py` | cổng huấn luyện + cổng phục vụ (mục 7); bỏ `LEAK_THRESHOLD`; mô hình dự phòng | 7 |
| `run_all.py` | thứ tự: prepare → **EDA readiness** → train (nếu cần) → predict → upload | 9 |
| `MODEL_CARD.md` | trích dẫn phiên bản registry | 7 + 8 |

### 9.2 Thứ tự làm

1. **Giai đoạn 1 – hợp đồng TV2 ↔ EDA và cho EDA chạy lại được:** TV2 xuất `feature_spec.csv`, khối `outputs` trong manifest, `source_freshness.json`; EDA đọc spec (đóng DR-001), đổi nguồn đọc sang `data/clean`, tạo `splits.json`. Xong khi `run_eda.py` chạy hết với `features.csv` mới.
2. **Giai đoạn 2 – cổng dữ liệu và sổ yêu cầu:** Lớp 1, 2, 3, 6, 7 (chỉ cần thống kê, không cần mô hình); `data_contract.json` dùng chung; `data_requests.csv` mở DR-002…DR-007 và TV2 xử lý. Xuất `readiness_report.json` và registry bản đầu.
3. **Giai đoạn 3 – mức ảnh hưởng:** chuyển code kiểm định H1–H9 từ notebook sang `readiness.py::score_influence`, thêm mục tiêu số bàn, thêm kiểm định riêng cho `diff_ppg`, `position_diff`. Xong khi registry có đủ cột Δ và CI.
4. **Giai đoạn 4 – nối Training và dự đoán:** `train.py` đọc registry; `predict.py` có cổng phục vụ và mô hình dự phòng; `run_all.py`.
5. **Giai đoạn 5 – phản hồi:** monitoring sau vòng đấu kích hoạt chạy lại EDA.

### 9.3 Tiêu chí hoàn thành

- [ ] `python run_all.py` chạy từ đầu đến cuối, không bước nào sửa tay đường dẫn.
- [ ] Đổi một byte trong `features.csv` → `train.py` từ chối chạy với thông báo rõ.
- [ ] Cả 5 kịch bản kiểm thử hợp đồng TV2 ↔ EDA ở mục 6.6 cho đúng kết quả mong đợi.
- [ ] `clean.py` và EDA không còn ngưỡng viết cứng trùng nhau; mọi miền giá trị nằm trong `data_contract.json`.
- [ ] Mọi yêu cầu trong `data_requests.csv` có trạng thái `fixed` (đã được EDA xác nhận lại) hoặc `wontfix` có lý do.
- [ ] Thêm một cột rò rỉ giả (ví dụ chép `home_goals` sang `home_cheat`) → registry đánh *rejected* với mã T1.
- [ ] Tắt Understat → `predict.py` vẫn ra `predictions.csv` với `data_quality_flag = fallback_model`.
- [ ] Mọi đặc trưng trong mô hình cuối đều có dòng *approved* hoặc *conditional* (đã thỏa điều kiện) trong registry.
- [ ] Trang "Data Readiness Summary" trả lời được: dữ liệu nào ảnh hưởng lớn nhất, dữ liệu nào bị loại và vì sao, dữ liệu có tính chất gì đặc biệt, có đủ điều kiện huấn luyện không.

---

## 10. Giới hạn cần nói rõ với người chấm

- Mức đóng góp của các nhóm đặc trưng sau Elo rất nhỏ (|Δ| cỡ 0,001–0,003 log loss). Với khoảng 3.400 trận đánh giá, nhiều kết luận nằm sát ranh giới ý nghĩa thống kê. Đó là bản chất của bóng đá (nhiều ngẫu nhiên), không phải lỗi quy trình. Báo cáo nên trình bày CI thay vì chỉ "có ích / không".
- Cổng EDA chứng minh dữ liệu **đủ điều kiện**, không thay cho việc đánh giá mô hình. Mô hình vẫn có thể kém nhà cái (hiện kém 0,018 log loss trong kiểm định rolling 2015→2023 và 0,016 trên test: 1,0118 so với 0,9955).
- "Ảnh hưởng" ở đây là **đóng góp dự đoán**, không phải quan hệ nhân quả.
- Các ngưỡng (5 %, 30 %, PSI 0,1/0,25, 7 ngày…) là quy ước phổ biến trong ngành, nhóm cần ghi lý do chọn và giữ cố định trong một vòng đánh giá.
