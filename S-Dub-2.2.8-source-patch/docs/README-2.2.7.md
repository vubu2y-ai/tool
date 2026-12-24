# S-Dub 2.2.7 TEST — kiểm tra nút AI và giao diện mobile mới
Patch trên S-Dub 2.0.0, cài đè 2.2.6 TEST bằng cùng gói và chứng thư. VersionCode 13. Không gồm APK nền hoặc khóa ký.

- Đối chiếu app KaraTool của người dùng: bổ sung biến màu modern mobile, biểu tượng c3-icon và nội dung trong panel danh sách phát/bình luận/thông tin video. Không sao chép mã app tham khảo, không tô lại logo hoặc hình thu nhỏ.
- Bảo vệ object dữ liệu UI có nút chức năng hợp lệ khi cạnh một renderer quảng cáo; chỉ lọc thành phần quảng cáo thay vì xóa cả mục. Không tạo nút Ask AI giả, không gọi endpoint AI. Tính năng phải được YouTube cấp.
- Cài đặt → Kiểm tra nút AI YouTube: phản hồi tìm thấy và đang hiển thị, tìm thấy nhưng không hiển thị, hoặc chưa thấy nút AI trong DOM. Chỉ kiểm tra nhãn điều khiển; không thu thập nội dung hoặc thông tin tài khoản. Không chứng minh chắc chắn nguyên nhân nếu site không cấp nút.
- Giữ 2.2.6 (tiếp tục lồng tiếng, tải tệp trực tiếp theo quyền sử dụng, theo dõi tiến độ/tốc độ) và các bản sửa trước. Không tích hợp tách người nói local vào bản này.

## Kiểm thử
133 mobile + 54 theme/PiP/ad + 3 CC + 8 giữ lồng tiếng + 6 speaker = 204 kiểm tra mô phỏng qua trên APK đóng gói. Có kiểm tra bảo vệ phần tử buttonViewModel đi kèm ad renderer, cả JSON/XHR/fetch; và c3-icon ở nền tối, biến màu mobile. APK ký hợp lệ. Chưa xác minh trên OPPO hay trang YouTube trực tiếp.

Thử cùng một video trong KaraTool và S-Dub, cả nền tối/sáng. Nếu AI vẫn thiếu, chọn Kiểm tra nút AI (trong Cài đặt), gửi trạng thái và link video; thử tắt chặn quảng cáo trên S-Dub rồi tải lại video (bật lại nếu muốn) để phân biệt nguyên nhân. Nếu YouTube cảnh báo về chặn quảng cáo, không che cảnh báo; tắt bộ lọc để phát bình thường.
