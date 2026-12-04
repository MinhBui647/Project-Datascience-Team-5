# Cơ chế cổng Readiness: hướng dẫn cho người mới

> **Tài liệu này dành cho ai?** Cho thành viên mới nhận bàn giao phần readiness (EDA, TV4) hoặc phần huấn luyện (TV7), chưa cần biết trước về thống kê hay học máy. Mọi khái niệm đều được giải thích trước khi dùng.
>
> **Số liệu minh hoạ** lấy từ lần chạy cổng ngày **04/12/2026 lúc 10:05**, kết luận `PASS_WITH_WARNINGS`. Chạy lại cổng thì các con số có thể đổi nhẹ khi có trận mới.

---

## Mục lục

0. [Đọc tài liệu này thế nào](#0-đọc-tài-liệu-này-thế-nào)
1. [Readiness là gì và vì sao cần nó](#1-readiness-là-gì-và-vì-sao-cần-nó)
2. [Từ vựng cần biết trước](#2-từ-vựng-cần-biết-trước)
3. [Bức tranh tổng thể](#3-bức-tranh-tổng-thể)
4. [Lớp 0: kiểm tra toàn vẹn dữ liệu](#4-lớp-0-kiểm-tra-toàn-vẹn-dữ-liệu)
5. [Mô-đun 4a: chọn cột cho mô hình dự đoán trận](#5-mô-đun-4a-chọn-cột-cho-mô-hình-dự-đoán-trận)
6. [Các mô-đun khác](#6-các-mô-đun-khác)
7. [Từ cột đến trạng thái của cả mô-đun](#7-từ-cột-đến-trạng-thái-của-cả-mô-đun)
8. [Danh mục cột cho TV7](#8-danh-mục-cột-cho-tv7)
9. [Thực hành: chạy, đọc kết quả, xử lý tình huống](#9-thực-hành-chạy-đọc-kết-quả-xử-lý-tình-huống)
10. [Câu hỏi thường gặp](#10-câu-hỏi-thường-gặp)
11. [Giới hạn hiện tại của cổng](#11-giới-hạn-hiện-tại-của-cổng)
12. [Bảng mã](#12-bảng-mã)
13. [Bản đồ file](#13-bản-đồ-file)

---

## 0. Đọc tài liệu này thế nào

| Bạn có… | Đọc |
|---|---|
| **10 phút** | Mục 1, mục 3, mục 8 |
| **1 giờ** (đủ để tự chạy và đọc kết quả) | Thêm mục 2, mục 5 và mục 9 |
| **Cần sửa code / đổi ngưỡng** | Đọc hết, nhất là mục 11 và mục 13 |

Nếu gặp một từ lạ, tra ngay ở **mục 2**.

---

## 1. Readiness là gì và vì sao cần nó

### 1.1. Hình dung đơn giản

Hãy tưởng tượng một nhà máy: nguyên liệu (dữ liệu) đi vào, sản phẩm (dự đoán) đi ra. **Cổng readiness là khâu kiểm tra chất lượng nguyên liệu trước khi đưa vào máy.** Nó trả lời ba câu hỏi:

1. **Dữ liệu có sạch, đúng, đầy đủ không?** Nếu không, dừng cả dây chuyền.
2. **Trong hàng trăm cột dữ liệu, cột nào thật sự giúp mô hình dự đoán tốt hơn?** Chỉ những cột đó được đưa vào.
3. **Từng phần của hệ thống (6 mô-đun) đã sẵn sàng chạy và hiển thị lên web chưa?**

### 1.2. Vì sao không để người huấn luyện tự chọn cột?

Vì có ba cái bẫy rất dễ rơi vào:

| Bẫy | Ví dụ | Cổng chặn bằng cách nào |
|---|---|---|
| **Gian lận vô tình** (rò rỉ dữ liệu) | Dùng "số cú sút của chính trận đó" để dự đoán trận đó. Mô hình trông rất giỏi, nhưng lúc dự đoán thật thì chưa có số này | Loại mọi cột chỉ biết sau trận (mục 5.2, bước 1) |
| **Ăn may** | Thử 100 cột, kiểu gì cũng có vài cột "trông có ích" do ngẫu nhiên | Đo bằng khoảng tin cậy, hiệu chỉnh so sánh bội (mục 5.4) |
| **Tốt trong quá khứ, hỏng hiện tại** | Cột tính theo nguồn đã đổi cách đo, hoặc nguồn đã ngừng cập nhật | Kiểm tra độ trôi, đổi cách đo, độ mới của nguồn (mục 5.5) |

### 1.3. Cổng nằm ở đâu trong dự án

```
TV1 thu thập ──► TV2 làm sạch ──► TV4 CỔNG READINESS ──► TV7 huấn luyện ──► TV6 web
 (crawler)       (data/clean)      (file này giải thích)    (chỉ dùng cột      (chỉ hiện mô-đun
                                         │                   được cho phép)     đã sẵn sàng)
                                         ▼
                              data/clean/readiness/
                              (kết luận, danh sách cột, việc cần làm của từng người)
```

Toàn bộ chuỗi chạy bằng một lệnh: `python run_all.py` ở thư mục gốc.

---

## 2. Từ vựng cần biết trước

Đọc lướt bảng này một lần; khi gặp lại thì quay lại tra.

### 2.1. Về dữ liệu

| Thuật ngữ | Nghĩa dễ hiểu | Ví dụ trong dự án |
|---|---|---|
| **Cột / thuộc tính / đặc trưng** (feature) | Một thông tin về trận đấu. Ba từ này dùng thay nhau | `elo_diff`: chênh lệch sức mạnh Elo hai đội |
| **Trước trận** (`pre_match`) | Biết được **trước** khi trận bắt đầu, nên dùng được để dự đoán | Điểm trung bình 5 trận gần nhất |
| **Sát giờ** (`late`) | Biết ngay trước giờ đá | Sơ đồ ra sân, danh sách chấn thương |
| **Sau trận** (`post_match`) | Chỉ biết **sau** khi trận kết thúc | Số cú sút, tỉ lệ kiểm soát bóng của chính trận đó |
| **Rò rỉ dữ liệu** (leakage) | Mô hình vô tình "nhìn thấy đáp án" khi học | Dùng số bàn hiệp 1 để đoán kết quả cả trận |
| **Elo** | Điểm sức mạnh của đội, tăng khi thắng, giảm khi thua; thắng đội mạnh được cộng nhiều hơn | Arsenal ≈ 1.720, Ipswich ≈ 1.400 |
| **Mùa giải** | Viết dạng `2023/24`; trong config ghi bằng năm bắt đầu: `2023` | |
| **`data/clean`** | Thư mục dữ liệu đã làm sạch do TV2 công bố. Gồm 4 file chính: `matches.csv`, `features.csv`, `player_matches.csv`, `player_availability.csv` | 255 cột tổng cộng |
| **`feature_spec.csv`** | "Hồ sơ" của từng cột: thuộc file nào, biết lúc nào (`timing`), từ nguồn nào, có được làm đầu vào không | |

### 2.2. Về cách chia dữ liệu

Toàn dự án dùng chung cách chia trong `config/splits.json`:

```
2000/01 ───────────── 2021/22 │ 2022/23 ── 2023/24 │ 2024/25 ── nay
           TRAIN (học)         │    DEV (chọn lựa)   │  TEST (chấm điểm cuối)
```

| Tập | Dùng để | Ví dụ đời thường |
|---|---|---|
| **Train** | Mô hình học từ đây | Sách giáo khoa |
| **Dev** | Chọn cột, chọn tham số (so sánh các phương án) | Đề thi thử |
| **Test** | Chấm điểm cuối cùng, **không được dùng để chọn bất cứ thứ gì** | Đề thi thật: chỉ làm một lần |

> **Quy tắc vàng:** cổng readiness chỉ nhìn train + dev. Nếu dùng test để chọn cột thì điểm test sẽ đẹp giả tạo, giống như học tủ đúng đề thi.

### 2.3. Về đo độ chính xác

| Thuật ngữ | Nghĩa dễ hiểu |
|---|---|
| **Mục tiêu H/D/A** (`hda`) | Đoán kết quả: đội nhà thắng (H), hòa (D), đội khách thắng (A) |
| **Mục tiêu số bàn** (`goals`) | Đoán mỗi đội ghi bao nhiêu bàn |
| **Log loss** | Điểm phạt cho dự đoán xác suất. Đoán "70% đội nhà thắng" mà đội nhà thua thì bị phạt nặng; đoán "35%" thì bị phạt nhẹ hơn. **Càng thấp càng tốt.** Đoán bừa (1/3 mỗi kết quả) được khoảng 1,10; mô hình của nhóm khoảng 1,01 |
| **Poisson NLL** | Giống log loss nhưng dành cho dự đoán số bàn. **Càng thấp càng tốt** |
| **MSE** | Trung bình bình phương sai số, dùng khi dự đoán một con số (ví dụ điểm/trận). **Càng thấp càng tốt** |
| **R²** | Mô hình giải thích được bao nhiêu phần sự khác biệt. 0 = không giải thích gì, 1 = hoàn hảo |
| **Δ (delta)** | Sai số khi **có** cột mới **trừ** sai số khi **không có**. **Δ âm = cột mới giúp ích** |

### 2.4. Về thống kê

| Thuật ngữ | Nghĩa dễ hiểu |
|---|---|
| **Mô hình nền** (base) | Mô hình đơn giản dùng làm mốc. Muốn biết cột X có ích không, ta so "nền" với "nền + X" |
| **Rolling-origin** (đánh giá lăn theo thời gian) | Để đoán mùa 2018/19, chỉ học từ các mùa **trước** 2018/19; rồi lăn sang mùa sau. Giống cách dùng thật: luôn đoán tương lai từ quá khứ |
| **Bootstrap** | Cách đo "kết quả này có chắc không": lấy mẫu lại dữ liệu hàng nghìn lần rồi xem kết quả dao động bao nhiêu. Giống tung đồng xu nhiều lần để xem đồng xu có lệch thật không |
| **Bootstrap theo cụm** | Lấy mẫu lại **cả nhóm** (cả vòng đấu, cả mùa của một đội) thay vì từng trận, vì các trận trong một nhóm giống nhau |
| **Khoảng tin cậy 95%** (CI) | Khoảng mà giá trị thật nhiều khả năng nằm trong đó. Ví dụ Δ = −0,003 với CI [−0,005; −0,001]: cả khoảng đều âm, nên **chắc chắn có ích**. Nếu CI là [−0,005; +0,001] thì **chưa chắc**, vì có thể bằng 0 |
| **p-value** | Xác suất thấy kết quả "trông có ích" này dù thực ra cột vô dụng. Càng nhỏ càng đáng tin. Ở đây p = tỉ lệ lần bootstrap mà Δ ≥ 0 |
| **So sánh bội & hiệu chỉnh Holm** | Thử nhiều cột cùng lúc thì xác suất "ăn may" tăng (thử 20 cột, trung bình 1 cột qua ngưỡng 5% do may mắn). Holm nhân p-value lên tùy số phép thử, để bù cho việc thử nhiều |
| **Tương quan Spearman (ρ)** | Mức hai cột "cùng lên cùng xuống", từ −1 đến 1. \|ρ\| ≥ 0,9 nghĩa là gần như là một cột |
| **Tương quan riêng phần** | Tương quan giữa A và B **sau khi đã loại ảnh hưởng của C**. Ví dụ: lịch khó có làm mất điểm không, **sau khi** đã tính đội mạnh hay yếu |
| **PSI** | Đo phân phối của một cột thay đổi bao nhiêu giữa hai giai đoạn. 0 = giống hệt; > 0,25 = thay đổi lớn |
| **VIF** | Đo một cột trùng thông tin với các cột khác đến đâu. > 10 là trùng nhiều |

### 2.5. Về mô hình

| Thuật ngữ | Nghĩa dễ hiểu |
|---|---|
| **Hồi quy logistic** | Mô hình cho ra xác suất (ví dụ xác suất thắng/hòa/thua) |
| **Hồi quy Poisson** | Mô hình cho ra số trung bình của một thứ đếm được (số bàn) |
| **Ridge** | Hồi quy tuyến tính có "phanh" để không học quá đà |
| **PCA** | Gộp nhiều chỉ số thành vài "trục" chính (ví dụ trục "kiểm soát bóng") |
| **Greedy trên dev** | Thử thêm từng cột một; cột nào làm điểm dev tốt hơn thì giữ, không thì bỏ; lặp đến khi không thêm được nữa |

---

## 3. Bức tranh tổng thể

### 3.1. Cổng làm việc theo ba lớp

```
                      data/clean (255 cột, 4 file)
                                │
     ┌──────────────────────────▼───────────────────────────┐
     │ LỚP 0. TOÀN VẸN (D1–D7)                              │  Lỗi ở đây ⇒ FAIL, dừng tất cả
     │ Dữ liệu có bị sửa, trùng, sai nhãn, thiếu trận?      │
     └──────────────────────────┬───────────────────────────┘
                                │ qua
     ┌──────────────────────────▼───────────────────────────┐
     │ LỚP 1. XÉT TỪNG MÔ-ĐUN, TỪNG CỘT                     │
     │  4a Trận    : 13 phép thử đăng ký + sàng lọc tự động │
     │  1  Sức mạnh: 6 phép thử P1–P6                       │
     │  2  Phong cách: độ ổn định giữa các mùa              │
     │  3  Lịch    : tương quan riêng phần                  │
     │  4b Đội hình: dữ liệu cầu thủ có mặt chưa            │
     │  5  Kiểm chứng: đủ dự đoán có kết quả chưa           │
     └──────────────────────────┬───────────────────────────┘
                                │
     ┌──────────────────────────▼───────────────────────────┐
     │ LỚP 2. TỔNG HỢP                                      │
     │  • trạng thái từng mô-đun (READY / … / NOT_READY)    │
     │  • danh mục cột cho TV7 (CHON_COT_CHO_MO_HINH.md)    │
     │  • việc cần làm của từng người (ISSUES_TVx.md)       │
     └──────────────────────────────────────────────────────┘
```

### 3.2. Ba trạng thái của một cột

| Trạng thái | Nghĩa | TV7 làm gì |
|---|---|---|
| ✅ `approved` (được duyệt) | Đã chứng minh chắc chắn có ích | Dùng ngay, cho đúng mục tiêu ghi kèm |
| ⚠️ `conditional` (có điều kiện) | Có dấu hiệu có ích nhưng chưa chắc, hoặc có rủi ro | Thử trên dev; chỉ giữ nếu dev tốt hơn và thỏa điều kiện ghi kèm |
| ❌ `rejected` (bị loại) | Không được dùng | Không đưa vào mô hình |

### 3.3. Ba trạng thái của một mô-đun

| Trạng thái | Nghĩa với web (TV6) |
|---|---|
| `READY` | Hiển thị bình thường |
| `READY_WITH_CONDITIONS` | Hiển thị, nhưng kèm ghi chú điều kiện |
| `NOT_READY` | Ẩn, hoặc ghi "đang cập nhật" |

### 3.4. Hai nguyên tắc không bao giờ được phá

1. **Ngưỡng được chốt trước khi chạy.** Mọi ngưỡng nằm trong `Readiness/config/readiness.json`. Muốn đổi thì commit kèm lý do. **Không** chỉnh ngưỡng sau khi thấy kết quả để "cho cột mình thích được qua".
2. **Không dùng tập test để chọn cột.** Cổng chỉ đánh giá trên train + dev.

---

## 4. Lớp 0: kiểm tra toàn vẹn dữ liệu

Trước khi xét bất kỳ cột nào, cổng kiểm tra dữ liệu có đáng tin không. **Chỉ cần một lỗi ở đây là kết luận `FAIL`, mọi mô-đun thành `NOT_READY`, `run_all.py` dừng lại.**

| Mã | Kiểm tra gì | Vì sao quan trọng | Ai sửa |
|---|---|---|---|
| D1 | 3 file chính khớp "dấu vân tay" SHA256 mà TV2 ghi lúc công bố | Phát hiện file bị sửa tay hoặc tải thiếu | TV2 |
| D2 | Mọi kiểm tra chất lượng của TV2 (`qa_report.json`, hiện 124 kiểm tra) đều đạt | | TV2 |
| D3 | Mã trận không trùng, không sai | Trùng trận thì mô hình học một trận hai lần | TV2 |
| D4 | Nhãn thắng/hòa/thua khớp tỉ số | | TV2 |
| D5 | Mỗi mùa đã xong có 380 trận (trừ mùa thiếu đã khai báo: 2003/04, 2004/05) | | TV2 |
| D6 | Mọi cột đều có mô tả trong `feature_spec.csv`, đúng phiên bản schema | Cột lạ có thể là cột lỗi hoặc rò rỉ | TV2 |
| D7 | **Cổng tự tính lại 43 đặc trưng từ lịch sử** rồi so với `features.csv` | Nếu lệch, rất có thể `features.py` lén dùng dữ liệu của chính trận đang dự đoán | TV2 |

---

## 5. Mô-đun 4a: chọn cột cho mô hình dự đoán trận

Đây là phần quan trọng và chặt nhất. Nó xét **từng cột của `features.csv`** (90 cột có thể làm đầu vào).

### 5.1. Sơ đồ 6 bước

Mỗi cột đi lần lượt qua 6 bước. Bị loại ở bước nào thì dừng ở đó.

```
Một cột trong features.csv
 │
 ├─ Bước 1. Biết được TRƯỚC trận không?        Không  → ❌ T1
 ├─ Bước 2. Vai trò của cột là gì?              Mốc tham chiếu → ❌ T3 · Cột đếm → chỉ gắn cờ (Q7)
 ├─ Bước 3. Là số? Đủ dữ liệu (≥ 2.000 dòng)?  Không  → ❌ Q0 / Q5
 ├─ Bước 4. KIỂM ĐỊNH: thêm cột có giúp không?  → ✅ / ⚠️ / ❌
 │           • nếu cột thuộc 13 phép thử đăng ký (I1–I13): xem mục 5.3
 │           • nếu không: sàng lọc tự động (IA), xem mục 5.6
 ├─ Bước 5. Có rủi ro gì không?                 Có → hạ xuống ⚠️ kèm điều kiện
 └─ Bước 6. Có trùng cột khác không?            |ρ| ≥ 0,90 → ❌ R1
```

Hàm làm việc này là `decide_status()` trong [readiness.py](../readiness.py). Nó có kiểm thử tự động trong [Readiness/tests/test_readiness.py](../tests/test_readiness.py).

### 5.2. Bước 1–3: lọc cơ bản

**Bước 1: thời điểm biết giá trị (T1).** `feature_spec.csv` ghi cho mỗi cột một `timing`. Chỉ `pre_match` và `late` được đi tiếp.

> Ví dụ: `home_shots` (số cú sút đội nhà **trong trận**) bị loại. Nhưng `home_shots_on_target5` (trung bình sút trúng đích **5 trận trước**) thì được xét tiếp, vì biết trước trận.

**Bước 2: vai trò (T3, Q7).**
- **Mốc tham chiếu bên ngoài** (các cột xác suất công bố trước trận): chỉ dùng để **so sánh** độ chính xác của mô hình, không làm đầu vào.
- **Cột đếm cửa sổ** (đuôi `_window_n5`, `_xg_n5`, `_fm_n5`: trong 5 trận gần nhất thật sự có bao nhiêu trận có dữ liệu): không đưa vào mô hình, chỉ để gắn nhãn "độ tin cậy thấp" khi dự đoán.

**Bước 3: kiểu và lượng dữ liệu (Q0, Q5).**
- Cột chữ (ví dụ chuỗi `WDLWW` của `home_form`) bị loại, vì đã có dạng số tương ứng.
- Cột có ít hơn **2.000** giá trị trong train + dev bị loại. Ví dụ `diff_xgot5` của FotMob mới có từ vài mùa gần đây.

### 5.3. Bước 4a: 13 phép thử đăng ký trước

#### Ý tưởng

Để biết một nhóm cột có ích không, ta làm **thí nghiệm có đối chứng**:

> **Mô hình A** = mô hình nền
> **Mô hình B** = mô hình nền **+ nhóm cột cần thử**
>
> Nếu B dự đoán tốt hơn A **trên các mùa chưa thấy**, nhóm cột có ích.

13 thí nghiệm này được **viết sẵn** trong `influence_tests` của `Readiness/config/readiness.json` trước khi chạy, nên gọi là "đăng ký trước". Viết sẵn để không ai có thể thử đi thử lại cho tới khi ra kết quả đẹp.

| Mã | Nhóm cột được thử | Mô hình nền |
|---|---|---|
| I1 | Elo | Chỉ biết tỉ lệ thắng/hòa/thua chung (`PRIOR`) |
| I2 | Phong độ 5 trận | Elo |
| I3 | Bảng xếp hạng | Elo + phong độ |
| I4 | Bàn thắng/thua tách sân nhà, sân khách | CORE6 |
| I5 | xG của Understat | CORE6, chỉ các trận có đủ dữ liệu xG |
| I6 | Sút trúng đích | CORE6 |
| I7 | Phong độ so với kỳ vọng Elo | CORE6 |
| I8 | Lịch sử đối đầu | CORE6 |
| I9 | Lợi thế sân nhà theo thời kỳ | CORE6 |
| I10 | Phong độ trên đúng sân (nhà khi đá nhà) | CORE6 |
| I11 | Lịch thi đấu (ngày nghỉ, đội mới lên hạng) | CORE6 |
| I12 | Thống kê FotMob | CORE6, chỉ các trận có đủ dữ liệu FotMob |
| I13 | Trận không khán giả (COVID) | CORE6 |

**CORE6** là 6 cột cốt lõi, kết quả của I1–I3: `elo_diff`, `diff_points5`, `diff_goals_for5`, `diff_goals_against5`, `diff_ppg`, `position_diff`. Dùng CORE6 làm nền nghĩa là ta hỏi: *"Nhóm này có thêm được gì so với những thứ cơ bản đã có?"*

#### Cách đo, từng bước

1. **Rolling-origin:** với mỗi mùa từ 2015/16 đến 2023/24, học trên các mùa trước nó, rồi dự đoán mùa đó. Làm cho cả A và B.
2. Mô hình dùng trong thí nghiệm được giữ **đơn giản và cố định**, để hiệu số phản ánh giá trị của cột chứ không phải tài chỉnh tham số:
   - kết quả H/D/A: hồi quy logistic, đo log loss;
   - số bàn: hai hồi quy Poisson (đội nhà, đội khách), đo Poisson NLL.
3. Với mỗi trận, tính **Δ = sai số của B − sai số của A**. Δ âm là tốt.
4. **Bootstrap theo vòng đấu** 2.000 lần để có khoảng tin cậy 95% cho Δ trung bình. Lấy mẫu theo vòng đấu vì các trận cùng vòng chịu chung hoàn cảnh (lịch dày, thời tiết).
5. Làm riêng cho **hai mục tiêu**, vì một cột có thể giúp đoán số bàn mà không giúp đoán kết quả.

#### Đọc kết quả

| Kết quả cho một mục tiêu | Ký hiệu | Trạng thái của cột |
|---|---|---|
| **Cả khoảng tin cậy < 0**: chắc chắn giúp | `useful` | ✅ `approved` cho mục tiêu đó |
| Δ < 0 nhưng khoảng tin cậy chứa 0: có thể giúp, chưa chắc | `weak` | ⚠️ `conditional`: "chỉ dùng nếu cải thiện trên dev" |
| Δ ≥ 0: không giúp | `no_gain` | ❌ nếu cả hai mục tiêu đều không giúp |

Trạng thái được ghi kèm `target_scope`, cho biết cột dùng cho mục tiêu nào: `hda`, `goals` hay `both`.

#### Ví dụ thật

| Phép thử | Δ log loss H/D/A [CI 95%] | Δ NLL số bàn [CI 95%] | Kết luận |
|---|---|---|---|
| I1 Elo | **−0,0947** [−0,1066; −0,0815] | **−0,1402** [−0,1589; −0,1206] | ✅ `elo_diff` approved cho cả hai: cột mạnh nhất |
| I2 Phong độ 5 trận | −0,0011 [−0,0022; **+0,0001**] | −0,0012 [−0,0029; +0,0007] | ⚠️ conditional: CI chạm qua 0 |
| I4 Bàn tách nhà–khách | +0,0007 (không giúp) | **−0,0021** [−0,0039; −0,0004] | ✅ approved **chỉ cho số bàn** |
| I10 Phong độ đúng sân | +0,0008 | **−0,0031** [−0,0054; −0,0007] | ✅ approved cho số bàn |
| I11 Lịch thi đấu | +0,0004 | +0,0004 | ❌ không giúp |
| I13 Không khán giả | +0,0002 | **+0,0011** [+0,0006; +0,0015] | ❌ làm dự đoán **tệ hơn** |

> **Đọc ví dụ I2 thế nào?** Δ = −0,0011 nghĩa là thêm phong độ 5 trận làm log loss giảm 0,0011, một chút. Nhưng khoảng tin cậy chạy tới +0,0001, tức có thể thực ra không giúp gì. Vì vậy cột chỉ được `conditional`: TV7 thử trên dev, tốt hơn thì giữ.

> **Lưu ý về Holm ở 13 phép thử này:** trạng thái được quyết định bằng khoảng tin cậy của từng phép thử. Cột `p_holm` (p sau hiệu chỉnh Holm) có được tính và ghi vào `influence_tests.csv` để tham khảo, nhưng **chưa dùng làm điều kiện**. Ví dụ I5 có CI log loss [−0,0061; −0,0003] nên được tính là `useful`, nhưng `p_holm` = 0,198, tức bằng chứng yếu hơn I1 nhiều. Riêng sàng lọc tự động (mục 5.6) thì bắt buộc qua Holm.

### 5.4. Bước 5: gắn điều kiện khi có rủi ro

Một cột qua bước 4 vẫn bị hạ xuống `conditional` nếu gặp một trong các rủi ro sau. Nhiều rủi ro thì điều kiện được cộng dồn.

| Rủi ro | Ngưỡng | Điều kiện ghi kèm | Mã | Giải thích |
|---|---|---|---|---|
| Thiếu nhiều dữ liệu ở mùa cũ, hoặc nguồn chỉ có từ một mùa nào đó | thiếu > 30% train | `train_from>=2013/14` (mùa bắt đầu đủ dữ liệu) | Q1 | Chỉ học từ mùa có dữ liệu, không bịa giá trị cho 13 mùa không có |
| Thiếu vừa phải | thiếu 5–30% | điền trung vị + cờ thiếu | Q1 | |
| Phân phối thay đổi mạnh | PSI > 0,25 | "giải thích độ trôi" | S1 | Ví dụ `league_home_adv380` có PSI 6,8, vì lợi thế sân nhà đổi hẳn sau COVID |
| Nguồn đổi cách đo giữa chừng | trung bình 3 mùa sau lệch 3 mùa trước ≥ 0,8 độ lệch chuẩn | `train_from>=<mùa đổi>` | S3 | |
| Nguồn ngừng cập nhật | `source_freshness.json` báo cũ | `source_fresh(<nguồn>)` | Q6 | Ví dụ Understat đã ngừng từ 11/2026 |

> **PSI giải thích cho người mới:** chia các giá trị của cột trong tập train thành 10 khoảng bằng nhau về số lượng, rồi xem giai đoạn khác có rơi vào các khoảng theo đúng tỉ lệ đó không. Lệch nhiều thì PSI lớn. 0,10–0,25 chỉ cảnh báo (S1), chưa đổi trạng thái; trên 0,25 thì cột thành `conditional`.

### 5.5. Bước 6: chống trùng lặp

- **R1 (loại):** hai cột đều được dùng mà có |ρ| ≥ 0,90 thì giữ cột thuộc phép thử **sớm hơn** (cơ bản hơn), loại cột kia.
  - `position_diff` bị loại vì gần như trùng `diff_ppg` (ρ = 0,955): đội nhiều điểm thì đứng cao trên bảng.
  - `h2h_home_goal_diff` bị loại vì trùng `h2h_home_points` (ρ = 0,921).
- **R2 (chỉ cảnh báo):** VIF > 10 trong các cột `approved` thì báo để TV7 không đưa các cột trùng nhau vào cùng một mô hình tuyến tính.

### 5.6. Sàng lọc tự động (IA): cho các cột chưa ai đăng ký phép thử

#### Vì sao cần

13 phép thử chỉ phủ khoảng 50 trên 90 cột. Trước đây 41 cột còn lại bị loại mặc định (mã **I0**), nên TV7 không biết chúng **vô ích thật hay chỉ là chưa ai thử**. Sàng lọc tự động tự thử chúng.

#### Cách làm

1. **Chọn ứng viên:** cột số, biết trước trận, ≥ 2.000 dòng, và chưa nằm trong I1–I13 hay CORE6.
2. **Gom nhóm theo tên gốc:** `home_elo` + `away_elo` → nhóm `elo`. Hiện có **21 nhóm** từ 41 cột.
3. **Thí nghiệm y hệt mục 5.3:** nền CORE6, rolling-origin, bootstrap theo vòng đấu, hai mục tiêu. Cột FotMob hoặc Understat tự động chỉ xét các trận có đủ dữ liệu.
4. **Ngưỡng chặt hơn:** danh sách này không đăng ký trước, và thử 21 nhóm cùng lúc thì rủi ro ăn may lớn hơn. Một nhóm chỉ được tính là có ích khi **cả khoảng tin cậy < 0 VÀ p sau Holm (trên 21 nhóm) < 0,05**.
5. **Trạng thái:**
   - có ích → **tối đa `conditional`** (thử trên dev), không bao giờ được `approved` trực tiếp;
   - còn lại → ❌ `rejected` với mã `IA`. Nghĩa là "đã thử, không có ích rõ", khác với I0 "chưa ai thử".

   Bước 5 và 6 (rủi ro, trùng lặp) vẫn áp dụng như thường.
6. **Muốn lên `approved`:** TV4 đăng ký nhóm đó thành một phép thử I mới trong config. Lần chạy sau sẽ kiểm tra lại trên phép thử chính thức.

#### Kết quả hiện tại

4 nhóm đạt, cả 4 chỉ giúp **dự đoán số bàn**:

| Nhóm | Cột | Δ NLL số bàn [CI 95%] | p Holm |
|---|---|---|---|
| IA1 | `home_elo`, `away_elo` | −0,0023 [−0,0037; −0,0009] | < 0,001 |
| IA3 | `home_position`, `away_position` | −0,0009 [−0,0015; −0,0003] | 0,027 |
| IA8 | `home_shots_on_target5`, `away_shots_on_target5` | −0,0075 [−0,0124; −0,0030] | 0,010 (kèm `train_from>=2013/14`) |
| IA20 | `home_goals_for_pg`, `away_goals_for_pg` | −0,0036 [−0,0058; −0,0015] | 0,010 |

17 nhóm còn lại (33 cột) bị loại với mã IA, kể cả `home_xg5` và `home_possession5`: chúng có Δ < 0 nhưng không vượt qua Holm.

> **Bài học thực tế:** greedy trên dev của Training_ML_Hethong đã giữ 4 cột (`home_goals_for_pg`, `away_goals_for_pg`, `home_elo`, `home_position`) cho mô hình số bàn. Nhưng trên tập test, log loss H/D/A là **1,0137**, không tốt hơn mô hình dự phòng (1,0122). Có ích "thật về thống kê" không có nghĩa là có ích "đáng kể": mức cải thiện ở đây rất nhỏ.

### 5.7. Theo chân một cột từ đầu đến cuối

**Ví dụ 1: `diff_shots_on_target5`** (chênh lệch trung bình sút trúng đích 5 trận gần nhất)

| Bước | Kết quả |
|---|---|
| 1. Trước trận? | Có (tính từ 5 trận trước) → đi tiếp |
| 2. Vai trò | Đầu vào mô hình |
| 3. Số? Đủ dữ liệu? | Có |
| 4. Phép thử I6 | H/D/A: Δ −0,0027, CI chứa 0 (`weak`). Số bàn: Δ −0,0041 [−0,0076; −0,0006] (`useful`) → **approved cho số bàn** |
| 5. Rủi ro | Dữ liệu chỉ có từ 2013/14 → `train_from>=2013/14`; PSI hiện tại 0,27 > 0,25 → "giải thích độ trôi". Hạ xuống **conditional** |
| 6. Trùng lặp | Không |
| **Kết luận** | ⚠️ conditional cho số bàn. Trong danh mục: **"mô hình riêng"**, tức chỉ dùng trong mô hình học từ 2013/14 |

**Ví dụ 2: `home_wins5`** (số trận thắng trong 5 trận gần nhất của đội nhà)

| Bước | Kết quả |
|---|---|
| 1–3 | Qua |
| 4. Không thuộc I1–I13 → sàng lọc IA4 | Δ ≥ 0 cho cả hai mục tiêu (`no_gain`) |
| **Kết luận** | ❌ rejected, mã IA. Thông tin này đã nằm trong `diff_points5` |

### 5.8. Tổng kết mô-đun 4a

Trong 90 cột đầu vào: **10 approved, 25 conditional, 55 rejected**.

| Lý do bị loại | Số cột |
|---|---|
| IA: sàng lọc tự động, không có ích rõ | 33 |
| Q5: quá ít dữ liệu | 11 |
| I11: lịch thi đấu không giúp | 6 |
| Q0: cột chữ | 2 |
| R1: trùng cột khác | 2 |
| I13: không khán giả, làm tệ hơn | 1 |

Không còn cột nào mang mã I0.

### 5.9. Sau cổng: bên huấn luyện quyết định các cột `conditional`

Cổng chỉ nói một cột conditional **có thể** dùng. Quyết định cuối nằm ở bên huấn luyện, và cũng chỉ dựa trên dev:

- [Training_ML_Hethong/m4a_match.py](../../Training_ML_Hethong/m4a_match.py) đọc **toàn bộ** registry và thử **từng cột** conditional theo kiểu greedy. Cột có điều kiện `train_from` / `source_fresh` / `_n5>=` cần mô hình riêng nên tạm bỏ qua.
- [Training ML/train.py](../../Training%20ML/train.py) chỉ xét **danh sách cố định** (`LR_CANDIDATES`, `POI_CANDIDATES`) và thử **cả nhóm** conditional một lần. Cột mới không tự vào; phải thêm tay.

Cổng còn **kiểm tra ngược** mô hình đã huấn luyện (đọc `model_features.json`):

| Mã | Nghĩa | Làm gì |
|---|---|---|
| M0 | Chưa có mô hình | Chạy `train.py` |
| M1 | Mô hình đang dùng cột không còn được phép | Huấn luyện lại |
| M2 | Mô hình học trên dữ liệu cũ hơn hiện tại | Huấn luyện lại khi muốn cập nhật |
| CH | Một cột mô hình đang dùng vừa đổi trạng thái | Huấn luyện lại và so trên dev |

---

## 6. Các mô-đun khác

Mỗi mô-đun trả lời một câu hỏi khác, nên "cột tốt" được định nghĩa khác. Nhưng đều giữ ba nguyên tắc: **đánh giá trên dữ liệu chưa thấy, có khoảng tin cậy, chỉ dùng train + dev**.

### 6.1. Mô-đun 1: Sức mạnh thật

**Câu hỏi:** sau 10 (hoặc 19) trận đầu mùa, thông tin nào giúp dự đoán **điểm/trận ở phần còn lại của mùa** tốt hơn chỉ nhìn điểm/trận hiện tại?

> Vì sao hỏi vậy? Một đội có thể đang nhiều điểm nhờ may mắn. Nếu chỉ số khác (Elo, xG) dự đoán tương lai tốt hơn thì chỉ số đó phản ánh "sức mạnh thật".

- **Nền:** `ppg` (điểm/trận hiện tại). Thử thêm **từng** đầu vào một.
- **Mô hình:** Ridge, rolling-origin theo mùa. **Đo:** Δ MSE.
- **Bootstrap theo đội–mùa:** hai điểm cắt (sau 10 và sau 19 trận) của cùng một đội trong một mùa không độc lập.
- Quy tắc trạng thái giống 4a. Đầu vào có từ sau 2000/01 → `train_from`; nguồn cũ → `source_fresh`.

| Phép thử | R² nền → mới | Δ MSE [CI 95%] | Kết luận |
|---|---|---|---|
| P1 Elo | 0,485 → **0,597** | −0,0278 [−0,0434; −0,0133] | ✅ approved |
| P2 Hiệu số bàn | 0,485 → 0,510 | −0,0061 [−0,0148; +0,0019] | ⚠️ CI chứa 0 |
| P3 xG Understat | 0,494 → 0,593 | −0,0253 [−0,0376; −0,0132] | ⚠️ từ 2014/15, nguồn đã ngừng |
| P4 xG FotMob | 0,479 → 0,583 | −0,0279 [−0,0551; −0,0029] | ⚠️ từ 2020/21 |
| P5 Sút trúng đích | 0,505 → 0,571 | −0,0164 [−0,0297; −0,0039] | ⚠️ từ 2013/14 |
| P6 Cơ hội lớn | 0,466 → 0,514 | −0,0122 [−0,0244; −0,0007] | ⚠️ từ 2016/17 |

Cổng **đề xuất** bắt đầu từ `ppg + elo + fm_xgd_pg`. Training_ML_Hethong thử mọi tổ hợp trên dev và chọn cả 6 đầu vào.

**Trạng thái:** `READY_WITH_CONDITIONS`, vì có đầu vào chỉ dùng từ một mùa nào đó.

### 6.2. Mô-đun 2: Hồ sơ phong cách

**Câu hỏi:** chỉ số nào (kiểm soát bóng, chuyền, tắc bóng…) phản ánh **cách chơi ổn định** của đội, chứ không phải nhiễu hay "sức mạnh trá hình"?

> "Sức mạnh trá hình" là gì? Đội mạnh thường kiểm soát bóng nhiều. Nếu không tách ra, "kiểm soát bóng cao" chỉ đang nói "đội này mạnh", chứ không nói gì về phong cách.

Mô-đun này không có biến cần dự đoán, nên không làm thí nghiệm có/không như 4a. Mỗi chỉ số đi qua 5 bước:

1. **Đủ dữ liệu:** ≥ 60 đội–mùa (không → Q5).
2. **Tách sức mạnh:** hồi quy chỉ số theo Elo. Nếu Elo giải thích ≥ 50% (R² ≥ 0,50) → chỉ dùng **phần dư** (phần Elo không giải thích được) (mã SP).
3. **Ổn định giữa các mùa:** phần dư mùa này và mùa sau của cùng đội phải tương quan ≥ 0,30. Phong cách thật thì phải lặp lại; không lặp lại thì là nhiễu → ❌ ST1.
4. **Đổi cách đo** → `train_from` (S3).
5. **Trùng lặp:** phần dư hai chỉ số |ρ| ≥ 0,90 → giữ chỉ số đứng trước.

| Chỉ số | Elo giải thích | Ổn định | Kết luận |
|---|---|---|---|
| `possession` | 66% | 0,62 | ✅ dùng phần dư (SP) |
| `interceptions` | 13% | 0,76 | ✅ dùng giá trị gốc |
| `corners` | 46% | **0,28** | ❌ ST1: không ổn định |
| `saves` | 40% | **0,28** | ❌ ST1 |
| `touches_opp_box` | — | — | ❌ Q5: thiếu dữ liệu |

**13/16** chỉ số đạt, trong đó 5 chỉ số dùng phần dư.

**Trục phong cách (PCA):** cổng gộp 13 chỉ số thành 3 trục, rồi kiểm tra độ ổn định bằng cách học trục riêng trên mùa chẵn và mùa lẻ; hai lần học phải ra cùng hướng (≥ 0,70).
- Trục 1 ổn định 0,886 ✅; trục 2 chỉ 0,505 ❌.
- **Xét từng trục, không lấy trung bình** (sửa ngày 04/12/2026). Trước đây cổng lấy trung bình hai trục (0,695 < 0,70) rồi kết luận "chưa hiển thị trục nào", trong khi Training_ML_Hethong lại hiển thị trục 1. Hai nơi nói hai điều khác nhau. Lấy trung bình một trục tốt với một trục kém thì không nói được gì về từng trục, nên giờ cả cổng (`readiness_modules.style_module`) và mô-đun 2 (`usable_axes` trong `m2_style.py`) dùng cùng một quy tắc: trục nào ≥ 0,70 thì được hiển thị.
- Kết quả: mô-đun là `READY_WITH_CONDITIONS` với điều kiện "**chỉ trục 1** ổn định: web chỉ hiển thị trục đó và từng chỉ số". Nếu không trục nào đạt thì điều kiện trở thành "chỉ hiển thị từng chỉ số". Kiểm thử: `Readiness/tests/test_readiness.py::test_style_axes_are_judged_axis_by_axis`.

### 6.3. Mô-đun 3: Độ khó lịch thi đấu

**Câu hỏi:** lịch 5 trận tới khó hay dễ có ảnh hưởng tới số điểm giành được **sau khi đã tính đội mạnh hay yếu** không?

- Độ khó = Elo trung bình của 5 đối thủ, trừ 65 nếu đá sân nhà, cộng 65 nếu đá sân khách.
- Chia lịch sử thành **2.841** chuỗi 5 trận. Tính **tương quan riêng phần** giữa độ khó và số điểm, sau khi loại ảnh hưởng của Elo bản thân.
- Bootstrap theo đội–mùa. Chỉ `READY` khi cả khoảng tin cậy < 0.

**Kết quả:** ρ riêng phần = **−0,236** [−0,270; −0,202]. Cùng sức mạnh, 20% lịch dễ nhất được **7,84** điểm/5 trận, 20% lịch khó nhất chỉ **5,96**. Cổng còn kiểm tra mỗi đội có đủ 5 trận sắp đá (SC1): hiện đủ cho 20/20 đội.

**Trạng thái:** `READY`.

### 6.4. Mô-đun 4b: Đội hình dự kiến

Cổng hiện **chỉ kiểm tra dữ liệu có mặt**, chưa kiểm tra cột nào giúp dự đoán:
- `data/clean/player_matches.csv` tồn tại (đã qua 8 kiểm tra của `players.py`);
- có đủ 6 cột `element`, `team`, `kickoff_time`, `fixture`, `starts`, `minutes`.

Thiếu file hoặc thiếu cột thì báo L1 (TV2) hoặc L2 (TV1). Việc chọn đặc trưng cho mô hình đội hình do bên huấn luyện tự đánh giá trên dev.

**Trạng thái:** `READY` (nghĩa là *dữ liệu có mặt*, không phải *cột đã được kiểm chứng*; xem mục 11).

### 6.5. Mô-đun 4c: Chiến thuật (sơ đồ, thay người)

**Cổng chưa có mô-đun riêng cho 4c.** Training_ML_Hethong cho 4c dùng chung cổng với 4b: 4b sẵn sàng thì 4c được chạy. Việc kiểm chứng OVR và chính sách chọn sơ đồ đang nằm ở bên huấn luyện.

### 6.6. Mô-đun 5: Bảng kiểm chứng

Không chọn cột. Chỉ đếm số dự đoán đã có kết quả thật. Phải đủ **30** mới công bố tỉ lệ đúng. Hiện có 15/30 → `READY_WITH_CONDITIONS` (K1).

### 6.7. Kiểm tra dùng chung

- **E1 (Elo có đáng tin không):** chia trận theo 10 khoảng xác suất thắng mà Elo dự đoán, so với kết quả thật. Lệch lớn nhất phải ≤ 0,03; hiện 0,022 ✅.
- **Y7 (mùa bất thường):** mùa có tỉ lệ đội nhà thắng lệch hẳn các mùa khác (|z| > 2,5). Hiện báo **2020/21**: 37,9% so với 46,4%, đúng mùa đá không khán giả. TV7 cần ghi cách xử lý vào MODEL_CARD.

---

## 7. Từ cột đến trạng thái của cả mô-đun

| Mô-đun | `NOT_READY` khi | `READY_WITH_CONDITIONS` khi | Hiện tại |
|---|---|---|---|
| 1 Sức mạnh | Không đầu vào nào ngoài `ppg` giúp được | Đầu vào tốt cần `train_from` hoặc nguồn cũ | READY_WITH_CONDITIONS |
| 2 Phong cách | Dưới 4 chỉ số đạt | Có trục chưa ổn định (xét từng trục), hoặc có chỉ số conditional | READY_WITH_CONDITIONS |
| 3 Lịch | Không liên quan rõ tới điểm, hoặc không có trận sắp đá | Chưa đủ 5 trận tới cho mọi đội | READY |
| 4a Trận | Lớp 0 FAIL, hoặc không cột nào approved cho H/D/A | Không có trận sắp đá (U1), hoặc mô hình cần huấn luyện lại (M0/M1/CH) | READY |
| 4b Đội hình | Thiếu file hoặc cột cầu thủ | — | READY |
| 5 Kiểm chứng | Chưa có lịch sử dự đoán | Chưa đủ 30 dự đoán có kết quả | READY_WITH_CONDITIONS |

Mỗi vấn đề được gắn **người sửa, người cần biết, việc cần làm, dấu hiệu xong** (khối `issue_owners` trong `Readiness/config/readiness.json`), rồi ghi vào `ISSUES_<TVx>.md` cho từng người.

---

## 8. Danh mục cột cho TV7

### 8.1. Vấn đề nó giải quyết

Registry trả lời "cột X có được phép không?". Nhưng người huấn luyện bắt đầu từ câu hỏi ngược lại: **"data/clean có 255 cột, cột nào vào mô hình của mình?"**. Module [column_catalog.py](../column_catalog.py) trả lời câu này: **mọi cột** của 4 file đều được xếp vào đúng **một** cách dùng.

### 8.2. Chín cách dùng

| Cách dùng | TV7 làm gì | Số cột |
|---|---|---|
| **dùng ngay** | Đưa thẳng vào mô hình của mục tiêu ghi ở cột `target` | 12 |
| **thử trên dev** | Thêm vào, chỉ giữ nếu sai số dev giảm | 25 |
| **mô hình riêng** | Chỉ dùng trong mô hình học từ mùa có dữ liệu (xem `condition`) | 8 |
| **dùng gián tiếp** | Cột thô sau trận; mô hình dùng đặc trưng tính từ nó (xem cột `via`, `modules`) | 34 |
| **chỉ gắn cờ** | Nhãn "độ tin cậy thấp", không phải đầu vào | 6 |
| **chỉ so sánh** | Mốc tham chiếu bên ngoài | 21 |
| **chưa khai thác** | Có dữ liệu nhưng chưa có đặc trưng trước trận nào (thẻ đỏ, tỉ số hiệp 1, xG tình huống cố định, trọng tài…) | 28 |
| **không dùng** | Cổng loại; xem `reason_codes` | 66 |
| **định danh / mục tiêu** | Khóa ghép, nhãn, cờ trạng thái | 55 |

**Chỉ 3 dòng đầu (45 cột) là đầu vào trực tiếp của mô hình.**

### 8.3. Cách xếp

- **`features.csv`:** theo registry 4a.
  - `approved` → dùng ngay.
  - `conditional` có điều kiện `train_from` / `source_fresh` / `_n5>=` → mô hình riêng.
  - `conditional` khác → thử trên dev.
- **`matches.csv`:**
  - cột xác suất công bố trước trận → chỉ so sánh;
  - cột sau trận → tìm các đặc trưng trước trận tính từ nó (ví dụ `home_shots_on_target` → `diff_shots_on_target5`), đầu vào mô-đun 1, chỉ số mô-đun 2. Có cái được phép → dùng gián tiếp; có nhưng đều bị loại → không dùng; không có gì → chưa khai thác.
- **Dữ liệu cầu thủ:** cột không phải khóa → thử trên dev, và **chỉ dùng dạng trễ** (tính từ các trận trước).

### 8.4. Hai file kết quả

- **`CHON_COT_CHO_MO_HINH.md`**: bản đọc cho người. Chia theo mô-đun và mục tiêu, danh sách "thử trên dev" xếp theo mức giúp (Δ). Cuối file có phần "Dữ liệu chưa khai thác".
- **`column_catalog.csv`**: bản cho máy. Mỗi cột một dòng: `use`, `modules`, `target`, `status`, `condition`, `reason_codes`, `evidence`, `via`, `how_to`.

Cả hai nằm trong `data/clean/readiness/`, nên **ai tải data/clean về đều có luôn danh mục**.

---

## 9. Thực hành: chạy, đọc kết quả, xử lý tình huống

### 9.1. Chạy

```bash
# Cả dự án (kéo dữ liệu → làm sạch → cổng → huấn luyện → dự đoán)
python run_all.py

# Chỉ chạy cổng (khoảng 2–3 phút)
python Readiness/readiness.py  # mã thoát 1 nếu FAIL

# Kiểm thử của cổng
python -m pytest Readiness/tests -q
```

### 9.2. Đọc kết quả theo thứ tự này

Mọi file nằm trong `data/clean/readiness/` (bản gốc ở `Readiness/reports/`).

| Thứ tự | File | Trả lời câu hỏi |
|---|---|---|
| 1 | `READINESS_SUMMARY.md` | Kết luận chung là gì? Mô-đun nào sẵn sàng? |
| 2 | `ISSUES_<TVx>.md` | Mình (TVx) cần làm gì? |
| 3 | `CHON_COT_CHO_MO_HINH.md` | (TV7) Cột nào vào mô hình nào? |
| 4 | `GIAI_THICH_MA.md` | Mã lạ (S1, Q6…) nghĩa là gì? |
| Khi cần chi tiết | `feature_registry.csv` | Vì sao cột X có trạng thái này? |
| | `influence_tests.csv`, `screening_tests.csv`, `strength_tests.csv` | Bằng chứng số liệu của từng phép thử |
| | `column_catalog.csv` | Mọi cột, lọc bằng Excel hoặc pandas |
| | `readiness_report.json` | Toàn bộ kết quả cho máy đọc |

**Mẹo đọc một dòng trong `feature_registry.csv`:**
- `status` = trạng thái;
- `target_scope` = dùng cho mục tiêu nào;
- `reason_codes` = các mã lý do, mã đầu tiên là phép thử (ví dụ `I6;Q1;S1`);
- `condition` = điều kiện bằng chữ;
- `delta_*`, `ci_low_*`, `ci_high_*` = bằng chứng.

### 9.3. Tình huống thường gặp

| Tình huống | Làm gì |
|---|---|
| Kết luận `FAIL` | Xem phần `blocking` trong `READINESS_SUMMARY.md`. Hầu hết là việc của TV2 (mã D1–D7): chạy lại `run_prepare.py`. **Không** sửa tay file trong data/clean |
| Muốn thêm một cột mới | Xem mục 9.4 |
| Cột mình nghĩ là tốt lại bị loại | Tra dòng của cột trong `feature_registry.csv`, đọc `reason_codes` và bằng chứng. Nếu là IA: đã thử và không có ích rõ. Nếu nghĩ phép thử chưa công bằng (ví dụ nền chưa phù hợp), bàn với TV4 để đăng ký phép thử I riêng, **trước** khi chạy |
| Mô hình báo M1 hoặc CH | Huấn luyện lại: `python run_all.py --train` |
| Cảnh báo S1 (độ trôi) | TV4 ghi giải thích vào báo cáo EDA. Cảnh báo không chặn huấn luyện |
| Cảnh báo Y7 | TV7 ghi quyết định vào MODEL_CARD (ví dụ: giữ mùa 2020/21 và ghi rõ, hoặc giảm trọng số mùa đó) |
| Muốn đổi một ngưỡng | Sửa `Readiness/config/readiness.json`, commit **kèm lý do**, rồi chạy lại. Không đổi ngưỡng chỉ để một cột được qua |

### 9.4. Đưa một cột mới vào mô hình

1. **TV2:** thêm cột vào `features.py`; mô tả trong `data_dictionary.py` (nhớ `timing` = `pre_match` hoặc `late`); tăng `schema_version`; ghi `CHANGELOG_SCHEMA.md`; chạy `run_prepare.py`.
2. **Chạy cổng:** cột mới **tự được sàng lọc (IA)**. Có ích rõ thì thành `conditional` và hiện ở "thử trên dev" trong `CHON_COT_CHO_MO_HINH.md`.
3. **TV7:** Training_ML_Hethong tự thử cột trên dev. `Training ML/train.py` thì phải thêm tay vào danh sách cột.
4. **(Nếu muốn `approved`) TV4:** đăng ký cột thành phép thử I trong `influence_tests`, ghi rõ `base` và `add`, commit **trước** khi chạy lại cổng.

---

## 10. Câu hỏi thường gặp

**Sao không chọn cột theo tương quan cao với kết quả cho nhanh?**
Vì tương quan cao không có nghĩa là **giúp thêm**. `home_wins5` có tương quan rõ với hiệu số bàn (ρ = 0,19), nhưng thông tin đó đã có trong `diff_points5` và `elo_diff`; sàng lọc IA4 cho thấy thêm vào không làm dự đoán tốt hơn. Thí nghiệm "nền so với nền + cột" đo đúng thứ ta cần: **phần đóng góp thêm**.

**Sao lại có trạng thái `conditional`, không chỉ có/không?**
Vì nhiều cột "có thể giúp nhưng chưa chắc", hoặc "giúp nhưng có rủi ro" (thiếu dữ liệu mùa cũ, nguồn đổi cách đo). Loại hẳn thì phí, dùng thẳng thì liều. `conditional` để bên huấn luyện kiểm tra thêm trên dev.

**Sao cột tìm qua sàng lọc tự động không bao giờ được `approved` ngay?**
Vì danh sách đó không chốt trước, và thử nhiều nhóm cùng lúc dễ ăn may. Để lên `approved`, cột phải qua một phép thử chính thức được đăng ký trước.

**Sao không dùng tập test để kiểm chứng luôn cho chắc?**
Dùng test để chọn thì điểm test không còn khách quan: giống xem trước đề thi rồi khoe điểm cao.

**Elo xuất hiện ở nhiều mô-đun, có bị đếm trùng không?**
Mỗi mô-đun hỏi một câu khác nhau, nên cùng một thông tin có thể được kiểm tra nhiều lần cho nhiều mục đích: `elo_diff` cho 4a, `elo` cho mô-đun 1, Elo đối thủ cho mô-đun 3. Không sai, nhưng khi đếm "hệ thống dùng bao nhiêu cột" thì nhớ trừ phần trùng.

**Cột có ích về thống kê, sao điểm test không tốt lên?**
"Có ích về thống kê" nghĩa là **chắc chắn khác 0**, không có nghĩa là **lớn**. Δ −0,002 là thật nhưng rất nhỏ; dao động bình thường giữa các mùa có thể lớn hơn. Xem ví dụ ở mục 5.6.

**Bootstrap theo vòng đấu khác gì bootstrap từng trận?**
Các trận cùng vòng thường giống nhau (cùng lịch dày, cùng thời tiết). Lấy mẫu từng trận sẽ tưởng mình có nhiều thông tin độc lập hơn thực tế, nên khoảng tin cậy hẹp giả tạo. Lấy mẫu cả vòng thì trung thực hơn.

---

## 11. Giới hạn hiện tại của cổng

Người nhận bàn giao nên biết những chỗ cổng **chưa** làm, để không hiểu nhầm `READY` là "đã chứng minh mọi thứ".

| Giới hạn | Hệ quả | Hướng cải thiện |
|---|---|---|
| **4b chỉ kiểm dữ liệu có mặt** | 13 đặc trưng của mô hình đội hình chưa được cổng kiểm chứng | Thêm phép thử đóng góp cho 4b (ví dụ có/không có dữ liệu chấn thương) |
| **4c không có cổng riêng** | OVR và chính sách sơ đồ chỉ được kiểm ở bên huấn luyện | Thêm mô-đun `tactics` vào `Readiness/config/readiness.json` |
| **Mô-đun 6 (mô phỏng mùa giải) không có cổng riêng** | Dùng chung trạng thái của 4a (nó chỉ dùng mô hình số bàn 4a); độ bất định σ được chọn bằng kiểm chứng ngược ở bên huấn luyện | Nếu muốn cổng kiểm: thêm điều kiện "đủ ≥ 5 trận đã đá cho mọi đội" trước khi công bố xác suất vô địch / xuống hạng |
| **Holm chưa là điều kiện cho I1–I13** | Một phép thử đăng ký có thể `useful` dù p sau Holm lớn (ví dụ I5) | Thêm yêu cầu `p_holm < 0,05` cho `approved` nếu nhóm muốn chặt hơn |
| **Tập dev của mô-đun 1 rất nhỏ** (80 dòng) | Chọn tổ hợp đầu vào trên dev có thể không ổn định | Dùng thêm rolling-origin khi chọn tổ hợp |
| **`Training ML/train.py` dùng danh sách cột cố định** | Cột mới qua sàng lọc không tự vào | Cho `train.py` đọc registry như Training_ML_Hethong |
| **Bên huấn luyện chọn cột `conditional` trên một khung dev cố định (2022/23–2023/24)** | Hai mùa dev có lợi thế sân nhà như thời trước (đội nhà thắng 48%, 46%), còn ba mùa test chỉ 41–43%. Các lựa chọn trên dev vì thế bỏ qua những cột hoặc cách học giúp được ở giai đoạn test (mục 11.1) | Bên huấn luyện dùng rolling-origin giống cổng (mục 11.1, đề xuất A) |
| **Mô-đun 5 (K1) đếm lịch sử của `Training ML/`**, không phải của `Training_ML_Hethong/` (hệ thống web đọc) | Cổng báo 15/30 trận đã có kết quả, trong khi bảng kiểm chứng của web mới bắt đầu từ 04/12/2026 (n = 0) | Cho `track.history_file` trong `Readiness/config/readiness.json` trỏ thêm tới `Training_ML_Hethong/outputs/predictions_history.csv` |
| **Không kiểm `gameweek` của các mùa đã đá** | `gameweek` trống ở toàn bộ 2024/25 và 2025/26 mà cổng không báo; phân tích theo vòng đấu của hai mùa này âm thầm sai (ví dụ bootstrap theo vòng gộp 760 trận thành một cụm) | Thêm kiểm tra dữ liệu (đề xuất D) |

### 11.1. Đề xuất bổ sung cho cổng sau đợt kiểm chứng 04/12/2026

Các đề xuất này đến từ `Training_ML_Hethong/evaluate_system.py` (kết quả: `Training_ML_Hethong/models/EVALUATION.md`, mục 10 của `Training_ML_Hethong/README.md`). **Chưa đề xuất nào được áp dụng.** Muốn áp dụng thì đi đúng quy trình: đăng ký trước trong `Readiness/config/readiness.json`, chạy lại cổng, bên huấn luyện chỉ dùng khi cổng (hoặc dev) cho phép.

**Bằng chứng chung.** Mô hình 4a đang phục vụ **đánh giá quá cao đội nhà** trên tập test:

| Mùa | P(đội nhà thắng) trung bình mô hình dự báo | Tỉ lệ đội nhà thắng thật |
|---|---|---|
| 2024/25 | 0,459 | 0,408 |
| 2025/26 | 0,461 | 0,426 |
| 2026/27 (đến vòng 13) | 0,463 | 0,434 |

Khi mô hình dự báo đội nhà thắng 0,6–0,7, thực tế chỉ 55%. Lớp hòa và lớp đội khách thì hiệu chỉnh tốt. Khoảng cách log loss tới nhà cái là 0,0165, có ý nghĩa thống kê (khoảng tin cậy 95% [0,0055; 0,0276], bootstrap theo tuần).

> **Cập nhật 15:50 cùng ngày:** đề xuất A đã được áp dụng cho 4a (xem dưới). P(đội nhà) trung bình giảm còn 0,45, khoảng cách tới nhà cái còn 0,0113 [0,0015; 0,0206], test log loss 1,0137 → 1,0082.

**A. Bên huấn luyện chọn bằng rolling-origin, kể cả chu kỳ bán rã của trọng số mẫu (TV7; cổng chỉ cần ghi yêu cầu). ✅ ĐÃ ÁP DỤNG cho 4a ngày 04/12/2026.**
Training_ML_Hethong chọn cột có điều kiện của mô hình số bàn, nguồn xác suất H/D/A (ma trận Poisson thắng lớp logistic: 0,9605 so với 0,9624) và ngưỡng kết luận bằng rolling-origin 2016/17 → 2023/24. Trọng số theo độ mới không được chọn (rolling dev ngang nhau khi dùng nguồn Poisson). Việc còn lại cho cổng: ghi khóa `selection` vào `Readiness/config/readiness.json` để quy tắc này thành hợp đồng chung.

Phân tích ban đầu (trước khi áp dụng):
Thử nghiệm: học với trọng số mẫu 0,5^(tuổi mùa / 4) làm log loss test giảm từ 1,0137 xuống 1,0116, và P(đội nhà) về gần thực tế. Nhưng dev hiện tại xấu đi (0,9512 → 0,9535) nên không được áp dụng. Cổng đo phép thử I1–I13 bằng rolling-origin qua 9 mùa, còn bên huấn luyện chỉ dùng 2 mùa dev, nên hai bên có thể kết luận khác nhau về cùng một thay đổi. Đề xuất ghi vào mục `splits` của `Readiness/config/readiness.json` một khóa `selection: "rolling_origin"` để cả hai bên chọn trên cùng một khung.

**B. Đăng ký trước phép thử I14: sức mạnh đội hình dự kiến `diff_xi_ovr` (TV4 đăng ký; TV2 + TV7 tạo cột).** ⚠️ Thử nghiệm sơ bộ ngày 04/12 (Training_ML_Hethong/evaluate_system.py mục 4) cho kết quả **âm tính**: học hệ số trên một mùa FPL rồi áp sang mùa kia làm log loss xấu đi (0,9548 → 0,9611), dù có dùng đội hình thật. Chỉ nên đăng ký I14 khi có OVR tốt hơn điểm FPL (ví dụ điểm WhoScored).
- **Giả thuyết:** chênh OVR của hai đội hình **dự kiến** (đội hình 4b dự đoán trước trận, đã tính chấn thương; OVR theo 4c) giúp dự đoán số bàn và H/D/A, sau khi đã có Elo và phong độ.
- **Căn cứ:** ở mô-đun 4c, OVR đội hình có tương quan riêng phần 0,076 với hiệu số bàn sau khi tính Elo (R² 0,132 → 0,139). Nhà cái biết tin đội hình còn mô hình 4a thì chưa.
- **Ràng buộc chống rò rỉ:** phải dùng đội hình **dự kiến** (biết trước trận), **không** dùng đội hình thật của trận đó.
- **Đo:** cột chỉ có từ 2022/23 (FPL), nên khai báo `train_from: 2022/23`; rolling-origin trên 2023/24 → 2025/26. Kết quả `useful` thì vào đường "mô hình riêng" (danh mục cột, mục 8).
- **Việc cần trước:** TV7 xuất lịch sử đội hình dự kiến trước trận cho 2022/23 → nay (từ `m4b_lineup.build_features`); TV2 nối vào `features.csv`.

**C. Đăng ký trước phép thử I15: lợi thế sân nhà theo giai đoạn `league_home_adv380` (TV4).**
Cột này hiện `conditional` qua I9: khoảng tin cậy chứa 0 (Δ log loss −0,0007; CI cao +0,0008), kèm cảnh báo độ trôi PSI rất lớn (1,74 và 6,81). PSI lớn ở đây là đúng bản chất của cột (nó đo chính sự thay đổi theo thời gian), không phải lỗi dữ liệu. Đề xuất tách thành phép thử riêng với giả thuyết một chiều "khi lợi thế sân nhà của giai đoạn thấp, P(đội nhà thắng) phải thấp hơn", đo trên các mùa sau 2019/20, và ghi rõ rằng PSI không phải lý do loại cột này.

**D. Kiểm tra dữ liệu mới: `gameweek` của trận đã đá (TV4 thêm, TV2 sửa).**
Mùa đã kết thúc mà có trận đã đá thiếu `gameweek` thì báo WARN cho TV2 (mã đề xuất Q9). Hiện 760/760 trận của 2024/25–2025/26 thiếu `gameweek`.

**E. Theo dõi đúng hệ thống web ở mô-đun 5 (TV4).** Xem dòng K1 trong bảng giới hạn ở trên.

**Đã làm ngay trong đợt này (không cần đăng ký vì không đổi quyết định của cột nào):** cổng xét độ ổn định trục phong cách **từng trục** (mục 6.2). Trạng thái mô-đun 2 không đổi (`READY_WITH_CONDITIONS`); chỉ câu điều kiện đổi từ "chưa hiển thị trục" thành "chỉ trục 1 ổn định: web chỉ hiển thị trục đó và từng chỉ số", khớp với điều web đang làm.

---

## 12. Bảng mã

| Nhóm | Mã | Nghĩa ngắn |
|---|---|---|
| Toàn vẹn (chặn) | D1–D7 | Niêm phong, QA, khóa trận, nhãn, số trận, schema, tính lại đặc trưng |
| Thời điểm / vai trò | T1 | Chỉ biết sau trận |
| | T3 | Mốc tham chiếu bên ngoài: chỉ để so sánh |
| Chất lượng dữ liệu | Q0 | Cột chữ |
| | Q1 | Thiếu nhiều → chỉ học từ mùa có dữ liệu |
| | Q5 | Quá ít dữ liệu |
| | Q6 | Nguồn cũ |
| | Q7 | Cột đếm: chỉ gắn cờ |
| | Q8 | Nguồn đã ngừng có chủ đích |
| Kiểm định đóng góp | I0 | Chưa có phép thử nào |
| | I1–I13 | Phép thử đăng ký trước (4a) |
| | IA, IA1… | Sàng lọc tự động (4a) |
| | P1–P6 | Phép thử mô-đun 1 |
| Độ ổn định | S1 | Phân phối trôi |
| | S2 | Quan hệ đổi dấu giữa các mùa |
| | S3 | Nguồn đổi cách đo |
| | Y7 | Mùa bất thường |
| Trùng lặp | R1 | Gần trùng → loại |
| | R2 | VIF cao → cảnh báo |
| Mô-đun khác | SP | Chỉ số phong cách chủ yếu đo sức mạnh → dùng phần dư |
| | ST1 | Chỉ số phong cách không ổn định |
| | SC1 | Chưa đủ lịch 5 trận tới |
| | L1, L2 | Thiếu dữ liệu cầu thủ (TV2 / TV1) |
| | K1 | Chưa đủ dự đoán có kết quả |
| | E1 | Elo lệch kết quả thật |
| | U1 | Không có trận sắp đá |
| Mô hình | M0, M1, M2, CH | Xem mục 5.9 |
| Hiển thị (TV6) | W1, W2 | Ẩn mô-đun / hiển thị kèm điều kiện |

Bảng đầy đủ (kèm người sửa, việc cần làm, dấu hiệu xong) được sinh tự động trong `readiness/GIAI_THICH_MA.md`.

---

## 13. Bản đồ file

| File | Vai trò |
|---|---|
| [Readiness/config/readiness.json](../config/readiness.json) | **Mọi ngưỡng**, 13 phép thử, cấu hình sàng lọc, người phụ trách từng mã |
| [config/splits.json](../config/splits.json) | Chia train / dev / test (dùng chung cả dự án) |
| [readiness.py](../readiness.py) | Chương trình chính: lớp 0, mô-đun 4a (6 bước, phép thử I, sàng lọc IA), tổng hợp, ghi file |
| [readiness_modules.py](../readiness_modules.py) | Mô-đun 1, 2, 3, 4b, 5 và kiểm tra Elo |
| [column_catalog.py](../column_catalog.py) | Danh mục cột cho TV7 |
| [readiness_report.py](../readiness_report.py) | Viết các file `.md` (tóm tắt, việc từng người, bảng mã) |
| [audit.py](../audit.py) | Kiểm tra độc lập D3, D4, D7 |
| [Readiness/tests/test_readiness.py](../tests/test_readiness.py) | Kiểm thử tự động của cổng |
| [Training_ML_Hethong/readiness_gate.py](../../Training_ML_Hethong/readiness_gate.py) | Bên huấn luyện đọc kết quả cổng, từ chối chạy nếu cổng đóng |
| `docs/data_requests.csv` (ở gốc dự án) | Yêu cầu dữ liệu giữa các thành viên (mở / đã nhận / đã sửa) |

Tài liệu liên quan: [THIET_KE_EDA_DATA_READINESS.md](THIET_KE_EDA_DATA_READINESS.md) (thiết kế gốc), [THUOC_TINH_HUAN_LUYEN.md](THUOC_TINH_HUAN_LUYEN.md) (kết quả cho TV7), [HE_THONG_DANH_GIA_DOI_BONG.md](HE_THONG_DANH_GIA_DOI_BONG.md) (nghiệp vụ hệ thống).
