# S-Dub 2.2.8 TEST — ba mức chặn quảng cáo

Đây là **source patch** trên APK nền S-Dub 2.0.0 (không phải dự án Gradle nguyên gốc). Bản TEST có versionCode 14, cùng package và chứng thư thử với 2.2.3–2.2.7 TEST; cài đè được, không đụng bản chính.

## Ba mức
Trong Cài đặt, bật Chặn quảng cáo rồi chọn Mức chặn:
- Nhẹ: không sửa nội dung phản hồi mạng hoặc chặn request; lọc thành phần quảng cáo rõ ràng và dùng nút bỏ qua có sẵn. Không tua ép. 
- Vừa: chỉ lọc player response cùng yêu cầu quảng cáo nhận diện được; không chỉnh dữ liệu browse/next/search, không tua ép.
- Mạnh: mức hiện có, mặc định; lọc đầy đủ hơn, bảo vệ nút chức năng và video thường. Không khẳng định chặn tất cả quảng cáo.
- Tắt Chặn quảng cáo: không áp dụng bộ lọc. Khi YouTube hiển thị cảnh báo, giữ nguyên thông báo và nhắc giảm mức hoặc tắt; không che/giả mạo cảnh báo.

Mức đã chọn lưu trên máy, áp dụng từ lúc inject trang mới. Nên tải lại video sau khi đổi mức. Giữ 2.2.7 (theme mobile, bảo vệ AI và nút kiểm tra), 2.2.6 (giữ lồng tiếng khi đổi video, hàng đợi/tốc độ tải nguồn được phép), 2.2.5 (nhiều giọng theo nhãn phụ đề). Tách người nói tự động local vẫn chưa tích hợp Android; đã benchmark riêng trên máy tính, chưa xác minh điện thoại. Chuyển đổi màu giọng local mới nghiên cứu. Đăng nhập/GitHub tạm hoãn theo yêu cầu; chủ dự án có thể tự đưa patch lên repo.

## Kiểm thử
136 mobile + 54 PiP/theme/ad + 3 CC + 8 giữ lồng tiếng + 6 định tuyến speaker + 15 kiểm tra các mức lọc = 222 kiểm tra mô phỏng đều qua trên APK đóng gói. Kiểm tra cả mức từ lúc trang mới tải, bảo vệ nút AI và cảnh báo. APK ký bằng khóa TEST đã xác minh. Không chạy Android/YouTube thực tế trong môi trường thử.

## Đưa mã lên GitHub
1. Tạo repo Private. Giải nén ZIP patch và đưa các file README.md, apply.py, build.sh, compile.sh, src, assets, tests, docs, .gitignore vào repo.
2. Không đưa APK nền, khóa ký, mật khẩu, token, dữ liệu cá nhân lên repo. Bản patch cần APK nền do chủ dự án cung cấp riêng và bộ công cụ theo docs/README-2.2.2.md để build.
3. Nếu công cụ Google yêu cầu dự án Gradle để chỉnh trực tiếp, patch này chưa phải dự án Gradle: cần mã nguồn Android nguyên bản hoặc chuyển kiến trúc cho hợp lý, không khẳng định ZIP có thể import như Android Studio project đầy đủ.
