# Giải thích các mã của cổng readiness

Mỗi mã có một người sửa (`owner`), người cần biết (`notify`), mô-đun bị ảnh hưởng, việc cần làm và dấu hiệu xong. Bảng sinh tự động từ `Readiness/config/readiness.json`.

| Mã | Vấn đề | Người sửa | Cần biết | Mô-đun | Việc cần làm | Xong khi |
|---|---|---|---|---|---|---|
| D1 | Dữ liệu không khớp niêm phong SHA256 | TV2 | TV4, TV7 | tất cả | Không sửa tay file đã công bố. Chạy lại run_prepare.py (contract.py ghi lại SHA256), hoặc tải lại đủ thư mục clean/ | Cổng không còn D1; bước 7 của run_prepare.py in khối outputs mới |
| D2 | Kiểm tra QA của TV2 bị trượt | TV2 | TV7 | tất cả | Mở data/clean/qa_report.json, xem 'failed' và 'details'; sửa nguyên nhân (thường ở clean.py hoặc nguồn) rồi chạy lại run_prepare.py | run_prepare.py in QA đạt toàn bộ |
| D3 | Khóa trận trùng hoặc sai | TV2 | TV7 | tất cả | Sửa khâu ghép (integrate.py), chuẩn hóa tên đội (normalize.py) hoặc clean.py | Cổng không còn D3 |
| D4 | Nhãn thắng/hòa/thua không khớp tỉ số | TV2 | TV7 | tất cả | Sửa nhãn hoặc tỉ số trong clean.py | Cổng không còn D4 |
| D5 | Mùa giải thiếu/thừa trận chưa khai báo | TV2 | TV7 | tất cả | Bổ sung trận thiếu, hoặc khai báo mùa thiếu trong known_short_seasons của config/data_contract.json | Cổng không còn D5 |
| D6 | Cột lạ / thiếu cột / lệch schema_version | TV2 | TV4, TV7 | tất cả | Mô tả cột trong data_dictionary.py, tăng schema_version, ghi docs/CHANGELOG_SCHEMA.md, chạy lại run_prepare.py | Cổng không còn D6 |
| D7 | EDA tự tính lại đặc trưng ra khác features.py | TV2 | TV4, TV7 | tất cả | Kiểm tra lỗi hoặc rò rỉ trong features.py (ví dụ cửa sổ 5 trận lấy cả trận hiện tại) | Cổng không còn D7 |
| DR | Yêu cầu dữ liệu chưa xử lý xong | TV2 | — | — | Cập nhật trạng thái (accepted / wontfix kèm lý do / fixed) trong docs/data_requests.csv | Không còn yêu cầu open/accepted quá hạn |
| Q6 | Nguồn dữ liệu bị cũ | TV1 | TV2, TV7, TV6 | 4a. Nhận định trận, 1. Sức mạnh thật | TV1 sửa crawler của nguồn và đẩy lại lên Hugging Face; trong lúc chờ, TV7 dùng đầu vào thay thế mà cổng đề xuất | source_freshness.json báo stale = false cho nguồn này |
| Q8 | Nguồn dữ liệu đã ngừng (tắt có chủ đích) | TV1 | TV2, TV7 | 4a. Nhận định trận, 1. Sức mạnh thật | Không cần sửa crawler. Đặc trưng của nguồn này chỉ dùng cho dữ liệu lịch sử; TV7 dùng đầu vào thay thế cổng đề xuất (xG FotMob). Muốn bật lại: xóa nguồn khỏi disabled_sources trong config/data_contract.json | Nguồn được bật lại, hoặc mọi mô-đun đã chuyển sang nguồn thay thế |
| S3 | Nguồn đổi cách đo giữa chừng | TV2 | TV7 | 4a. Nhận định trận, 1. Sức mạnh thật, 2. Hồ sơ phong cách | Xác minh định nghĩa của nguồn (mở yêu cầu dữ liệu); TV7 chỉ học các cột bị ảnh hưởng từ mùa đổi cách đo | Có quyết định ghi trong docs/data_requests.csv (accepted / wontfix / thêm cờ thời kỳ) |
| S1 | Phân phối đặc trưng trôi giữa các giai đoạn | TV4 | — | 4a. Nhận định trận | TV4 giải thích độ trôi (đặc trưng PSI > 0,25 đã tự thành conditional trong registry) | Có giải thích trong báo cáo EDA |
| S2 | Quan hệ đặc trưng – kết quả đổi dấu giữa các mùa | TV4 | — | 4a. Nhận định trận | TV4 xem lại quan hệ đặc trưng – kết quả theo mùa | Có giải thích trong báo cáo EDA |
| Q7 | Nhiều trận có cửa sổ phong độ chưa đủ 5 trận | TV7 | TV6 | 4a. Nhận định trận | Dùng *_window_n5 để gắn nhãn 'độ tin cậy thấp' khi dự đoán; TV6 hiển thị nhãn này | predictions.csv có cờ low_confidence cho các trận này |
| R2 | Các cột được duyệt cộng tuyến mạnh | TV7 | — | 4a. Nhận định trận | Không đưa đồng thời các cột cộng tuyến vào cùng một mô hình tuyến tính | model_features.json không chứa đồng thời các cột này |
| Y7 | Có mùa giải bất thường về lợi thế sân nhà | TV7 | TV2 | 4a. Nhận định trận | Cân nhắc biến thời kỳ hoặc trọng số mẫu; TV2 có DR-006 (cột no_crowd) | Quyết định được ghi trong MODEL_CARD.md |
| U1 | Không có trận sắp đá trong dữ liệu | TV2 | TV7, TV6 | 4a. Nhận định trận, 3. Độ khó lịch thi đấu | Kiểm tra cửa sổ lịch thi đấu (UPCOMING_ROUNDS = 5 vòng, dịch 1 vòng 2 ngày trước vòng mới) trong update_current_season.py và file fpl_upcoming_window.json của crawler | features.csv có trận status = upcoming |
| E1 | Elo lệch so với kết quả thật | TV2 | TV7 | 4a. Nhận định trận, 1. Sức mạnh thật, 3. Độ khó lịch thi đấu | Các siêu tham số Elo (K, lợi thế sân nhà, hệ số giữ lại) trong features.py đang đặt tay: chọn lại bằng cách tối ưu log loss trên các mùa train, kiểm tra trên dev | Độ lệch lớn nhất giữa kỳ vọng Elo và kết quả thật ≤ ngưỡng elo_check.max_gap_warn |
| SC1 | Chưa có đủ lịch thi đấu các vòng tới | TV2 | TV7, TV6 | 3. Độ khó lịch thi đấu | Kiểm tra cửa sổ 5 vòng của update_current_season.py (UPCOMING_ROUNDS, WINDOW_SHIFT_LEAD) và lịch FPL của crawler; cuối mùa còn ít hơn 5 vòng là bình thường | Mỗi đội có ít nhất schedule.horizon trận sắp đá trong matches.csv |
| P1 | Mô-đun Sức mạnh thật chưa có đầu vào đạt kiểm định | TV7 | TV4, TV6 | 1. Sức mạnh thật | Xem strength_tests.csv; kiểm tra lại cách tính đầu vào hoặc dữ liệu xG; TV6 tạm ẩn mô-đun | Có ít nhất một đầu vào ngoài điểm/trận được duyệt |
| ST1 | Mô-đun Phong cách chưa đủ chỉ số ổn định | TV4 | TV7, TV6 | 2. Hồ sơ phong cách | Xem style_checks.csv: các chỉ số bị loại vì không ổn định giữa các mùa, thiếu dữ liệu hoặc trùng nhau | Có ít nhất style.min_approved chỉ số được duyệt và trục phong cách ổn định |
| L1 | Dữ liệu cầu thủ chưa vào pipeline | TV2 | TV7, TV6 | 4b. Đội hình dự kiến | Đưa dữ liệu ra sân từng cầu thủ (Fantasy Premier League) vào data/clean/player_matches.csv qua run_prepare.py, có mô tả cột trong feature_spec.csv | data/clean/player_matches.csv tồn tại và có đủ các cột lineup.needed_columns |
| L2 | Dữ liệu thô về cầu thủ thiếu | TV1 | TV2 | 4b. Đội hình dự kiến | Thu thập dữ liệu ra sân từng cầu thủ theo từng vòng (fpl_merged_gw) cho các mùa còn thiếu | data/raw_data/fpl_api có đủ file theo mùa với cột starts và minutes |
| K1 | Chưa đủ dự đoán đã có kết quả để công bố tỉ lệ đúng | TV7 | TV6 | 5. Bảng kiểm chứng | Tiếp tục ghi predictions_history.csv mỗi vòng; TV6 chưa công bố tỉ lệ đúng cho tới khi đủ số trận | Có ít nhất track.min_resolved dự đoán đã có kết quả |
| W1 | Mô-đun chưa sẵn sàng hiển thị | TV6 | — | — | Ẩn mô-đun trên web hoặc ghi rõ 'đang cập nhật'; không hiển thị kết quả của mô-đun này | Mô-đun chuyển sang READY hoặc READY_WITH_CONDITIONS |
| W2 | Mô-đun hiển thị được nhưng kèm điều kiện | TV6 | — | — | Hiển thị mô-đun kèm ghi chú điều kiện (cột 'Điều kiện' trong bảng mô-đun) | Mô-đun chuyển sang READY |
| M0 | Chưa có mô hình | TV7 | — | 4a. Nhận định trận | Chạy Training ML/train.py để có mô hình và model_features.json | Có Training ML/models/model_features.json |
| M1 | Mô hình đang dùng đặc trưng không còn được phép | TV7 | TV4 | 4a. Nhận định trận | Chạy lại Training ML/train.py (run_all.py tự làm): train.py chỉ lấy đặc trưng registry cho phép | Lần chạy cổng sau không còn M1 |
| M2 | Mô hình học trên dữ liệu cũ hơn hiện tại | TV7 | — | 4a. Nhận định trận | Có trận mới so với lúc huấn luyện: chạy lại train.py khi muốn cập nhật mô hình (python run_all.py --train) | model_features.json có features_sha256 trùng dữ liệu hiện tại |
| IA | Sàng lọc tự động tìm thấy đầu vào có ích chưa đăng ký | TV4 | TV7 | 4a. Nhận định trận | TV7 thử các cột này trên dev (Training_ML_Hethong làm tự động); nếu giữ lại, TV4 đăng ký thành phép thử I trong influence_tests để cổng có thể duyệt hẳn | Các cột được đăng ký thành phép thử I, hoặc ghi lý do không đăng ký |
| CH | Đặc trưng mô hình đang dùng đổi trạng thái | TV7 | TV4 | 4a. Nhận định trận | Chạy lại train.py và so lại trên dev | Lần chạy cổng sau không còn CH |

## Mã lý do trong registry

| Mã | Nghĩa |
|---|---|
| I1–I13 | Kiểm định đóng góp cho nhận định trận (rolling-origin, CI 95 %) |
| P1–P6 | Kiểm định đóng góp cho mô-đun Sức mạnh thật |
| I0 | Chưa có kiểm định đóng góp: chưa được dùng |
| IA, IA1… | Sàng lọc tự động đầu vào chưa đăng ký (cùng phép thử như I, hiệu chỉnh Holm); có ích thì tối đa *conditional* (thử trên dev), không thì bị loại |
| T1 | Thông tin chỉ có sau trận: không được làm đầu vào dự đoán |
| T3 | Mốc tham chiếu bên ngoài: chỉ để so sánh độ chính xác, không đưa vào mô hình |
| Q0 | Cột chữ, đã có dạng số tương ứng |
| Q1 | Thiếu nhiều ở các mùa cũ: chỉ học từ mùa có dữ liệu |
| Q5 | Quá ít dữ liệu |
| Q6 | Nguồn đang cũ |
| Q7 | Cột chỉ dùng để gắn cờ độ tin cậy |
| S1 | Phân phối trôi |
| S3 | Nguồn đổi cách đo |
| R1 | Gần trùng một cột khác |
| ST1 | Chỉ số phong cách không ổn định giữa các mùa |
| SP | Chỉ số chủ yếu đo sức mạnh: dùng phần dư sau khi trừ Elo |

## Trạng thái mô-đun

| Trạng thái | Nghĩa với web (TV6) |
|---|---|
| READY | Hiển thị bình thường |
| READY_WITH_CONDITIONS | Hiển thị kèm ghi chú điều kiện |
| NOT_READY | Ẩn hoặc ghi 'đang cập nhật' |
