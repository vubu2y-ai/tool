# S-Dub 2.2.6 TEST

Bản sửa trên APK nền S-Dub 2.0.0; không phải dự án Gradle nguyên gốc. Cài cập nhật trực tiếp 2.2.5 TEST (gói và chứng thư thử giữ nguyên), không đụng bản chính. VersionCode 12.

- Giữ lựa chọn lồng tiếng xuyên qua video/trang mới trong phiên WebView. Nếu video không nhận được phụ đề hoặc lỗi dịch, ngừng giọng trên video đó, giữ lựa chọn cho video sau. Tắt thủ công xóa lựa chọn; không tự phát khi khởi động phiên mới. Không cho đọc sai ngôn ngữ khi dịch lỗi.
- Tải tệp video trực tiếp MP4/WebM qua Android DownloadManager, hàng đợi trong app: tiếp nhận, % tiến độ, tốc độ MB/s đo giữa các lần kiểm tra, trạng thái lỗi, hủy lượt đang tải sau xác nhận, mở tệp hợp lệ đã tải. Không giới hạn lượt của S-Dub; tốc độ thực tế phụ thuộc mạng/máy chủ/trình tải Android. Không hỗ trợ tải từ đường dẫn trang xem YouTube; không sao chép cơ chế trích luồng KaraTool hay extension. Chỉ nguồn tệp được phép tải.
- Bổ sung màu tại danh sách phát và bình luận; chưa khẳng định dứt điểm nền tối thực tế. Nút Ask YouTube chỉ được cấp cho phiên đủ điều kiện; không tạo nút giả. Cần kiểm tra ảnh và video cụ thể để phân biệt lỗi bộ lọc của app và điều kiện tính năng.
- Giữ nhiều giọng theo nhãn ở 2.2.5; chưa tích hợp tách người nói từ âm thanh.

## Kết quả kiểm thử
132 mobile + 52 theme/PiP/ad + 3 CC + 6 speaker + 8 chuyển video = 201 kiểm tra mô phỏng qua trên bản đóng gói; bản ký cuối có cùng mã JS, Kotlin build và chữ ký hợp lệ. Hàng đợi tải native và hành vi trên điện thoại thật chưa chạy được trong môi trường kiểm tra.

## Thử trên OPPO
1. Bật lồng tiếng video có CC, đổi video, cả video không CC rồi sang video có CC. Tắt thủ công và đổi video: không được tự bật lại.
2. Phần tìm kiếm, Like, bình luận, danh sách phát ở hai theme. Nếu nút AI không hiện, thử cùng video ở app YouTube chính thức và so với S-Dub khi tắt bộ lọc quảng cáo (rồi bật lại).
3. Tải tệp MP4/WebM trực tiếp được phép tải; kiểm tra tốc độ MB/s, tiến độ, hủy và mở tệp. Không dùng link trang xem YouTube.
4. Test PiP Home, phát nền, tốc độ mở rộng và nhiều giọng theo nhãn.

## Nghiên cứu local
Engine sherpa-onnx 2.0.4 trên CPU x86_64 môi trường thử: hội thoại mẫu chính thức 56,861 giây, cấu hình 2 luồng, tự tìm số người. Segmentation FP32 + embedding ERes2Net Base nhận 4 người trong 8,193 giây (RTF 0,144), peak RSS 274,7 MiB. Segmentation INT8 1,5 MiB nhanh hơn (7,487 giây, 221,4 MiB) nhưng tự chia thành 5 người; với số người biết trước 4 thì ra 4, không đủ chứng minh độ chính xác. Ưu tiên FP32 trước, không suy từ máy thử sang tốc độ OPPO. Chưa tích hợp Android; cần mô hình/giấy phép phù hợp và thử clip được phép dùng. Không gửi âm thanh lên API AI ngoài.

Build xem docs/README-2.2.5.md và docs/README-2.2.2.md. Không kèm APK nền hoặc chìa khóa ký.
