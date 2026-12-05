# Yêu cầu viết lại phần thu thập dữ liệu trong báo cáo nhóm

Tài liệu này ghi nhận yêu cầu của người phụ trách crawler để Codex và AGY cùng sử dụng. Đây là yêu cầu biên soạn, chưa phải nội dung báo cáo để nộp.

## 1. Bối cảnh và phạm vi

- Đây là báo cáo của nhóm. `report/main.tex` chỉ là phần khung thu thập dữ liệu được trích ra để biên soạn; không phải một báo cáo cá nhân độc lập.
- Cấu trúc crawler hiện tại được tạm chấp nhận. Quay lại công việc viết báo cáo, không tiếp tục refactor hoặc sửa các lỗi audit nếu chưa có yêu cầu mới.
- Chỉ trình bày công việc thu thập dữ liệu thô, lưu giữ và đồng bộ HF. Các phần tích hợp, làm sạch, đặc trưng, mô hình và đánh giá thuộc nội dung của các thành viên khác.
- Không sử dụng các ảnh đã export nhầm làm nội dung minh họa.

## 2. Phân biệt rõ ba luồng

Không gộp hệ thống thành một quy trình chung rồi chỉ phân biệt HTTP với trình duyệt. Phải làm rõ cả mục đích, vòng đời thực thi, môi trường chạy và cách lưu dữ liệu của từng luồng.

| Luồng | Đặc điểm phải trình bày đúng | Những điểm phải giải thích |
|---|---|---|
| `history_crawler` | Thu thập lịch sử theo phạm vi tĩnh; thiết kế chạy một lần, thực thi độc lập với daily. Theo phiên bản hiện tại, mặc định lưu local và có `--sync` tùy chọn để đưa dữ liệu lên HF. | Vì sao lịch sử cần một luồng riêng; phạm vi thời gian được chốt thế nào; vì sao có dữ liệu kế thừa, nguồn ngừng hoạt động hoặc nguồn thay thế; cách xử lý khi cần chạy lại. |
| `daily_public` | Cập nhật mùa hiện tại bằng các nguồn HTTP, được cấu hình thực thi trên GitHub Actions. | Vì sao các nguồn này phù hợp với CI; tác vụ được kích hoạt thế nào; mỗi lần chạy kiểm tra, tải và cập nhật những gì. |
| `daily_private` | Cập nhật mùa hiện tại bằng các mô-đun trình duyệt chạy tại máy local. | Vì sao cần môi trường local; khác CI ở những yêu cầu nào; kiểm tra dữ liệu đã lưu, tải bổ sung và đồng bộ như thế nào. |

Cần cho người đọc theo dõi được từng luồng từ đầu vào đến đầu ra. Nếu sử dụng sơ đồ chung, sơ đồ vẫn phải thể hiện rõ ba nhánh và điểm giao nhau tại kho dữ liệu; không làm mất khác biệt giữa chúng.

Mô tả những gì được cấu hình, những gì đã thực thi và những gì được kế thừa theo đúng bằng chứng. Không biến một lần chạy thử giới hạn thành kết luận đã thu đủ toàn bộ dữ liệu.

## 3. Quyết định thiết kế là trọng tâm

Báo cáo phải giải thích vì sao hệ thống được tổ chức như hiện tại. Liệt kê thư mục, nguồn, lớp và câu lệnh chưa đủ để giải thích thiết kế.

Với mỗi quyết định quan trọng, nội dung cần nối được các ý:

1. Nhu cầu hoặc vấn đề thực tế cần giải quyết.
2. Những phương án có liên quan đã được cân nhắc, nếu có căn cứ.
3. Phương án được chọn và lý do phù hợp với dự án.
4. Hệ quả đối với cách vận hành, dữ liệu đầu ra và các bước sử dụng tiếp theo.
5. Đánh đổi hoặc giới hạn có ảnh hưởng thực tế.

Không bịa lịch sử cân nhắc phương án hoặc lý do để hợp thức hóa code hiện có. Nếu lý do chưa có căn cứ, đánh dấu cần xác nhận trong bản nháp Markdown; chưa viết thành kết luận trong bản nộp.

Các câu hỏi tối thiểu phải được trả lời:

| Nhóm quyết định | Câu hỏi cần giải thích |
|---|---|
| Tách luồng | Vì sao có ba luồng? Vì sao history không dùng cùng vòng đời cập nhật với daily? Vì sao daily chia thành CI và local? |
| Chọn nguồn | Mỗi nguồn cung cấp phần dữ liệu nào và giải quyết nhu cầu gì? Vì sao cần nhiều nguồn thay vì một nguồn duy nhất? |
| History khác daily | Vì sao danh sách nguồn lịch sử khác danh sách nguồn cập nhật? Dữ liệu kế thừa, mirror và nguồn đã ngừng hoạt động có vai trò gì? Những phần nào hiện có thể thu lại, những phần nào chỉ giữ bản lưu? |
| Thiết kế crawler | Vì sao tách bộ điều phối và mô-đun nguồn? Phần nào dùng chung giữa các tác vụ daily, phần nào cần độc lập trong history? Cách tổ chức đó giúp vận hành và bảo trì ra sao? |
| Cơ chế cập nhật | Vì sao có dữ liệu tải bổ sung theo trận/mùa và dữ liệu cần lấy lại bản mới? Dùng định danh và trạng thái đã lưu để quyết định tải gì như thế nào? |
| Vai trò HF | Vì sao đồng bộ lên HF? HF giải quyết nhu cầu lưu giữ, truy cập hoặc chia sẻ đầu vào giữa các thành viên như thế nào? Vì sao vẫn có dữ liệu local? |
| Cấu trúc HF | Vì sao có `raw_data/` và `2026_2027_new/`? Vì sao chia tiếp theo nguồn, mùa hoặc trận? Đâu là cấu trúc được giữ từ kho cũ? Các bản mirror có mục đích gì? |
| Định dạng đầu ra | Vì sao giữ CSV, JSON, HTML hoặc kho nén theo nguồn? Ranh giới giữa kiểm tra dữ liệu thô và xử lý tích hợp/làm sạch nằm ở đâu? |
| Độ tin cậy | Vì sao cần kiểm tra nội dung, ghi metadata, định danh và mã băm? Khi tải lỗi, chỉ tải được một phần hoặc đồng bộ lỗi thì dữ liệu và trạng thái được xử lý ra sao? |
| Vận hành và bàn giao | Vì sao mã CI và mã local được quản lý riêng? Bản Git chứa gì, cần thêm gì để chạy đầy đủ? Kết quả thực nghiệm chứng minh được những khâu nào? |

Danh sách trên là mức tối thiểu, không phải giới hạn các quyết định được phân tích. Bản Markdown cần bổ sung những quyết định quan trọng khác được xác định khi đối chiếu code và dữ liệu.

## 4. Viết Markdown đầy đủ trước, rút gọn LaTeX sau

- Viết nội dung đầy đủ trong `.md` trước. Đây là bản làm việc chính để người phụ trách và AGY cùng xem xét lập luận, số liệu và các điểm còn thiếu.
- Bản `.md` cần đủ sâu: giải thích quyết định, mô tả riêng ba luồng, vai trò nguồn, lưu trữ HF/local, kết quả và các đánh đổi có liên quan. Không giới hạn chiều sâu theo dung lượng bản LaTeX.
- Sau khi thống nhất nội dung Markdown mới sửa `.tex`. LaTeX là bản chọn lọc, tóm gọn để ghép vào báo cáo nhóm.
- Khi rút gọn, ưu tiên giữ lập luận của các quyết định quan trọng và bằng chứng kết quả; lược chi tiết vận hành, liệt kê code và nội dung lặp lại.
- Chưa chốt số trang hoặc số từ cho `.tex`. Không tự đặt một hạn mức rồi cắt mất nội dung cần thiết.
- Lượt ghi nhận yêu cầu này không sửa `main.tex` và không tự coi bản báo cáo cũ đã được duyệt.

## 5. Giữ nguyên khung nội dung đã chốt

Bản nội dung đầy đủ và bản LaTeX phải bám năm mục của phần crawler:

1. Nguồn dữ liệu.
2. Thiết kế crawler.
3. Xử lý lỗi và đảm bảo độ tin cậy.
4. Cập nhật dữ liệu mùa giải hiện tại.
5. Kết quả thu thập.

Các quyết định được phân tích trong mục tương ứng, không tạo thêm mục báo cáo riêng. Không tự thêm mục con, phần đóng góp cá nhân, kết luận độc lập hoặc tài liệu tham khảo riêng. Những phần chung của báo cáo nhóm đã có người phụ trách.

## 6. Yêu cầu về văn phong và bằng chứng

- Viết cho hội đồng đọc báo cáo khoa học dữ liệu: rõ vấn đề, có lập luận, trình bày phương pháp và kết quả cụ thể.
- Dùng câu khẳng định có căn cứ, thuật ngữ nhất quán và các đoạn văn có liên kết. Không dùng câu mơ hồ như “kho dữ liệu có thể chứa” khi đã có thể xác định dữ liệu thực tế.
- Không đưa lời nhắc dành cho người audit, diễn biến sửa bug, lời tự biện hộ hoặc lời dặn người đọc vào văn bản nộp. Chỉ giữ vấn đề kỹ thuật khi nó giúp giải thích một quyết định hoặc đánh đổi.
- Giữ giới hạn thực nghiệm cần thiết, gắn trực tiếp với kết quả tương ứng; không lặp lại các câu phủ định ở mọi đoạn.
- Không phóng đại khả năng tái lập, độ phủ hoặc tự động hóa. Phân biệt dữ liệu hiện có trên HF với đầu ra thực sự được code hiện tại tạo lại.
- Các ghi chú kiểm chứng, nguồn bằng chứng và câu hỏi chưa chốt được ghi bằng comment trong bản Markdown để phục vụ biên tập; không tự tạo danh mục tham khảo riêng khi ghép LaTeX.
- Mô tả đúng vai trò của nguồn public/private và các thành phần không có trong bản Git.

## 7. Phối hợp với AGY

Người phụ trách sẽ yêu cầu AGY cùng sửa. Codex và AGY sử dụng tài liệu này làm yêu cầu chung, trước hết thống nhất nội dung Markdown rồi mới rút gọn sang LaTeX. Không tiếp tục sửa song song hai bản theo hai lập luận khác nhau.

Một bản nháp chưa đạt nếu người đọc vẫn không phân biệt được ba luồng, hoặc chỉ biết hệ thống làm gì mà chưa hiểu vì sao nhóm chọn cách làm đó.
