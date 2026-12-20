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
| Native CRUD API | PASS | native list/create routes verified |
| Native auto-ID | PASS | native `increments()` generated IDs without caller-supplied IDs |
| Schema reproducibility | PASS | two clean disposable databases passed schema and CRUD smoke tests |
| V3.2-A | PASS | native schema, constraints and CRUD reproduced |
| Native admin UI | PASS (code-first build) | three client routes registered and production build passed |
| UI reproducibility | NOT_RUN | code-first source is version-controlled; second-runtime browser verification pending |
| V2 seed source | PASS | `Business-System/docs/planning/R1_NATIVE_MODEL.json`, cross-check `scripts/r1-identity-seed.mjs` |
| Seed import | PASS | 1 organization, 1 brand, 5 campuses; original `draft` preserved |
| Seed idempotency | PASS | second run kept counts at 1/1/5 |
| Infrastructure integrity | PASS | existing runtime health unchanged |
| Final V3.2 | NOT_READY | authenticated browser CRUD verification pending |

## Important limitation

NocoBase 3 `defineRepositoryApiRoutes` không tự động expose collections. Đã thêm native repository route contribution, đúng endpoint dạng `/api/{name}/{action}`. Cấu hình hiện tại expose CRUD cho ba collections trong isolated app; không dùng `/collection:list`.

NocoBase 3 `increments()` is the supported auto-ID strategy verified on the installed release. No custom ID hook or caller-generated ID is used.

Source audit: `@nocobase/app-server/dist/router/repository-routes.js` gọi native `databaseManagerToken.repository(...).createOne`; `@nocobase/db/dist/src/repository/values.js` chỉ validate values và không chứa ID generation. Runtime log xác nhận INSERT không có cột `id`.

## Seed decision

V2 seed was imported with `draft` preserved. Seed is versioned in `seeds/organization-foundation.json` and executed by `scripts/seed-organization-foundation.mjs`.

## Gate 4 code-first implementation

Per owner decision, Gate 4 uses official code-first client contributions. The Organization plugin registers `/organizations`, `/brands` and `/campuses` through `defineClientPlugin` and `defineAppRoutes`; pages use the existing workspace `Button` and `Input` components and call `/api/{collection}/{action}` Repository routes. Typecheck and production build PASS. Playwright reached the disposable runtime login page, but the synthetic admin session was not established, so authenticated browser CRUD remains `BLOCKED` and no PASS is claimed.

## Cleanup

Runtime disposable vẫn được giữ tạm để tái kiểm tra; chưa triển khai vào demo runtime. Sau khi owner xác nhận evidence, có thể dọn container/database/volume disposable.
