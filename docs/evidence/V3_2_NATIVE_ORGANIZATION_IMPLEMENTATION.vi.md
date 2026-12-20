# V3.2 Native Organization Foundation — Evidence

Ngày kiểm thử: 20-12-2026  
Baseline NocoBase: pinned V3 Core `88bc9ebbfea34933a713c04926267786f1cb3378`.

## Isolation

Đã dùng runtime disposable `business-assistant-v32-org-validation`, port `127.0.0.1:13020`, database `business_assistant_v32_org_validation` và volume riêng. Runtime hiện hữu, PostgreSQL shared service, Redis, Chatwoot và database `nocobase_v3` không bị restart hoặc ghi dữ liệu.

## Results

| Gate | Status | Evidence |
|---|---|---|
| Architecture ADR | PASS | `docs/architecture/ADR_V3_2_NATIVE_ORGANIZATION.vi.md` |
| Native collections | PASS | migration tạo `organizations`, `brands`, `campuses`; physical schema inspected |
| Associations | PASS | `brands.organizationId → organizations.id`, `campuses.brandId → brands.id` |
| Integrity constraints | PASS | PK, required parent FK, scoped unique constraints, restrict delete inspected |
| Native CRUD API | BLOCKED for acceptance | list/read routes return 200; create chain returned 200 only with caller-supplied UUIDs |
| Native auto-ID | BLOCKED | `createOne` without `values.id` returns PostgreSQL not-null violation |
| Schema reproducibility | NOT_RUN | clean second environment chưa chạy |
| V3.2-A | BLOCKED | native auto-ID gate fails; second-environment reproducibility not accepted |
| Native admin UI | NOT_RUN | chưa có verified Page/UI blueprint trên NocoBase 3 |
| UI reproducibility | NOT_RUN | phụ thuộc UI verification |
| V2 seed source | PASS | `Business-System/docs/planning/R1_NATIVE_MODEL.json`, cross-check `scripts/r1-identity-seed.mjs` |
| Seed import | BLOCKED | V2 status là `draft`, trong khi schema V3 chỉ cho `active/inactive`; không tự ý map |
| Seed idempotency | NOT_RUN | seed chưa được apply |
| Infrastructure integrity | PASS | existing runtime health unchanged |
| Final V3.2 | NOT_READY | Gate A chưa đạt và seed/UI chưa được chạy |

## Important limitation

NocoBase 3 `defineRepositoryApiRoutes` không tự động expose collections. Đã thêm native repository route contribution, đúng endpoint dạng `/api/{name}/{action}`. Cấu hình hiện tại expose CRUD cho ba collections trong isolated app; không dùng `/collection:list`.

NocoBase 3 repository không tự sinh primary key cho migration-defined UUID field trong test này. `createOne` không có `values.id` trả HTTP 500 với lỗi PostgreSQL `null value in column "id"`. CRUD smoke test chỉ thành công khi caller cung cấp UUID. Không thêm custom CRUD framework hoặc custom ID hook.

Source audit: `@nocobase/app-server/dist/router/repository-routes.js` gọi native `databaseManagerToken.repository(...).createOne`; `@nocobase/db/dist/src/repository/values.js` chỉ validate values và không chứa ID generation. Runtime log xác nhận INSERT không có cột `id`.

## Seed decision

Không import dữ liệu V2 và không thay đổi status. Cần owner quyết định một trong hai: mở rộng enum native để giữ `draft`, hoặc phê duyệt mapping `draft → inactive/active`. Việc tự map sẽ làm mất semantics nguồn.

## Cleanup

Runtime disposable vẫn được giữ tạm để tái kiểm tra; chưa triển khai vào demo runtime. Sau khi owner xác nhận evidence, có thể dọn container/database/volume disposable.
