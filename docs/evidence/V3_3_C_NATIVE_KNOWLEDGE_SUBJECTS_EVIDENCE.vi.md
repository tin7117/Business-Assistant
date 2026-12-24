# V3.3-C — Native Knowledge user/role subjects

## Kết luận

Đã triển khai source integration với Native Knowledge subject contract. Runtime disposable verification: `BLOCKED` do lỗi tải package npm của disposable container; chưa sửa hoặc restart runtime hiện hữu.

## Source contract đã xác minh

NocoBase Knowledge 3 export `KnowledgeSubjectProvider` trong `@nocobase/app-plugin-knowledge/dist/server/services/subjects.d.ts` và `Knowledge.registerSubjectProvider()` trong `services/knowledge.d.ts`.

Provider phải cung cấp `search`, `describe`, `subjectsOf`; Knowledge plugin không tự biết user, role hay group của application.

## Implementation

`app-plugin-organization-foundation/server/knowledge-access.ts` đăng ký:

- `user`: đọc collection native `user`, tìm theo username/email và mô tả label/hint.
- `role`: đọc collection native `authorizationPermissionSets`, hiển thị title/key.
- User membership: đọc native `authorizationPermissionSetAssignments` và trả các Permission Set key mà user được assign.
- Unknown principal: trả rỗng, không cấp quyền.

Không tạo collection ACL mới, không sửa NocoBase Core, không hardcode user/role/brand/campus.

## Validation

- Typecheck Foundation plugin: PASS.
- Build Foundation plugin: PASS.
- Disposable runtime: BLOCKED khi cài dependency container; npm gặp `UND_ERR_SOCKET` tải `mermaid-12.4.1.tgz`.
- UI picker `Add people, roles...`: NOT_VERIFIED trên disposable runtime.
- Save/reload permission entry: NOT_VERIFIED.
- Allow/deny search bằng user thật: NOT_VERIFIED.

## Bước tiếp theo

Retry disposable runtime khi npm registry/container network ổn định, sau đó kiểm tra modal permissions và search bằng non-root user. Không đánh dấu ACL PASS chỉ từ typecheck/build.
