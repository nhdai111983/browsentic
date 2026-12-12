# Quản lý Lịch sử Chat v2 — thiết kế

## Cách làm
Áp dụng kiến trúc **cô lập module mới** trong `src/lib/sessions/` để giữ toàn bộ logic tìm kiếm, chuẩn hóa tiếng Việt, trích xuất tên website, phân loại 0ms và gom nhóm tách rời khỏi các file lõi của `upstream/main`.

```mermaid
flowchart LR
    T["TabSession & Run"] --> P["run-port.ts persist()"]
    P --> E["src/lib/sessions/ (siteName, hosts, preview, rule-category)"]
    E --> S["session-store.ts (StoredSessionMeta, MAX=200, pin-safe evict)"]
    D["Daemon nameSession (turn 1/5/15)"] -. "bỏ qua nếu titleLocked" .-> S
    S --> Q["src/lib/sessions/search.ts (NFD, alias, rank, group)"]
    U["useActiveTabUrl (tabUrl)"] --> L["SessionList UI (Search, Chips, Popover, Group, Undo)"]
    Q --> L
```

## File đụng tới

| File | Thay đổi |
|---|---|
| `src/lib/sessions/normalize.ts` *(mới)* | Chuẩn hóa Unicode NFD tiếng Việt (`đ→d`, bỏ dấu), escape regex, tách root domain (`www.`/`m.` strip). |
| `src/lib/sessions/site-name.ts` *(mới)* | Trích xuất `siteName` thân thiện từ `host`, từ điển alias (`fb`, `gg`, `gh`, `yt`, ...), gom danh sách `hosts[]` hợp lệ. |
| `src/lib/sessions/taxonomy.ts` *(mới)* | Định nghĩa 8 `SessionCategory`, label/color token, rule-based `classifySessionRule()` 0ms, chuẩn hóa `tags[]`. |
| `src/lib/sessions/search.ts` *(mới)* | `filterAndRankSessions()`, `groupSessionsByWebsite()`, `extractWebsiteFacets()`, `extractCategoryFacets()`, hàm tách đoạn highlight. |
| `src/lib/sessions/enrich.ts` *(mới)* | `enrichSessionFields()` gom `hosts[]`, `siteName`, `preview` sạch bí mật và rule-category 0ms cho `run-port.ts`. |
| `src/lib/sessions/index.ts` *(mới)* | Barrel export sạch cho module `sessions`. |
| `src/lib/bridge/session-store.ts` | Mở rộng `StoredSessionMeta` (toàn bộ field mới optional), nâng `MAX_SESSIONS = 200`, thuật toán evict bảo vệ `pinned`, thêm `renameSession()`, `togglePinSession()`, `setSessionTaxonomy()`, khóa `nameStoredSession()` khi `titleLocked === true`. |
| `src/lib/bridge/run-port.ts` | Trong `persist()`, thu thập `hosts[]` từ các tab hợp lệ (loại `blocked-sites`), tính `siteName`, `preview` an toàn (loại sealed placeholder), tự gán `category` bằng `classifySessionRule()` nếu chưa khóa. |
| `src/extension/components/session-list.tsx` | Nâng cấp tab History: sticky search bar + view toggle (`List`/`Grouped`), dải chip lọc (`All`, `This site`, `Pinned`, popover `Website`, popover `Category`), card mới (favicon, pin, highlight, badges, inline rename, gán category/tag, Undo toast 5s), phím tắt `/`, `Esc`, `↑/↓/Enter`. |
| `src/extension/entrypoints/sidepanel/App.tsx` | Truyền `tabUrl`, `onRename`, `onPin`, `onUpdateTaxonomy` vào `<SessionList />`. |

## Dữ liệu / SQL / migration
Không dùng SQL DB; toàn bộ lưu trên `browser.storage.local` dưới khóa `browsentic:sessions` (`StoredSessionMeta[]`). Mọi trường mới đều là optional nên tương thích ngược 100% với bản ghi cũ.

### Ràng buộc trường (`StoredSessionMeta`)

| DTO.field | Kiểu & giới hạn | Tầng kiểm (Storage · Logic · UI) | Task thực hiện |
|---|---|---|---|
| `StoredSessionMeta.title` | `string \| undefined`, trim, `1..80` ký tự (AI tối đa `60`) | Logic (`renameSession`, `clamp`), UI (`Input maxLength=80`, chặn rỗng) | `T005`, `T012` |
| `StoredSessionMeta.hosts` | `string[] \| undefined`, root/lowercase host, tối đa `10` host, deduplicate, không chứa `blocked-sites` | Logic (`collectSessionHosts` + `run-port.ts`), UI (`Website` facet + tooltip) | `T002`, `T006`, `T009` |
| `StoredSessionMeta.siteName` | `string \| undefined`, `1..40` ký tự | Logic (`deriveSiteName`), UI (card + group header) | `T002`, `T006`, `T009` |
| `StoredSessionMeta.category` | `SessionCategory \| undefined` (enum 8 giá trị hợp lệ) | Logic (`isSessionCategory`, `setSessionTaxonomy`), UI (dropdown chỉ chọn 8 giá trị) | `T003`, `T005`, `T010` |
| `StoredSessionMeta.tags` | `string[] \| undefined`, tối đa `5` phần tử, mỗi tag `1..24` ký tự, lowercase, không ký tự điều khiển, deduplicate | Logic (`normalizeTags`), UI (tag input + badge `+N`) | `T003`, `T005`, `T010` |
| `StoredSessionMeta.pinned` | `boolean \| undefined` | Storage (evict bỏ qua `pinned === true`), UI (icon + toggle pin) | `T005`, `T011` |
| `StoredSessionMeta.titleLocked` | `boolean \| undefined` | Logic (`nameStoredSession` bỏ qua nếu `true`; `renameSession` bật `true`) | `T005`, `T012` |
| `StoredSessionMeta.categoryLocked` | `boolean \| undefined` | Logic (`persist` không ghi đè auto-category nếu `true`; `setSessionTaxonomy` bật `true`) | `T005`, `T006`, `T010` |
| `StoredSessionMeta.preview` | `string \| undefined`, tối đa `240` ký tự, loại control char & không chứa sealed placeholder `⟦...⟧` / secret | Logic (`buildSessionPreview`), Logic search (`filterAndRankSessions`) | `T004`, `T006`, `T008` |

## Luồng khác bị chạm
- `RecentConversations` ([recent-conversations.tsx](../../../../src/extension/components/recent-conversations.tsx)): Đọc cùng `useStoredSessions()`, chỉ dùng `id, title, host, url, updatedAt` nên vẫn chạy bình thường không ảnh hưởng.
- `restore(sessionId)` trong [run-port.ts](../../../../src/lib/bridge/run-port.ts#L822-L855): Đọc `meta` và khôi phục `TabSession`, không bị ảnh hưởng bởi các field metadata mới.
- `nameStoredSession()` trong [session-store.ts](../../../../src/lib/bridge/session-store.ts#L103-L125): Cần kiểm tra `meta.titleLocked` ngay đầu hàm và không ghi đè `title` nếu đã khóa.

## Rủi ro & cách quay lại
- **Rủi ro hiệu năng khi search/filter 200 session:** Đã chặn bằng chỉ mục nhẹ trên RAM (`StoredSessionMeta`), không đọc transcript từ storage khi gõ tìm kiếm.
- **Rủi ro conflict `upstream/main`:** Cô lập trong `src/lib/sessions/`, chỉ thêm prop/callback nhẹ vào `SessionList` và `App.tsx`.
- **Cách quay lại:** Nếu cần hoàn tác, revert nhánh `feat/chat-management-v2`; dữ liệu cũ trên `browser.storage.local` vẫn nguyên vẹn vì mọi field mới đều optional.

## Kiểm hiến pháp
- **Đạt 7/7 điều** của [`docs/wiki/constitution.md`](../../constitution.md):
  - Điều 1 (Cô lập upstream): Đạt — logic nằm trong `src/lib/sessions/`.
  - Điều 2 (Tương thích ngược): Đạt — 100% field optional.
  - Điều 3 (An toàn dữ liệu & Bí mật): Đạt — `pinned` miễn nhiễm FIFO, `preview` lọc `⟦...⟧` & `blocked-sites`.
  - Điều 4 (Không ghi đè chỉnh sửa tay): Đạt — `titleLocked` & `categoryLocked`.
  - Điều 5 (Side Panel & Mobile 360px + Theme + Undo): Đạt — `360px` không tràn, dùng biến `globals.css`, Undo `5s`.
  - Điều 6 (Test trước, không hạ sàn coverage): Đạt — viết test trong `src/lib/sessions/*.test.ts`, `session-store.test.ts`, `session-list.test.tsx`.
  - Điều 7 (Nhánh sạch & Đủ bằng chứng): Đạt — làm trên `feat/chat-management-v2`, đủ hồ sơ & ảnh test tay.

## Kiểm chéo (0C)
- **Kết quả:** Luật `12` · ca test `22` · việc code `12` (`T001..T012` trong tổng `T001..T017`) · **bao phủ `100 %`** · số trường kiểm ràng buộc `9/9` · mơ hồ `0` (2 điểm UI/Category đã đưa vào `## Cần chốt` + Giả định rõ) · **P0 `0`**.
