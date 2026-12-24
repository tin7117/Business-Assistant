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
| Native admin UI | PASS | three client routes registered; typecheck/build passed |
| UI reproducibility | PASS | same image/migration/seed passed on disposable runtimes #1 and #2 |
| V2 seed source | PASS | `Business-System/docs/planning/R1_NATIVE_MODEL.json`, cross-check `scripts/r1-identity-seed.mjs` |
| Seed import | PASS | 1 organization, 1 brand, 5 campuses; original `draft` preserved |
| Seed idempotency | PASS | second run kept counts at 1/1/5 |
| Infrastructure integrity | PASS | existing runtime health unchanged |
| Final V3.2 | READY | Gate 4 browser and second-runtime verification passed |

## Important limitation

NocoBase 3 `defineRepositoryApiRoutes` không tự động expose collections. Đã thêm native repository route contribution, đúng endpoint dạng `/api/{name}/{action}`. Cấu hình hiện tại expose CRUD cho ba collections trong isolated app; không dùng `/collection:list`.

NocoBase 3 `increments()` is the supported auto-ID strategy verified on the installed release. No custom ID hook or caller-generated ID is used.

Source audit: `@nocobase/app-server/dist/router/repository-routes.js` gọi native `databaseManagerToken.repository(...).createOne`; `@nocobase/db/dist/src/repository/values.js` chỉ validate values và không chứa ID generation. Runtime log xác nhận INSERT không có cột `id`.

## Seed decision

V2 seed was imported with `draft` preserved. Seed is versioned in `seeds/organization-foundation.json` and executed by `scripts/seed-organization-foundation.mjs`.

## Gate 4 code-first implementation

Per owner decision, Gate 4 uses official code-first client contributions. The Organization plugin registers `/organizations`, `/brands` and `/campuses` through `defineClientPlugin` and `defineAppRoutes`; pages use the existing workspace `Button` and `Input` components and call `/api/{collection}/{action}` Repository routes. Typecheck, production build and authenticated Playwright CRUD PASS on both disposable runtimes.

## Browser evidence — Gate 4 completion

Authentication was verified from installed source `@nocobase/app-plugin-authentication/dist/server/testing.js`: official route is `POST /api/auth/sign-in/username` with `{ username, password }`; Better Auth returns `set-cookie: __Secure-main-13000.session_token=...`. Playwright used this official route in-page, then retained the browser cookie.

Runtime #1 (`127.0.0.1:13024`, isolated database): seed counts `1/1/5`; all three pages loaded seeded records; Organization create/reload PASS; Brand Organization selector/create/reload PASS; Campus Brand selector/create/reload PASS.

Runtime #2 (`127.0.0.1:13025`, clean isolated database): identical seed counts and the same Playwright results. Trace summary:

```json
{"organizations":{"title":"Organizations","hasExpected":true},"brands":{"title":"Brands","hasExpected":true},"campuses":{"title":"Campuses","hasExpected":true},"organizationCreate":true,"brandCreateAndParent":true,"campusCreateAndParent":true}
```

The browser smoke script is `scripts/gate4-browser-smoke.mjs`. Both disposable runtimes were cleaned after evidence capture. Existing runtime health remained HTTP 200.

## Demo runtime deployment and seed confirmation

Ngày 20-12-2026, owner cho phép deploy UI lên `business-assistant-nocobase-1`. Container được thay bằng image `business-assistant:nocobase3-bootstrap` đã chứa code-first Organization UI; không restart PostgreSQL, Redis, Chatwoot hoặc Sidekiq.

Runtime checks:

- `GET http://127.0.0.1:13000/main/api/healthz` → HTTP 200.
- `/main/organizations`, `/main/brands`, `/main/campuses` → HTTP 200.
- Database đích: `nocobase_v3`; database legacy không bị ghi.

Seed được chạy qua native Repository API bằng `scripts/seed-organization-foundation.mjs`:

```text
Before: organizations=0, brands=0, campuses=0
Apply:  organizations=1, brands=1, campuses=5
Rerun:  organizations=1, brands=1, campuses=5
```

Kết luận: demo runtime đã có Organization Foundation seed đầy đủ, giữ nguyên status `draft`, quan hệ Organization → Brand → Campus hợp lệ và seed idempotent.

## Admin UI completion follow-up

Commit `cdd22ec` bổ sung cho ba trang code-first: relation columns hiển thị `code — name` thay vì ID, detail panel, edit form, delete action có confirmation, refresh sau mutation, required parent validation và hiển thị lỗi backend (bao gồm parent-delete restriction). Typecheck và production build đã PASS.

Browser CRUD UAT sau thay đổi này chưa chạy trên demo runtime; seed records không bị sửa. Cần owner chạy manual UAT hoặc cấp phép disposable browser run trước khi đánh dấu các acceptance case mới là PASS.

## Shadcn UI upgrade

Ba trang đã được nâng cấp trong `src/nocobase/packages/app-plugin-organization-foundation/client/pages/organization-pages.tsx` bằng các primitive có sẵn của workspace: `Dialog`, `Sheet`, `Select`, `Label`, `Badge`, `Button` và `Input`. API Repository, validation quan hệ cha-con và route không thay đổi. UI hiện có header tìm kiếm/Create, form tạo-sửa trong Dialog, bảng semantic có Badge trạng thái, detail trong Sheet và Dialog xác nhận xoá.

Validation source: `pnpm typecheck` PASS; `pnpm build` PASS. Build chỉ tạo artifact source, không deploy và không restart runtime hiện hữu theo phạm vi task. Workspace chưa có primitive `AlertDialog`; Dialog được dùng cho confirmation, giữ cùng hành vi modal và keyboard accessibility.

## Final owner acceptance

Ngày 20-12-2026, owner xác nhận V3.2 PASS và chấp nhận implementation hiện tại. Trạng thái cuối: `V3.2_PASS_OWNER_ACCEPTED`.

Deferred/non-blocking: UI polish, opening-hours UX, reconcile đủ năm campus trong dev DB, xác minh giờ chính thức và additional browser/second-runtime verification nếu cần.

## Cleanup

Runtime disposable vẫn được giữ tạm để tái kiểm tra; chưa triển khai vào demo runtime. Sau khi owner xác nhận evidence, có thể dọn container/database/volume disposable.
