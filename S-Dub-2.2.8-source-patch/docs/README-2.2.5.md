# S-Dub 2.2.5 TEST — nhiều giọng theo nhãn phụ đề

Bản patch trên APK nền S-Dub 2.0.0, không phải source Gradle nguyên gốc.

## Thêm mới
- Trong cài đặt giọng đọc, bỏ khóa multiSpeaker Android. Checkbox Nhiều giọng theo người nói: tắt = giọng chính; bật = tối đa 3–8 người, chọn giọng riêng từng người. Cấu hình lưu cục bộ.
- Chỉ dùng nhãn người nói có độ tin cậy >=0,7 từ phụ đề, không luân phiên giọng chỉ dựa trên dấu xuống dòng; chưa rõ dùng giọng chính.
- Chưa tích hợp mô hình tách người nói từ âm thanh gốc. Giọng online và dịch sẵn có vẫn cần mạng; bản này không thêm dịch vụ AI hay gửi âm thanh nguồn lên API.
- Giữ các thay đổi 2.2.4 về PiP, tốc độ và nền tối. Chưa xác minh trên Android thật.

## Hướng phát triển local
Ưu tiên sherpa-onnx offline diarization: Pyannote Segmentation 3.0 (~5,7 MB) + 3D-Speaker ERes2Net Base (~37,8 MB), tổng trọng số khoảng 43,5 MB chưa tính runtime. Có demo Android chính thức. Đối với Find X8 Pro (Dimensity 9400, bản VN 16 GB), nên benchmark 1–2 luồng CPU arm64 trước, chỉ nạp model khi bật nhiều giọng local. Khả năng chạy thời gian thực và mức nhiệt chưa được đo. Không đóng gói trọng số chưa kiểm tra giấy phép; không tải âm thanh YouTube để thử. Nguồn thử phải là tệp được phép dùng. Tham khảo:
- https://k2-fsa.github.io/sherpa/onnx/speaker-diarization/apk.html
- https://k2-fsa.github.io/sherpa/onnx/speaker-diarization/models.html
- https://github.com/k2-fsa/sherpa-onnx/releases/expanded_assets/speaker-recongition-models
- https://www.oppo.com/vn/smartphones/series-find-x/find-x8-pro/specs/

## Kiểm thử và build
132 mobile + 52 PiP/theme/ad + 3 CC + 6 định tuyến speaker = 193 kiểm tra mô phỏng qua. Native UI đã biên dịch, chưa thao tác trên điện thoại.
Test: mở Giọng đọc, bật checkbox; chọn giọng Nam 1 và Nữ 1; dùng phụ đề do bạn sở hữu với nhãn người nói; thử cả phụ đề không nhãn. Tắt checkbox và xác nhận về một giọng. Đóng/mở app kiểm tra cấu hình lưu.
VersionCode 11. Bản TEST cùng package và chứng thư 2.2.3/2.2.4 TEST, cài cập nhật trực tiếp; không chạm bản chính. Xem docs/README-2.2.4.md, docs/README-2.2.2.md về build.
