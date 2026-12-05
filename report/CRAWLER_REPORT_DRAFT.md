# Bản nháp phần Thu thập dữ liệu thô (Web Crawling)

<!--
TÀI LIỆU LÀM VIỆC (chưa rút gọn sang LaTeX), bám sát report/CRAWLER_REPORT_REQUIREMENTS.md.
Phạm vi: chỉ trình bày thu thập dữ liệu thô, lưu giữ và đồng bộ Hugging Face (không đề cập làm sạch, tích hợp Silver, đặc trưng, mô hình).
Cấu trúc giữ đúng 5 tiểu mục của phần crawler trong báo cáo nhóm.
-->

---

## 1. Nguồn dữ liệu

Thu thập dữ liệu là bước khởi đầu của dự án khoa học dữ liệu. Khi chưa có dữ liệu để khảo sát, nhóm chưa thể xác định đầy đủ những yếu tố có thể sử dụng và mức độ phù hợp của từng nguồn. Vì vậy, crawler ban đầu được xây dựng theo hướng thu thập rộng hơn nhu cầu đã xác định, tạo đầu vào cho quá trình khám phá và lựa chọn dữ liệu ở các bước sau.

Đối với bài toán phân tích và dự đoán kết quả giải Ngoại hạng Anh (Premier League), kho dữ liệu được hình thành trước từ các mùa lịch sử, sau đó bổ sung luồng cập nhật cho mùa hiện tại (`2026/27`). Qua quá trình triển khai, nhu cầu về chuỗi kết quả dài hạn, tỷ lệ cược, thông tin cầu thủ, diễn biến trận và thời tiết dần được làm rõ. Danh sách nguồn và cách thu thập được điều chỉnh theo những nhu cầu đó cùng khả năng truy cập thực tế của từng nguồn.

Từ quá trình này, phân hệ thu thập được tổ chức thành ba luồng với vòng đời và môi trường thực thi khác nhau. Việc tách luồng daily còn phục vụ yêu cầu xem xét điều kiện sử dụng nguồn và thực hành thu thập có trách nhiệm (politeness):

History tạo nền dữ liệu cho các mùa đã chốt, còn daily duy trì đầu vào của mùa đang diễn ra. Sau lần thu thập ban đầu, kết quả các trận mới, thay đổi lịch, thông tin lực lượng và dữ liệu chi tiết sau trận tiếp tục xuất hiện. Nếu dừng ở kho history, các bước sử dụng dữ liệu sẽ chỉ nhìn thấy trạng thái quá khứ. Vì vậy, daily là cơ chế thu nhận thay đổi của mùa hiện tại theo các lượt cập nhật lặp lại, thay cho việc liên tục xây dựng lại toàn bộ kho lịch sử.

Hai luồng daily đảm nhiệm hai phần bổ trợ. `daily_public` duy trì dữ liệu nền của mùa: kết quả và tỷ lệ cược từ Football-Data, lịch và thông tin cầu thủ/đội từ FPL, thời tiết theo lịch trận từ Open-Meteo. `daily_private` bổ sung chiều sâu cấp trận từ FotMob và WhoScored, gồm đội hình, thống kê, sự kiện và các trang trước/sau trận tùy nguồn. Luồng public tạo nhịp cập nhật tự động cho các đầu vào cơ bản, còn luồng private bổ sung những nội dung cần trình duyệt và sự theo dõi tại local.

| Luồng | Mục đích & Phạm vi mùa | Vòng đời thực thi | Môi trường chạy | Lưu trữ đầu ra |
|---|---|---|---|---|
| `history_crawler` (`python -m crawlers.history`) | Thu thập theo danh mục 7 nhóm nguồn lịch sử; phạm vi mùa mặc định `2000/01`–`2025/26`, tùy độ phủ của nguồn. | Chạy theo lô một lần, có marker để hạn chế lặp lại; dùng `--force` khi chủ động chạy lại. | Máy local, HTTP; không dùng bộ điều phối và adapter của daily. | Mặc định lưu local theo cấu trúc `raw_data/`; upload lên HF khi bật `--sync`. Hai nguồn chỉ giữ bản kế thừa không được chương trình tự tải lại. |
| `daily_public` (`--task daily_public`) | Cập nhật mùa `2026/27` từ Football-Data, FPL và Open-Meteo. | Workflow được cấu hình chạy hằng ngày lúc `03:00 UTC` / `10:00` giờ VN hoặc kích hoạt thủ công. | GitHub Actions (CI); cũng có thể chạy tại local. | Khi bật đồng bộ, ghi vào `2026_2027_new/` và mirror tương ứng dưới `raw_data/`. |
| `daily_private` (`--task daily_private`) | Cập nhật mùa `2026/27` từ FotMob và WhoScored. | Khởi chạy chủ động tại máy cá nhân để cập nhật lịch và bổ sung nội dung trận đấu. | Máy local có Chrome và mô-đun `crawlers/private_crawlers/`. | Khi bật đồng bộ, ghi vào `2026_2027_new/`; lịch FotMob có mirror dưới `raw_data/sofascore/`. |

Trong tên tác vụ, `daily` chỉ vòng đời cập nhật thường xuyên của mùa hiện tại. `daily_public` có lịch tự động hằng ngày trên CI; `daily_private` hiện được người vận hành khởi chạy tại local, chưa có cùng cơ chế chạy theo lịch. Một lượt daily có thể chỉ cập nhật các bản tổng hợp hoặc xác nhận chưa có trận cần bổ sung; không phải ngày nào cũng phát sinh dữ liệu chi tiết mới.

Luồng cập nhật mùa giải `2026/27` sử dụng 5 nguồn, được phân chia theo cách truy cập và môi trường thực thi:

| Nguồn | Luồng | Nội dung thu thập (dữ liệu thô) | Đường dẫn lưu trên HF | Vai trò bổ trợ trong bài toán |
|---|---|---|---|---|
| **Football-Data** (`football-data.co.uk`) | `daily_public` | Kết quả trận, tỷ số hiệp/toàn trận, số cú sút, phạt góc, thẻ phạt và tỷ lệ cược từ nhiều nhà cái. | `2026_2027_new/football_data_raw_2627.csv` và bản mirror `raw_data/football_data_co_uk/football_data_raw_2627.csv` | Cung cấp trục kết quả chuẩn theo mùa và danh sách ngày thi đấu làm đầu vào đối chiếu cho dữ liệu thời tiết. |
| **FPL API** (`fantasy.premierleague.com`) | `daily_public` | Dữ liệu tổng hợp cầu thủ, đội bóng, tình trạng sẵn sàng thi đấu (`bootstrap-static`) và lịch đấu toàn mùa (`fixtures`). | `2026_2027_new/fpl_bootstrap_latest.json`, `fpl_fixtures_latest.json` (kèm mirror trong `raw_data/fpl_api/`) | Bổ sung định danh cầu thủ, thông tin lực lượng và trạng thái lịch thi đấu theo từng vòng. |
| **Open-Meteo** (`archive-api` & `api.open-meteo.com`) | `daily_public` | Nhiệt độ, độ ẩm tương đối, lượng mưa, tốc độ gió và mã thời tiết theo giờ tại vị trí sân của các trận trong lịch đầu vào. | `2026_2027_new/weather_cache_2026_2027.json` (kèm mirror `raw_data/open_meteo/weather_cache_2026_2027.json`) | Cung cấp yếu tố ngoại cảnh gắn theo sân chủ nhà và thời điểm bóng lăn của từng trận. |
| **FotMob** (`fotmob.com`) | `daily_private` | Lịch đấu cấp giải và JSON chi tiết từng trận đã kết thúc (đội hình, thống kê trận, sự kiện, dữ liệu cú sút). | `2026_2027_new/fotmob_fixtures_2026_2027.json`, `2026_2027_new/matches/fotmob/<match_id>.json` (mirror lịch vào `raw_data/sofascore/`) | Bổ sung dữ liệu chuyên sâu cấp trận (bao gồm các chỉ số cú sút và diễn biến trận) mà bảng tổng hợp CSV không có. |
| **WhoScored** (`whoscored.com`) | `daily_private` | Lịch thi đấu theo tháng (`schedule_2627.json`) và trang HTML gốc cấp giải, nhận định trước trận (`preview`), thống kê trực tiếp (`matchcentre`/`livestatistics`) và tường thuật (`chalkboard`/`matchreport`). | `2026_2027_new/schedule_2627.json` và `2026_2027_new/matches/whoscored/*.html` | Lưu giữ mã nguồn HTML chứa dữ liệu trận đấu chi tiết (gồm khối `matchCentreData` nhúng trong trang) phục vụ đối chiếu đa nguồn. |

Đối với Open-Meteo, dữ liệu thời tiết được truy vấn theo tọa độ địa lý cố định của sân vận động và giờ thi đấu trích từ dữ liệu lịch đầu vào (mặc định `15:00` giờ địa phương khi nguồn lịch không ghi giờ cụ thể). Do đó, độ chính xác khi gắn điều kiện thời tiết với từng trận phụ thuộc vào độ đầy đủ của thông tin sân và giờ bóng lăn trong bảng tham chiếu.

<!-- CAN_XAC_NHAN: Trong thư mục 2026_2027_new/ trên HF hiện còn 1 tệp understat_raw_2026_2027.json và 88 tệp trong 2026_2027_new/matches/understat/ thu được từ đầu mùa trước khi Understat chặn HTTP bằng trang xác minh bot; luồng daily hiện tại không còn thu thập mới từ Understat. Cần giữ ghi chú trung thực này nếu có đề cập danh sách tệp trong 2026_2027_new/. -->

Danh mục lịch sử gồm **7 nhóm nguồn**. Cách bảo toàn dữ liệu khác nhau giữa ba nhóm: tải trực tiếp từ nguồn còn truy cập được, sử dụng mirror hoặc bản trích xuất mở, và giữ lại các tệp đã thu từ trước. Danh mục này mô tả nguồn gốc của kho dữ liệu; khả năng thu lại của chương trình hiện tại được phân biệt trong bảng sau:

| Nguồn (`raw_data/`) | Trạng thái truy cập | Phạm vi & Đường dẫn đầu ra | Cách thức thu thập / lưu giữ |
|---|---|---|---|
| `football_data` | Hoạt động (`ACTIVE`) | 26 mùa `2000/01`–`2025/26` → `raw_data/football_data_co_uk/football_data_raw_<code>.csv` | Tải trực tiếp qua HTTP từng tệp CSV theo mã mùa (`0001`..`2526`). |
| `fpl_api` | Hoạt động qua mirror (`ACTIVE`) | `2016/17`–`2025/26` → `raw_data/fpl_api/fpl_{cleaned_players,merged_gw,fixtures,teams}_<season>.csv` | API chính thức của FPL chỉ phục vụ mùa hiện hành; dữ liệu lịch sử được thu từ kho lưu trữ mở `vaastav/Fantasy-Premier-League`. |
| `open_meteo` | Archive API | `2021`–`2026` → `raw_data/open_meteo/stadiums/<Stadium>.json` | Luồng lịch sử có danh mục 29 sân, dùng tọa độ mặc định và cập nhật từ `clubs.csv` khi tệp tham chiếu có sẵn. Số sân được cấu hình khác với số tệp thực tế đã lưu. |
| `understat` | Ngừng API chính (`DEAD`) + mirror mở | `2014/15`–`2025/26` → `raw_data/understat/` | API chính trả về trang HTML kiểm tra bot thay vì JSON; luồng lịch sử chỉ thu bổ sung được bản mirror `vaastav` giai đoạn `2021`–`2024`, các mùa còn lại kế thừa bản đã lưu trên HF. |
| `transfermarkt` | Đóng băng (`FROZEN`, ~`06/2026`) | 9 bảng nén `.csv.gz` → `raw_data/transfermarkt/tfm_<table>_full.csv.gz` | Website trực tiếp áp dụng CAPTCHA; thay bằng bộ open dump trên R2 (`clubs`, `players`, `player_valuations`, `transfers`, `games`, `game_events`, `game_lineups`, `appearances`, `club_games`), giữ làm dữ liệu nền tĩnh. |
| `sofascore` (tên thư mục chứa kho FotMob lịch sử) | `DEAD_HTTP / PRIVATE_BROWSER_ONLY` trong cấu hình | Kho lịch sử bắt đầu từ `2010/11` → `raw_data/sofascore/` (`fotmob_league_*.json`, `cache_matches/`, `sofascore_matches_cache.tar.gz`) | Giữ các bản lưu đã có trên HF. History chỉ thống kê tệp chi tiết có sẵn tại local và ghi trạng thái bỏ qua; không chạy trình duyệt hoặc tự tải kho kế thừa từ HF. |
| `fbref` | `DEAD / EXTERNAL_MIRROR` trong cấu hình | Kho kế thừa `2017/18`–`2024/25` → `raw_data/fbref/*.csv` | Giữ 16 tệp CSV của đợt thu thập trước trên HF. History chỉ thống kê CSV có sẵn tại local, không cài đặt tác vụ tải mirror hoặc khôi phục các tệp này. |

<!-- GHI_CHU_KIEM_CHUNG: Thư mục raw_data/sofascore/ giữ nguyên tên quy ước từ cấu trúc kho lưu trữ ban đầu của nhóm (thực tế lưu dữ liệu lịch sử FotMob và gói nén trận đấu) nhằm tránh phá vỡ đường dẫn đọc của các phân hệ phía sau. -->

Luồng lịch sử được triển khai trước, chủ yếu dựa trên các API và dataset có thể tiếp cận. Ở giai đoạn này, định hướng thu thập chưa được xác lập đầy đủ, nên kho dữ liệu hình thành còn những hạn chế: có phần dư thừa hoặc chồng lặp, một số nguồn chỉ cung cấp bản lưu lịch sử và không có phương thức cập nhật tương ứng cho mùa hiện tại, trong khi việc khảo sát độ phủ giữa các nguồn chưa hoàn tất. Phần dư thừa vì thế vừa xuất phát từ chủ trương thu thập rộng, vừa phản ánh hạn chế của quá trình lựa chọn nguồn ban đầu.

Khi xây dựng luồng cập nhật hằng ngày, yêu cầu duy trì dữ liệu mới khiến các nguồn được đánh giá lại về độ phủ, khả năng truy cập và khả năng thu thập lặp lại. Việc phát hiện WhoScored cung cấp nhiều nhóm thông tin chi tiết phù hợp với dự án là kết quả của giai đoạn khảo sát tiếp theo này. Phát hiện đó bổ sung một nguồn có phạm vi thông tin rộng cho daily, đồng thời cho thấy quá trình khảo sát nguồn ở giai đoạn history còn chưa đầy đủ.

Chênh lệch nguồn giữa history và daily do đó hình thành trong quá trình khám phá dữ liệu và điều chỉnh phương pháp thu thập. Kho history giữ lại các dữ liệu đã có giá trị sử dụng; daily lựa chọn những đường thu thập đáp ứng nhu cầu cập nhật mùa hiện tại. Chẳng hạn, FPL lịch sử dựa vào mirror theo mùa, còn daily sử dụng hai bộ dữ liệu hiện hành. Các bản Understat, FBref và Transfermarkt cũ tiếp tục được lưu giữ dù không có cùng nhịp cập nhật với các nguồn daily.

Trong danh mục hiện tại, Football-Data cung cấp chuỗi kết quả và tỷ lệ cược theo mùa; FotMob, WhoScored và FPL bổ sung thông tin cấp trận, cầu thủ và lịch đấu; Open-Meteo cung cấp thời tiết. Sự giao nhau giữa nguồn tạo điều kiện đối chiếu ở bước xử lý tiếp theo, nhưng cũng làm tăng khối lượng dữ liệu và yêu cầu kiểm soát độ phủ. Một mùa có kết quả trận chưa chắc có đủ thống kê cầu thủ hoặc cú sút từ mọi nguồn, nên phạm vi sử dụng cần được xác định theo từng nguồn và mùa.

<!-- GHI_CHU_BIEN_TAP: Diễn giải quá trình hình thành danh mục nguồn theo xác nhận của người phụ trách crawler: history triển khai trước từ API/dataset khi định hướng còn chưa rõ; thu rộng có chủ đích nhưng có cả hạn chế trong khảo sát nguồn; WhoScored được phát hiện ở giai đoạn triển khai daily. Giữ trình tự này khi rút gọn LaTeX, tránh trình bày như một danh mục tối ưu đã được chốt từ đầu. -->

---

## 2. Thiết kế crawler

Kiến trúc phân hệ thu thập được xây dựng theo hai trụ cột: **(1) tách biệt luồng thu thập lịch sử chạy một lần khỏi luồng cập nhật hằng ngày**, và **(2) trong luồng hằng ngày, tách bộ điều phối dùng chung khỏi bộ điều hợp đặc thù của từng nguồn và môi trường chạy**.

```mermaid
flowchart LR
    subgraph H["Luồng 1: history_crawler (Batch chạy một lần, Local HTTP)"]
        H2["Kiểm tra marker history_once_completed.json"] -->|"Chưa có marker hoặc bật --force"| H1["Thu nguồn HTTP, mirror/dump; ghi nhận nguồn chỉ giữ bản kế thừa"]
        H2 -->|"Có marker, không bật --force"| HEND["Bỏ qua lượt chạy"]
        H1 --> H3["Lưu cục bộ theo cấu trúc raw_data/"]
        H3 -. "Đồng bộ tùy chọn (--sync)" .-> HF_HIST["Tải lên raw_data/ trên HF"]
    end

    subgraph DPUB["Luồng 2: daily_public (GitHub Actions / CI, HTTP)"]
        P1["Football-Data, FPL, Open-Meteo"] --> RUN["Bộ điều phối crawlers/run.py\n(Staging tạm + Manifest + Xác minh SHA256)"]
    end

    subgraph DPRIV["Luồng 3: daily_private (Máy local, Chrome/CDP)"]
        L1["FotMob, WhoScored (crawlers/private_crawlers/)"] --> RUN
    end

    RUN --> GATE["Cổng đồng bộ crawlers/hf_gateway.py"]
    GATE --> STORE[("Hugging Face Dataset\n2026_2027_new/ & raw_data/")]
    HF_HIST --> STORE
    STORE -. "Đọc cache thời tiết và đầu vào khi cần" .-> DPUB
    STORE -. "Đối chiếu tệp/trận đã lưu" .-> DPRIV
```

1. **`history_crawler` (`crawlers/history/`)**:
   - Tổ chức như một gói batch độc lập (`python -m crawlers.history`), không phụ thuộc bộ điều phối `crawlers/run.py`, không chia sẻ bộ điều hợp nguồn hay cổng đồng bộ với luồng `daily`.
   - Khi khởi chạy, tiến trình kiểm tra marker `history_once_completed.json`; nếu tệp này tồn tại và không truyền `--force`, hệ thống bỏ qua lượt chạy. Trong quá trình thu thập, tệp local lớn hơn `100 bytes` được bỏ qua khi không ép tải lại. Đây là cơ chế giảm tải lặp dựa trên sự tồn tại và kích thước tệp, chưa kiểm tra lại nội dung hoặc mã băm của tệp đã có.
   - Luồng tách riêng bước thu thập về thư mục cục bộ và bước đồng bộ lên kho tập trung: mặc định chỉ ghi dữ liệu theo cấu trúc `raw_data/` tại local để kiểm tra độ đầy đủ trước, và chỉ đẩy lên tiền tố `raw_data/` trên HF khi người vận hành chủ động bật cờ `--sync`.
2. **`daily_public` (`crawlers/sources/` qua `crawlers/run.py`)**:
   - Ba nguồn HTTP (`football_data`, `fpl`, `open_meteo`) tuân thủ giao diện thống nhất gồm hai pha: `plan()` (lập kế hoạch ngoại tuyến, không gọi mạng) và `execute()` (thực thi thu thập và trả về `CaptureManifest`).
   - Các yêu cầu tới nguồn được điều tiết theo tên miền qua `crawlers/sources/budget.py`. Bộ điều tiết hoạt động trong từng tiến trình, có hạn mức trung bình và mức yêu cầu dồn cho phép; không điều phối chung giữa máy CI và máy local.
   - Các tệp khởi chạy `start_crawlers.ps1` và `start_crawlers.bat` hỗ trợ chạy nhanh ba nhóm tác vụ của luồng ngày (`daily_public`, `daily_private`, `daily_all`), tách biệt hoàn toàn với câu lệnh chạy một lần của `history_crawler`.
3. **`daily_private` (`crawlers/private_crawlers/provider.py` qua `crawlers/run.py`)**:
   - Hai nguồn trình duyệt (`fotmob`, `whoscored`) được bọc qua `LocalSourceCrawlerAdapter` với cùng giao diện `plan()`/`execute()` như `daily_public`, chỉ đảm nhiệm cập nhật mùa giải hiện tại.
   - Nhờ dùng chung `crawlers/run.py`, chuẩn hợp đồng `CaptureManifest`/`CaptureArtifact`, vùng staging tạm và cổng `crawlers/hf_gateway.py`, sự khác biệt về cơ chế thu thập (Chrome/Playwright so với HTTP) được đóng gói gọn trong adapter, không làm phân mảnh quy trình kiểm tra SHA256, tạo commit HF và dọn tệp tạm.

**Tách luồng theo vòng đời dữ liệu và môi trường thực thi.** Khối lịch sử có phạm vi mùa được chốt trước, còn dữ liệu mùa hiện tại thay đổi theo các vòng đấu. Đưa cả hai vào một tác vụ định kỳ sẽ khiến mỗi lần cập nhật phải xử lý thêm phạm vi lịch sử và trạng thái các nguồn đã ngừng hoạt động. Vì vậy, history được tổ chức thành tác vụ độc lập, chỉ chạy lại khi người vận hành yêu cầu. Việc tách này giảm phạm vi công việc của mỗi lượt daily và giúp xác định rõ dữ liệu nào đang được cập nhật.

Trong daily, ba nguồn HTTP có thể được gọi trực tiếp từ môi trường CI, còn hai nguồn trình duyệt cần thêm Chrome và cấu hình phiên tại máy cá nhân. Hệ thống đưa nhóm HTTP lên GitHub Actions để giảm phụ thuộc vào việc bật máy local, đồng thời giữ nhóm trình duyệt trong môi trường có thể chuẩn bị và theo dõi phiên truy cập.

Việc tách daily còn phục vụ yêu cầu pháp lý và tính politeness của dự án. Điều kiện sử dụng và cách truy cập cần được xem xét theo từng nguồn; tần suất và phạm vi thu thập cần được kiểm soát để hạn chế tải không cần thiết lên website. Đặt luồng trình duyệt tại local giúp người vận hành chủ động theo dõi phản hồi, điều chỉnh tần suất và dừng tác vụ khi nguồn hạn chế truy cập. Trong cả hai luồng daily, chính sách tải bổ sung theo định danh và sử dụng dữ liệu đã lưu giúp giảm các yêu cầu lặp lại. Các biện pháp vận hành này hỗ trợ việc thu thập có trách nhiệm; việc tách môi trường tự nó không xác lập quyền thu thập hoặc sử dụng dữ liệu của một nguồn.

Đánh đổi là hai nhóm cập nhật theo hai nhịp khác nhau: tác vụ HTTP được cấu hình theo lịch CI, còn tác vụ trình duyệt cần được khởi chạy tại local. Khi local chưa chạy, dữ liệu kết quả và lịch có thể mới hơn dữ liệu chi tiết trận. Mức độ tự động hóa và thời điểm cập nhật vì vậy phải được xem xét riêng cho từng luồng.

**Dùng bộ điều phối chung cho daily và giữ history độc lập.** Năm nguồn daily khác nhau về giao thức nhưng đều cần quản lý thư mục tạm, danh sách tệp, trạng thái lỗi và đồng bộ HF. Bộ điều phối nhận các kết quả cùng hợp đồng `CaptureManifest` / `CaptureArtifact`, còn adapter xử lý cách truy cập và nhận diện nội dung từng nguồn. Nhờ vậy, sửa cách lấy lịch WhoScored không đòi hỏi thay đổi mã upload hoặc adapter Football-Data. History tự quản lý việc tải theo lô và `--sync`; phương án này chấp nhận một phần tiện ích HTTP trùng lặp để giảm phụ thuộc giữa hai vòng đời. Hai luồng vẫn dùng chung quy ước vị trí lưu trữ qua `crawlers/paths.py`.

**Chọn chính sách cập nhật theo mức độ biến động.** Các ảnh chụp cấp mùa như kết quả, lịch đá bù và trạng thái sẵn sàng thi đấu của cầu thủ thay đổi trong cùng một tệp. Chúng được tải mới rồi ghi đè sau khi kiểm tra: `football_data_raw_2627.csv`, `fpl_bootstrap_latest.json`, `fpl_fixtures_latest.json`, `fotmob_fixtures_2026_2027.json` và `schedule_2627.json`.

Với chi tiết từng trận và thời tiết quá khứ, hệ thống ưu tiên bổ sung phần còn thiếu. FotMob đối chiếu mã trận đã kết thúc với tệp `<match_id>.json` trên HF. WhoScored xác định các loại trang cần có theo trạng thái trận rồi so với tên tệp HTML đã lưu; ngưỡng kích thước `>5000 bytes` được dùng trong bước kiểm kê, còn nội dung trang mới tải được kiểm tra riêng. Open-Meteo dùng các dòng lịch đầu vào, ánh xạ tên đội chủ nhà sang tọa độ và so khóa `<Tọa độ>_<Ngày>_<Giờ>` với cache. Các thời điểm còn thiếu được gom theo sân để truy vấn Archive API, sau đó thử Forecast API cho phần chưa nhận được.

Chính sách này giảm số lần tải lại, đặc biệt với các trang cần mở trình duyệt. Đổi lại, nó phụ thuộc vào độ đầy đủ của lịch, ánh xạ tọa độ và quy tắc định danh tệp. Dữ liệu sau trận vẫn có thể được nguồn hiệu chỉnh; cách tải bổ sung hiện tại chưa tự phát hiện mọi thay đổi trong những tệp đã lưu. Vì vậy, tải lại có chủ đích vẫn cần thiết khi đối chiếu phát hiện một bản dữ liệu phải được cập nhật.

**Chọn HF làm kho dữ liệu thô trung tâm.** Ba luồng chạy ở những môi trường khác nhau nhưng cần cung cấp đầu vào chung cho các thành viên. Nếu chỉ lưu tại máy cá nhân, tác vụ CI và các thành viên khác phải phụ thuộc việc sao chép thủ công. Nếu đưa toàn bộ raw vào cùng kho Git mã nguồn, những thay đổi của tệp dữ liệu lớn và hàng nghìn trang thu thập sẽ bị trộn với lịch sử phát triển chương trình. Bởi vậy, dự án tách nơi quản lý mã nguồn khỏi nơi lưu dữ liệu.

HF phù hợp với cách triển khai hiện tại ở ba điểm. Thứ nhất, bộ kết nối Python được dùng để liệt kê, tải về và tải lên các tệp theo đường dẫn, phục vụ cùng một cách truy cập từ CI và local. Thứ hai, kết quả ghi có mã phiên bản để các bước sau tham chiếu một trạng thái dữ liệu cụ thể thay vì phụ thuộc hoàn toàn vào bản mới nhất. Thứ ba, dữ liệu nằm trong cùng một dataset để các thành viên truy cập bằng tài khoản và quyền được cấp, giảm việc lưu các bản riêng không rõ phiên bản. Phương án này sử dụng một dịch vụ lưu trữ sẵn có, phù hợp với nhu cầu chia sẻ tệp và nguồn lực vận hành của nhóm; không đòi hỏi xây dựng thêm máy chủ lưu trữ riêng trong phạm vi crawler.

Việc chọn HF cũng tạo ra phụ thuộc vào kết nối mạng, quyền truy cập và giới hạn của dịch vụ. Kho HF là nơi lưu và chia sẻ dữ liệu thô; nó không thay thế bước kiểm tra chất lượng hoặc một cơ sở dữ liệu phục vụ truy vấn nghiệp vụ. Trong triển khai hiện tại, daily ghi từng đợt bằng `create_commit`, còn history dùng `upload_folder`; do đó hai luồng có mức quản lý manifest và phiên bản khác nhau.

**Tổ chức kho theo nguồn và theo nhu cầu sử dụng mùa hiện tại.** Tiền tố `raw_data/` tập hợp dữ liệu theo bảy nhóm nguồn. Bên trong, tệp mùa, mã trận hoặc bảng dữ liệu được tách riêng tùy cấu trúc nguồn. Cách tổ chức này giúp tìm lại dữ liệu gốc của một nhà cung cấp và xử lý nhiều mùa mà không trộn các định dạng khác nhau vào cùng một bảng.

Tiền tố `2026_2027_new/` tập hợp các đầu vào của mùa đang diễn ra: kết quả, FPL, lịch, cache thời tiết và thư mục `matches/` cho chi tiết từng trận. Cách tập hợp theo mùa giúp tác vụ cập nhật và các bước đọc mùa hiện tại truy cập các tệp liên quan ở cùng một vùng. Hai tiền tố biểu diễn hai cách truy cập — theo nguồn và theo mùa — nên `raw_data/` cũng chứa một số mirror mùa hiện tại, không phải một kho chỉ có dữ liệu lịch sử.

Các tệp Football-Data, FPL, thời tiết và lịch FotMob được ghi mirror có chủ đích để duy trì cả hai cách đọc của các phân hệ hiện có. Đánh đổi là nhân bản một phần dữ liệu và phải giữ hai bản đồng nhất sau khi cập nhật. Cấu trúc giữ nguyên tên `raw_data/sofascore/` cho kho FotMob kế thừa để các đường dẫn đọc cũ tiếp tục sử dụng được; tên này phản ánh quy ước lưu trữ đã có, không xác định lại nguồn cung cấp dữ liệu. Giới hạn của tiền tố gắn năm `2026_2027_new/` là khi chuyển mùa phải cập nhật cấu hình và các đường dẫn liên quan.

**Giữ dữ liệu thô và phân định vai trò local.** CSV, JSON, HTML và các kho nén đã lưu được giữ theo dạng nội dung của từng nguồn. Việc đổi định dạng và ghép bản ghi ngay trong crawler sẽ gắn công đoạn thu thập với quy tắc xử lý của các thành viên khác; giữ đầu vào thô cho phép đọc lại khi quy tắc xử lý thay đổi. Tuy nhiên, giữ định dạng nguồn không đồng nghĩa mọi tệp JSON được giữ nguyên từng byte: một số phản hồi được phân tích rồi tuần tự hóa lại, còn các bản mirror là tệp do crawler tạo.

Tại local, `crawlers/.runtime/` chứa tệp tải về, cache, biên bản chạy, dữ liệu tham chiếu và hồ sơ trình duyệt. Chỉ vùng staging của lượt daily có đồng bộ được dọn theo kết quả upload. Đầu ra history và dữ liệu chạy không đồng bộ được giữ tại máy; local vì vậy vừa là không gian thực thi vừa là nơi kiểm tra trước khi công bố vào kho tập trung, không chỉ là thư mục tạm sẽ luôn bị xóa.

---

## 3. Xử lý lỗi và đảm bảo độ tin cậy

Ba luồng có các dạng lỗi khác nhau: history có thể thiếu nguồn kế thừa hoặc tải không đủ phạm vi; daily_public có thể nhận phản hồi rỗng, CSV/JSON không phù hợp hoặc chỉ tải được một phần; daily_private có thêm lỗi phiên trình duyệt, trang xác minh và nội dung chưa tải xong. Vì vậy, các điều kiện kiểm tra được trình bày riêng theo luồng, còn việc đóng gói và upload của hai luồng daily dùng cơ chế chung.

**`history_crawler`: kiểm tra tệp theo nguồn và theo dõi lượt tải.** History không dùng bộ đếm CSV và hợp đồng manifest của daily. Với CSV, nó loại phản hồi rỗng và một số dạng mở đầu HTML; với Understat, nó kiểm tra khả năng đọc JSON; với weather, nó yêu cầu có danh sách thời gian trong phần `hourly`. Tệp dump Transfermarkt hiện được kiểm tra khác rỗng. Mức kiểm tra này chưa xác nhận đầy đủ schema, số bản ghi hoặc cấu trúc nén của mọi nguồn. Tệp history được ghi trực tiếp; việc bỏ qua tệp đã có dựa trên kích thước chưa thay thế kiểm tra nội dung.

History có `--sync` riêng, tải thư mục raw lên tiền tố `raw_data/` qua `upload_folder`. Nếu thiếu token hoặc upload phát sinh ngoại lệ, lượt chạy dừng trước khi ghi marker mới. Marker được dùng để ngăn lặp lại một lượt history; nó chưa ràng buộc đầy đủ nguồn, khoảng năm và kết quả tải thành công. Do đó, việc xác nhận đủ dữ liệu cần dựa thêm vào kết quả từng nguồn và bản kiểm kê đầu ra.

**`daily_public`: kiểm tra các bộ dữ liệu cập nhật qua HTTP.** Football-Data loại phản hồi rỗng hoặc có dạng HTML, sau đó đọc CSV để đếm các dòng dữ liệu khác rỗng. Bộ đọc thử các bảng mã `utf-8-sig`, `cp1252`, `latin-1` và xử lý trường có trích dẫn, dấu phẩy hoặc trường rỗng dư cuối dòng. FPL yêu cầu bộ thông tin có danh sách `elements` và `teams` khác rỗng, đồng thời yêu cầu lịch thi đấu là danh sách khác rỗng. Các điều kiện này giúp tránh thay bản dữ liệu đang lưu bằng một phản hồi thiếu nội dung.

Khi FPL chỉ tải được một trong hai bộ dữ liệu, phần đã nhận vẫn được đăng ký, còn nguồn được đánh dấu chưa hoàn tất. Với Open-Meteo, khi lịch đầu vào và cache đọc được, các khóa thời tiết còn thiếu quyết định phần cần lấy thêm. Nếu chỉ bổ sung được một phần các thời điểm yêu cầu, nguồn ghi trạng thái chưa hoàn tất. Cache đã đủ tại local nhưng chưa có trên HF vẫn được đăng ký để upload; chế độ không đồng bộ chỉ đối chiếu trạng thái local.

**`daily_private`: kiểm tra phiên truy cập và nội dung cấp trận.** Với WhoScored, crawler kiểm tra trang xác minh truy cập, chờ nội dung cần thiết và áp dụng kiểm tra theo loại trang; trang thống kê trận cần có dữ liệu `matchCentreData`. FotMob kiểm tra gói chi tiết để xác nhận trận đã kết thúc trước khi đưa vào danh sách kết quả. Nếu một số trận hoặc trang tải lỗi, các tệp đã đăng ký vẫn có thể được đồng bộ, nhưng trạng thái nguồn còn phản ánh phần thiếu. Những kiểm tra này nhằm xác định đúng loại phản hồi cần thu, không thay thế việc đánh giá tính chính xác của từng thống kê bóng đá.

**Cơ chế chung của `daily_public` và `daily_private`.** Mỗi tệp được đăng ký thành `CaptureArtifact`, ghi loại dữ liệu, định danh nguồn, đường dẫn local/HF, kích thước và SHA256. `CaptureManifest` tổng hợp các tệp cùng trạng thái của một nguồn. Một capture hoàn tất không được có lý do bị chặn; nếu không tạo tệp mới thì cần được đánh dấu `up_to_date` để biểu thị không có phần bổ sung. Một số tệp daily và bản kê được ghi qua tệp tạm rồi đổi tên để giảm nguy cơ gián đoạn trong lúc ghi.

Trước khi upload, cổng `crawlers/hf_gateway.py` tính lại kích thước và SHA256 để phát hiện tệp trên đĩa đã thay đổi so với bản kê. Các tệp được gửi bằng `create_commit`, chia thành lô tối đa 200 tệp; mỗi lô tạo một commit và kết quả ghi nhận mã commit cuối cùng. Đây là cơ chế ghi theo lô, không phải một giao dịch nguyên tử bao trùm mọi tệp khi phải chia nhiều lô. SHA256 kiểm tra tính toàn vẹn nội dung tệp; việc xác nhận dữ liệu đã lưu trên HF cần một bước đọc lại hoặc đối chiếu mã băm từ xa.

Các thao tác kiểm kê HF phân biệt lỗi không tìm thấy đường dẫn với lỗi mạng hoặc lỗi quyền truy cập. Lỗi đọc kho không được chuyển thành danh sách rỗng, vì làm như vậy sẽ khiến bước xác định phần thiếu tải lại dữ liệu đã có. Cơ chế này được dùng khi adapter cần đối chiếu nội dung đã lưu; các bộ dữ liệu có chính sách ghi đè vẫn được lấy lại từ nguồn.

Daily có đồng bộ sử dụng staging riêng dưới `crawlers/.runtime/work/capture/_staging/<run_id>`. Mã lượt chạy và đường dẫn được kiểm tra trước khi dọn tệp. Staging được giữ khi upload thất bại hoặc có kết quả dở dang chưa được đồng bộ theo điều kiện của bộ điều phối. Ngược lại, phần dữ liệu đã upload thành công có thể được dọn dù nguồn còn đánh dấu chưa hoàn tất; trạng thái đó vẫn được lưu trong biên bản. Điều kiện dọn hiện dựa vào kiểm tra local và kết quả upload, chưa có bước xác minh từ xa bắt buộc.

<!-- GHI_CHU_KIEM_CHUNG: Phạm vi mô tả dựa trên code crawler 49f5e19e và audit ngoại tuyến trong crawlers/.runtime/audit_c1af524f/. Không dùng kết quả kiểm tra parser daily để khẳng định history hiện có cùng mức validation. Các giới hạn marker, payload và xác minh từ xa chưa được sửa trong lượt biên soạn báo cáo. -->

---

## 4. Cập nhật dữ liệu mùa giải hiện tại

Mùa `2026/27` chưa kết thúc tại thời điểm triển khai, nên một lần thu thập chỉ phản ánh trạng thái của mùa ở thời điểm đó. Kết quả mới xuất hiện sau trận, lịch có thể được điều chỉnh và thông tin cầu thủ tiếp tục thay đổi giữa các vòng. Hai luồng daily được duy trì để đưa những thay đổi này vào kho chung. History nằm ngoài chu kỳ cập nhật mùa hiện tại; nó chỉ được chạy lại có chủ đích khi cần bổ sung hoặc kiểm tra khối dữ liệu đã chốt.

**`daily_public`: duy trì dữ liệu nền theo nhịp tự động.** Workflow GitHub Actions được cấu hình chạy hằng ngày lúc `03:00 UTC` (`10:00` giờ Việt Nam), đồng thời hỗ trợ kích hoạt thủ công. Mỗi lượt lấy lại kết quả/tỷ lệ cược Football-Data, thông tin và lịch FPL; tiếp đó Open-Meteo dùng lịch Football-Data để bổ sung các thời điểm thời tiết còn thiếu. Các tệp tổng hợp được cập nhật ngay cả khi tên tệp không đổi, vì nội dung của chúng tiếp tục biến động. Một ngày không có trận mới vẫn có thể có thay đổi lịch hoặc thông tin cầu thủ.

Tác vụ xuất trạng thái từng nguồn qua `run_summary.json`. Workflow phải nằm trên nhánh mặc định để chạy theo lịch; token HF phục vụ truy cập và upload. Nếu thiếu token, cấu hình hiện tại cảnh báo và chuyển sang lưu local trong môi trường chạy. Vai trò của CI là tạo nhịp vận hành đều cho nhóm HTTP; lịch được cấu hình không đồng nghĩa đã có bằng chứng mọi lượt chạy tự động đều thành công.

**`daily_private`: bổ sung dữ liệu chuyên sâu theo tiến độ trận đấu.** Người vận hành khởi chạy FotMob và WhoScored tại local có Chrome. FotMob cập nhật lịch nguồn, chọn các trận đã kết thúc và tải gói chi tiết chưa có trên HF. WhoScored cập nhật lịch theo tháng rồi bổ sung các loại trang còn thiếu: nhận định trước trận khi có, thống kê và tường thuật sau trận, cùng trang cấp giải. Vì dữ liệu chi tiết thường xuất hiện theo tiến độ trận và cần phiên trình duyệt, luồng này được vận hành chủ động thay vì dùng lịch CI của nhóm HTTP.

Hai luồng daily sử dụng lịch từ nguồn phù hợp với công việc của mình; daily_private không bắt buộc phải chờ daily_public hoàn tất mới chọn trận. Đầu ra được tập hợp tại HF để các bước sau có thể kết hợp dữ liệu nền và nội dung chi tiết. Cách vận hành độc lập giúp lỗi browser không chặn toàn bộ cập nhật HTTP, nhưng cũng tạo độ lệch thời điểm giữa các nguồn. Vì vậy, trạng thái thành công và thời điểm thu thập được theo dõi riêng cho từng nguồn, không suy ra từ kết quả của luồng còn lại.

Các launcher hỗ trợ chạy riêng từng luồng hoặc kết hợp `daily_all`, lập kế hoạch ngoại tuyến và giữ dữ liệu tại máy khi tắt upload. Với CLI Python, `--task daily_private` chỉ chọn hai nguồn trình duyệt; `--profile local` mặc định chọn cả năm nguồn. Hồ sơ Chrome nằm trong vùng runtime local, được chuẩn bị riêng với các tệp dữ liệu thu được.

**Đầu ra và bàn giao.** Khi bật đồng bộ, các nguồn HTTP và lịch FotMob ghi vào `2026_2027_new/` cùng mirror tương ứng trong `raw_data/`. Chi tiết trận FotMob và HTML WhoScored nằm trong các thư mục theo nguồn dưới `matches/`. Gói mã nguồn công khai gồm history, bộ điều phối daily, ba nguồn HTTP, cổng HF và cấu hình CI. Các mô-đun trình duyệt được version riêng tại local; dữ liệu thô, hồ sơ browser và thông tin xác thực được giữ ngoài Git công khai. Bộ kiểm tra ranh giới được gọi từ hook trước khi push để kiểm tra đường dẫn, nội dung và lịch sử commit.

Sau khi cài phụ thuộc, bản clone công khai có thể lập kế hoạch hoặc thực thi các nguồn HTTP của daily và các tác vụ tải đã cài đặt trong history. Để chạy hai nguồn trình duyệt cần khôi phục mô-đun private và chuẩn bị Chrome/Playwright; truy cập dataset private hoặc upload cần quyền HF tương ứng. Riêng dữ liệu lịch sử Sofascore/FotMob và FBref phải được lấy từ bản lưu kế thừa nếu muốn có kho đầy đủ, vì history không tự khôi phục chúng. Khả năng khởi chạy chương trình vì vậy được phân biệt với khả năng tái tạo toàn bộ dữ liệu đã thu trong các giai đoạn trước.

---

## 5. Kết quả thu thập

Kết quả được đọc theo ba luồng: history cung cấp kho nền đã hình thành qua các đợt thu thập; daily_public cung cấp dữ liệu nền của mùa hiện tại; daily_private bổ sung nội dung chuyên sâu cấp trận. Bản kiểm kê kho, số liệu chạy trực tiếp và kiểm thử ngoại tuyến được trình bày riêng để phân biệt dữ liệu đang có với phạm vi đã thực thi kiểm tra.

Quy mô kho được ghi nhận tại revision HF `ab4649b76903933f3c85c5178ed97a439b5b3e59` ngày `05/12/2026`. Dưới tiền tố `raw_data/` có **283 tệp** trong bảy thư mục nguồn:

| Thư mục nguồn | Số tệp trên HF | Phạm vi diễn giải |
|---|---:|---|
| `football_data_co_uk` | 27 | Gồm 26 mùa lịch sử `2000/01`–`2025/26` và tệp mùa hiện tại `2026/27`. |
| `fpl_api` | 38 | Các bảng lịch sử và một số tệp mùa hiện tại, gồm các bản mirror. |
| `open_meteo` | 29 | Gồm 27 tệp sân, một CSV thời tiết lịch sử và một cache mùa hiện tại. |
| `understat` | 20 | JSON theo mùa, CSV tổng hợp, kho nén và dữ liệu mirror. |
| `sofascore` | 144 | Kho FotMob kế thừa và bản mirror lịch mùa hiện tại. |
| `fbref` | 16 | Các bảng CSV kế thừa. |
| `transfermarkt` | 9 | Các bảng dump nén `.csv.gz`. |
| **Tổng** | **283** | Kiểm kê tệp; không phải số trận hoặc số đầu ra mới của một lần chạy history. |

Khi so sánh kho local với các đường dẫn tương ứng trên HF, 281/283 tệp khớp mã băm nội dung. Hai tệp khác là snapshot FPL `fpl_bootstrap_latest.json` và lịch FotMob `fotmob_fixtures_2026_2027.json`; đọc lại JSON xác nhận khác dữ liệu dù số cầu thủ và số trận trong lịch vẫn bằng nhau. Kết quả này cho thấy việc quản lý phiên bản và đối chiếu nội dung cần được thực hiện bên cạnh thống kê số lượng tệp hoặc bản ghi.

<!-- GHI_CHU_KIEM_CHUNG: Nguồn kiểm kê raw_data/: crawlers/.runtime/audit_c1af524f/hf_output_comparison.json; hai snapshot khác nội dung: hf_readback_details.json trong cùng thư mục. Ba tệp _manifest/ chỉ có tại local được loại khỏi tổng HF. File thường được đối chiếu bằng Git blob SHA-1, file LFS bằng SHA256; không gọi toàn bộ phép so 283 tệp là so SHA256. Không có marker history hoàn tất tại thời điểm kiểm kê; không quy toàn bộ kho có sẵn thành đầu ra của history phiên bản mới. -->

<!-- CAN_XAC_NHAN: Bản nháp trước ghi 2026_2027_new/ có 7 tệp cấp mùa và 733 tệp trong matches/ (FotMob 130, WhoScored 515, Understat 88). Chưa có bản kiểm kê gắn revision cho các con số này trong bằng chứng đang dùng; tạm giữ ở comment, chưa đưa vào bảng kết quả. Các tệp Understat cũ của mùa hiện tại phải được phân biệt với nguồn đang được daily cập nhật. -->

Một đợt kiểm tra trực tiếp trước đó trong ngày `05/12/2026` đã thực thi các nguồn HTTP, hai nguồn trình duyệt và upload trên nhánh HF thử nghiệm riêng tư. Các số liệu sau mô tả phạm vi đợt chạy đó, được tách khỏi bảng kiểm kê kho:

| Hạng mục | Số liệu thực tế ghi nhận | Phạm vi & Lưu ý |
|---|---|---|
| **Kiểm tra trực tiếp Football-Data lịch sử** | `26` mùa (`2000/01`–`2025/26`), mỗi mùa `380` trận, tổng `9.880` trận. | Xác nhận khả năng tải và đọc trọn vẹn `26` tệp CSV (kể cả hai mùa `2003/04`, `2004/05` có trường rỗng cuối dòng). |
| **Kiểm tra trực tiếp `daily_public` (`2026/27`)** | Football-Data: `130` trận đã đấu; FPL: `380` trận trong lịch, `20` đội, `677` cầu thủ; Open-Meteo: `130` bản ghi thời tiết đủ các điểm yêu cầu. | Ghi nhận theo trạng thái thực tế của mùa giải `2026/27` tại ngày kiểm tra `05/12/2026`. |
| **Kiểm tra trực tiếp `daily_private` (`2026/27`)** | FotMob: tải thành công chi tiết trận `5795544`; WhoScored: lưu `9` trang HTML cùng lịch `130` trận đã đấu và `250` trận sắp đấu. | Kiểm tra thu thập bổ sung trên phạm vi **mẫu giới hạn** (1 trận FotMob; 1 trận đã đấu, 1 trận sắp đấu và trang cấp giải WhoScored) nhằm xác nhận luồng trích xuất và đóng gói; chưa đại diện cho độ phủ toàn giải. |
| **Đối chiếu toàn vẹn đọc lại từ HF** | `40` tệp tải lại từ phiên bản HF khớp `100%` kích thước và mã băm SHA256 với bản tại máy. | Thực hiện trên nhánh thử nghiệm riêng tư của HF trong phiên kiểm tra ngày `05/12/2026` để xác nhận tính toàn vẹn ghi–đọc. |

<!-- GHI_CHU_KIEM_CHUNG: Đợt live là số liệu lịch sử đã ghi nhận; nhánh thử và các log/tệp kiểm tra của đợt đó đã được dọn theo yêu cầu trước đây. Không dùng số 40 tệp đọc lại để khẳng định history --sync mới đã được chạy live hoặc mọi phiên bản code sau đó đã được kiểm tra lại toàn bộ. -->

**History.** Các CSV Football-Data lịch sử đã được kiểm tra trực tiếp trong đợt thu thập trước; kết quả đó mô tả phần dữ liệu đã có, không chứng minh chương trình history mới đã chạy lại mọi nguồn. Kiểm thử ngoại tuyến xác nhận import và thực thi mặc định độc lập với daily/HF, cấu hình có bảy nhóm nguồn và 29 sân duy nhất khớp reference, chặn `start > end` và không gửi weather sai khoảng ngày trước 2021. Stub HF xác nhận `--sync` dùng đúng tiền tố `raw_data/`; ngoại lệ upload xảy ra trước khi ghi marker mới.

**Daily_public.** Đợt chạy trực tiếp thu nhận kết quả, lịch/cầu thủ và thời tiết theo phạm vi trong bảng. Kiểm thử ngoại tuyến bổ sung các tình huống phản hồi rỗng hoặc HTML, FPL tải được một phần, weather chưa lấy đủ điểm yêu cầu và trường hợp cache đủ tại local nhưng chưa có trên HF. Các phép kiểm này đánh giá việc cập nhật và ghi nhận phần thiếu, chưa chứng minh độ ổn định của lịch CI qua nhiều ngày.

**Daily_private.** Thử nghiệm trực tiếp xác nhận tải được dữ liệu FotMob và WhoScored trên mẫu giới hạn. Bộ kiểm thử trình duyệt đạt **25/25 ca**, gồm adapter, quy tắc chọn trận, nhận diện trang xác minh và xử lý lịch. Hai adapter hỗ trợ `daily` và `backfill` trong mùa hiện tại, không cung cấp history. Phạm vi kiểm tra chưa bao phủ toàn bộ trận, đội hoặc cầu thủ trên hai nguồn.

**Phần dùng chung và phạm vi bàn giao.** Các launcher từ chối history và chạy được `daily_all -Mode plan` mà không mở browser hoặc upload. Snapshot công khai `f6df18ad` đạt 0 đường dẫn bị đánh dấu khi quét toàn bộ ancestry; kết quả này không áp dụng cho nhánh local có lịch sử hỗn hợp. Bước đọc lại 40 tệp HF để so SHA256 được thực hiện thủ công trong đợt thử nghiệm, còn dọn staging tự động vẫn dựa trên kiểm tra local và phản hồi upload.

| Luồng | Giới hạn ảnh hưởng đến sử dụng | Hướng hoàn thiện |
|---|---|---|
| History | Chưa tự khôi phục toàn bộ nguồn kế thừa; marker và validation chưa đủ để xác nhận mọi nguồn yêu cầu đã tải thành công. | Kiểm tra kết quả theo nguồn và khoảng thời gian, đối chiếu bản kiểm kê đầu ra. |
| Daily_public | Độ phủ thời tiết phụ thuộc lịch và cache hợp lệ; chưa xác minh vận hành CI thành công liên tục. | Kiểm tra độ phủ đầu vào và theo dõi kết quả từng lượt tự động. |
| Daily_private | Phụ thuộc local, phiên Chrome và trạng thái website; độ phủ thử nghiệm còn giới hạn. | Theo dõi phần trận/trang còn thiếu và mở rộng kiểm tra theo phạm vi thực tế. |

Đối với hai luồng daily, xác minh các tệp tại phiên bản HF trước khi dọn staging là phần cần bổ sung chung. Mục tiêu là xác định rõ đã thu được dữ liệu nào, còn thiếu phần nào và phiên bản nào đang được sử dụng.
