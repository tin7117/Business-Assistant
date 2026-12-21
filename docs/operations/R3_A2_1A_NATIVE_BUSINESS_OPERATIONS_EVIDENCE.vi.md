# R3-A2.1a — Native Business Operations Registration

## Phạm vi

Đăng ký bốn collection Organization Foundation vào native NocoBase 3 database
permission catalog. Task này không triển khai record-level scope và không thay đổi
policy của các repository route hiện tại.

## Contract đã xác minh

Release set hiện tại:

- `@nocobase/authorization@1.0.0-beta.12`
- `@nocobase/app-plugin-authorization@1.0.0-beta.25`

Source contract:

- `node_modules/@nocobase/app-plugin-authorization/dist/server/database/api.d.ts`
  định nghĩa `DatabaseApi.collections`.
- `node_modules/@nocobase/app-plugin-authorization/dist/server/database/collection-registry.d.ts`
  định nghĩa `DatabaseCollections.add({ name, title, actions })` và xác nhận
  đây là collection opt-in của permission model.
- `node_modules/@nocobase/app-plugin-authorization/dist/server/database/plugin.js`
  đăng ký resource type `database.collection` với các native actions
  `read/create/update/delete`.
- `node_modules/@nocobase/authorization/dist/core/composite.d.ts` xác nhận
  `defineCompositeResource`/`grant()` là API cho composite resource; không dùng
  composite resource cho registration tối thiểu này.

## Implementation

File:

`src/nocobase/server/config/authorization.ts`

Đã thêm authorization plugin `organization-business-operations`, gọi:

```ts
authz.database.collections.add({
  name,
  title,
  actions: ['read', 'create', 'update', 'delete'],
});
```

Collections:

- `organizations`
- `brands`
- `campuses`
- `campus_schedules`

Không thay đổi schema, dữ liệu, route policy hoặc record access.

## Validation

| Check | Result |
|---|---|
| Server TypeScript check | PASS |
| `git diff --check` | PASS |
| Collection schemas changed | NO |
| Existing route policies changed | NO |
| Native Permission Set operation registration source verified | PASS |
| Runtime Permission Set UI/API after restart | PASS |
| Backend record-level enforcement | NOT_IMPLEMENTED / OUT OF SCOPE |

## Status

`R3_A2.1a = PASS` cho operation registration ở source.

## Runtime UAT

Development runtime đã được backup trước deployment:

- Backup: `/mnt/nvme/backups/business-assistant/postgres-20261221T161304Z`
- Service restart: chỉ `business-assistant-nocobase-1`
- Health endpoint: `GET http://127.0.0.1:13000/main/api/healthz` → `200`, `{"ok":true}`

Owner đã xác nhận UAT trên NocoBase UI: bốn repository xuất hiện trong Native
Permission Set và có các operation `read`, `create`, `update`, `delete`.

Kết quả UAT:

| Repository | Permission Set UI | Operations |
|---|---|---|
| `organizations` | PASS | read/create/update/delete |
| `brands` | PASS | read/create/update/delete |
| `campuses` | PASS | read/create/update/delete |
| `campus_schedules` | PASS | read/create/update/delete |

## Giới hạn còn lại

Chưa thể coi đây là `R3-A2 PASS`: native operation catalog chỉ làm cho
collection/operation xuất hiện trong Permission Set. Việc gắn permission vào
repository route và áp dụng record-level data scope là task kế tiếp, chưa được
triển khai trong bước này.
