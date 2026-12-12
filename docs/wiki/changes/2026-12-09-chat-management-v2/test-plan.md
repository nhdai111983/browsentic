# Quản lý Lịch sử Chat v2 — kế hoạch test

| Mã luật | Câu chuyện / tiêu chí | Ca test (đầu vào ⇒ kết quả, có số cụ thể) | Loại | Test |
|---|---|---|---|---|
| **BR-CHAT-01** | US1 · SC-01 | Tìm `"bao cao"` khớp `"Báo cáo đơn hàng"`, `"don"` khớp `"Đơn"`, `"fb"` khớp `facebook.com`, `"gh"` khớp `github.com`, hỗ trợ `hosts[]` | Unit | `src/lib/sessions/search.test.ts` |
| **BR-CHAT-02** | US1 · SC-01 | `200` session search `< 15ms`; Title khớp đầu từ > Title chuỗi con > `siteName`/`host` > `category`/`tags` > `preview`; tách đoạn highlight đúng vị trí | Unit + Component | `src/lib/sessions/search.test.ts`, `src/extension/components/session-list.test.tsx` |
| **BR-CHAT-03** | US2 · SC-02 | `tabUrl = "https://www.github.com/a/b"` ⇒ chip `This site` hiển thị đúng số chat chứa `github.com` (kể cả multi-tab); `chrome://settings` ⇒ `This site` disable (`0`) | Unit + Component | `src/lib/sessions/search.test.ts`, `src/extension/components/session-list.test.tsx` |
| **BR-CHAT-04** | US2 · SC-02 | Dropdown `Website` liệt kê đủ domain kèm count; chế độ `Group by Site` gom nhóm theo root host và thu gọn/mở rộng được từng nhóm | Unit + Component | `src/lib/sessions/search.test.ts`, `src/extension/components/session-list.test.tsx` |
| **BR-CHAT-05** | US3 | `classifySessionRule("github.com")` ⇒ `"dev"`; `"shopee.vn"` ⇒ `"shopping"`; `"mail.google.com"` ⇒ `"work"`; domain lạ ⇒ `"general"`; không ghi đè khi `categoryLocked = true` | Unit | `src/lib/sessions/taxonomy.test.ts` |
| **BR-CHAT-06** | US3 | `normalizeTags([" Dev ", "dev", "Sprint-12", "a".repeat(30), "t3", "t4", "t5", "t6"])` ⇒ cắt tối đa `5` tag, mỗi tag ≤ `24` ký tự, bỏ trùng, lowercase | Unit + Component | `src/lib/sessions/taxonomy.test.ts`, `src/extension/components/session-list.test.tsx` |
| **BR-CHAT-07** | US4 · SC-03 | `putSession` với `200` session (`5` pinned + `195` thường) thêm phiên thứ `201` ⇒ tổng vẫn `200`, giữ đủ `5` pinned, chỉ xóa phiên thường cũ nhất; nếu `200` đều pinned ⇒ giữ nguyên `200` | Unit | `src/lib/bridge/session-store.test.ts` |
| **BR-CHAT-08** | US4 · SC-03 | `renameSession(id, "  Tên mới  ")` ⇒ lưu `"Tên mới"`, bật `titleLocked = true`; gọi `nameStoredSession(id)` sau đó ⇒ không ghi đè tên; chuỗi rỗng bị từ chối; chuỗi > 80 ký tự bị cắt ≤ 80 | Unit + Component | `src/lib/bridge/session-store.test.ts`, `src/extension/components/session-list.test.tsx` |
| **BR-CHAT-09** | US4 · SC-04 | Bấm `Delete` ⇒ ẩn card ngay, hiện thanh `Undo` trong `5.000 ms`; bấm `Undo` ⇒ khôi phục lại không gọi `removeSession`; hết `5.000 ms` hoặc xóa card khác ⇒ chốt xóa | Component | `src/extension/components/session-list.test.tsx` |
| **BR-CHAT-10** | US2 · US4 | `collectSessionHosts` lọc `blocked-sites`, bỏ trùng, tối đa `10` host; `buildSessionPreview` bỏ `⟦password:...⟧` và cắt ≤ `240` ký tự | Unit | `src/lib/sessions/site-name.test.ts`, `src/lib/sessions/enrich.test.ts` |
| **BR-CHAT-11** | US5 | Danh sách chứa `StoredSessionMeta` cũ (không có `hosts`, `category`, `tags`, `pinned`, `titleLocked`) ⇒ lọc, search, render, rename, pin hoạt động không lỗi | Unit + Component | `src/lib/sessions/search.test.ts`, `src/extension/components/session-list.test.tsx` |
| **BR-CHAT-12** | US5 · SC-05 | Nhấn `/` focus ô search; `Esc` xóa từ khóa; `↑/↓/Enter` mở đúng session; kiểm tra viewport `360×800`, `390×844`, `1366×768` không tràn ngang (`scrollWidth <= clientWidth`) | Component + Tay | `src/extension/components/session-list.test.tsx` + Test tay |

## Ca biên
- Chuỗi tiếng Việt có/không dấu, ký tự `đ/Đ`, ký tự regex đặc biệt `.*?+[]()`.
- Tab hiện tại không có host `http(s)` (`chrome://`, `about:blank`, tab mới).
- Multi-tab trộn lẫn site thường và `blocked-sites`.
- Xóa liên tiếp 2 chat khi Undo toast đang đếm ngược.
- Chạm trần `200` session khi toàn bộ đều `pinned`.
- Đổi tên rỗng hoặc > `80` ký tự; gắn > `5` tag hoặc tag chứa control char.

## Test tay
- **Màn:** Extension Side Panel › tab `History` (cả bản build thật và harness viewport `360×800`, `390×844`, `1366×768`).
- **Tài khoản vai trò:** Local Chrome Extension (dữ liệu mẫu đa website + tiếng Việt + multi-tab).
- **Kịch bản & ảnh:** Chụp ảnh khoanh đỏ ①②③ sau khi code xong theo bảng dưới:

| # | Bước thao tác | Kỳ vọng | Thực tế | Đạt? | Ảnh |
|---|---|---|---|---|---|
| 1 | Mở tab History trên khổ Side Panel/Mobile `360×800` (Ember), gõ `"bao cao"` và bấm xóa 1 chat cũ | Khớp đúng chat `"Báo cáo đơn hàng tháng 12"`, tô sáng `<mark>Báo cáo</mark>`, hiện Undo toast, `overflow=NO (0px)` | Khớp đúng `"Báo cáo đơn hàng tháng 12"`, tô sáng `<mark>`, hiện Undo bar ở đáy, không tràn ngang | Đạt | ![Mobile 360 search & Undo](./images/manual-mobile-360-search.png) |
| 2 | Mở chế độ `Group by Site` & mở trình sửa Category/Tag trên `390×844` (Ember) | Gom nhóm theo từng site (`GitHub`, `Gmail`, `Shopee`, `Facebook`, `example.com`), hiển thị 8 Category + Tags, `overflow=NO (0px)` | Gom nhóm đủ site + count, mở panel Category/Tags gọn đẹp, `388x749 · overflow=NO (0px)` | Đạt | ![Mobile 390 grouped & taxonomy](./images/manual-mobile-390-grouped.png) |
| 3 | Bật chip `This site` trên tab `github.com` ở khổ Desktop `1366×768` với theme **Daylight (Light)** | Lọc đúng 2 chat GitHub (gồm chat multi-tab), badge `Dev` & `Finance` rõ chữ tương phản cao trên nền sáng, không tràn | Lọc đúng 2 chat GitHub, badge `Dev` & `Finance` (`text-emerald-800`) đọc sắc nét trên nền sáng, 0 tràn ngang | Đạt | ![Desktop 1366 Daylight](./images/manual-desktop-1366-daylight.png) |
