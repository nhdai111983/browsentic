# Quản lý Lịch sử Chat v2 (Tìm kiếm, Lọc Website, Phân loại, Ghim & Đổi tên) — đề xuất

- **Mã việc:** `2026-12-09-chat-management-v2` · **Issue:** Đợt 1 — Quản lý Lịch sử Chat · **Mức:** P1
- **Module:** `chat-management` · **Trang luật gốc:** [`docs/wiki/business-rules/chat-management.md`](../../business-rules/chat-management.md)
- **Người yêu cầu / ngày:** Henry (`nhdai111983`) / `2026-12-09`

## Vì sao
Hiện tại tab **History** trong Side Panel ([session-list.tsx](../../../../src/extension/components/session-list.tsx)) chỉ là danh sách phẳng sắp xếp theo `updatedAt`:
1. Không có ô tìm kiếm theo tên cuộc trò chuyện hay tên website/domain.
2. Không lọc được theo trang web đang mở (`sidepanel/App.tsx` chưa truyền `tabUrl` vào `SessionList`) hoặc nhóm theo từng website.
3. Không có phân loại (`category`), gắn thẻ (`tags`), ghim (`pinned`), đổi tên trực tiếp (`rename`), hay favicon website.
4. [session-store.ts](../../../../src/lib/bridge/session-store.ts#L13) đặt trần cứng `MAX_SESSIONS = 50` và xóa FIFO bất kể chat có quan trọng hay không; nút `X` trên card xóa thẳng không có bước hoàn tác (`Undo`).
5. Phiên bản `v0.9.2` đã hỗ trợ 1 conversation trải trên nhiều tab (`tabIds`), nhưng [run-port.ts](../../../../src/lib/bridge/run-port.ts#L881-L908) chỉ lưu 1 `host` duy nhất vào History.

## Câu chuyện người dùng

### US1 — Tìm kiếm hội thoại theo tên, website và từ khóa không dấu (P1)
Người dùng muốn gõ nhanh tên cuộc trò chuyện, tên thương hiệu website (`Shopee`, `GitHub`, `fb`), domain hoặc từ khóa tiếng Việt không dấu để tìm lại đúng phiên chat cũ ngay tức thì.
- **Vì sao P1:** Giải quyết trực tiếp điểm nghẽn chính: không tìm lại được chat cũ khi danh sách vượt quá 10–15 mục.
- **Test độc lập:** Chạy hàm `filterAndRankSessions()` với danh sách giả lập 50–200 session và kiểm tra kết quả khớp + thứ tự xếp hạng + highlight UI.
- **Cho** danh sách History có nhiều chat tiếng Việt có dấu và nhiều domain (`shopee.vn`, `github.com`, `facebook.com`), **khi** người dùng gõ `"bao cao"` hoặc `"fb"` hoặc `"github"`, **thì** danh sách trả về đúng các chat khớp trong `< 15ms`, xếp hạng theo độ liên quan (`Title > SiteName/Host > Category/Tags > Preview`) và tô sáng đoạn khớp trên thẻ.

### US2 — Lọc theo trang hiện tại, Website & Nhóm theo Website (P1)
Người dùng đang mở một website (ví dụ `github.com`) muốn bấm 1 lần để xem toàn bộ chat liên quan đến trang đó, hoặc lọc/nhóm danh sách theo từng Website.
- **Vì sao P1:** Người dùng làm việc theo ngữ cảnh từng trang web; lọc đúng trang hiện tại tiết kiệm thao tác tìm kiếm thủ công.
- **Test độc lập:** Render `SessionList` với `tabUrl = "https://www.github.com/org/repo"` và bật bộ lọc `This site` hoặc chuyển chế độ `Group by Site`.
- **Cho** người dùng đang đứng ở `https://www.github.com/nhdai111983/browsentic` và có `3` chat gắn `github.com` (gồm cả chat multi-tab có `hosts: ["jira.com", "github.com"]`), **khi** bấm chip `This site (3)` hoặc bật `Group by Site`, **thì** hệ thống hiển thị đủ `3` chat khớp root domain và ở chế độ nhóm sẽ gom theo từng website kèm favicon + bộ đếm.

### US3 — Phân loại bằng 8 Category chuẩn, Tag tự do & Auto-classify 0ms (P1)
Người dùng muốn phân loại chat theo nhóm công việc (`Work`, `Dev`, `Research`, `Shopping`, `Finance`, `Social`, `Automation`, `General`) hoặc gắn tag riêng để lọc lại nhanh theo chủ đề.
- **Vì sao P1:** Cho phép quản lý chat theo mục đích công việc chứ không chỉ theo website.
- **Test độc lập:** Kiểm tra `classifySessionRule()` và thao tác gán Category/Tag + lọc theo Category/Tag trên `SessionList`.
- **Cho** một chat mới tạo trên `github.com` chưa chỉnh tay phân loại, **khi** lưu vào History thì tự động nhận `category = "dev"` trong `< 1ms`; **khi** người dùng chọn lại `Work` và thêm tag `sprint-12`, **thì** `categoryLocked = true`, tag được chuẩn hóa tối đa `5` tag và lọc theo `Work` hoặc `sprint-12` trả về đúng chat đó.

### US4 — Ghim bảo vệ dữ liệu, Đổi tên trực tiếp & Undo xóa 5 giây (P1)
Người dùng muốn ghim các chat quan trọng lên đầu để không bị tự xóa khi vượt trần lưu trữ, đổi tên thủ công không bị AI đặt tên lại ghi đè, và có cơ hội hoàn tác nếu bấm nhầm xóa.
- **Vì sao P1:** Bảo toàn dữ liệu người dùng và chống thao tác phá hủy ngoài ý muốn (`HIGH_RISK`).
- **Test độc lập:** Kiểm tra `putSession()` với > 200 session có session `pinned = true`, kiểm tra `nameStoredSession()` khi `titleLocked = true`, và kiểm tra timer 5.000ms của Undo toast.
- **Cho** bộ nhớ đã có `200` session trong đó `5` session đặt `pinned = true`, **khi** thêm session thứ `201`, **thì** chỉ session chưa ghim cũ nhất bị xóa còn toàn bộ `5` session đã ghim được giữ nguyên; **khi** bấm `X` xóa một chat, **thì** thanh Undo hiện trong `5.000 ms` và bấm `Undo` khôi phục nguyên vẹn chat đó trước khi `removeSession()` chạy.

### US5 — Phím tắt điều hướng, Tương thích ngược & Responsive 360px (P2)
Người dùng muốn thao tác bàn phím nhanh trên tab History, không mất dữ liệu cũ sau khi nâng cấp, và giao diện mượt trên Side Panel hẹp.
- **Vì sao P2:** Tối ưu trải nghiệm sử dụng hằng ngày và đảm bảo an toàn nâng cấp.
- **Test độc lập:** Đọc dữ liệu `StoredSessionMeta` định dạng cũ (không có field mới) và đo layout tại viewport `360×800`, `390×844`, `1366×768`.
- **Cho** danh sách History chứa cả dữ liệu định dạng cũ trước v0.9.2 và dữ liệu mới, **khi** người dùng mở tab History ở khổ rộng `360px` và nhấn `/`, **thì** con trỏ nhảy vào ô tìm kiếm, toàn bộ chip/card hiển thị đầy đủ không tràn ngang (`scrollWidth <= clientWidth`), dữ liệu cũ đọc lên không lỗi.

## Ca biên
- Chuỗi tìm kiếm tiếng Việt có dấu, không dấu, có chữ `đ/Đ`, khoảng trắng dư hoặc ký tự đặc biệt regex (`[`, `(`, `*`).
- Tab đang mở là trang nội bộ (`chrome://extensions`, `about:blank`, New Tab) → `tabUrl` không có host `http(s)` → chip `This site` tự disable/hiển thị `(0)` an toàn.
- Multi-tab conversation có chứa tab thuộc `blocked-sites` → tab bị chặn không được đưa vào `hosts[]`, `siteName` hay `preview`.
- Đổi tên thành chuỗi rỗng hoặc toàn khoảng trắng → không lưu rỗng (giữ nguyên tên cũ hoặc báo nhẹ); tên dài > 80 ký tự → cắt gọn an toàn.
- Bấm xóa chat B trong khi Undo toast của chat A chưa hết 5 giây → chốt xóa vĩnh viễn chat A trước, rồi mở Undo toast cho chat B.
- Số lượng chat `pinned` đạt hoặc vượt `200` → không evict các chat đang ghim.

## Tiêu chí thành công (đo được, không nói công nghệ)
- **SC-01:** Tìm và lọc trong tập `200` hội thoại hoàn tất dưới `15 ms`; tìm đúng chat bằng tên không dấu hoặc alias website ở ≤ 3 từ khóa.
- **SC-02:** Lọc chính xác `100 %` các hội thoại liên quan tới website đang mở chỉ với `1` click vào chip `This site`.
- **SC-03:** `0 %` hội thoại đã `pinned` bị mất khi vượt trần `200` phiên; `0 %` tiêu đề đã đổi tên tay (`titleLocked`) bị AI đặt tên lại ghi đè.
- **SC-04:** Bấm xóa nhầm khôi phục lại được `100 %` trong cửa sổ `5` giây.
- **SC-05:** `0` lỗi tràn ngang ở các khổ `360×800`, `390×844`, `768×1024`, `1366×768`; `100 %` luật `BR-CHAT-01..12` có test xanh.

## Giả định
- Ngôn ngữ UI dùng **Tiếng Anh** đồng bộ với Browsentic gốc; ô tìm kiếm hỗ trợ đầy đủ tiếng Việt không dấu (đã chốt ở phiên `2026-12-09`).
- Bộ `8` danh mục cố định là `Work`, `Dev`, `Research`, `Shopping`, `Finance`, `Social`, `Automation`, `General` kèm Tag tự do (đã chốt ở phiên `2026-12-09`).
- Bảng giá/quản lý token (Đợt 2) và Working Memory (Đợt 3) tách thành hồ sơ riêng sau khi Đợt 1 xong để giữ mỗi PR gọn và dễ kiểm soát.

## Yêu cầu
### THÊM
- **BR-CHAT-01** — Tìm kiếm đa trường chuẩn hóa Unicode NFD tiếng Việt và alias website.
- **BR-CHAT-02** — Xếp hạng độ liên quan (`pinned` + trọng số trường + `updatedAt`) và tô sáng đoạn khớp.
- **BR-CHAT-03** — Lọc `This site` khớp root domain với tab `http(s)` đang mở.
- **BR-CHAT-04** — Lọc theo Website (dropdown có favicon + count) và chế độ `Group by Site`.
- **BR-CHAT-05** — Bộ `8` danh mục chuẩn và tự động phân loại rule-based `0 ms`.
- **BR-CHAT-06** — Gắn và lọc theo Tags tự do (tối đa `5` tag/chat, `1..24` ký tự).
- **BR-CHAT-07** — Ghim hội thoại (`pinned`), nâng `MAX_SESSIONS` lên `200`, bảo vệ chat đã ghim khỏi evict FIFO.
- **BR-CHAT-08** — Đổi tên trực tiếp (`1..80` ký tự) và bật cờ khóa `titleLocked` / `categoryLocked`.
- **BR-CHAT-09** — Thanh hoàn tác (`Undo`) `5.000 ms` trước khi xóa vĩnh viễn.
- **BR-CHAT-10** — Lưu đa domain `hosts[]` (≤ `10` host), `siteName` và `preview` (≤ `240` ký tự, sạch bí mật) cho multi-tab.
- **BR-CHAT-11** — Tương thích ngược `100 %` với dữ liệu cũ thiếu field mới.
- **BR-CHAT-12** — Phím tắt (`/`, `Esc`, `↑/↓/Enter`) và layout không tràn ngang ở `360px` / `390px`.

## Phác thảo UI
- [ ] Không đổi UI.
- [x] Có đổi UI ⇒ [ui-preview.md](ui-preview.md) · **Duyệt UI:** `2026-12-09` — `"ok tiep tuc"`

## Ngoài phạm vi
- Quản lý lượng token & chi phí theo AI agent (thuộc **Đợt 2**).
- Working Memory tự học qua các session chat (thuộc **Đợt 3**).
- Nâng cấp prompt `nameSession` của daemon trả JSON `{ title, category, tags }` (sẽ gộp khi làm Đợt 2/3 hoặc sau Đợt 1).
- Chỉnh sửa UI trang `New Tab` (`RecentConversations`) — ưu tiên hoàn thiện tab `History` trong Side Panel trước ở Đợt 1.

## Làm rõ
### Phiên 2026-12-09
- H: Ngôn ngữ UI phần cải tiến (A: Tiếng Anh đồng bộ app gốc + search tiếng Việt không dấu | B: Tiếng Việt)? → Đ: `"ok tiep tuc"` (chốt **A — Tiếng Anh**, đồng bộ với toàn bộ Browsentic; ô tìm kiếm hỗ trợ tiếng Việt không dấu).
- H: Bộ 8 Category mặc định (`Work`, `Dev`, `Research`, `Shopping`, `Finance`, `Social`, `Automation`, `General`) + Tag tự do có giữ nguyên không? → Đ: `"ok tiep tuc"` (chốt giữ **8 Category mặc định** + Tag tự do).
