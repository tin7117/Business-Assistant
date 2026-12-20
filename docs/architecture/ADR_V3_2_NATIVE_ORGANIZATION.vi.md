# ADR V3.2 — Native Organization Foundation

Status: `DECIDED` for implementation review; implementation is restricted to disposable environments. Gate 1 remains blocked by native ID behavior.

## Context

Business Assistant cần mô hình nghiệp vụ `Organization → Brand → Campus`. Đây là hierarchy của pháp nhân/thương hiệu/cơ sở kinh doanh, không phải hierarchy nhân sự hoặc phòng ban.

## Decision

Chọn **Option B — Native Collections + Native CRUD/UI**.

`DECIDED`: Tạo ba native collections `organizations`, `brands`, `campuses` bằng official NocoBase 3 database migration/collection builder. Dùng `belongsTo` bắt buộc từ Brand → Organization và Campus → Brand; cung cấp chiều ngược `hasMany` trong collection metadata.

`DECIDED`: Dùng code ổn định làm business identity. Organization code unique toàn cục; Brand code unique trong Organization; Campus code unique trong Brand. Không copy database IDs từ V2.

`DECIDED`: Dùng foreign-key constraints trên parent relations với hành vi restrict/no cascade. Deactivate là cơ chế lifecycle mặc định; không xóa cha đang có con.

`DECIDED`: Dùng native repository/API và native admin UI. Không viết custom CRUD framework hoặc custom React pages.

## Why not the Organization plugin

`@nocobase/app-plugin-organization` là plugin cho departments, positions, employee memberships và user assignments. Published package `3.0.0-beta.1` còn yêu cầu release cohort khác (`app-server 5`, `db 3`, `app-client 4`), không tương thích exact release set hiện tại. Ép Brand/Campus thành department sẽ tạo coupling sai semantics với user membership và HR lifecycle.

## Schema

### organizations

`code` required/global unique, `name` required, `description`, `logo` omitted because attachment support is not required for the foundation, `website`, `email`, `phone`, `address`, `status` enum (`active`, `inactive`).

### brands

`organization` required `belongsTo organizations`, `code`, `name`, `description`, `website`, `email`, `phone`, `status`. Composite unique `(organization, code)`.

### campuses

`brand` required `belongsTo brands`, `code`, `name`, `address`, `city`, `district`, `ward`, `phone`, `email`, `timezone` default `Asia/Ho_Chi_Minh`, `status`. Composite unique `(brand, code)`. Không duplicate `organization_id`.

`TO_VERIFY`: Parent deletion behavior and native UI relation selectors must be verified against the isolated runtime before the Gate A decision.

## Gate 1 audit — 20-12-2026

`BLOCKED`: `defineRepositoryApiRoutes()` is a thin native adapter over `databaseManagerToken.repository()` (installed source: `@nocobase/app-server/dist/router/repository-routes.js`). It is not a custom CRUD framework. However, `createOne` does not auto-populate a missing primary-key value for migration-defined UUID/string fields. Runtime evidence: `POST /api/organizations/createOne` without `values.id` returned HTTP 500 with PostgreSQL `null value in column "id"`. Supplying an explicit UUID succeeds. No custom ID hook was added.

`BLOCKED`: V2 authoritative seed uses `draft`; the current schema only has `active/inactive`, so no automatic mapping was applied.

## V2 seed strategy

Authoritative source is `Business-System/docs/planning/R1_NATIVE_MODEL.json`, cross-checked with `Business-System/scripts/r1-identity-seed.mjs`. Seed order is organization, brand resolving organization by code, then campuses resolving brand by code. Only fields represented by the approved V3 schema are mapped. Missing values remain null; no values are invented.

## Reproducibility and rollback

Schema is version-controlled as a native `defineMigration` using the official builder. Seed input is version-controlled JSON and must resolve parent codes through native API. A clean disposable database must be able to run the migration and seed twice without duplicates. Rollback is dropping only the disposable database/resources or using the migration down path; existing runtime/database is never targeted.

## Future compatibility

Stable codes and explicit parent relations allow future Knowledge relations to Organization/Brand/Campus and future Chatwoot mapping without introducing an HR organization model. ACL and Knowledge scope are deferred until native authorization filters are verified with a non-admin user.

## Acceptance gates

- `DECIDED`: native schema and constraints are source-defined.
- `TO_VERIFY`: CRUD, association traversal, delete restriction and duplicate rejection in isolated runtime.
- `TO_VERIFY`: native UI and UI portability.
- `DEFERRED`: Knowledge, ACL isolation, Chatwoot and schedules.
