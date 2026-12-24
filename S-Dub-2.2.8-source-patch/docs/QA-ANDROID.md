# Kiểm tra trên điện thoại thật — S-Dub 2.2.2 TEST

## Đã xác minh trên máy xây dựng, chưa phải Android thật

- APK gốc khớp SHA-256 yêu cầu; bản sửa biên dịch Kotlin, ghép DEX, dựng Android APK.
- 128 kiểm tra giao diện/logic mô phỏng với tài nguyên lấy từ APK.
- 41 kiểm tra bổ sung về 4 kích thước PiP giả lập, khôi phục bố cục, nền tối/sáng, huy hiệu và nút bỏ qua quảng cáo.
- 45 kiểm tra Kotlin về liên kết, mốc xem, lọc và tệp.
- APK test có mã gói riêng, chữ ký v3 và zipalign đã xác minh; DEX và toàn bộ assets giống bản đã chạy test.
- Đo giả lập ngoại tuyến: feed 288 thẻ giữ 12 truy vấn DOM; 6 Shorts tĩnh giảm từ 3 xuống 2 truy vấn, 18 xuống 12 lần đọc hình chữ nhật trong lần đo này. Đây không phải số đo FPS, pin hoặc độ mượt trên điện thoại.
- Không có trình phát YouTube thật, dữ liệu tài khoản thật, thiết bị Android hay chất lượng âm thanh được thử trong các kiểm tra này.

## Cách cài thử an toàn

Cài ứng dụng S-Dub 2.2.2 TEST riêng, **không gỡ hoặc xóa dữ liệu S-Dub 2.2.1**. Bản thử có mã gói và khóa ký khác, chưa có danh sách phát/cấu hình đang lưu của bản chính. Chỉ cần cài cho phép từ nguồn bạn tin tưởng rồi thiết lập thử. Không dùng tài khoản Google thật trong bản thử với kỳ vọng OAuth mới.

## Ma trận thao tác thực tế — tất cả chưa được xác nhận

| Hạng mục | Thao tác | Kết quả cần đạt |
|---|---|---|
| Cài và khởi động | Mở TEST, vào Trang chủ, chuyển Shorts/Thư viện | Không crash; bản chính vẫn còn |
| Nền tối | Trang chủ có Tất cả, Podcast, la bàn; dùng tìm kiếm và mở gợi ý | Icon, chữ và bộ lọc đọc được; chip đang chọn tương phản; không đổi màu thumbnail |
| Nền sáng | Chuyển Sáng, làm lại trên cả hai trang | Không chữ trắng trên nền trắng hoặc màu đen trên nền tối |
| PiP ngang | Mở video 16:9, bấm Thu nhỏ, quay lại, thử thu/giãn cửa sổ qua Android | Video nằm vừa khung, không thanh tìm kiếm/nút nổi; trở lại đúng trạng thái |
| PiP dọc | Mở Shorts, thử cửa sổ nổi, quay lại | Tỷ lệ hợp lý, không cắt hình; phụ đề vừa khung nếu bật |
| PiP lỗi quyền | Tắt quyền Hình trong hình, bấm Thu nhỏ | Báo rõ không mở được, vẫn xem bình thường |
| Phát nền | Bật Phát nền, bật lồng tiếng, chuyển app khác/tắt màn hình 2–5 phút, mở lại | Không mất tiếng; không tự khởi động lại video; thông báo điều khiển đúng |
| Tạm dừng | Dừng từ thông báo; tắt Phát nền; thử tắt màn hình | Không tự phát lại ngoài ý muốn |
| Quảng cáo | Video có pre-roll/mid-roll có nút bỏ qua, Shorts và card tài trợ | Không bỏ qua video thường; quảng cáo nào còn lọt ghi lại timestamp/loại màn hình |
| Mất mạng | Đang xem video, ngắt mạng, bật lại, dùng Thử lại nếu trang lỗi | Khôi phục mốc xem gần nhất nếu tải lại; không lặp vô hạn |
| Khôi phục | Xem >20 giây, đóng/mở lại, Thư viện > Xem tiếp | Mở video đúng mốc gần nhất; bật lại lồng tiếng nếu trước đó bật và dịch vụ hoạt động; Shorts mở từ đầu |
| Quyền riêng tư | Xóa mốc, tắt Nhớ video gần nhất, đóng mở app | Không còn mốc; không tạo mốc mới khi tắt |
| Giọng đọc | 3 video (nói chậm, nhanh, đoạn dài), bật phụ đề, chuyển tốc độ | Kiểm tra nghe bằng tai: độ rõ, độ trễ, ngắt câu, âm gốc; không kết luận giọng tự nhiên chỉ từ test JS |
| Bền bỉ | Xem liên tục 10–20 phút, đổi 5 video và xoay màn hình | Không lag tăng dần, không mất nhịp hoặc nóng bất thường |
| Đăng nhập | Không phải mục tiêu bản này | Để tích hợp OAuth sau, không nhập mật khẩu vào WebView |

Nếu có lỗi, gửi tên phiên bản, mẫu máy/Android, thao tác, video ID hoặc đường dẫn công khai (không cần tài khoản), đoạn ghi màn hình ngắn. Ẩn thông tin riêng tư. Đừng gỡ bản đang dùng để thử cài đè.
