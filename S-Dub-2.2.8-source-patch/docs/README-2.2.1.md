# S-Dub 2.2.1

Bản Android 12L trở lên, mã gói vn.slisten.sdub21, versionCode 7. APK 2.2.1 dùng cùng chứng thư với 2.2.0. Cài đè trực tiếp, không gỡ bản 2.2.0. Bản 2.0 có vùng lưu trữ riêng.

## Thay đổi

- Thư viện có nút đăng nhập trực tiếp trong thẻ trình duyệt. Mở lại Tài khoản để dùng phiên của thẻ. Không chuyển cookie vào ứng dụng.
- Tải video từ bảng phát hoặc Thư viện. Android DownloadManager nhận địa chỉ tệp MP4 hay WebM do người dùng tự dán vào hộp thoại Android. Với YouTube, ứng dụng mở trang video hoặc Studio để dùng chức năng chính thức nếu có. CHƯA KIỂM TRA tải trên điện thoại.
- Tăng tương phản kính lúp, thanh tìm kiếm, thẻ lọc và biểu tượng điều hướng.

- Thanh điều hướng Android có Trang chủ, Shorts, S-Dub, Tìm kiếm và Thư viện. Chạm lại Trang chủ để cuộn lên đầu. Nhấn giữ S-Dub để chỉnh giọng. Trong Cài đặt có thể tắt thanh điều hướng và dùng nút nổi.
- Bảng phát có tua nhanh 10 giây hai chiều, thanh thời gian, phát hoặc tạm dừng, giọng đọc, tốc độ, EQ, hẹn giờ, phụ đề, thu nhỏ, danh sách và chia sẻ. Vuốt phần đầu bảng xuống để đóng. Màn hình ngang dùng bảng bên phải.
- Nút Lưu mốc ghi tối đa 100 video trên máy. Chọn lại cùng video để lưu vị trí mới. Khi danh sách đầy, lần lưu mới thay mục cũ nhất. Mốc video thường mở bằng tham số thời gian của YouTube. Shorts mở từ đầu. Không tự lưu lịch sử.
- Thanh tiến trình và màn hình thử lại khi trang chính lỗi mạng. Thông báo media dùng tên video và cung cấp vị trí phát cho trình điều khiển Android. Không gửi vị trí cho dịch vụ ngoài qua chức năng này.
- Giao diện chọn giọng theo sáng hoặc tối. Nhấn Từ điển hoặc Server riêng để mở các mục nâng cao. Thông tin máy chủ chỉ nhập ở phần Android.
- Điều phối theo sự kiện video, một bộ hẹn giờ dự phòng thay cho ba vòng kiểm tra định kỳ. Khi có nhiều video, chỉ tính điểm mỗi phần tử một lần trong mỗi lần chọn và dùng lại kết quả trong tối đa 125 ms. Tính lại khi cuộn, tua, phát, tạm dừng hoặc đổi trang. Chỉ chủ động tải thêm phụ đề khi bật lồng tiếng. Thu dọn tác vụ, bộ nhớ âm thanh và hẹn giờ cũ khi chuyển video.

## Kiểm tra bản phát hành

- Kiểm tra chữ ký v3, đối chiếu chứng thư và zipalign đạt. 
- 45 trường hợp Kotlin về liên kết, quy tắc lọc và mốc xem đạt. 121 kiểm tra Chromium trên tài nguyên lấy từ APK với dữ liệu và cầu nối giả lập đạt, gồm giao diện ở 4 kích thước, luồng phụ đề, chặn đọc nguyên văn khi dịch lỗi, quảng cáo mẫu, tua và danh sách phát.
- Trong bản 2.2.0, tests/perf.py chạy ngoại tuyến trên cùng Chromium với hai APK. Trong lần đo này, khi chèn 288 thẻ ở bảng tin, số lần gọi querySelector và querySelectorAll giảm từ 637 xuống 12. Khi có sáu video Shorts tĩnh trong khoảng 3 giây, số lần gọi getBoundingClientRect giảm từ 1.010 xuống 12. Số đếm phụ thuộc thời điểm lấy mẫu, không phản ánh FPS hay thời gian xử lý trên điện thoại.
- CHƯA KIỂM TRA trên điện thoại thật gồm cài và khởi động, thao tác ở thanh Android, âm thanh và dịch vụ trực tuyến, độ mượt, phát nền, tắt màn hình, cửa sổ nổi, đăng nhập, YouTube trực tuyến, Shorts, quảng cáo và mốc xem. Không chạy máy ảo Android.

## Giới hạn

Phiên đăng nhập của thẻ trình duyệt tách khỏi WebView. Mở video công khai trong thẻ rồi dùng menu Mở trong S-Dub hoặc Chia sẻ. Quảng cáo nhúng chung luồng và biến thể mới có thể vẫn xuất hiện. Nguồn giọng Microsoft không chính thức có rủi ro về điều khoản và có thể ngừng hoạt động. Bản này dùng S-Dub của chủ dự án, không dùng APK hoặc mã KaraTool.

## Dựng lại

Đây là mã phần sửa và quy trình dùng lại APK gốc. Không bao gồm dự án Gradle 2.0, tệp ký riêng hay bản sao APK gốc. Giữ tệp S-Dub-2.0.0.apk có SHA-256 đúng như trong build.sh. Script từ chối các APK không đúng bản.

- Linux, Python 3, Java 21, Bash. Đặt DEPS trỏ đến thư mục phụ thuộc bằng đường dẫn tuyệt đối. Đặt BT trỏ đến Android Build Tools 35.0.0. Chép android.jar từ Android Platform 35 và apktool.jar 2.11.1 vào DEPS.
- Các JAR trong DEPS gồm kotlin-compiler, kotlin-stdlib, kotlin-script-runtime 2.1.20, kotlin-reflect 1.6.10, kotlinx-coroutines-core-jvm 1.8.0, trove4j 1.0.20200330 và annotations 13.0. Tên kotlin-stdlib.jar cần giữ nguyên.
- Chạy `bash build.sh /duong-dan/S-Dub-2.0.0.apk`. Kết quả chưa ký trong out/aligned.apk. Dùng khóa riêng của người bảo trì để ký bằng apksigner. Script cũng hỗ trợ biến môi trường SDUB_STORE và SDUB_PASS từ kho bí mật. Không in mật khẩu hoặc đưa tệp ký vào kho mã. Bản tự ký bằng khóa khác không cài đè được bản 2.1 đã nhận.
- Chạy `python3 tests/mobile.py out/aligned.apk` sau khi cài Playwright và Chromium. Có thể đặt biến CHROMIUM trỏ tới tệp thực thi trình duyệt. Để kiểm tra riêng quy tắc liên kết, biên dịch src/YoutubeRules.kt và tests/RulesTest.kt bằng kotlinc rồi chạy hàm main.

Mã Kotlin mới nằm trong src, thay đổi giao diện và lọc nằm trong assets, apply.py ghép vào lớp xử lý của bản gốc. Nếu có dự án Gradle, nên đưa thẳng các hàm tương ứng vào MainActivity và dùng các tệp assets đã cập nhật. Bản dựng ghép layout.css vào console.html. Có thể chạy tests/perf.py với đường dẫn APK cũ và mới, và tests/links.py với thư mục giải mã bằng apktool d -r.
