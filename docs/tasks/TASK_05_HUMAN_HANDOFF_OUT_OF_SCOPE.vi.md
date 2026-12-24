**Đã triển khai (2026-12-25)**, vượt phạm vi "chỉ nghiên cứu" ban đầu theo yêu cầu kế tiếp của user: migration `202612250001_add_human_handoff_state.ts`; `evaluateHumanHandoff`/`confirmHumanHandoff` + tool `confirm_human_handoff` trong `plugin.ts` (test trong `tests/knowledge-tools-campus-context.test.ts`); `performChatwootHandoff` trong `app-plugin-chatwoot-bridge/server/human-handoff.ts`; nhánh quyết định + override reply trong `execute.ts`; guard `aiHandedOff` trong webhook (`app-plugin-chatwoot-bridge/server/plugin.ts`); `confirm_human_handoff` đã bật trong `skillSettings` và prompt `about` (mục 8) của `ai_assistant_service` trên live app. 3 điểm "Mở" bên dưới (team id thật, cơ chế reset, xác nhận path API Chatwoot) **vẫn chưa được xác nhận/kiểm thử thật** — `performChatwootHandoff` chưa được gọi tới Chatwoot thật lần nào.

# Task 5 — Handoff cho nhân viên Chatwoot khi hỏi về campus ngoài phạm vi

**Package:** `app-plugin-chatwoot-bridge` (migration + Chatwoot assignment/status API), `app-plugin-knowledge-tools` (truy vấn "đã từng trả lời chưa"), `workflows/chatwoot-ai-response` (chèn nhánh quyết định trước `agent.invoke`)

Nguồn: `docs/raw.md` (note của user, 2026-12-25). Yêu cầu gốc: "Chỉ nghiên cứu và tạo task, chưa code hay commit."

## Hiện trạng

`autoSelectExplicitCampus` (`packages/app-plugin-knowledge-tools/server/plugin.ts:409-456`) đã giải quyết đúng phần khó nhất mà user đặt ra ("nghiên cứu thêm có thể phân biệt được đó là câu hỏi để chốt cơ sở hay không, vd cần biết thông tin về chi nhánh Quận 6 -> chốt cơ sở vẫn là quận 6"): hàm match tên/mã campus trên **toàn bộ campus đang active của Organization** (`allActive`, dòng 418, 424-428) trước, sau đó mới kiểm tra campus đó có nằm trong `allowedCampusIds` của integration hay không (`isAllowed`, dòng 431). Nhờ vậy, một câu hỏi nhắc đúng tên một campus có thật nhưng ngoài phạm vi (ví dụ campus "Quận 6" tồn tại trong DB nhưng không có trong `allowedCampusIds` của integration) vẫn được nhận diện chính xác là *đã chốt* campus đó — trả về `status: 'OUT_OF_SCOPE'` kèm `campus: {id, name, code}` (dòng 453) — chứ không bị gộp chung với trường hợp không chốt được campus nào (`NO_MATCH`).

Vấn đề: tín hiệu `OUT_OF_SCOPE` này **hiện không được dùng ở đâu cả**. `execute.ts:153-159` gọi `autoSelectExplicitCampus` chỉ để lấy tác dụng phụ (xoá `activeCampusId`, ghi `campusContextChangeLog`) — giá trị trả về bị bỏ qua hoàn toàn; `agent.invoke()` vẫn luôn được gọi ngay sau đó (dòng 187), model vẫn luôn tự soạn câu trả lời (và theo Task 4, bị buộc trả lời "chưa có thông tin" một cách chung chung), không có khái niệm "silent" hay "handoff cho người" nào tồn tại trong toàn bộ pipeline (đã `grep` xác nhận không có `handoff`/`escalat`/`assign` nào trong `app-plugin-chatwoot-bridge`, `app-plugin-knowledge-tools`, `workflows/chatwoot-ai-response`).

Chatwoot outbound hiện chỉ có đúng một thao tác: gửi tin nhắn (`POST /api/v1/accounts/:accountId/conversations/:conversationId/messages`, `execute.ts:229-245`, dùng `integration.chatwootApiTokenEncrypted` giải mã qua `decryptSecret`). Không có field cấu hình nào cho team/agent nhận handoff trên `chatwootIntegrations` (schema đầy đủ: `database/migrations/202612220001_create_chatwoot_bridge.ts`), và `chatwootConversationContexts` (`database/migrations/202612230001_add_integration_campus_context.ts`) chưa có field nào để nhớ trạng thái "đã hỏi khách có muốn gặp nhân viên chưa" hay "đã handoff chưa".

## Goal

Khi `autoSelectExplicitCampus` trả về `OUT_OF_SCOPE` cho một turn (khách hỏi đúng một campus có thật nhưng ngoài phạm vi được phép tư vấn):

1. **Nếu AI Employee chưa từng gửi thành công bất kỳ tin nhắn nào trong conversation này** (chưa có `socialEvents` nào của conversation này có `outboundStatus = 'sent'`): không trả lời gì cả (không gọi `agent.invoke`, không gửi tin nhắn Chatwoot nào), chỉ thực hiện handoff (gán conversation cho team/người phụ trách trong Chatwoot) để nhân viên con người tiếp nhận.
2. **Nếu đã từng gửi ít nhất một tin nhắn trước đó**: gửi đúng câu đã chốt sẵn — "em không có thông tin để tư vấn cơ sở này, anh/chị có muốn gặp nhân viên tư vấn không ạ?" — và chờ phản hồi của khách ở turn kế tiếp.
3. Khi khách xác nhận muốn gặp nhân viên (ở turn kế tiếp, trong trạng thái đang chờ xác nhận): thực hiện handoff, trả lời đúng câu đã chốt sẵn — "đã chuyển thông tin cho nhân viên, vui lòng chờ giây lát" — và từ đó về sau AI không tự động trả lời tiếp trong conversation này nữa (một người đã tiếp quản).
4. Không dùng danh sách từ khoá hardcode để nhận biết "khách đồng ý/từ chối gặp nhân viên" — việc này cần hiểu ngôn ngữ tự nhiên, không phải so khớp chuỗi cố định.

## Solution (ngắn gọn)

- **Migration mới** trong `app-plugin-chatwoot-bridge`:
  - `chatwootIntegrations`: thêm `handoffTeamId` (integer, nullable) — id team Chatwoot nhận handoff cho integration này; để trống thì handoff chỉ cần `toggle_status -> open` + bỏ assignee (`assignee_id: null`) để conversation hiện trong hàng đợi "chưa ai nhận" thay vì gán nhầm team.
  - `chatwootConversationContexts`: thêm `awaitingHandoffConfirmation` (boolean, default false) và `aiHandedOff` (boolean, default false).
- **`app-plugin-chatwoot-bridge`**: thêm hàm dùng chung `performChatwootHandoff(integration, event)` gọi Chatwoot API bằng đúng pattern `fetch` + `decryptSecret` đã có ở `execute.ts:229-245` (tái dùng, không phát minh cơ chế secret mới): `POST .../toggle_status {status:'open'}`, rồi `POST .../assignments {team_id: handoffTeamId}` nếu có cấu hình, kèm `POST .../labels {labels:['ai-handoff']}` để nhân viên lọc được (cần xác nhận lại đúng path API theo version Chatwoot đang chạy trước khi code).
- **`execute.ts`**: sau khi gọi `autoSelectExplicitCampus` (dòng 153-159), rẽ nhánh theo kết quả **trước** khi gọi `factory.createAIEmployee`/`agent.invoke`:
  - `status === 'OUT_OF_SCOPE'` và context chưa `awaitingHandoffConfirmation`:
    - Đếm `socialEvents` cũ của conversation có `outboundStatus = 'sent'` (filter theo `integrationId` + `conversationId`). Bằng 0 → gọi `performChatwootHandoff`, `persist({status:'handed_off', outboundStatus:'suppressed'})`, **return sớm, không gửi gì** (`agent.invoke` không được gọi).
    - Khác 0 → gửi thẳng câu chốt sẵn #1 qua đúng `fetch` outbound hiện có (không qua `agent.invoke`, vì đây là câu kịch bản cố định, không cần model soạn), set `awaitingHandoffConfirmation = true` trên context, `persist({aiResponse: <câu chốt #1>, status:'completed', outboundStatus:'sent'})`, return sớm.
  - Context đang `awaitingHandoffConfirmation = true` (bất kể status campus turn này là gì): đây là lượt trả lời cho câu hỏi "có muốn gặp nhân viên không". Không hardcode từ khoá yes/no — gọi một lượt model **hẹp, tách biệt khỏi agent turn thường** (cùng runtime `factory`/`agent`, nhưng chỉ hỏi model phân loại câu trả lời của khách thành "đồng ý" / "từ chối" / "không rõ" dựa trên đúng câu hỏi vừa gửi, không cấp tool, không cấp knowledge) để quyết định; `allMatches` kiểu rõ ràng, không suy luận regex. Theo kết quả:
    - "đồng ý": `performChatwootHandoff`, set `awaitingHandoffConfirmation=false, aiHandedOff=true`, gửi thẳng câu chốt sẵn #2, return sớm.
    - "từ chối": set `awaitingHandoffConfirmation=false`, tiếp tục luồng bình thường (gọi `agent.invoke` như cũ) cho đúng turn này.
    - "không rõ": giữ nguyên `awaitingHandoffConfirmation=true`, vẫn tiếp tục `agent.invoke` bình thường để model tự xử lý turn này (tránh treo khách).
- **Webhook** (`app-plugin-chatwoot-bridge/server/plugin.ts`): trước khi `workflow.trigger(...)` (dòng ~170), nếu context của conversation đã có `aiHandedOff = true` thì bỏ qua, không trigger workflow nữa — một người đã tiếp quản, AI im lặng vĩnh viễn cho tới khi có cơ chế reset thủ công (chưa thiết kế trong task này — cần xác nhận với user có cần UI/endpoint "mở lại AI cho conversation" hay không).
- Test mới: cả 2 nhánh (`handed_off` câm lặng khi chưa từng trả lời; câu chốt #1 → chờ xác nhận → câu chốt #2 khi đồng ý) cho `autoSelectExplicitCampus`/`execute.ts`, dùng fake Chatwoot client để không gọi API thật.

## Addendum (từ `docs/raw.md`, thêm sau khi task đã viết): công khai tổng số cơ sở thực tế

Note gốc: "có 6 cơ sở active, được phép tư vấn 5 cơ sở, lúc này cần trả lời danh sách cơ sở là 6, nhưng báo rằng chỉ được quyền tư vấn 5." Trước đây `select_active_campus` với `intentType: 'inquire_area'` (Task 3, đã triển khai) chỉ trả về đúng danh sách campus **trong phạm vi** (`allowedCampusIds`) khi liệt kê chung chung — khách hỏi "có bao nhiêu cơ sở" sẽ không bao giờ biết tổ chức thực có nhiều hơn. Đã sửa `selectActiveCampusCore` (`plugin.ts`): khi không narrow theo tên cụ thể, trả về **toàn bộ** campus active của Organization, mỗi item kèm `advisoryScope: 'allowed' | 'out_of_scope'`, cùng `totalActiveCount`/`allowedCount`. Prompt (`about`, mục 4) yêu cầu model nêu đúng tổng số thật và công khai việc chỉ tư vấn được một phần. Test: `tests/knowledge-tools-campus-context.test.ts` ("reports the true organization-wide total...").

## Mở (cần user xác nhận trước khi code)

- Có cần cơ chế thủ công để nhân viên "trả lại AI" một conversation đã `aiHandedOff = true` hay không, và nếu có thì ai được phép làm (role nào) — task này chưa thiết kế UI/endpoint đó.
- Xác nhận đúng path/payload API Chatwoot (`toggle_status`, `assignments`, `labels`) theo version Chatwoot đang chạy trong `docker-compose` của dự án trước khi code thật.

## Quyết định (2026-12-25): không cấu hình `handoffTeamId` thì vẫn tiến hành handoff

Đã hỏi user: nếu một integration không cấu hình `handoffTeamId`, có nên vẫn tiến hành handoff (chỉ `toggle_status -> open`, không assign ai) hay chặn lại/báo lỗi? User chốt: **vẫn tiến hành như hiện tại (không chặn)**, với lý do và hệ quả được user nêu rõ, ghi lại nguyên văn để không ai hiểu nhầm là một thiếu sót kỹ thuật:

- Rủi ro "handoff mà không ai bên Chatwoot phụ trách" (conversation chỉ nằm trong hàng đợi "chưa ai nhận", không có notification nào được gửi) **không thuộc trách nhiệm xử lý của hệ thống này** — đây là lựa chọn vận hành có chủ đích của user, không phải lỗi bỏ sót.
- Khách hàng có thể đang theo dõi/trao đổi trên các hệ thống khác của họ, không nhất thiết 100% qua Chatwoot — nên việc "im lặng" phía AI khi đã handoff không đồng nghĩa khách hàng mất liên lạc hoàn toàn.
- Hệ quả: `handoffTeamId` chỉ nên được xem là một *cải thiện độ tin cậy* (khi cấu hình, nhân viên nhận được thông báo chủ động), không phải điều kiện bắt buộc để handoff "hợp lệ".

**Đã thêm UI cấu hình** `handoffTeamId` ngay trong trang quản trị Chatwoot Integrations (`client/integration-page.tsx`, field "Handoff Chatwoot Team ID (optional)"), cùng coercion số ở 2 handler `chatwootBridge:integrationCreate`/`integrationUpdate` (`server/plugin.ts`) — không cần sửa gì ở `performChatwootHandoff` (logic fallback giữ nguyên như đã viết).

## Điều tra (2026-12-25): conversation `37f28413-...` tưởng như đã handoff nhưng DB không ghi nhận gì

User quan sát một conversation Chatwoot thật (session `37f28413-f9e7-4b5d-96ec-4cdf55177258`, Chatwoot conversation id 47, integration id 1) mà câu trả lời của bot ("Dạ, em đã ghi nhận yêu cầu của Anh/Chị. Nhân viên tư vấn sẽ sớm liên hệ trực tiếp...") *nghe như* một xác nhận handoff, nhưng kiểm tra `chatwootConversationContexts` không thấy `awaitingHandoffConfirmation`/`aiHandedOff` nào được set, và `campus_context_change_log` không có entry OUT_OF_SCOPE nào.

**Root cause xác nhận được**: `resolveInScopeCampuses`'s `brandFilter` áp điều kiện `integration.brandId` **vô điều kiện**, bất kể tham số `applyAllowedCampusScope`. Vì integration 1 có `brandId=1` (brand "Small Wonder"), cả truy vấn "scoped" lẫn truy vấn "toàn bộ campus active của Organization" (`applyAllowedCampusScope=false`, dùng để trả lời câu "cơ sở này có tồn tại không, bất kể phạm vi") đều chỉ thấy campus thuộc brand 1. Campus "Nhà Bè" (id=7) thuộc brand 2 ("Test B") — **cùng Organization** nhưng khác brand — nên hoàn toàn vô hình với `autoSelectExplicitCampus`, kể cả bước "campus này có thật không". Khi khách hỏi về Nhà Bè, kết quả là `NO_MATCH` (không phải `OUT_OF_SCOPE`), nên `evaluateHumanHandoff` không bao giờ chạy — câu trả lời "đã ghi nhận... nhân viên sẽ liên hệ" chỉ là văn bản model tự soạn, không có tool call hay state change nào đứng sau.

**Quyết định của user**: mở rộng việc nhận diện "campus có tồn tại hay không" theo **toàn bộ Organization** (không chỉ brand của integration), để một campus thuộc brand khác cùng tổ chức vẫn được coi là có thật → kích hoạt đúng luồng handoff (OUT_OF_SCOPE) thay vì rơi vào NO_MATCH. Danh sách campus **được phép tư vấn/gợi ý** (`scoped`, dùng cho `select_active_campus`/`allowedCampusIds`) vẫn giữ nguyên chỉ trong brand của integration — không đổi.

Đồng thời user yêu cầu thêm: với trường hợp khách hỏi về một địa điểm/chủ đề **thực sự không tồn tại** ở bất kỳ brand nào (NO_MATCH thật, sau khi đã mở rộng theo Organization), AI **không được** tự do trả lời bằng kiến thức ngoài — phải nói "chưa có thông tin" và hỏi khách có muốn chuyển sang nhân viên không; nếu khách xác nhận thì mới handoff.

### Thay đổi

- **`resolveInScopeCampuses`** (`app-plugin-knowledge-tools/server/plugin.ts`): điều kiện `brandId` trong `brandFilter` giờ chỉ áp dụng khi `applyAllowedCampusScope === true`. Khi `false` (truy vấn "toàn bộ active của Organization"), không còn giới hạn theo brand — sửa đúng gốc rễ cho cả `autoSelectExplicitCampus`'s OUT_OF_SCOPE lẫn `totalActiveCount` của Addendum phía trên (vốn cũng bị ảnh hưởng bởi cùng một bug, nên trước đây tổng số cơ sở công khai cho khách cũng chưa thật sự tính đúng toàn Organization).
- **Tool mới `offer_human_handoff`** (không tham số): model gọi đúng một lần, trong chính lượt đang chuẩn bị trả lời câu fallback "chưa có thông tin" (mục 3 của `about`), để hệ thống set `awaitingHandoffConfirmation=true`. Không dùng danh sách từ khoá để tự động phát hiện "khách đang hỏi về một nơi không tồn tại" — việc này giao hẳn cho model phán đoán (nhất quán với nguyên tắc "không hardcode" đã áp dụng cho `confirm_human_handoff`), tool chỉ ghi nhận state. Câu trả lời cố định mục 3 được đổi đuôi thành "...Anh/Chị có muốn gặp nhân viên tư vấn không ạ?" — trùng với đuôi câu của `HANDOFF_OFFER_REPLY` (case OUT_OF_SCOPE) nên quy tắc 8 (nhận diện lượt trả lời kế tiếp của khách để gọi `confirm_human_handoff`) tự động bao phủ luôn trường hợp mới, không cần sửa.
- **`execute.ts`**: safety-net "xoá `awaitingHandoffConfirmation` còn treo sau 1 lượt" trước đây xoá vô điều kiện bất cứ khi nào cờ này còn `true` sau `agent.invoke()` — nếu không sửa, nó sẽ xoá luôn cờ mà chính lượt này vừa set qua `offer_human_handoff`, trước khi khách kịp trả lời. Đã thêm bước đọc `awaitingHandoffConfirmation` **trước** khi gọi `agent.invoke()`; safety-net giờ chỉ xoá khi cờ đã `true` từ trước lượt này (treo từ lượt trước, model không xử lý) — cờ mới set trong chính lượt này được giữ nguyên để lượt kế tiếp của khách xác nhận/từ chối.
- Test mới trong `tests/knowledge-tools-campus-context.test.ts`: campus thuộc brand khác cùng Organization được nhận diện OUT_OF_SCOPE (không phải NO_MATCH); `totalActiveCount` cập nhật đúng khi có campus khác brand; 3 test cho `offer_human_handoff` (set cờ, no-op khi đã đang chờ, từ chối khi đã handoff).
