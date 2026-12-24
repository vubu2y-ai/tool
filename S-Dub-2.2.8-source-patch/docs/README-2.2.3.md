# S-Dub 2.2.3 TEST — sửa theo phản hồi OPPO

Đây là mã **phần sửa** trên APK nền S-Dub 2.0.0 của chủ dự án, không phải toàn bộ dự án Gradle nguyên gốc. Không bao gồm APK nền, chứng thư bí mật hoặc mật khẩu. Chưa đưa lên GitHub theo yêu cầu tạm hoãn.

## Những thay đổi
- Nền tối/sáng: giữ màu logo YouTube, sửa nền và chữ danh sách gợi ý tìm kiếm; tránh tô lại toàn bộ biểu tượng và hình thu nhỏ.
- Phụ đề: thử nhận lại khi dữ liệu đến muộn, nhận phản hồi CC có dữ liệu và bỏ qua phản hồi rỗng. Giữ nguồn phụ đề đang bật, chỉ ẩn phần hiển thị phụ đề gốc lúc lồng tiếng; khôi phục khi tắt.
- Quảng cáo đầu video: cải thiện nhận diện trong player, không tua video thường; quảng cáo vẫn có thể xuất hiện.
- Giữ kính lúp phía trên, bỏ mục tìm kiếm trùng dưới và mục thừa. Khu tệp chỉ còn nhập liên kết tệp trực tiếp được phép tải, xem tệp đã tải và xuất âm thanh từ tệp. Link trang xem YouTube không phải liên kết tệp MP4/WebM trực tiếp.
- Giữ các bản sửa PiP, phát nền, xem tiếp từ 2.2.2. Đăng nhập và nhận diện người nói local tạm hoãn; không thêm chức năng học tiếng.

## Build
Xem yêu cầu môi trường, hash APK nền và cách ký trong [ghi chú 2.2.2](docs/README-2.2.2.md). Bản 2.2.3 code 9, gói chính vn.slisten.sdub21, phải ký bằng khóa chính để cập nhật. Bản TEST dùng SDUB_TEST=1, gói vn.slisten.sdub21.test223 và khóa thử riêng. Cài song song với bản chính và bản 2.2.2 TEST, thiết lập riêng. Không cần xóa bản đã cài hoặc tắt bảo mật OPPO.

## Kiểm tra
129 kiểm tra mô phỏng mobile + 45 tình huống PiP/theme/quảng cáo + 3 tình huống CC (CC đã bật, dữ liệu đến trễ, phản hồi rỗng rồi hợp lệ) đã qua trên mã đóng gói. APK TEST được xác minh chữ ký và zipalign; DEX và assets trùng khớp bản đã kiểm tra. Chưa chạy trên điện thoại thật hoặc xác nhận mọi dạng quảng cáo/phụ đề YouTube trực tiếp.

Thử trên Android:
1. Đổi sáng/tối; logo còn đúng màu; gợi ý kính lúp đọc được.
2. Chỉ còn tìm kiếm phía trên; Thư viện hoạt động; khu Tệp không còn Studio hay nút mở YouTube thừa.
3. Thử 5 video có phụ đề Anh (CC đã bật và chưa bật), bật/tắt lồng tiếng, tua và chuyển video. Kiểm tra phụ đề gốc ẩn khi lồng tiếng và trở lại khi tắt nếu trước đó đã bật.
4. Mở nhiều video có quảng cáo đầu video, ghi nhận quảng cáo vẫn lọt hoặc video thường bị ảnh hưởng.
5. Thu nhỏ, thoát PiP, phát nền và xem tiếp. Kiểm tra xem app vẫn mượt và giọng đọc ổn định.
