# R3-C — Báo cáo AI Tools, Knowledge và Authorization

Ngày cập nhật: 23/12/2026  
Branch: `feature/v3-runtime-bootstrap`

## 1. Phạm vi

Tài liệu này tổng hợp các lỗi và quyết định đã xử lý trong luồng:

`Chatwoot/Workflow → AI Employee → native tools → Organization Structure/Knowledge`

Không sửa NocoBase Core, không tạo Knowledge engine riêng, không dùng Root để thay thế quyền của principal thực tế.

## 2. Vì sao ban đầu AI Employee không gọi được tool

### 2.1. Tool có trong registry nhưng chưa chắc có trong vòng LLM

AI Employee có hai lớp khác nhau:

1. Registry của runtime: tool đã được đăng ký bởi NocoBase hoặc plugin.
2. Effective tools của từng execution: tool được phép đưa vào context của model sau khi merge `enabledTools`, `enabledSkills`, `chatSettings` và actor authorization.

Việc thấy `dataSourceQuery` hoặc `dataSourceCounting` trong registry không chứng minh model đã nhận hoặc đã gọi chúng.

### 2.2. Skill lifecycle

Với câu hỏi structured data, execution cần nạp theo thứ tự:

1. `getSkill("data-metadata")` để xác định data source, collection và field.
2. `getSkill("data-query")` để mở hướng dẫn truy vấn.
3. `dataSourceCounting` cho số lượng.
4. `dataSourceQuery` cho danh sách hoặc chi tiết.

Trace trước đây cho thấy `getSkill` có lúc chưa được bật trong `enabledTools`; có lúc skill đã nạp nhưng model chỉ chọn `search_native_knowledge`. Vì vậy cần phân biệt:

- `TOOL_NOT_EXPOSED`: không nằm trong effective tools.
- `SKILL_NOT_LOADED`: chưa gọi `getSkill` hoặc skill không kích hoạt procedure.
- `MODEL_DID_NOT_SELECT_TOOL`: tool có mặt nhưng model không gọi.
- `TOOL_EXECUTION_FAILED`: tool được gọi nhưng authorization/schema/query lỗi.

## 3. Cấu hình AI Employee hiện tại

`ai_assistant_service` dùng:

- `enableTools: true`
- `enableSkills: true`
- Skills: `data-metadata`, `data-query`
- Tools read-only liên quan: `getCollectionNames`, `getCollectionMetadata`, `dataSourceCounting`, `dataSourceQuery`, `getSkill`, `search_native_knowledge`

System prompt phải yêu cầu model dùng native data tools cho Organization/Brand/Campus và dùng Knowledge tool riêng cho FAQ/article/policy/procedure. Prompt không được chứa số lượng hoặc dữ liệu doanh nghiệp hardcode.

## 4. Native authorization cho collection resources

Các repository được đăng ký vào native authorization catalog:

- `main.organizations`
- `main.brands`
- `main.campuses`
- `main.campus_schedules`
- `chatwootIntegrations`
- `socialEvents`

Composite resources được khai báo bằng `defineCompositeResource` với các action:

- `read`
- `create`
- `update`
- `delete`

Database permission dùng `defineDatabasePermission`, `allFields()` và `recordAccess('allRecords')` cho phần operation đã được cấp. Đây là registration của business operations; record-level scope vẫn phụ thuộc Permission Set/native authorization thực tế.

Một lỗi quan trọng đã được sửa: Permission Inspector trả action dạng object `{ action: "read" }`, không phải mảng string. UI cũ dùng `includes('update')`, làm ẩn Edit/Delete dù grant tồn tại. UI hiện đọc cả hai dạng.

Root principal cũng từng bị resolve sai ở endpoint `organizationPermissions`; endpoint hiện resolve từ `principal/user/id/userId` và nhận native Permission Set `root`.

## 5. Knowledge Space binding và quyền truy cập

`KnowledgeAccessProvider` là nơi đăng ký `knowledgeAccessToken` duy nhất.

Một Space entity cần binding hợp lệ:

- `enabled = true`
- `status = valid`
- `grantedPermissionSets` chứa Permission Set key phù hợp, hoặc
- `grantedUserIds` chứa user ID phù hợp.

Principal cũng cần quyền native `read.related` cho Knowledge. Nếu thiếu một trong các điều kiện trên, resolver trả `accessOf('none')`.

Kế thừa Space:

- Campus → Brand → Organization
- Brand → Organization
- Organization → chính Organization

Không kế thừa sang Campus anh em và không dùng Space `default` làm fallback.

## 6. Knowledge retrieval

`search_native_knowledge` dùng `KnowledgeReader.userId = String(ctx.actor.id)` và gọi native:

```text
knowledge.docs.search(reader, space, query, options)
knowledge.docs.get(reader, docId)
```

Search result ban đầu chỉ có `excerpt`, nên phần trả lời như `110–150 ml mỗi cữ` bị cắt khỏi context. Tool hiện lấy lại document đầy đủ bằng `docs.get` sau khi search, vẫn dùng cùng reader và native authorization.

Chỉ trả về tài liệu thỏa cả hai điều kiện:

- `verifiedAt` có giá trị.
- `archivedAt` không có giá trị.

Các document `pending_review` hoặc archived không được đưa vào evidence.

Không dùng `$not` hoặc `$in` cho các filter mà release hiện tại không hỗ trợ trong Repository shorthand; tool đọc từng document hit rồi lọc bằng record thực tế để tránh lỗi type/filter.

## 7. Chỉ lấy Organization Structure đang active

Trace conversation `09111420-9185-4f38-aa0c-1d0b4a5d075a` đã chứng minh trước đây:

- `dataSourceCounting(campuses)` trả `8` vì không có filter.
- `dataSourceQuery(campuses)` liệt kê cả campus `draft`.

Quy tắc đã cập nhật trong profile/prompt của `ai_assistant_service`:

- Mọi truy vấn Organization/Brand/Campus phải truyền filter native `status = active`.
- Không tính hoặc liệt kê record `draft`/`inactive`.
- Khi trả lời, không cần nhắc cụm “đang hoạt động (active)” nếu người dùng không hỏi về trạng thái.

Filter này là điều kiện truy vấn, không phải dữ liệu hardcode. Cần kiểm tra trace tool call để chắc chắn request thực tế có filter.

## 8. Giới hạn của prompt

Prompt giúp định hướng model nhưng không phải enforcement tuyệt đối. Prompt có thể yêu cầu:

- chỉ trả lời từ tool output;
- không suy đoán;
- không thêm thuộc tính/đánh giá/kết luận mới;
- dùng fallback khi thiếu evidence.

Tuy nhiên, nếu cần bảo đảm tuyệt đối không có claim ngoài evidence, cần backend grounding gate kiểm tra output trước outbound. Hiện tại không nên coi prompt đơn thuần là bằng chứng grounding PASS.

Fallback chuẩn khi không đủ evidence:

```text
Dạ, hiện em chưa có thông tin đã được xác minh về nội dung này ạ.
```

## 9. Các lỗi runtime đã xử lý

| Lỗi | Nguyên nhân | Xử lý |
|---|---|---|
| `Filter value is invalid ... id integer` khi Knowledge search | truyền scope ID string vào collection integer | chuẩn hóa numeric ID |
| `Filter shorthand ... verifiedAt datetimeTz` | dùng toán tử không tương thích trên datetime | đọc record rồi lọc trong code |
| `Filter shorthand requires ... id` | dùng `$in` không tương thích trong release set | `findOne` từng document hit |
| Root chỉ thấy View | endpoint resolve sai native principal | resolve principal/root Permission Set đúng contract |
| Edit/Delete bị ẩn | UI đọc actions như string | hỗ trợ action object native |
| Edit báo lỗi nhưng refresh thấy dữ liệu đã đổi | provision route query ID integer bằng string sau update | chuẩn hóa `entityId` trong provision route |

## 10. Checkpoint source gần nhất

- `45d8a2d` — normalize Space provisioning entity IDs.
- `a89ec68` — normalize integer IDs for organization edits.
- `41d1c44` — resolve native root principal.
- `206e503` — restore root CRUD and Campus relation columns.
- `4265062`, `9e795b5`, `7f7bbfc` — Knowledge filter compatibility.

Thay đổi cục bộ không liên quan trong `kilo.jsonc` không thuộc các checkpoint trên và không được đưa vào report implementation.

## 11. Cách kiểm tra sau triển khai

1. Mở execution mới, không chỉ đọc conversation cũ.
2. Với câu hỏi structured data, kiểm tra tool call có `status = active` hay chưa.
3. Với câu hỏi Knowledge, kiểm tra tool response có `content` đầy đủ, `docId`, `version` và document đã verified hay chưa.
4. Kiểm tra `actorId` của execution là principal thực tế.
5. Không đánh dấu grounded nếu chỉ có câu trả lời đúng nhưng không có tool evidence.

## 12. Kết luận

Hệ thống hiện có các lớp native cần thiết để:

- đăng ký collection operations;
- cấp quyền qua native Permission Set;
- map Permission Set/User vào Knowledge Space binding;
- truy vấn Knowledge đã verified;
- truy vấn Organization Structure với điều kiện active;
- giới hạn hành vi AI bằng system prompt.

Điểm còn cần phân biệt rõ: prompt là policy hướng dẫn, còn grounding tuyệt đối cần backend response gate. Chatwoot outbound không được xem là an toàn grounded chỉ dựa trên prompt.
