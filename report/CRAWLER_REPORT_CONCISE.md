# Thu thập dữ liệu thô (Web Crawling)

<!-- Bản nội dung tinh gọn cho report/main.tex, rút từ CRAWLER_REPORT_DRAFT.md. Giữ năm mục của khung nhóm; đã chuyển sang LaTeX với sơ đồ TikZ và các bảng tương ứng. Số liệu gắn ngày 05/12/2026; ghi chú kiểm chứng cuối file phục vụ biên tập. -->

## 1. Nguồn dữ liệu

Thu thập dữ liệu là bước khởi đầu của dự án khoa học dữ liệu. Khi chưa có dữ liệu để khảo sát, hướng phân tích và mức độ phù hợp của từng nguồn chưa được xác định đầy đủ. Vì vậy, crawler ban đầu được xây dựng theo hướng thu thập rộng, tạo đầu vào cho quá trình khám phá và lựa chọn dữ liệu.

Luồng lịch sử được triển khai trước, chủ yếu dựa trên các API và dataset có thể tiếp cận. Kho ban đầu còn dữ liệu dư thừa, chồng lặp; một số nguồn không cung cấp cách cập nhật tương ứng cho mùa hiện tại, trong khi việc khảo sát độ phủ chưa hoàn tất. Khi triển khai daily, các nguồn được đánh giá lại theo nhu cầu cập nhật. Việc tìm thấy WhoScored với nhiều nhóm thông tin chi tiết phù hợp là kết quả của giai đoạn khảo sát tiếp theo. Do đó, chênh lệch nguồn giữa history và daily phản ánh cả quá trình hiểu dữ liệu và hoàn thiện phương pháp thu thập.

Hệ thống hiện có ba luồng:

| Luồng | Nguồn và vai trò | Cách vận hành |
|---|---|---|
| `history_crawler` | Quản lý bảy nhóm nguồn lịch sử: Football-Data, FPL, Open-Meteo, Understat, Transfermarkt, kho FotMob kế thừa và FBref. Tạo nền dữ liệu nhiều mùa. | Thu theo lô tại local; một phần nguồn tải trực tiếp/mirror, một phần chỉ giữ bản lưu kế thừa. |
| `daily_public` | Football-Data cung cấp kết quả/tỷ lệ cược; FPL cung cấp lịch và thông tin cầu thủ/đội; Open-Meteo bổ sung thời tiết theo lịch trận. | Nhóm HTTP được cấu hình chạy hằng ngày trên GitHub Actions. |
| `daily_private` | FotMob và WhoScored bổ sung đội hình, thống kê, sự kiện và nội dung trước/sau trận tùy nguồn. | Chạy chủ động tại local có trình duyệt Chrome. |

Hai luồng daily cùng cập nhật mùa `2026/27`: public duy trì dữ liệu nền, private bổ sung mức chi tiết cấp trận. Tên daily biểu thị vòng đời cập nhật thường xuyên; riêng luồng private hiện chưa tự chạy theo lịch như CI.

Phạm vi history và khả năng cập nhật được phân biệt theo nguồn. Football-Data cung cấp CSV theo mùa; FPL lịch sử lấy từ mirror; Open-Meteo và bản dump Transfermarkt bổ sung các nhóm dữ liệu tương ứng. Understat giữ dữ liệu cũ và có phần mirror theo giai đoạn. Kho FotMob lịch sử và FBref được kế thừa từ các đợt thu trước; chương trình history hiện chỉ ghi nhận phần có sẵn, không tự khôi phục toàn bộ hai nguồn này. Vì vậy, bảy nhóm nguồn biểu thị thành phần của kho nền, còn daily tập trung vào năm đường thu thập phục vụ cập nhật mùa hiện tại.

## 2. Thiết kế crawler

History có phạm vi mùa được chốt trước, còn daily cần thu nhận những thay đổi của mùa đang diễn ra. Tách hai vòng đời giúp mỗi lượt cập nhật chỉ xử lý mùa hiện tại, tránh lặp lại việc thu thập cả kho lịch sử. History được tổ chức thành chương trình độc lập, mặc định lưu local và có tùy chọn đồng bộ HF.

Trong daily, nhóm HTTP phù hợp với tác vụ CI không cần duy trì phiên browser. FotMob và WhoScored cần môi trường trình duyệt được chuẩn bị và theo dõi tại local. Việc tách này còn phục vụ yêu cầu xem xét điều kiện sử dụng nguồn và tính politeness: kiểm soát phạm vi, tần suất, giảm tải lặp và chủ động dừng khi gặp hạn chế truy cập. Tách môi trường hỗ trợ các kiểm soát đó; quyền thu thập và sử dụng vẫn cần được xem xét theo từng nguồn.

Hai luồng daily dùng chung bộ điều phối, cách ghi kết quả và cổng đồng bộ, còn mỗi nguồn có mô-đun truy cập riêng. Thiết kế này cho phép thay cách lấy dữ liệu của một nguồn mà ít ảnh hưởng các bước lưu trữ chung. History giữ cơ chế tải theo lô riêng để giảm phụ thuộc với luồng cập nhật.

Ba đường đi dữ liệu được thể hiện như sau:

```mermaid
flowchart TB
    subgraph H["History — local, theo lô"]
        H0["Chọn nguồn và phạm vi"] --> H1["Kiểm tra marker: bỏ qua / ép chạy lại"]
        H1 --> H2["Tải HTTP, mirror, dump; ghi nhận bản kế thừa"]
        H2 --> H3["Lưu raw local và kết quả nguồn"]
        H3 -.-> HU["Đồng bộ tùy chọn"]
    end
    subgraph P["Daily public — GitHub Actions"]
        P0["Lịch CI / thủ công"] --> P1["Football-Data · FPL · Open-Meteo"]
        P1 --> P2["Xác định cập nhật: ghi đè / bổ sung"]
        P2 --> P3["Thu thập HTTP: CSV / JSON"]
        P3 --> P4["Kiểm tra nội dung; ghi danh sách tệp"]
    end
    subgraph L["Daily private — local có Chrome"]
        L0["Khởi chạy local; chuẩn bị Chrome"] --> L1["FotMob · WhoScored"]
        L1 --> L2["Đối chiếu lịch và HF: chọn trận / trang thiếu"]
        L2 --> L3["Thu thập browser: JSON / HTML"]
        L3 --> L4["Kiểm tra nội dung; ghi danh sách tệp"]
    end
    P4 --> G["Điều phối daily: manifest, SHA256 và đồng bộ"]
    L4 --> G
    G --> HF[("Kho dữ liệu thô HF")]
    HU -. "--sync" .-> HF
```

**History** bắt đầu bằng lựa chọn nguồn và phạm vi mùa. Chương trình kiểm tra marker trước khi tải; nếu chưa bị bỏ qua, các tác vụ HTTP được thực hiện theo danh mục nguồn. Tệp local đã có được xét để giảm tải lặp, còn nguồn chỉ giữ bản kế thừa được ghi nhận riêng. Đầu ra gồm các tệp raw tại máy và kết quả theo nguồn. Upload là tùy chọn riêng sau bước thu thập, không sử dụng bộ điều phối daily. Cách tổ chức này giữ công việc xây dựng kho nền tách khỏi nhịp cập nhật mùa hiện tại.

**Daily_public** khởi chạy từ CI hoặc yêu cầu thủ công. Football-Data và FPL tạo các bản dữ liệu cập nhật; Open-Meteo dùng lịch trận để tìm các thời điểm chưa có thời tiết. Từng nguồn trả danh sách tệp và trạng thái cho bộ điều phối. Khi bật đồng bộ, dữ liệu được kiểm tra tại vùng staging rồi upload. Khi không đồng bộ, tệp được giữ local. Sự phụ thuộc giữa lịch Football-Data và thời tiết được đặt trong luồng này để dữ liệu ngoại cảnh gắn với các trận của đầu vào cập nhật.

**Daily_private** bắt đầu từ phiên Chrome tại máy vận hành. Mỗi nguồn cập nhật lịch riêng, xác định các trận hoặc loại trang cần có rồi đối chiếu với nội dung đã lưu trên HF khi bật đồng bộ. FotMob lấy gói chi tiết của trận đã kết thúc; WhoScored lấy các trang phù hợp với trạng thái trận. Kết quả được trả về bộ điều phối chung của daily để ghi nhận tệp, upload và trạng thái. Luồng này bổ sung chiều sâu dữ liệu mà không yêu cầu ghép logic trình duyệt vào các nguồn HTTP.

Hugging Face (HF) được chọn làm kho dữ liệu thô trung tâm để CI, máy local và các thành viên sử dụng cùng một đầu vào. Bộ kết nối Python phục vụ tải lên, tải về và quản lý đường dẫn; các phiên bản lưu giúp đối chiếu dữ liệu giữa những lần sử dụng. Cách này giảm trao đổi tệp thủ công và nhu cầu vận hành máy chủ lưu trữ riêng, đồng thời tách raw khỏi kho Git mã nguồn.

Kho HF duy trì hai cách tổ chức: `raw_data/` theo nguồn để lưu dữ liệu nhiều mùa và các mirror; `2026_2027_new/` tập hợp đầu vào mùa hiện tại, trong đó `matches/` chứa chi tiết theo trận. Một số tệp cấp mùa được mirror để duy trì cả hai cách đọc của các phân hệ hiện có. Đánh đổi là nhân bản một phần dữ liệu và phải cập nhật các bản tương ứng. Định dạng CSV, JSON, HTML và kho nén được giữ theo nguồn để phục vụ xử lý tiếp theo; local giữ dữ liệu trong lúc thực thi, kiểm tra và khi chưa đồng bộ.

Theo cách tổ chức này, history chủ yếu ghi dưới `raw_data/`, daily_public cập nhật các tệp cấp mùa cùng mirror, còn daily_private đưa chi tiết trận vào các thư mục theo nguồn dưới `matches/`; lịch FotMob cũng có mirror. HF là điểm tập hợp đầu ra của ba luồng, nhưng cách tạo và kiểm tra dữ liệu trước upload vẫn thuộc từng luồng. Việc cùng lưu vào HF không làm ba tiến trình trở thành một chuỗi bắt buộc chạy nối tiếp.

## 3. Xử lý lỗi và đảm bảo độ tin cậy

**History** kiểm tra phản hồi theo loại tệp và ghi kết quả từng nguồn. CSV được loại phản hồi rỗng hoặc một số dạng HTML; JSON được kiểm tra khả năng đọc, weather cần có danh sách thời gian, còn dump nén hiện chỉ kiểm tra khác rỗng. Marker hạn chế chạy lặp nhưng chưa xác nhận mọi nguồn đã tải thành công. Khi bật đồng bộ mà thiếu token hoặc upload phát sinh ngoại lệ, lượt chạy dừng trước khi ghi marker mới.

**Daily_public** kiểm tra CSV Football-Data có dữ liệu, JSON FPL có các danh sách cần thiết và weather đáp ứng các thời điểm trong lịch đầu vào. Nếu FPL tải được thông tin cầu thủ nhưng timeout lịch đấu, phần đã nhận vẫn được giữ và nguồn được đánh dấu chưa hoàn tất. Weather cũng ghi nhận phần còn thiếu khi chưa lấy đủ điểm yêu cầu. Cách xử lý này giúp phân biệt cập nhật hoàn tất với kết quả một phần.

**Daily_private** kiểm tra trang xác minh và nội dung browser. WhoScored chờ dữ liệu theo loại trang; FotMob xác nhận trạng thái trận trong gói chi tiết. Phần thiếu được xác định bằng mã trận hoặc tên trang trên HF. Các trận/trang tải lỗi được phản ánh trong trạng thái nguồn; lỗi đọc HF được giữ là lỗi truy cập để tránh tải lại hàng loạt do hiểu nhầm kho rỗng.

Với weather, cache được đối chiếu theo tọa độ, ngày và giờ của lịch đầu vào. Với nguồn trình duyệt, một trận có thể có nhiều loại trang; việc kiểm kê cần giữ định danh và loại nội dung để tránh coi số HTML là số trận.

Hai luồng daily dùng chung danh sách tệp, định danh nguồn, kích thước và SHA256; tệp được kiểm tra lại trước upload. Khi chỉ tải được một phần, các tệp đã đồng bộ thành công có thể được dọn dù nguồn còn trạng thái chưa hoàn tất. History dùng kết quả lượt tải riêng. Xác minh nội dung từ xa trước khi dọn staging vẫn là bước cần bổ sung; kiểm tra đúng dạng tệp chưa thay thế đánh giá tính chính xác của dữ liệu nguồn.

## 4. Cập nhật dữ liệu mùa giải hiện tại

Một lần thu thập chỉ phản ánh trạng thái mùa giải tại một thời điểm. Kết quả và thống kê xuất hiện sau trận, trong khi lịch cùng thông tin cầu thủ tiếp tục thay đổi. Hai luồng daily thu nhận các thay đổi đó bằng những lượt cập nhật lặp lại; history giữ vai trò kho nền.

**Daily_public** được cấu hình chạy lúc `03:00 UTC` (`10:00` giờ Việt Nam) hoặc kích hoạt thủ công. Football-Data và FPL lấy lại các bộ dữ liệu tổng hợp; Open-Meteo bổ sung weather còn thiếu theo lịch trận. Ngày không có trận mới vẫn có thể có thay đổi lịch hoặc thông tin cầu thủ. Trạng thái từng nguồn được tổng hợp sau lượt chạy. Upload cần token HF phù hợp; nếu thiếu, workflow cảnh báo và chạy không đồng bộ.

**Daily_private** được khởi chạy tại local có Chrome. FotMob dùng lịch nguồn để bổ sung chi tiết các trận đã kết thúc chưa có trên HF. WhoScored cập nhật lịch và bổ sung trang theo trạng thái trận. Người vận hành có thể chạy riêng luồng private hoặc kết hợp public qua launcher. Lịch chọn trận của mỗi nguồn cho phép cập nhật độc lập với luồng HTTP.

Đầu ra public gồm CSV kết quả, JSON FPL và cache thời tiết; private bổ sung lịch riêng, JSON chi tiết trận và HTML. Các tệp được lưu theo nguồn tại HF để các bước sau truy cập cùng một kho, dù hai luồng không chạy cùng thời điểm.

Hai luồng hội tụ tại HF nhưng có thể lệch thời điểm khi local chưa cập nhật. Lỗi browser không chặn toàn bộ tác vụ HTTP; trạng thái thành công cần được theo dõi riêng theo nguồn. Tải bổ sung giảm yêu cầu lặp, nhưng hiệu chỉnh trong tệp đã lưu có thể cần tải lại có chủ đích. Mã browser, hồ sơ phiên và thông tin xác thực được quản lý riêng tại local.


## 5. Kết quả thu thập

Dữ liệu thô được lưu trong dataset `Toibinguz/epl-premier-league-dataset` trên Hugging Face.

Danh mục kiểm kê ngày `05/12/2026` gồm hai vùng: `raw_data/` có **852,99 MB** tổ chức theo bảy nhóm nguồn và `2026_2027_new/` có **346,91 MB** của mùa hiện tại.

Trong `raw_data/`, dữ liệu được giữ theo định dạng và cách tổ chức của từng nguồn. Các tệp theo mùa, bảng dữ liệu và kho nén phục vụ truy cập chuỗi lịch sử; một số bản mirror mùa hiện tại cũng được lưu trong vùng này.

| Nhóm nguồn | Định dạng và nội dung lưu trữ | Dung lượng (MB) |
|---|---|---:|
| Football-Data | CSV kết quả, thống kê trận và tỷ lệ cược theo mùa. | 3,16 |
| FPL | CSV lịch sử và JSON thông tin cầu thủ, đội bóng, lịch thi đấu. | 53,50 |
| Open-Meteo | JSON thời tiết theo sân, CSV lịch sử và cache mùa hiện tại. | 53,71 |
| Understat | JSON theo mùa, CSV tổng hợp, dữ liệu mirror và kho nén trận đấu. | 27,75 |
| FotMob (thư mục `sofascore/`) | JSON lịch/chi tiết trận và kho nén dữ liệu lịch sử. | 176,48 |
| FBref | CSV thống kê trận, đội và cầu thủ được kế thừa từ các đợt thu trước. | 297,28 |
| Transfermarkt | Chín bảng dump nén CSV về câu lạc bộ, cầu thủ, trận đấu, chuyển nhượng và các nội dung liên quan. | 241,12 |
| **Tổng** | Bảy nhóm nguồn dưới `raw_data/`. | **852,99** |

Trong `2026_2027_new/`, các tệp cấp mùa tập hợp kết quả, thông tin cầu thủ/đội, lịch và cache thời tiết. Nội dung cấp trận được tách trong `matches/` theo nguồn. Bảng dữ liệu mùa hiện tại liệt kê các nhóm cấp mùa và cấp trận; số liệu dung lượng được thu thập từ danh mục HF ngày **05/12/2026**.

| Nhóm dữ liệu mùa hiện tại | Nội dung lưu trữ | Dung lượng (MB) |
|---|---|---:|
| Football-Data cấp mùa | Một CSV kết quả và tỷ lệ cược mùa `2026/27`. | 0,06 |
| FPL cấp mùa | Hai JSON: thông tin cầu thủ/đội và lịch thi đấu. | 2,23 |
| Thời tiết cấp mùa | Một JSON cache thời tiết theo các thời điểm trận đấu. | 0,02 |
| Lịch FotMob và WhoScored | Hai JSON danh sách/lịch trận của từng nguồn. | 1,77 |
| Understat cấp mùa | Một JSON theo mùa được giữ từ đợt thu trước. | 0,31 |
| Chi tiết trận FotMob | JSON dưới `matches/fotmob/`. | 46,05 |
| Trang WhoScored | HTML dưới `matches/whoscored/`, gồm các loại trang được thu thập. | 292,80 |
| Chi tiết trận Understat | JSON kế thừa dưới `matches/understat/`. | 3,66 |
| **Tổng** | Các tệp cấp mùa và các thư mục dữ liệu trận đấu. | **346,91** |

Các tệp kết quả, FPL và thời tiết của mùa hiện tại tương ứng với đầu ra daily_public; lịch và nội dung FotMob/WhoScored tương ứng với daily_private. Dữ liệu Understat mùa hiện tại là phần kế thừa đã lưu trong kho. Dung lượng được cộng theo kích thước các tệp đang lưu, gồm bản nén và mirror; quy ước 1 MB = 1.000.000 byte. Tổng được tính từ số byte gốc trước khi làm tròn.

<!-- BẰNG CHỨNG KIỂM KÊ: Metadata dung lượng HF tại revision ab4649b76903933f3c85c5178ed97a439b5b3e59, ngày 05/12/2026; lưu ở .local/report-build/hf_report_sizes.json. Giá trị cộng theo byte rồi đổi sang MB thập phân, làm tròn hai chữ số. Ngày trong bảng là ngày thu thập số liệu kiểm kê, không quy mọi tệp về cùng ngày crawl. Phần thử nghiệm và hạn chế của mục 5 tiếp tục giữ trong bản đầy đủ. -->
