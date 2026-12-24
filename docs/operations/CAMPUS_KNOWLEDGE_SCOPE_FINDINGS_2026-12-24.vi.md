# Báo cáo: Auto-select Campus & Knowledge Search — phát hiện và giải pháp

**Repository:** `Business-Assistant`
**Branch:** `feature/v3-runtime-bootstrap`
**Phạm vi:** `src/nocobase/packages/app-plugin-knowledge-tools/`, AI employee `ai_assistant_service` ("Knowledge Assistant")
**Thời điểm báo cáo:** 2026-12-24 (Asia/Ho_Chi_Minh)

## Tóm tắt

Hai vấn đề được phát hiện khi kiểm thử trực tiếp trên Chatwoot:

1. **Knowledge search bỏ sót tài liệu có thật** — đã sửa code, đang chạy live trên dev server, **chưa commit git**.
2. **`dataSourceQuery` (Data Query skill) bỏ qua hoàn toàn scope campus theo integration** — nghiêm trọng hơn, vi phạm trực tiếp ranh giới đa tenant. Đã viết code thay thế (tool mới, đã live), nhưng **bước gỡ quyền của AI employee chưa được áp dụng**, chờ duyệt.

---

## 1. Knowledge search bỏ sót tài liệu có thật

### Hiện tượng

Khách hỏi "lớp có camera không" / "giờ học và lịch sinh hoạt thế nào" trong phạm vi Thạnh Mỹ Tây (campus 5). `search_native_knowledge` trả về `content: []` dù tài liệu BT-009 (camera) và BT-011 (giờ học/lịch sinh hoạt) tồn tại, đã `verifiedAt`, đúng scope `campus:5`.

### Root cause

NocoBase 3 Knowledge plugin chỉ đăng ký 1 search provider mặc định: `createContainsSearch` — khớp **lexical AND-of-all-terms** (mọi từ trong câu hỏi phải xuất hiện nguyên văn, không phân biệt hoa/thường, trong title hoặc nội dung chunk). Không có provider/reranker ngữ nghĩa nào khác được đăng ký (`rerankers = []`). Câu hỏi diễn đạt tự nhiên (không trùng từ vựng 100%) bị bỏ sót dù tài liệu đúng và đúng scope.

Xác nhận qua code: `@nocobase/app-plugin-knowledge/dist/server/services/search.js` (`termsOf`, `createContainsSearch`).

**Đã xác minh:**

- `kb_docs`/`kb_doc_versions`: BT-009 và BT-011 tồn tại, `verified_at` đã set, không archived, scope `campus-5`.
- Term-by-term: "lớp"/"học" không xuất hiện trong nội dung BT-009; "thế"/"nào" không xuất hiện trong BT-011 dù 6/8 từ khác khớp — xác nhận đây là giới hạn AND-of-all-terms, không phải lỗi scope.
- `ai_messages.tool_calls`: agent đã tự thử nhiều cách diễn đạt lại (kể cả query trực tiếp `campus_schedules`) trước khi bỏ cuộc — loại trừ nguyên nhân do prompt/agent.

**Trạng thái:** `PASS` cho campus-scoping logic (không đổi, vẫn đúng); `FAIL` cho recall của search, đã sửa (mục dưới).

### Giải pháp đã áp dụng

Trong `searchNativeKnowledge` (`packages/app-plugin-knowledge-tools/server/plugin.ts`): khi lexical search trả về rỗng, fallback sang liệt kê **toàn bộ tài liệu đã verify, chưa archive** trong đúng scope (campus/brand/organization đang active — dùng `knowledge.docs.tree()`, API public, không đụng Core nội bộ), xếp hạng thô theo số từ trùng trong title/summary, giới hạn tối đa 15 tài liệu, lấy full content qua `knowledge.docs.get()`, trả về cho model của chính AI employee tự phán đoán mức độ liên quan (đúng kỳ vọng ban đầu: "đưa ứng viên vào ngữ cảnh để LLM quyết định"). Response có thêm field `note` giải thích đây là fallback.

Đã cân nhắc nhưng **không chọn** phương án `registerSearchProvider`/`registerReranker` nội bộ: các helper cần thiết (`gateFilter`, `docsRepo`, `chunksRepo`) **không nằm trong public export** của `@nocobase/app-plugin-knowledge` (package.json chỉ export `./server` và `./server/tokens`) — tái triển khai sẽ phải đoán lại logic gate/schema nội bộ của Core, rủi ro trôi (drift) cao hơn lợi ích, và đi ngược nguyên tắc "không patch Core" của `AGENTS.md`.

**File đã sửa (chưa commit):**

- `packages/app-plugin-knowledge-tools/server/plugin.ts` — thêm `FALLBACK_CANDIDATES_MAX`, `queryTerms()`, `termOverlap()`, đoạn fallback cuối `searchNativeKnowledge`.
- `tests/knowledge-tools-phase1.test.ts` — thêm test "falls back to the active Campus scope's verified docs...".

**Trạng thái:** Typecheck, test (8/8 pass), build xong. Dev server (`tsx` watch) đã tự restart và đang chạy code này live — xác minh qua `ai_tool_messages` thực tế: "lớp có camera không" (không khớp AND-lexical) trả về 15 tài liệu của campus 5 (toàn bộ đúng `scopeId:5`, không rò rỉ campus khác) thay vì rỗng.

---

## 2. `dataSourceQuery` bỏ qua hoàn toàn scope campus theo integration

### Hiện tượng thực tế

Log thực tế từ session `f6b85693-...`, conversation Chatwoot 39, integration 1, `allowed_campus_ids = [5]` (chỉ Thạnh Mỹ Tây). Khi active campus = Thạnh Mỹ Tây, khách nhắn **"Tôi muốn tư vấn cơ sở Vĩnh Hội"** (campus 1, cùng brand nhưng KHÔNG nằm trong `allowed_campus_ids` của integration này):

- Nội bộ: `autoSelectExplicitCampus`/`select_active_campus` **hoạt động đúng** — Vĩnh Hội bị loại khỏi `resolveInScopeCampuses` nên không match; `chatwoot_conversation_contexts.active_campus_id` **vẫn giữ nguyên = 5** (không bị ghi đè sai).
- NHƯNG agent gọi một tool khác — `dataSourceQuery` (thuộc skill `data-query`, có sẵn trong NocoBase AI Employee, không liên quan gì tới 2 tool fail-closed của ta) — truy vấn trực tiếp collection `campuses` và lấy về bản ghi Vĩnh Hội (`status: active`, email, ward...), vì tool này chỉ kiểm tra ACL/role chuẩn của NocoBase trên user chạy agent, **không biết "integration này chỉ được tư vấn campus 5"**.
- Agent trả lời khách: *"Dạ, cơ sở Vĩnh Hội (Thành phố Hồ Chí Minh) hiện đang hoạt động với thông tin liên hệ: Email ... Khu vực ..."* — khiến khách hiểu lầm hệ thống đã chuyển sang tư vấn Vĩnh Hội.
- Câu hỏi tiếp theo ("Trường có cho học thử không?") vẫn được trả lời bằng knowledge của Thạnh Mỹ Tây (vì `active_campus_id` nội bộ không đổi) — khách nhận thông tin Thạnh Mỹ Tây nhưng tin đó là của Vĩnh Hội.

**Bằng chứng:** `ai_tool_messages` của session này có `dataSourceQuery` trả `{"items":[{"name":"Vĩnh Hội","email":"admissions.vn@...","ward":"Vĩnh Hội","status":"active"}]}` ngay sau câu hỏi về Vĩnh Hội, trong khi `select_active_campus`/`autoSelectExplicitCampus` **không hề được gọi** cho câu đó.

### Root cause

AI employee `ai_assistant_service` ("Knowledge Assistant") có `skillSettings.enabledSkills: ["data-metadata","data-query"]` và 5 tool liên quan (`getCollectionNames`, `getCollectionMetadata`, `dataSourceCounting`, `dataSourceQuery`, cộng `getSkill`) bật song song với 2 tool fail-closed của ta. Theo chính tài liệu `data-query/SKILL.md` của NocoBase: *"Authorization uses the trusted conversation user... Neither skill activation nor employee delegation grants additional data access."* — phân quyền của tool này hoàn toàn dựa vào ACL/role tĩnh của user chạy agent, **không có khái niệm "integration/conversation hiện tại chỉ được xem campus nào"**, vì đó là trạng thái động theo từng hội thoại Chatwoot mà hệ ACL tĩnh của NocoBase không biểu diễn được.

Nghiêm trọng hơn: **system prompt** của chính employee này (field `about`, mục 4, và `defaultPrompt`) đang **chỉ định rõ ràng** dùng `data-metadata`/`data-query` cho mọi câu hỏi về "hệ thống, thương hiệu, danh sách/số lượng cơ sở, địa chỉ hoặc lịch hoạt động" — tức chủ đích hướng agent dùng đúng con đường không-scoped này.

→ Vi phạm trực tiếp nguyên tắc trong `AGENTS.md`: *"Giữ ranh giới đa tenant Organization -> Brand -> Campus ở tầng dữ liệu/server; không giao LLM tự quyết định phạm vi truy cập."*

**Trạng thái:** `FAIL` — lỗ hổng xác nhận bằng log thật, giải pháp bên dưới chưa áp dụng.

### Giải pháp đề xuất

**Bước A — Tool mới, code đã viết (`plugin.ts`), đã live, CHƯA cấp quyền cho employee:**

- `resolveActiveScope(ctx)`: helper dùng chung, trích xuất từ logic đã có sẵn trong `searchNativeKnowledge` (lấy `activeCampusId` từ `chatwootConversationContexts`, xác thực cả chuỗi Campus → Brand → Organization đều `active`, fail-closed ở mọi bước).
- `getActiveScopeProfile(ctx)`: tool mới, **không nhận tham số nào** (không thể bị dùng để tra cứu campus khác theo tên), trả về đúng thông tin liên hệ (address, phone, email, city/district/ward, description, openingHours, mapUrl...) của **Campus/Brand/Organization đang active của đúng conversation này** — thay thế đúng công dụng hợp lệ duy nhất mà `dataSourceQuery` từng có.
- `searchNativeKnowledge` refactor dùng lại `resolveActiveScope` (không đổi hành vi, chỉ gọn code).
- Test mới: "fails closed without a trusted active Campus" + "answers only for the active Campus, never an arbitrary one named in the request".
- Typecheck, test (8/8 pass), build xong, dev server đã tự restart — tool đã đăng ký trong `KnowledgeResources.registerTools`, nhưng **AI employee chưa được cấp quyền gọi nó**.

**Bước B — Cập nhật cấu hình AI employee (CHƯA ÁP DỤNG, cần duyệt trước khi chạy):**

Gỡ bỏ hoàn toàn `data-metadata`/`data-query` (và 5 tool liên quan) khỏi `ai_assistant_service`, thêm `get_active_scope_profile`, sửa lại `about`/`defaultPrompt` để trỏ đúng:

- Câu hỏi "có bao nhiêu/những cơ sở nào trong phạm vi" → `select_active_campus` với `intentType: "inquire_area"` (đã có sẵn, đã scoped đúng).
- Câu hỏi địa chỉ/sđt/email của cơ sở đang tư vấn → `get_active_scope_profile` (tool mới).
- Câu hỏi học phí/chương trình/chính sách/FAQ → `search_native_knowledge` (không đổi).
- Thêm 1 câu rõ trong `defaultPrompt`: không được phát biểu thông tin về một campus khác với campus mà `get_active_scope_profile`/`search_native_knowledge` đang trả lời cho; nếu khách nêu tên campus khác, đó là yêu cầu chuyển, không phải sự kiện để xác nhận từ trí nhớ hội thoại.

Payload PATCH đầy đủ (JSON) đã chuẩn bị sẵn tại scratchpad phiên làm việc (không nằm trong repo):
`/tmp/claude-1000/s/244175925679/scratchpad/ai_employee_patch.json`

Lệnh áp dụng (khi đã sẵn sàng), sau khi đăng nhập admin lấy cookie:

```bash
curl -s -c "$COOKIE_JAR" -b "$COOKIE_JAR" \
  -X PATCH "http://127.0.0.1:13000/main/api/aiEmployees/ai_assistant_service" \
  -H "Content-Type: application/json" \
  -H "Origin: http://127.0.0.1:13000" -H "Referer: http://127.0.0.1:13000/main/" \
  --data @/tmp/claude-1000/s/244175925679/scratchpad/ai_employee_patch.json
```

(Đăng nhập trước: `POST /main/api/auth/sign-in/email` với `NOCOBASE_ADMIN`/`NOCOBASE_ADMIN_PASSWORD` trong `.env`, cùng header `Origin`/`Referer` để qua CSRF.)

### Điểm cần xác nhận trước khi áp dụng

1. **Tradeoff:** gỡ `data-query`/`data-metadata` nghĩa là employee này mất khả năng trả lời mọi câu hỏi dữ liệu KHÁC ngoài Knowledge/campus-profile (ví dụ nếu sau này có thêm collection nghiệp vụ khác muốn cho agent tự truy vấn). Hiện tại chỉ 2 nhóm dữ liệu từng được dùng qua đường này: `campus_schedules` (trống, 0 dòng dữ liệu — chưa dùng) và `campuses`/`brands`/`organizations` (đã có tool thay thế) — rủi ro mất chức năng thực tế gần như bằng 0 ở thời điểm hiện tại.
2. `campus_schedules` (lịch hoạt động chi tiết theo thứ trong tuần) hiện có 0 dòng dữ liệu — chưa đưa vào `get_active_scope_profile`. Nếu sau này bảng này được dùng, cần bổ sung.
3. Việc PATCH này là thay đổi cấu hình production-like của AI employee đang phục vụ hội thoại thật — nên áp dụng khi đã sẵn sàng theo dõi hội thoại kế tiếp để xác minh.

---

## 3. Tổng kết trạng thái

| Hạng mục | Trạng thái |
|---|---|
| Fix #1 (knowledge search fallback) | Code live trên dev server, **chưa commit git** |
| Fix #2 code (`get_active_scope_profile`, `resolveActiveScope`) | Code live trên dev server (tool đã đăng ký), **chưa commit git** |
| Fix #2 config (gỡ data-query, sửa prompt employee) | Đã chuẩn bị xong, **CHƯA áp dụng** — chờ xác nhận |

**File đã sửa, chưa commit:**

- `src/nocobase/packages/app-plugin-knowledge-tools/server/plugin.ts`
- `src/nocobase/tests/knowledge-tools-phase1.test.ts`

**Chưa áp dụng (file sẵn sàng, chỉ cần 1 lệnh PATCH khi được duyệt):**

- `/tmp/claude-1000/s/244175925679/scratchpad/ai_employee_patch.json`
