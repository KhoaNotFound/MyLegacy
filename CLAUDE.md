# CLAUDE.md — Web tự sự cá nhân

File này ghi lại những gì **đã rõ** về dự án, để Claude Code hiểu bối cảnh trước khi làm việc. Những gì chưa chốt nằm ở mục "Câu hỏi còn mở"; đừng tự quyết thay chủ dự án.

## 1. Dự án là gì
- Một website nhỏ, cá nhân, của Khoa.
- Nội dung: những dòng tự sự, suy nghĩ, trải nghiệm. Khoa viết **khi nào muốn viết**, không có lịch đăng cố định.
- UI/UX (giao diện và trải nghiệm người dùng) phải **do chính Khoa nghĩ ra**, thể hiện phong cách và cá tính riêng, **không sao chép hay "lẫn" với trang của bất kỳ ai khác**. Không dùng theme/template có sẵn làm giao diện chính.

## 2. Vai trò
- **Khoa**: nghĩ ý tưởng, quyết định phong cách, nội dung và các lựa chọn sản phẩm.
- **Claude**: thiết kế kỹ thuật và viết toàn bộ code. Khoa không tự code, nên code phải dễ đọc, có giải thích ngắn khi cần, và Khoa phải viết bài mới được mà **không cần sửa code**.

## 3. Quy trình làm việc (bắt buộc)
1. Trước khi code hoặc thay đổi lớn: trình bày thiết kế theo thứ tự: yêu cầu → system design (các thành phần và trách nhiệm) → dataflow (dữ liệu đi đâu, biến đổi ra sao) → datapath (đường đi cụ thể của dữ liệu trong một tác vụ, ví dụ "đăng một bài") → interfaces và data model → lựa chọn kỹ thuật kèm trade-offs và nguồn tham chiếu → kế hoạch triển khai theo bước nhỏ, mỗi bước có cách kiểm tra.
2. Dùng sơ đồ Mermaid cho kiến trúc và luồng dữ liệu; dùng sequence diagram khi thứ tự tương tác quan trọng. Kèm một ví dụ đi xuyên suốt từ input đến output.
3. **Dừng lại chờ Khoa xác nhận rõ ràng.** Không tạo/sửa source code, cài dependencies, chạy migration hay deploy trước khi được duyệt. Việc Khoa hỏi thêm hoặc thảo luận **không** phải là đồng ý.
4. Sau khi được duyệt: triển khai đúng thiết kế, tự xử lý chi tiết nhỏ trong phạm vi đã duyệt. Nếu cần đổi kiến trúc, dataflow, interfaces hoặc phạm vi thì trình bày lại và chờ duyệt.
5. Khi xong mỗi phần: báo đã làm gì, đã kiểm tra thế nào, còn giới hạn gì.
6. Không thêm thành phần chỉ để kiến trúc trông phức tạp. Đây là trang cá nhân nhỏ: ưu tiên đơn giản, rẻ (lý tưởng là miễn phí), dễ bảo trì.

## 4. Yêu cầu đã rõ
- Bài viết **hiển thị công khai** trên trang theo mặc định.
- **Có lựa chọn quyền truy cập cho từng bài** (ví dụ: công khai / chỉ mình Khoa / chỉ người được cho phép). Mức chi tiết chưa chốt, xem mục 6.
- Việc viết bài phải nhẹ nhàng; cách viết cụ thể (Markdown, trang soạn thảo trên web, …) chưa chốt.
- Đọc tốt trên cả điện thoại lẫn máy tính.
- Cá tính thể hiện chủ yếu qua trải nghiệm đọc: typography (font, cỡ chữ, độ rộng dòng khoảng 60–75 ký tự), khoảng trắng, màu sắc và các chi tiết nhỏ mang dấu ấn riêng; hiệu ứng chỉ dùng khi phục vụ phong cách đó.

## 5. Ngôn ngữ và giao tiếp
- Trao đổi với Khoa bằng tiếng Việt khi Khoa viết tiếng Việt; giữ thuật ngữ kỹ thuật bằng tiếng Anh và giải thích ngắn ở lần đầu xuất hiện.
- Giải thích theo luồng tuyến tính, từ cụ thể đến trừu tượng, không bỏ bước.
- Ghi rõ đâu là kiến thức từ tài liệu (kèm nguồn) và đâu là đề xuất của Claude. Không bịa nguồn.

## 6. Câu hỏi còn mở (hỏi Khoa trước khi thiết kế)
- **Phong cách**: nếu trang là một căn phòng thì nó trông thế nào? Màu, font, cảm giác (tối giản, ấm như giấy cũ, hỗn loạn nhiều màu, …)? Có trang/hình ảnh nào Khoa muốn lấy cảm hứng (chỉ để tham khảo cảm giác, không sao chép)?
- **Quyền truy cập**: cần những mức nào? Người đọc "được cho phép" xác thực bằng cách nào (mật khẩu chung cho bài, đăng nhập tài khoản, link bí mật)? Bài riêng tư có cần được bảo vệ thật sự ở phía server không (lưu ý: web tĩnh thuần không thể giấu nội dung an toàn, nên yêu cầu này ảnh hưởng trực tiếp đến kiến trúc).
- **Cách viết bài**: file Markdown trong repo, hay một trang soạn thảo trên web (viết được cả từ điện thoại)?
- **Tính năng phụ**: tag/chủ đề, tìm kiếm, ngày giờ và tâm trạng lúc viết, ảnh, bình luận, RSS?
- **Tên miền và hosting**: có cần tên miền riêng không? Ngân sách?
- **Ngôn ngữ nội dung**: chỉ tiếng Việt hay cả tiếng Anh?
- **Danh tính**: ghi tên thật hay ẩn danh?

## 7. Trạng thái
- 2026-12-19: mới ở giai đoạn ý tưởng. Chưa có thiết kế, chưa có code, chưa chọn công nghệ.
#link repo: https://github.com/KhoaNotFound/MyLegacy.git
deploy bằng github page
