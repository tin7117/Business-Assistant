# V3.3-C — AI Employee code registration evidence

Ngày: 2026-12-21

## Kết luận

`SOURCE_VERIFIED`; `DISPOSABLE_RUNTIME_BLOCKED`.

Release set NocoBase 3 hiện tại có public contract để application plugin đăng ký AI Employee. POC đã thêm employee khai báo `knowledge_assistant_poc` vào plugin `app-plugin-knowledge-tools`, nhưng chưa đánh dấu runtime PASS vì disposable runtime không khởi động hoàn tất.

## Contract đã xác minh

- `@nocobase/app-plugin-ai-employee/dist/server/ai/index.d.ts`: `AIResourceRegistrar.registerAIResources(ai)` gọi lần lượt `registerTools()` và `registerAIEmployees()`.
- Cùng file: `registerAIEmployees(aiEmployeeManager: AIEmployeeManager)` là hook protected của application-owned registrar.
- `@nocobase/ai-employee/dist/manager/ai-employee/types.d.ts`: `AIEmployeeManager.registerEmployee(options: AIEmployeeOptions): Promise<void>`.
- `@nocobase/ai-employee/dist/manager/ai-employee/types.d.ts`: `AIEmployeeOptions` hỗ trợ `username`, profile, `systemPrompt`, `tools`, `chatSettings`.
- `@nocobase/app-plugin-ai-employee/dist/server/ai/index.js`: built-in `AIEmployeeResources.registerAIEmployees()` cũng gọi `aiEmployeeManager.registerEmployee(employee)`.

Không sử dụng `@nocobase/ai` của NocoBase 2 và không bật `EEFeatures.knowledgeBase`.

## Thay đổi source

`packages/app-plugin-knowledge-tools/server/plugin.ts` đăng ký:

- username: `knowledge_assistant_poc`
- tool: `search_native_knowledge`, `autoCall: true`
- system prompt: chỉ trả lời từ evidence được tool trả về, từ chối khi không có evidence và không tự tạo document/version.
- tool vẫn tạo `KnowledgeReader` từ `ctx.actor` và `ctx.state.sessionId`; không hardcode user hoặc nâng quyền.

## Validation

- Plugin typecheck: PASS.
- Plugin build: PASS.
- Disposable compose project/database/volumes: đã tạo và đã cleanup.
- Runtime employee list, non-root execution, tool trace và evidence response: NOT RUN.

Lý do: disposable container phải cài khoảng 1.600 package; npm gặp `UND_ERR_SOCKET` khi tải `mermaid-12.4.1.tgz`, nên application chưa đạt HTTP readiness. Không thay đổi runtime hiện hữu, database `nocobase_v3` hoặc production routing.

## Trạng thái gate

| Gate | Status |
|---|---|
| Public AI Employee registration contract | PASS |
| Plugin typecheck/build | PASS |
| Disposable runtime boot | BLOCKED — npm network download |
| Employee visible in runtime | NOT_VERIFIED |
| Non-root tool invocation | NOT_VERIFIED |
| Native Knowledge evidence response | NOT_VERIFIED |

Cần retry khi npm registry/container network ổn định hoặc cung cấp pnpm store cache đầy đủ; sau đó mới chạy runtime verification và không được suy diễn PASS từ kết quả source/build.
