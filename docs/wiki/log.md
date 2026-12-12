# Nhật ký thay đổi (Browsentic Fork)

> Mục mới nhất đặt lên đầu. Mỗi đợt triển khai chỉ ghi nhận hoàn tất sau khi có commit, push và PR.

## 2026-12-09 · Đợt 1: Quản lý Lịch sử Chat v2 (`2026-12-09-chat-management-v2`)
- Đã làm: Triển khai tìm kiếm đa trường không dấu tiếng Việt + alias (`src/lib/sessions/`), lọc `This site`/`Website`/`Category`/`Tag`/`Pinned` + chế độ `Group by Site`, nâng `MAX_SESSIONS = 200` bảo vệ chat ghim, inline rename khóa `titleLocked`, Undo xóa 5s, và multi-tab `hosts[]` + `preview` sạch bí mật. Independent Reviewer: `VERDICT: PASS`.
- Luật: `BR-CHAT-01..12` (`docs/wiki/business-rules/chat-management.md`) · Test: `38/38` test mới (`7` file) + `1006/1006` test `lib`+`dom` (coverage `Shared lib` 67.6% ≥ 37%, `Extension background` 41.8% ≥ 1%) · Nhánh: `feat/chat-management-v2`.
- Giới hạn đã biết / còn chờ: Chờ Henry test lại & duyệt merge PR vào `main`; `socket.test.ts` tồn tại sẵn lỗi cleanup `EBUSY` trên Windows khi dọn thư mục tạm.
