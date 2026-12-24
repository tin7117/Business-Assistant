# R3-C Phase 1 — Knowledge Scope Fail-Closed Evidence

## Kết luận

- `SOURCE_VALIDATION`: PASS
- `TOOL_LEVEL_RUNTIME_VALIDATION`: PASS (isolated fixtures)
- `REAL_WORKFLOW_VALIDATION`: NOT_RUN
- `CAMPUS_SPECIFIC_ACCESS`: BLOCKED pending Phase 2 trusted Campus context
- `CHATWOOT_OUTBOUND`: unchanged/disabled

## Root cause

`app-plugin-knowledge-tools/server/plugin.ts` trước đây enumerate toàn bộ `kbSpaces`, lọc entity active rồi gọi `knowledge.docs.search()` cho từng Space mà actor có thể đọc. Workflow chỉ truyền `sessionId`, không truyền Campus context được xác thực. Vì vậy câu hỏi chứa tên Campus không ngăn tool truy xuất Space của Campus khác.

## Fix Phase 1

- Không suy luận Campus từ query hoặc tool arguments.
- Không có `ctx.state.trustedContext.campusId` thì trả trực tiếp:
  `status = CAMPUS_SELECTION_REQUIRED`, `content = []`.
- Campus phải active, có Brand active và Organization active.
- Chỉ tính Space của Campus hiện tại, Brand cha và Organization cha.
- Mỗi search vẫn dùng native `knowledge.docs.search(reader, scope, query, options)`.
- Chỉ đọc document có `verifiedAt` và không có `archivedAt`.
- Không sửa Core, migration, Workflow configuration hoặc Chatwoot.

## Isolated test matrix

Test file: `src/nocobase/tests/knowledge-tools-phase1.test.ts`

| Case | Expected | Result |
|---|---|---|
| Thiếu Campus context | Không gọi Native Knowledge; `CAMPUS_SELECTION_REQUIRED` | PASS |
| Campus A hợp lệ | Chỉ Campus A + Brand/Organization cha | PASS |
| Campus B hợp lệ | Không gọi Campus A | PASS |
| Campus inactive / parent invalid | Fail closed | PASS |
| Pending/archived documents | Không trả về | PASS |

Lệnh chạy:

```bash
pnpm exec vitest run --config tests/vitest.phase1.config.ts
pnpm typecheck
```

Kết quả: 5 tests PASS, typecheck PASS.

## Native tool-result contract

`CAMPUS_SELECTION_REQUIRED` được trả từ chính hàm `searchNativeKnowledge`, là implementation của `defineTools(...).invoke`. Vì vậy đây là tool result mà AI Employee nhận được, không phải chỉ là trạng thái nội bộ của test harness.

## Trusted Brand/Organization context

Không tìm thấy context server-side độc lập cho Brand/Organization trong `ctx.state` hiện tại. Context thực tế hiện chỉ có `sessionId`; Workflow chưa cung cấp `trustedContext`. Do đó Phase 1 không mở riêng parent Knowledge khi thiếu Campus context. Đây là giới hạn cố ý để fail closed, không phải suy diễn thêm context.

## Real Workflow status

Chưa chạy real Workflow/Chatwoot execution và chưa deploy. Không đánh dấu Campus selection runtime PASS. Phase 2 cần thiết lập trusted server-side Campus context trước khi cho phép Campus-specific retrieval.
