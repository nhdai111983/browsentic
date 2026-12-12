# Hiến pháp Browsentic Fork — bản 1 (2026-12-09, Henry duyệt: "ok tiep tuc")

1. **Cô lập chống xung đột Upstream** — Mọi tính năng mở rộng của fork PHẢI đặt logic cốt lõi vào thư mục/module riêng (`src/lib/sessions/`, `src/lib/usage/`, `src/lib/memory/`), giữ thay đổi trên file gốc của `upstream/main` ở mức tối thiểu. · *Vì sao:* Luôn `git merge upstream/main` sạch sẽ mà không phát sinh xung đột dây chuyền.
2. **Tương thích ngược dữ liệu 100%** — Mọi trường mới thêm vào `browser.storage.local` (`StoredSessionMeta`, settings, usage, memory) PHẢI là optional và đọc an toàn dữ liệu cũ mà không làm mất lịch sử đang có. · *Vì sao:* Người dùng nâng cấp phiên bản không bao giờ bị mất dữ liệu hoặc lỗi parse.
3. **An toàn dữ liệu người dùng & Bí mật** — KHÔNG ĐƯỢC tự động xóa dữ liệu người dùng đã ghim (`pinned`), KHÔNG ĐƯỢC lưu mật khẩu/API key/cookie/sealed placeholder `⟦...⟧` vào bộ nhớ tìm kiếm hay Working Memory, và KHÔNG ĐƯỢC học từ `blocked-sites`. · *Vì sao:* Bảo vệ quyền riêng tư và chống rò rỉ thông tin nhạy cảm sang các phiên sau.
4. **Không ghi đè chỉnh sửa tay của người dùng** — Mọi tác vụ tự động (AI đặt tên, auto-classify) PHẢI tôn trọng cờ khóa (`titleLocked`, `categoryLocked`) khi người dùng đã chỉnh tay. · *Vì sao:* Tránh làm mất tên hoặc phân loại mà người dùng đã mất công sắp xếp.
5. **Chuẩn Side Panel & Mobile** — Mọi thay đổi UI PHẢI hoạt động không tràn ngang ở `360×800` và `390×844`, dùng đúng hệ biến theme trong `globals.css` (hỗ trợ cả Ember dark và Daylight light), và có cơ chế chống xóa nhầm (Undo hoặc xác nhận). · *Vì sao:* Side panel của trình duyệt có bề ngang hẹp tương đương màn hình điện thoại.
6. **Test trước, không hạ sàn coverage** — Mọi luật nghiệp vụ PHẢI có test tự động (Vitest) xanh 0 đỏ; KHÔNG ĐƯỢC hạ ngưỡng trong `vitest.coverage.ts`. · *Vì sao:* Đảm bảo chất lượng và không làm hồi quy tính năng gốc của Browsentic.
7. **Nhánh sạch & Đủ bằng chứng** — KHÔNG ĐƯỢC commit trực tiếp vào `main`; mọi thay đổi chỉ hoàn tất khi đủ hồ sơ wiki, review 3 vòng, ảnh test tay và PR. · *Vì sao:* Truy vết rõ ràng mọi thay đổi và kiểm soát chất lượng trước khi hợp nhất.

## Sửa đổi
- 2026-12-09 bản 1: Khởi tạo hiến pháp cho fork Browsentic (Henry duyệt: `"ok tiep tuc"`).
