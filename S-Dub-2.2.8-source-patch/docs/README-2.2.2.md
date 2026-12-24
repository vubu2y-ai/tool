# S-Dub 2.2.2 — bản thử ổn định giao diện

Đây là **mã phần sửa** trên S-Dub 2.0.0 của chủ dự án, dựa trên patch 2.2.1; không phải dự án Gradle nguyên gốc hay toàn bộ mã nguồn ứng dụng. APK nền và khóa ký riêng không nằm trong ZIP. Chưa đẩy lên GitHub theo yêu cầu tạm hoãn.

## Thay đổi so với bản 2.2.1

- Màn hình thu nhỏ (Picture-in-Picture): lấy tỷ lệ video từ kích thước thực và giới hạn trong mức Android hỗ trợ, dùng vùng nhìn thấy của video cho chuyển cảnh, tách chế độ thu nhỏ khỏi toàn màn hình. Giấu thanh trang, nút nổi và điều khiển web trong cửa sổ nhỏ, giữ video vừa khung và phụ đề S-Dub nếu đang bật. Khôi phục bố cục, tỷ lệ phóng và thanh điều hướng khi thoát.
- Nền tối/sáng: bổ sung bộ chọn cho các biến thể thanh lọc, chip Tất cả/Podcast, biểu tượng Khám phá và tìm kiếm; không đổi bố cục chính hoặc nhuộm toàn bộ hình thu nhỏ video.
- Quảng cáo: giữ nút Bỏ qua khi nằm bên trong lớp quảng cáo, theo dõi thay đổi nhãn trợ năng, nhận biết huy hiệu tài trợ có thông tin đi kèm. Không tua video thường dựa vào thời lượng. Quảng cáo nhúng chung luồng hoặc cấu trúc mới của trang vẫn có thể xuất hiện.
- Xem tiếp: lưu đúng một vị trí video gần nhất trên máy (không tạo danh sách lịch sử), bổ sung nút Xem tiếp và Xóa trong Thư viện; có thể tắt tính năng. Khi thử lại trang lỗi, dùng mốc tương ứng nếu có. Dùng bộ hẹn giờ sẵn có, không tạo vòng kiểm tra thứ hai. Không tự phát khi khởi động ứng dụng. Với Shorts chỉ mở lại từ đầu. Khi chọn Xem tiếp, nếu tại mốc đã bật lồng tiếng thì yêu cầu tiếp tục; không đảm bảo dịch vụ trực tuyến sẽ phản hồi.
- Sửa việc thông báo media có thể giữ tiêu đề/trạng thái cũ khi đổi trang.

Phần đăng nhập Google OAuth, nhận diện nhiều người nói local và chất lượng giọng đọc thực tế chưa hoàn thành. Không thêm tính năng học tiếng hoặc mô hình AI trên máy chủ. Giữ nguyên bộ phát nền và cấu hình giọng hiện có, ngoài thay đổi đồng bộ thông báo. Hiệu năng và độ ổn định nền phải kiểm tra trên điện thoại.

## Build và ký

- Linux, Bash, Python 3, Java 21.
- `DEPS` là đường dẫn tuyệt đối tới thư mục có `android.jar` (API 35), `apktool.jar` 2.11.1, Kotlin compiler/stdlib/script-runtime 2.1.20, Kotlin reflect 1.6.10, kotlinx-coroutines-core-jvm 1.8.0, trove4j 1.0.20200330, annotations 13.0. Tên `kotlin-stdlib.jar` cần giữ nguyên.
- `BT` là thư mục Android Build Tools 35.0.0. APK gốc `S-Dub-2.0.0.apk` phải có SHA-256 `f185bb3f857dca02825f298dc481615b628936b8ec720cf0fed427e544b13f83`.
- Dựng bản chính: `DEPS=/duong/dan/deps BT=/duong/dan/build-tools bash build.sh /duong/dan/S-Dub-2.0.0.apk`; APK chưa ký trong `out/aligned.apk`, mã gói `vn.slisten.sdub21`, versionCode 8. Muốn cập nhật từ 2.2.1 phải ký bằng đúng chứng thư đang dùng. SHA-1 công khai của chứng thư 2.2.1: `CF:57:8E:5E:62:DD:71:A9:4B:B0:90:13:B7:B7:00:17:A0:BC:0C:67`. Không gửi mật khẩu hoặc khóa riêng trong chat/repo.
- Bản thử riêng: thêm biến môi trường `SDUB_TEST=1`, kết quả chưa ký `out/aligned-test.apk` với mã gói `vn.slisten.sdub21.test` và nhãn S-Dub 2.2.2 TEST. Dùng khóa test để ký, không thể và không nên dùng nó cài đè bản chính.
- Khi chỉ định `SDUB_STORE` và `SDUB_PASS` từ nơi an toàn, build.sh ký, kiểm tra định dạng chữ ký và zipalign. Đừng commit khóa, APK nền, token hoặc dữ liệu riêng.

## Kiểm tra

Chi tiết ở [docs/QA-ANDROID.md](docs/QA-ANDROID.md). Bộ kiểm tra ngoại tuyến sử dụng WebView giả lập bằng Chromium với cầu nối giả lập; **không thay thế cho chạy thực tế Android**.

```bash
CHROMIUM=/path/to/chromium python3 tests/mobile.py out/aligned.apk
CHROMIUM=/path/to/chromium python3 tests/pip_theme.py out/aligned.apk
CHROMIUM=/path/to/chromium python3 tests/perf.py /path/to/2.2.1.apk out/aligned.apk
```

Tệp nguồn Kotlin nằm trong `src/`, giao diện web trong `assets/`, quy trình ghép APK gốc trong `apply.py`. Nếu chuyển sang Android Studio, cần dự án Android nguyên gốc để ghép trực tiếp các phần này vào MainActivity. Xem [bản ghi 2.2.1](docs/README-2.2.1.md) để hiểu phần đã kế thừa.

## Google OAuth (tạm hoãn)

Bản thử giữ cách mở thẻ trình duyệt sẵn có, không đăng nhập trong WebView. Khi làm tiếp, đăng ký Android OAuth client theo applicationId và SHA-1 chứng thư ký, bật YouTube Data API v3, dùng AuthorizationClient của Google Play services cho quyền youtube.readonly. Phiên OAuth không được tự động biến thành cookie YouTube của WebView. Dùng API chính thức để hiện dữ liệu tài khoản trong UI native, không chép cookie hoặc thu mật khẩu. Xem [Android authorization](https://developer.android.com/identity/authorization) và [YouTube Data API authorization](https://developers.google.com/youtube/data/guides/authentication).
