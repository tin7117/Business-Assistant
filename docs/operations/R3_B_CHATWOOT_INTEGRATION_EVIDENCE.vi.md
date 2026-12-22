# R3-B Chatwoot Integration Evidence

Ngày kiểm tra: 2026-12-22. Branch: `feature/v3-runtime-bootstrap`. Baseline: `92756f7`.

## Verified baseline

R3-B1 investigation added the V2 inventory and V3 comparison in `docs/architecture/R3_B_V2_FLOW_PRESERVATION_INVESTIGATION.vi.md`. The V2 gateway is a behavioral reference only; its legacy AI instruction is explicitly excluded from V3.

- Runtime composition dùng `@nocobase/app-plugin-ai-employee`, không dùng `@nocobase/plugin-ai` hoặc `@nocobase/app-plugin-agents`.
- Custom tool `search_native_knowledge` và employee `ai_assistant_service` đang được đăng ký trong `src/nocobase/packages/app-plugin-knowledge-tools/server/plugin.ts` bằng `defineTools`, `AIResourceRegistrar` và `registerAIEmployees()`.
- Native invocation contract đã xác minh trong `@nocobase/app-plugin-ai-employee`: `AgentServiceFactory.createAIEmployee({ username, state, actor, runtime })` trả về `AgentService`; `AgentService.invoke()` nhận `AgentInvokeRequest` và chạy dưới `Actor` được truyền vào.
- `Actor` native gồm `id`, `roles`, `isRoot`, `locale` và `scope`. Không có contract cho phép lấy actor từ Chatwoot payload; integration phải bind actor ở server-side.
- Không tìm thấy Chatwoot adapter, webhook route, integration mapping hoặc outbound Message API adapter trong source hiện tại.
- `docs/operations/R3_A_AGENT_AUTH_GROUNDING_GATE_EVIDENCE.vi.md` đang kết luận `R3_A_AGENT_AUTH_GROUNDING_GATE = BLOCKED`.

## Security blockers before R3-B

1. Native Knowledge scope hiện chưa đạt fail-closed: báo cáo R3-A ghi nhận `default` Space vẫn có thể được đọc khi actor có Permission Set assignment.
2. Space policy còn phụ thuộc `smallWonderRefs` hard-coded; chưa có policy động chỉ dựa trên Space Binding.
3. Retrieval chạy trong tool call nhưng chưa có evidence trace bắt buộc gắn với `requestId`/`turnId` để outbound guard kiểm chứng.
4. Khi không có evidence, tool trả về danh sách rỗng và system prompt chỉ yêu cầu model từ chối; chưa có backend decision gate chặn business answer không có evidence.
5. Chưa có runtime matrix chứng minh non-root actor: allowed Space, parent Space, sibling Space, default Space, folder inheritance và article revoke.

## R3-B status

`BLOCKED_NATIVE_AGENT_INVOCATION`: invocation API tồn tại và đã xác minh ở source, nhưng chưa có một server-side Chatwoot binding hợp lệ để cung cấp actor thực, integration chưa tồn tại, và grounding/authorization gates chưa PASS. Không bật outbound, không tạo webhook route giả, không dùng actor giả hoặc Root/Admin để thay thế kiểm thử.

## Required next steps

1. Hoàn tất R3-A: loại default khỏi grounding scope, bỏ policy hard-coded, thêm evidence decision gate và chạy non-root runtime matrix.
2. Chốt một native server-side binding cho actor được phép xử lý từng integration; actor không được lấy từ webhook payload.
3. Sau đó mới triển khai Chatwoot adapter tối thiểu: authenticated inbound, dynamic account/inbox mapping, idempotency, human takeover check và outbound adapter disabled-by-default.
4. Chỉ bật outbound sau khi test inbox đạt đầy đủ acceptance matrix và owner phê duyệt.

## Validation performed

- Branch/HEAD/working tree: verified.
- Installed AI Employee declarations and implementation: verified.
- Existing tool registration source: verified.
- Existing Chatwoot integration source: not present.
- Runtime Chatwoot E2E: NOT RUN because the security gates and adapter contract are blocked.
- Production deployment/outbound: NOT RUN.

## Implementation update

Đã triển khai nền tảng inbound độc lập tại `src/nocobase/packages/app-plugin-chatwoot-bridge/`: migration native cho `chatwoot_integrations` và `social_events`, mapping account/inbox động, HMAC webhook verification, lọc incoming message, external event identity ổn định, unique reservation chống duplicate và repository inspection có authentication. Plugin đã được đăng ký trong `src/nocobase/server/plugins.ts` và lockfile đã đồng bộ.

Evidence Development: backup `nocobase_v3` PASS tại `/mnt/nvme/backups/business-assistant/postgres-20261221T175459Z`; image `business-assistant:nocobase3-r3b` đã build và chạy; physical tables `chatwoot_integrations` và `social_events` tồn tại; NocoBase healthy. Request inbound không có authentication trả HTTP 401. Không gửi message Chatwoot nào.

Route inbound hiện vẫn bị application authentication boundary chặn trước khi đến HMAC handler. Vì vậy Chatwoot chưa thể gửi webhook trực tiếp qua route này cho đến khi xác minh public-route authentication contract của NocoBase V3. Đây là blocker route contract cụ thể; implementation hiện trạng là `INBOUND_FOUNDATION_PARTIAL`, chưa phải R3-B PASS.

## R3-B webhook boundary fix

Source V3 `@nocobase/app-server/router/routes.d.ts` phân biệt `defineApiRoutes()` và `defineRootRoutes()`. API routes đi qua application authentication boundary; `authentication.required()` chỉ có `skip(context)` cho route-owned middleware và không cung cấp cờ public để vô hiệu hóa global API authentication. Webhook ingress đã được chuyển sang root route `POST /main/chatwootBridge:inbound`. Khi Chatwoot chạy cùng Compose network, URL phải là `http://nocobase:13000/main/chatwootBridge:inbound` (không có `/api`); integration/social event repository routes vẫn ở `/main/api/*` và bắt buộc login.

HMAC verification vẫn là cổng bắt buộc sau khi root route được match: integration phải enabled, account/inbox phải match, timestamp/signature phải hợp lệ; payload thiếu identity trả HTTP 401; outgoing/bot/private filtering chạy sau authentication. Không có secret hoặc không có integration không tạo `social_events`.

Runtime matrix sau deploy: root webhook không auth `401 Unauthorized webhook` PASS; API repository không auth `401 AUTHENTICATION_REQUIRED` PASS; runtime healthy PASS; `chatwoot_integrations` và `social_events` physical tables PASS. Valid HMAC/incoming, duplicate, outgoing/bot/private, disabled integration chưa chạy vì Development chưa có approved test integration secret; không đánh dấu PASS. Outbound vẫn disabled.
