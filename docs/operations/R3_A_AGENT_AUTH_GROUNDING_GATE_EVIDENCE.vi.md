# R3-A — Agent Invocation, Authorization và Grounding Gate

Ngày kiểm tra: 2026-12-21

## Phạm vi và runtime

Kiểm tra được thực hiện trên Business-Assistant NocoBase 3 Development runtime, database `nocobase_v3`. Không bật outbound Chatwoot và không gửi tin nhắn khách hàng trong task này.

Runtime evidence:

- Container `business-assistant-nocobase-1`: healthy.
- Application `/main/`: HTTP 200.
- Native Knowledge Spaces: 11.
- Space bindings: 11.
- Native Knowledge documents: 80.
- Permission Set assignments: 3.
- Runtime package: `business-assistant@1.0.0-beta.56`.

## Source verification

### Agent runtime

Runtime sử dụng `@nocobase/app-plugin-ai-employee`, đăng ký tại `src/nocobase/server/plugins.ts`. Không thấy `@nocobase/app-plugin-agents` trong composition hiện tại.

Custom AI Tool và AI Employee được đăng ký trong `src/nocobase/packages/app-plugin-knowledge-tools/server/plugin.ts` bằng `defineTools`, `AIResourceRegistrar`, `registerTools()` và `registerAIEmployees()`.

Tool dựng `KnowledgeReader` từ principal thực thi:

```ts
userId: String(ctx.actor.id)
```

Không có hardcode user ID và không nâng actor lên Root/Admin trong tool source.

### Native Knowledge contract

Contract từ `src/nocobase/node_modules/@nocobase/app-plugin-knowledge/dist/server/services/access.d.ts` xác nhận mọi read/search đều nhận `KnowledgeReader`, gồm `userId` và actor tùy chọn; `knowledgeAccessToken` cung cấp `space`, `inherits`, `forReader`, `title` và `names`.

Contract từ `.../dist/server/services/documents.d.ts` xác nhận `docs.search(viewer, space, query, options)` trả về `KnowledgeSearchHit[]`.

`KnowledgeSearchHit` trong `.../dist/shared/knowledge.d.ts` có các trường đã xác minh: `docId`, `kind`, `slug`, `title`, `version`, `scope`, `scopeId`, `inherited`, `headingPath`, `anchor`, `lines`, `excerpt`, `titleMatch`, `updatedAt`, `score`, `providers`, `reranked` và `explain` tùy chọn. Có relevance score dạng `number`; không có field tên `articleId` trong contract này.

## Gate results

| Gate | Result | Evidence / limitation |
|---|---|---|
| Agent plugin identified | PASS | `@nocobase/app-plugin-ai-employee` được composition và runtime package sử dụng. |
| Official custom tool registration | PASS | `defineTools` và `AIResourceRegistrar` trong `app-plugin-knowledge-tools/server/plugin.ts`. |
| Backend principal uses `ctx.actor` | SOURCE_PASS | Tool đọc `ctx.actor.id`; chưa có trace runtime độc lập chứng minh actor cụ thể của một AI execution non-root. |
| Permission Set first gate | PARTIAL | Resolver đọc `authorizationPermissionSetAssignments`; không có assignment thì deny, `root` thì manage. Chưa có runtime matrix bật/tắt dưới một non-root actor được capture trong task này. |
| Space Binding second gate | PASS_SOURCE / FAIL_SCOPE | Resolver đọc `knowledgeSpaceBindings` với `enabled=true`, `status=valid`, nhưng còn dùng `smallWonderRefs` hard-coded theo tên Brand. Đây chưa phải policy động tổng quát. |
| Campus → Brand → Organization inheritance | SOURCE_PASS | `parents` được dựng cho Brand/Campus và được trả qua resolver. Chưa có runtime access matrix đầy đủ cho Campus, parent và sibling. |
| Default Space isolation | FAIL | `forReader.access()` hiện trả `read` cho `default` khi actor có bất kỳ Permission Set assignment nào. Điều này không đáp ứng yêu cầu không lộ `default` trong grounding scope. |
| Folder root inherit | NOT_VERIFIED | Native contract có `acl()`/node permissions, nhưng chưa capture runtime result cho folder root. |
| Article read revoked | NOT_VERIFIED | Chưa chạy test revoke read trên một article synthetic/approved. |
| Retrieval evidence schema | SOURCE_PASS | `KnowledgeSearchHit[]` có `docId`, `version`, `excerpt`, `score`, scope và provider ranks. |
| Retrieval before Agent | FAIL_CURRENT_PATH | Tool gọi search bên trong AI Employee tool invocation; không có pre-LLM retrieval. |
| Evidence trace requestId/turnId | BLOCKER | Tool trả `content: hits` nhưng chưa persist/log evidence với backend `requestId`/`turnId`; outbound guard không có contract để đối chiếu evidence. |
| No-evidence fail-closed | BLOCKER | Prompt yêu cầu AI nói không thể xác minh, nhưng tool vẫn trả `{ status: 'success', content: [] }`; chưa có backend gate bắt buộc chặn business answer/outbound khi 0 evidence. |
| Chatwoot outbound disabled during test | PASS | Không thực hiện outbound Chatwoot trong task này. |

## Kết luận

`R3_A_AGENT_AUTH_GROUNDING_GATE = BLOCKED`.

Agent/tool registration và Native Knowledge search contract đã được xác minh ở source. Tuy nhiên chưa thể PASS authorization/grounding vì `default` Space còn được đọc rộng theo Permission Set, phạm vi Space còn phụ thuộc `smallWonderRefs` hard-coded, chưa có runtime non-root matrix, chưa có article ACL revoke evidence, và chưa có evidence trace/outbound fail-closed contract.

## Blockers cần xử lý trước khi bật Chatwoot outbound

1. Loại `default` khỏi grounding scope hoặc áp dụng policy rõ ràng, không cấp read mặc định cho mọi actor có Permission Set.
2. Bỏ `smallWonderRefs` hard-coded; Space Binding phải là nguồn policy duy nhất.
3. Capture evidence server-side theo request/turn và gắn với tool execution.
4. Chặn fail-closed ở backend khi không có hit hợp lệ; không chỉ dựa vào system prompt.
5. Chạy runtime matrix dưới non-root actor cho allowed Space, parent Space, sibling Space, default Space, folder inherit và revoked article.

Không bật Chatwoot outbound cho đến khi các blocker trên được nghiệm thu.

## R3-A2 security foundation audit

### Native API findings

`@nocobase/app-server` contract tại `node_modules/@nocobase/app-server/dist/router/repository-routes.d.ts` xác nhận `defineRepositoryApiRoutes` chỉ expose các action đã khai báo và áp dụng `RepositoryPolicy`. Source implementation `dist/router/repository-routes.js` ghi rõ adapter này không tự cài authentication hoặc authorization.

Native authorization có extension contract tại `@nocobase/app-plugin-authorization/dist/server/database/api.d.ts` và `@nocobase/app-plugin-authorization/dist/server/authorize-repository.d.ts`. `authz.database.authorizeRepository()` yêu cầu một Composite Resource đã được đăng ký; resource action phải trỏ tới đúng một database collection, đúng CRUD operation và có data scope hợp lệ. `createCompositeRepositoryAuthorization()` là middleware native để enforce decision và request constraint.

### Current application gap

`src/nocobase/packages/app-plugin-organization-foundation/server/plugin.ts` hiện khai báo `policy: { read: true, create: true, update: true, delete: true }` cho `organizations`, `brands`, `campuses`, `knowledgeSpaceBindings` và các repository khác. Đây là policy exposure, không phải native Permission Set enforcement. Vì vậy chưa thể tuyên bố non-root write denial hoặc record-level scope PASS.

Page routes hiện có `auth: 'required'` nhưng chưa có `authz` resource/action tương ứng cho Organization/Brand/Campus; page visibility không thay thế backend authorization.

### R3-A2 status

`R3_A2 = BLOCKED`.

Blocker chính: source contract đã có native Composite Resource và repository authorization middleware, nhưng application chưa đăng ký business operations/resources cho bốn collection và chưa bind các repository routes qua native authorization. Principal resolver cho `defineRepositoryApiRoutes` cũng là application-owned; không được tự suy ra actor hoặc hardcode user ID. Cần một implementation riêng dựa trên native `authz.database.authorizeRepository()` sau khi xác định chính xác setup hook của application authorization host.

Các phần chưa được thực hiện do blocker này:

- Không thay đổi route policy thành giả lập ACL.
- Không tạo custom membership ACL.
- Không test và không tuyên bố PASS cho non-root CRUD denial.
- Không bật Chatwoot outbound.
