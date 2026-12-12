# Quản lý Lịch sử Chat v2 — việc cần làm

- [x] Hồ sơ: `proposal.md`, `design.md`, `test-plan.md`, `ui-preview.md` (Henry duyệt `2026-12-09`) · 0A làm rõ · 0C kiểm chéo (bao phủ 100 %, 0 P0)

<!-- Nền tảng chung: src/lib/sessions/ (Test đỏ trước -> Code) -->
- [x] T001 [US1] Test đỏ: chuẩn hóa Unicode NFD tiếng Việt, bỏ `đ/Đ`, root domain & escape regex — `src/lib/sessions/normalize.test.ts`
- [x] T002 [P] [US1] Test đỏ + Code: `normalize.ts` & `site-name.ts` (trích xuất `siteName`, alias `fb/gg/gh/yt`, `collectSessionHosts` ≤ 10 host) — `src/lib/sessions/normalize.ts`, `src/lib/sessions/site-name.ts`, `src/lib/sessions/site-name.test.ts`
- [x] T003 [P] [US3] Test đỏ + Code: `taxonomy.ts` (8 category chuẩn, rule-based auto-classify 0ms, `normalizeTags` ≤ 5 tag, `1..24` chars) — `src/lib/sessions/taxonomy.ts`, `src/lib/sessions/taxonomy.test.ts`
- [x] T004 [US1] Test đỏ + Code: `search.ts` & `index.ts` (`filterAndRankSessions`, `groupSessionsByWebsite`, `extractWebsiteFacets`, `highlightMatches`, benchmark < 15ms/200 item, tương thích ngược) — `src/lib/sessions/search.ts`, `src/lib/sessions/search.test.ts`, `src/lib/sessions/index.ts`

<!-- Tầng lưu trữ & Bridge (Test đỏ trước -> Code) -->
- [x] T005 [US4] Test đỏ + Code: mở rộng `StoredSessionMeta` (9 field optional), nâng `MAX_SESSIONS = 200`, evict bảo vệ `pinned`, thêm `renameSession`, `togglePinSession`, `setSessionTaxonomy`, chặn `nameStoredSession` ghi đè khi `titleLocked` — `src/lib/bridge/session-store.test.ts`, `src/lib/bridge/session-store.ts`
- [x] T006 [US2] Test đỏ + Code: cập nhật `persist()` lưu `hosts[]`, `siteName`, `preview` (sạch bí mật `⟦...⟧`, ≤ 240 chars) và auto-category 0ms (khi `!categoryLocked`) — `src/lib/bridge/run-port.ts` (giữ nguyên `src/daemon/agent/title.ts` theo Hiến pháp Điều 1)
- [x] Điểm dừng nền tảng: `compile` + `daemon:compile` + toàn bộ unit test `src/lib/sessions` & `session-store` xanh 100 %

<!-- Giao diện UI Side Panel (chỉ chạy sau khi Henry duyệt ui-preview.md) -->
- [x] T007 [US1] Test đỏ component `SessionList`: render danh sách cũ/mới, search tiếng Việt không dấu + highlight + phím `/`, `Esc`, `↑/↓/Enter` — `src/extension/components/session-list.test.tsx`
- [x] T008 [US1] Code UI: Sticky Search bar + View toggle (`List`/`Grouped`) + tô sáng đoạn khớp trong `SessionList` — `src/extension/components/session-list.tsx`
- [x] T009 [US2] Code UI: Dải chip lọc (`All`, `This site (N)` theo `tabUrl`, `Pinned`, popover `Website ▾` có favicon + count) & chế độ `Group by Site` — `src/extension/components/session-list.tsx`
- [x] T010 [US3] Code UI: Popover `Category ▾`, badge màu 8 danh mục, quản lý Tags (thêm/xóa ≤ 5 tag) trên card — `src/extension/components/session-list.tsx`
- [x] T011 [US4] Code UI: Pin toggle, Undo toast `5.000 ms` khi xóa (xử lý xóa liên tiếp) — `src/extension/components/session-list.tsx`
- [x] T012 [US4] Code UI + Kết nối: Inline Rename (`1..80` chars, `titleLocked`) và nối `tabUrl` + callbacks từ `SidePanel App` — `src/extension/components/session-list.tsx`, `src/extension/entrypoints/sidepanel/App.tsx`

<!-- Kiểm định, Hội tụ & Phát hành -->
- [x] T013 [US5] Chạy `yarn check` (`compile`, `daemon:compile`, `coverage`) + `yarn build` — đạt 0 đỏ, không hạ sàn coverage
- [x] T014 3B Hội tụ (Converge): đọc code thật đối chiếu `proposal` + `design` + `tasks` + `constitution.md` (0 thiếu · 0 một phần · 0 trái hiến pháp · 0 code thừa)
- [x] T015 Review 3 vòng BA · Tech Lead · QC (+ reviewer độc lập cho vùng `HIGH_RISK` `session-store.ts` & `preview` secret scrub); sửa hết P0/P1
- [x] T016 Test tay bản build thật trên Desktop (`1366×768`) & Mobile/Side Panel (`360×800`, `390×844`), chụp ảnh khoanh đỏ ①②③ đính vào `test-plan.md`
- [ ] T017 Đồng bộ luật `BR-CHAT-01..12` kèm `file:line` vào `docs/wiki/business-rules/chat-management.md`, cập nhật `docs/wiki/log.md`, commit + push + mở PR vào `main` *(chờ merge PR)*
