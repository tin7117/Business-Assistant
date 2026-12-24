# R3-B1 — V2 Chatwoot Flow Preservation Investigation

Ngày kiểm tra: 2026-12-22. Nguồn V2: `/mnt/nvme/projects/Business-System/plugins/nocobase-chatwoot-bridge`. Nguồn V3: `Business-Assistant` tại HEAD `92756f7`.

## Kết luận kiến trúc

Luồng nên được giữ ở mức kiến trúc: `Chatwoot -> Gateway/Bridge inbound -> social_events -> native workflow or verified server adapter -> V3 AI Employee -> grounding decision -> Bridge outbound -> Chatwoot`. Không thể tái sử dụng nguyên code V2 cho AI invocation vì V2 phụ thuộc `@nocobase/plugin-ai`, hardcode `userId || 2` và tự dựng execution context.

## V2 component inventory

| Thành phần | Source evidence | Phân loại | Kết luận |
|---|---|---|---|
| Webhook path normalization | `plugins/nocobase-chatwoot-bridge/src/server/plugin.ts`, `beforeLoad()` | ADAPT_FOR_V3 | Có thể giữ ý tưởng hỗ trợ `:inbound` và `/inbound/<token>`, nhưng route phải tuân HTTP/API contract của V3. |
| HMAC webhook | `verifySignature()` và nhánh `authenticationMode === 'hmac'` | ADAPT_FOR_V3 | Giữ HMAC/raw-body/timestamp nếu Chatwoot runtime thực tế cung cấp contract này; cần kiểm tra traffic thật trước khi bật. |
| Path token | `verifyToken()` và `path_token` branch | ADAPT_FOR_V3 | Chỉ dùng cho integration được cấu hình explicit; constant-time compare và account/inbox binding phải giữ. |
| Account/inbox mapping | `chatwoot_integrations` lookup với enabled + account + inbox | REUSE_CONCEPT | Giữ mapping động, không hardcode account/inbox. Schema phải được đánh giá lại trên V3. |
| Inbound filtering | `message_created`, `incoming`, private/bot filtering | REUSE_CONCEPT | Giữ các điều kiện lọc, kiểm tra payload Chatwoot thực tế. |
| Conversation eligibility/takeover | Conversation API lookup, assignee/status/message history checks | ADAPT_FOR_V3 | Giữ ở transport safety layer; không để LLM quyết định takeover. |
| Inbound idempotency | `social_events.externalEventId` read-before-create + unique migration + unique violation handling | ADAPT_FOR_V3 | V3 cần collection native và DB unique constraint; atomic insert là nguồn sự thật, không dựa riêng read-before-create. |
| Workflow dispatch | Tạo `social_events`, dựa vào Collection Event Workflow | REPLACE_WITH_NATIVE_V3 | Chưa có bằng chứng runtime V3 trong task này rằng create event chắc chắn dispatch workflow với actor đúng. Cần POC riêng. |
| `chatwoot_ai_session` instruction | `beforeLoad()` đăng ký custom instruction | REMOVE | Đây là legacy instruction; dùng `@nocobase/plugin-ai`, hardcoded fallback user 2, tự dựng `ctx`, không hợp contract V3. |
| AI invocation | `new AIEmployee({ ctx, employee, sessionId, model, legacy })` | REPLACE_WITH_NATIVE_V3 | Dùng `AgentServiceFactory.createAIEmployee({ actor, state, runtime })` và `AgentService.invoke()`; actor phải đến từ trusted server context. |
| Advisory lock | `pg_advisory_xact_lock(hashtextextended(sessionId, 0))` | ADAPT_FOR_V3 | Cơ chế phù hợp để serialize cùng session, nhưng phải đặt trong adapter V3 và không giữ transaction DB quá lâu nếu contract runtime không hỗ trợ. |
| Outbound destination binding | So sánh caller IDs với `social_events` đã claim | REUSE_CONCEPT | Giữ strict binding account/inbox/conversation/integration từ ledger, không tin caller payload. |
| Outbound claim | Transaction row lock + `sending/processed/uncertain` | ADAPT_FOR_V3 | Giữ state machine và không tự retry uncertain; cần V3 collection/API implementation. |
| Chatwoot Message API | POST `/api/v1/accounts/{account}/conversations/{conversation}/messages` | REUSE_CONCEPT | Giữ adapter với timeout, token từ secret reference và không log credential/message. |
| Human takeover | Conversation status/assignee/new human reply | REUSE_CONCEPT | Giữ recheck ngay trước send; `pending` và `open` hợp lệ nếu không có human takeover theo policy hiện hành. |
| Outbound auth | `X-Gateway-Secret` | ADAPT_FOR_V3 | Nếu Bridge nằm trong NocoBase plugin, thay bằng authenticated internal route/secret reference theo V3 contract; không public allow tùy tiện. |

## V2 safety findings

V2 đã có các điểm đáng giữ: HMAC hoặc path-token authentication, account/inbox resolution động, lọc incoming messages, duplicate identity `account:inbox:message:event`, unique constraint migration, destination binding, human takeover recheck, transactional outbound claim và trạng thái `uncertain` không tự retry.

V2 có các điểm không được port: `@nocobase/plugin-ai`, `userId || 2`, username fallback, tự dựng `ctx.auth`, role lookup legacy, `legacy` flag của AI Employee V2 và việc cấp public ACL cho reply. Đây là các compatibility hazards trên V3.

## V3 native invocation evidence

Installed V3 declarations tại `src/nocobase/node_modules/.pnpm/@nocobase+app-plugin-ai-employee@3.0.0-beta.1*/node_modules/@nocobase/app-plugin-ai-employee/dist/server/agent/service/agent-service-factory.d.ts` xác nhận:

```ts
createAIEmployee({ username, state, actor, runtime }): Promise<AgentService>
```

`AgentService` tại `.../agent-service.d.ts` xác nhận `invoke()`, `stream()`, `resumeInvoke()` và `forkInvoke()`. `Actor` tại `.../server/types.d.ts` yêu cầu `id`, `roles`, `isRoot` và tùy chọn `locale`/`scope`.

Điều này xác nhận native V3 có server-side invocation contract, nhưng chưa chứng minh trong investigation này rằng một NocoBase Collection Event Workflow có thể gọi trực tiếp factory với actor thực và chuyển output sang node tiếp theo. Không được suy diễn từ type declaration thành runtime PASS.

## Workflow capability matrix

| Capability | Status | Evidence |
|---|---|---|
| Create `social_events` as normal V3 collection | SOURCE_PLAUSIBLE | V3 database/repository APIs are available; no schema or migration was created in this investigation. |
| DB-enforced inbound uniqueness | SOURCE_PLAUSIBLE | V2 migration proves required index shape; V3 must use its own immutable migration and native DB contract. |
| Collection event dispatch after create | NOT_VERIFIED | No runtime test was run and no V3 source contract was captured that proves the exact trigger/transaction behavior. |
| Workflow invokes V3 AI Employee with real actor | NOT_VERIFIED | Native factory contract exists; Workflow integration to that factory is not proven. |
| Workflow receives structured AI output | NOT_VERIFIED | No V3 runtime execution or output contract was captured. |
| Workflow updates `social_events` atomically | NOT_VERIFIED | Requires runtime transaction/lifecycle test. |
| Workflow calls outbound adapter after grounding gate | BLOCKED_BY_R3_A | Existing R3-A evidence says evidence trace and fail-closed decision gate are incomplete. |
| Workflow retry/timeout semantics | NOT_VERIFIED | Must be tested before enabling customer-facing processing. |

## `social_events` compatibility

The minimum V3 candidate should retain only integration reference, external event identity, Chatwoot account/inbox/conversation/message identifiers, inbound content metadata, processing state, correlation/execution references, outbound message reference, timestamps and reconciliation error state. It must have a database-enforced unique constraint on the stable external event identity. V2 fields must not be copied without checking whether V3 repository and workflow APIs need them.

Recommended states are `received`, `processing`, `processed`, `failed`, `uncertain`, and `handed_off`, but the final state machine requires a V3 implementation decision and tests. An uncertain Chatwoot send must never be automatically retried without reconciliation.

## Gateway reuse assessment

The V2 Gateway implementation is a strong behavioral reference for transport and delivery safety, not a drop-in V3 dependency. Reuse the conceptual boundaries and focused algorithms; reimplement the V3 boundary using supported NocoBase 3 route, authentication, repository and AI Employee contracts. Do not restore Plugin Core, `businessSystem:*` actions or the V2 custom AI dispatcher.

## Architecture options

### Option A — Preferred

`Gateway -> social_events -> native Collection Event Workflow -> V3 AI Employee -> grounding decision -> outbound adapter`.

This has the smallest operational surface if V3 Workflow can be runtime-proven to dispatch, preserve a real actor and expose a safe structured result. It is currently `NOT_VERIFIED`, not implementation-ready.

### Option B — Minimal fallback

`Gateway -> social_events -> small V3 server-side dispatcher -> AgentServiceFactory -> AI Employee -> grounding decision -> outbound adapter`.

Use only if Option A fails a verified native capability. The dispatcher must accept only a server-created binding, derive actor from trusted integration configuration, use the V3 factory, keep the advisory/session lock and event ledger, and expose no generic user/principal impersonation API.

### Option C — New integration adapter

Not recommended. It duplicates the already-proven V2 transport and delivery responsibilities and should be considered only if the existing Gateway cannot be isolated or its authentication contract is incompatible with the deployed Chatwoot version. No evidence currently requires Option C.

## Recommended checkpoints

1. Prove V3 `social_events` collection creation, unique reservation and Collection Event Workflow dispatch on disposable data.
2. Prove V3 workflow-to-AI invocation with a real non-root actor and structured output, without Chatwoot outbound.
3. Close R3-A blockers: dynamic Space policy, default Space isolation, server-side evidence trace and backend fail-closed no-evidence decision.
4. Implement a V3 transport adapter reusing V2 inbound validation, idempotency and outbound claim behavior.
5. Run controlled test-inbox matrix: invalid auth, duplicate/concurrent inbound, bot/outgoing filtering, missing/disabled integration, authorized/unauthorized Knowledge, human takeover and uncertain Chatwoot delivery.
6. Request explicit owner approval before enabling outbound or changing a live Chatwoot webhook.

## Final decision

`R3_B1_INVESTIGATION = PASS_WITH_IMPLEMENTATION_BLOCKERS`.

Option A is the preferred target architecture. Option B is the minimal fallback if native Workflow cannot provide the verified actor/output lifecycle. No implementation, deployment, database migration or Chatwoot routing change was made by this investigation.
