# S-Dub 2.2.4 TEST

Mã phần sửa trên APK nền S-Dub 2.0.0 (không phải dự án Gradle nguyên gốc). Tạm hoãn GitHub, OAuth và nhận diện người nói local theo yêu cầu.

## Thay đổi
- PiP tự động trên Android 12 trở lên: bật `setAutoEnterEnabled` khi có video đang phát, tắt khi dừng/kết thúc hoặc tải trang mới. Dùng metadata khung hình để cập nhật tỷ lệ. Bỏ hai nút Thu nhỏ thủ công; giữ toàn màn hình. Nếu thiết bị không hỗ trợ hoặc quyền PiP bị tắt, hệ điều hành không mở cửa sổ nổi.
- Tốc độ: trình đơn thường 0,25–2,5×; mũi tên mở rộng 3–8×. Native và WebView cùng chấp nhận tới 8×. Ở tốc độ rất cao âm thanh gốc WebView có thể bị tắt hoặc giọng lồng tiếng không theo kịp; tùy thiết bị.
- Sửa thêm biến thể gợi ý tìm kiếm mới và hàng điều khiển dưới video (Like, Xem thêm, AI nếu YouTube cung cấp); giữ logo và màu giao diện sáng. Không thể tạo mục AI nếu phiên YouTube không có tính năng đó.
- Cải thiện giữ hiển thị nút bỏ qua khi quảng cáo nằm trong lớp overlay. Quảng cáo đầu video vẫn có thể xuất hiện; chưa xác minh trực tiếp trên OPPO.
- Giữ phần nhận và ẩn phụ đề gốc mà bạn đã thử ổn. Tải video vẫn chỉ dành cho đường dẫn tệp trực tiếp được phép tải. Link trang xem YouTube không phải link tệp. Không có tính năng tải tùy ý nội dung YouTube.

## Build và ký
Xem [2.2.3](docs/README-2.2.3.md) và [2.2.2](docs/README-2.2.2.md) cho môi trường, SHA-256 APK nền và các yêu cầu build. 2.2.4 versionCode 10. Bản chính vn.slisten.sdub21; bản TEST giữ gói vn.slisten.sdub21.test223, ký cùng chứng thư TEST 2.2.3 nên cập nhật trực tiếp TEST 2.2.3, không đụng bản chính hay TEST 2.2.2. Không bao gồm APK nền hoặc khóa ký.

## Kiểm tra
132 kiểm tra mobile, 52 PiP/theme/quảng cáo mô phỏng, 3 tình huống phụ đề trên APK đã ký đều qua. Không có thiết bị Android thật trong môi trường kiểm tra. Cần thử:
1. Đang phát video, bấm Home độc lập với nút Home trong app: hệ điều hành phải tự mở PiP; tạm dừng rồi bấm Home: không tự mở. Thử cả Shorts và thoát PiP.
2. Tìm kiếm ở nền sáng và tối bằng từ khóa D Hưng Boy; xem nền gợi ý, chữ và biểu tượng. Kiểm tra Like, Xem thêm, Hỏi AI (nếu được cấp), logo, các chip.
3. Mở tốc độ nâng cao, chọn 3× và 8×, quay lại 1×, xem tốc độ thực tế, âm thanh và lồng tiếng.
4. Mở nhiều video, ghi nhận quảng cáo đầu video (có/không có nút Bỏ qua), lồng tiếng, phụ đề đã có và chuyển video.
5. Tải một tệp MP4/WebM trực tiếp mà bạn có quyền tải rồi mở thư mục tải xuống; thử link trang xem để kiểm tra thông báo đúng giới hạn.
