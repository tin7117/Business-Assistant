# R3-A2.1 — Native Principal Scope Research

Ngày kiểm tra: 2026-12-21

## Kết luận

`NATIVE_PRINCIPAL_SCOPE_UNAVAILABLE`.

Release set NocoBase 3 hiện tại không cung cấp nguồn native đã triển khai để ánh xạ `actorId` tới Organization, Brand hoặc Campus của Business-Assistant. Không có implementation hoặc bảng native nào có thể dùng làm principal scope mà không tạo thêm mapping nghiệp vụ.

## Runtime evidence

Kiểm tra database `nocobase_v3` cho các bảng liên quan trả về:

- `user`
- `user_invitations`
- `user_preferences`
- `users_ai_employees`
- `organizations` — collection nghiệp vụ của Business-Assistant

Không có bảng native `departments`, `teams`, `memberships`, `user_departments`, `user_teams` hoặc mapping user-to-organization/brand/campus. Không có dữ liệu runtime chứng minh user nào thuộc Organization/Brand/Campus.

## Source evidence

### Native principal

`@nocobase/app-plugin-authorization/dist/server/authorization.js` tạo principal thực từ authenticated session với dạng `{ type: 'user', id: userId }`, sau đó resolve các authorization subjects. Source không tạo hoặc suy ra Organization/Brand/Campus scope.

### Native record access

`@nocobase/app-plugin-authorization/dist/server/database/record-access.d.ts` chỉ export các record access built-in: `allRecords`, `recordsIOwn`, `recordsICreated`, `customFilter`.

`@nocobase/app-plugin-authorization/dist/server/database/authorizer.js` chứng minh native authorization có thể biến record-access decision thành database scope/constraint. Tuy nhiên `recordAccess` cần một policy definition hoặc custom filter source; không có definition native nào cung cấp mapping tới các collection Organization/Brand/Campus của ứng dụng.

### Composite Resource

`@nocobase/authorization/dist/core/composite.d.ts` xác nhận `compositeResources.define()` và data scopes. `@nocobase/app-plugin-authorization/dist/server/database/api.d.ts` xác nhận `authz.database.authorizeRepository()` áp dụng native decision và repository constraint.

Các API này giải quyết enforcement sau khi đã có principal scope; chúng không tạo nguồn membership hoặc tự biết user thuộc entity nào.

## Đánh giá phương án native

| Phương án | Tồn tại runtime | UI native | Gắn được entity hiện tại | Multi-unit | Data scope | AI Employee |
|---|---:|---:|---:|---:|---:|---:|
| Users + Permission Sets | PASS | PASS | Không | Subject-level | Không có Organization/Brand/Campus scope | `ctx.actor.id` có |
| Native Departments/Teams | FAIL | Không | Không | Không xác minh | Không xác minh | Không xác minh |
| Native Memberships | FAIL | Không | Không | Không xác minh | Không xác minh | Không xác minh |
| Built-in record ownership | PASS | PASS | Không phù hợp | Không | Chỉ owner/creator | Có principal nhưng không có business scope |
| Native custom filter | API có | Có editor native | Chưa có nguồn actor → entity | Phụ thuộc filter source | Có thể | Có thể sau khi có source |
| Composite Resource | API có | Permission Set UI có thể hiển thị | Chưa có scope source | Có thể sau khi có source | Có | Có thể sau khi có source |

## Không thể suy ra scope

Không được dùng username, Permission Set name, Brand name, message, webhook payload hoặc Agent session để suy ra Organization/Brand/Campus. Các giá trị đó không phải authorization source và không đáp ứng default-deny.

## Phương án tối thiểu cần owner phê duyệt

Cần một nguồn membership nghiệp vụ được xác định rõ, ví dụ một mapping `User/Permission Set → Organization/Brand/Campus`, sau đó đăng ký mapping này như application-owned record-access provider cho native Authorization. Đây là business scope source, không phải cơ chế native đã có sẵn trong release set.

Sau khi owner phê duyệt nguồn scope, POC tiếp theo có thể giới hạn ở `organizations`:

1. Đăng ký Composite Resource với `read/create/update/delete`.
2. Gắn `authz.database.authorizeRepository()` vào repository exposure.
3. Áp dụng record-access constraint từ scope source ở tầng repository query.
4. Kiểm thử Root/Admin, non-root read và non-root không quyền trực tiếp qua API.

## Safety status

- Không thay đổi schema.
- Không thay đổi Permission Set.
- Không thay đổi Knowledge resolver.
- Không bật Chatwoot outbound.
- Không thay đổi production hoặc runtime data.

Không thể triển khai POC `organizations` đạt acceptance hiện tại vì thiếu principal scope source. Tạo lại `knowledgeMemberships` để vượt blocker sẽ vi phạm phạm vi đã chốt và chưa được owner phê duyệt.
