# Task 2 — Lịch sử thay đổi active campus (old → new, gắn message)

**Package:** `app-plugin-chatwoot-bridge` (migration + collection mới), `app-plugin-knowledge-tools` (ghi log), `workflows/chatwoot-ai-response` (truyền `eventId`)

## Hiện trạng

`chatwoot_conversation_contexts.active_campus_id` bị ghi đè trực tiếp (`updateOne`) mỗi khi `selectActiveCampus`/`autoSelectExplicitCampus` chọn hoặc xoá active campus (`plugin.ts:292` và `plugin.ts:325-329`). Không có bản ghi nào lưu lại: giá trị cũ là gì, đổi thành gì, do tin nhắn nào kích hoạt, và do nhánh code nào quyết định (tự động dò theo text hay model tự gọi tool `select_active_campus`). Muốn điều tra lại một sự cố (như conversation `ce504d58-...`) hiện phải tự suy luận từ `ai_messages`/`ai_tool_messages` theo thời gian — tốn công và dễ sai như đã thấy trong buổi điều tra vừa rồi.

**Ràng buộc kỹ thuật đã xác minh:** `ctx.state` truyền vào mọi tool (gồm `selectActiveCampus`) được framework `@nocobase/app-plugin-ai-employee` build **một lần duy nhất khi tạo agent** (`agent-service-factory.js`: `agentContext = this.createContext(actor, runtime, {...options.state})`), không có `messageId` nào được framework tự inject theo từng lượt. `execute.ts` đã có sẵn `input.eventId` (id của `social_events` — bản ghi tin nhắn Chatwoot gốc, cũng chứa `message_id` gốc bên Chatwoot) tại đúng thời điểm tạo agent — đây là định danh "message" khả dụng duy nhất để gắn vào log.

## Goal

Mọi lần `activeCampusId` của một conversation đổi giá trị (chọn mới, chuyển sang campus khác, hoặc bị xoá vì out-of-scope) đều có một bản ghi lịch sử mang: giá trị cũ, giá trị mới, "message" (event) đã kích hoạt, và nguồn gốc quyết định (auto-detect theo text hay model tự gọi tool).

## Solution (ngắn gọn)

- Migration mới `database/migrations/202612240001_add_campus_context_history.ts` trong `app-plugin-chatwoot-bridge`, tạo collection `campusContextChangeLog`:
  `id`, `contextId` (FK → `chatwootConversationContexts.id`), `eventId` (nullable, FK → `socialEvents.id` — "message id"), `oldCampusId` (nullable), `newCampusId` (nullable), `source` (`'auto_explicit' | 'tool_select'`), `matchedText` (nullable, đoạn text đã khớp, phục vụ audit), `createdAt`.
- `execute.ts`: thêm `eventId: input.eventId` vào `state` khi gọi cả `knowledgeTools.autoSelectExplicitCampus(...)` lẫn `factory.createAIEmployee({ state: {...} })`, để cả hai đường ghi context (auto và tool model) đều đọc được `ctx.state.eventId`.
- `plugin.ts`: thêm helper dùng chung `recordCampusContextChange(db, { contextId, eventId, oldCampusId, newCampusId, source, matchedText })`, gọi ngay sau mỗi `updateOne` đổi `activeCampusId` (2 điểm: `selectActiveCampus` khi SELECTED, `autoSelectExplicitCampus` khi OUT_OF_SCOPE); đọc giá trị cũ từ chính bản ghi context đã `findOne` sẵn trong 2 hàm đó (không cần query thêm).
- Test mới: xác nhận log được ghi đúng old/new/source cho cả 2 nhánh.
