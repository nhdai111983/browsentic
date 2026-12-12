# Quản lý Lịch sử Chat v2 — phác thảo UI

> Gửi người duyệt **trước khi code UI**. Chưa có dòng "Duyệt UI" thì chưa code giao diện.

- **Màn:** Extension Side Panel › tab `History` · [`src/extension/components/session-list.tsx`](../../../../src/extension/components/session-list.tsx) · **Vai trò:** Người dùng Browsentic · **Áp cho:** Side Panel / Mobile (`360×800`, `390×844`) & Desktop (`1366×768`)
- **Duyệt UI:** 2026-12-09 — `"ok tiep tuc"` (Henry duyệt UI + chọn phương án khuyến nghị A cho Ngôn ngữ Tiếng Anh & 8 Category mặc định)

## Trước
![Hiện tại (360px) — khoanh đỏ ①②③④ chỗ sẽ đổi](./images/before-panel-360.png)

## Sau (phác thảo)
### 1. Chế độ Danh sách + Tìm kiếm + Lọc nhanh + Undo (Side Panel / Mobile 360px)
![Phác thảo Sau — Danh sách 360px với ①②③④](./images/after-panel-360.png)

### 2. Chế độ Nhóm theo Website + Đổi tên trực tiếp + Popover Category/Tag (360px)
![Phác thảo Sau — Nhóm theo Website 360px với ①②③④](./images/after-grouped-360.png)

### 3. Bối cảnh Desktop Song song với Tab đang mở (1366×768)
![Phác thảo Sau — Desktop 1366x768 với ①②③](./images/after-desktop-1366.png)

## Thay đổi

| # | Chỗ | Trước | Sau | Áp cho | Dữ liệu |
|---|---|---|---|---|---|
| ① | Đầu tab History | Không có ô tìm kiếm hay nút đổi chế độ xem | Sticky Search bar (tìm tên, `siteName`, domain, tag, tiếng Việt không dấu, phím tắt `/`, `Esc`) + nút chuyển `List / Group` | Toàn bộ người dùng trên tab History | `title`, `siteName`, `host`, `hosts[]`, `category`, `tags[]`, `preview` |
| ② | Thanh lọc nhanh | Không có bộ lọc | Dải chip cuộn ngang: `All` · `This site (N)` (tự nhận `tabUrl`) · `Pinned` · popover `Site ▾` (favicon + count) · popover `Category ▾` (8 danh mục + tags) | Side Panel 360px & Desktop | `tabUrl` từ `App.tsx`, `hosts[]`, `pinned`, `category`, `tags[]` |
| ③ | Card hội thoại | Icon chat chung, title dính `" — host"`, không category/tag/pin/rename, mất host phụ | Favicon website, icon `Pinned`, title tô sáng đoạn khớp, `siteName` + Category badge + Tag pills (≤ 5), nút Pin + Inline Rename (`titleLocked`) + gán Category/Tag | Mọi session cũ & mới (100% tương thích ngược) | `StoredSessionMeta` mở rộng, nâng `MAX_SESSIONS` 50 → 200 |
| ④ | Xóa hội thoại | Bấm `X` xóa vĩnh viễn ngay lập tức | Ẩn tạm card + hiện thanh **Undo (5 giây)** ở đáy danh sách; chỉ xóa thật khi hết giờ hoặc xóa mục tiếp theo | Toàn bộ thao tác xóa | `removeSession(id)` (hoãn 5.000 ms) |

## Cần chốt

| Câu hỏi | Phương án | Khuyến nghị |
|---|---|---|
| **1. Ngôn ngữ UI phần cải tiến?** | **A** — Tiếng Anh (đồng bộ app gốc; search vẫn hiểu tiếng Việt không dấu) · **B** — Tiếng Việt | **A** — Tiếng Anh |
| **2. Bộ 8 danh mục mặc định?** | **A** — Giữ 8 nhóm (`Work`, `Dev`, `Research`, `Shopping`, `Finance`, `Social`, `Automation`, `General`) + Tag tự do · **B** — Thêm/sửa danh mục | **A** — Giữ 8 nhóm + Tag tự do |
