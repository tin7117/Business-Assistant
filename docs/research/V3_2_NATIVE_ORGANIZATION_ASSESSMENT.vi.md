# V3.2 — Native Organization Capability Assessment

Ngày nghiên cứu: 2026-12-20. Branch: `feature/v3-runtime-bootstrap`. Research-only; không tạo collection, migration, seed, page, plugin registration hoặc DB write.

## 1. Executive summary

**Khuyến nghị: Option B — native collections + native CRUD/UI**, với khả năng chuyển sang Option C chỉ khi một constraint cụ thể không biểu đạt được bằng native collection/authorization. Không nên dùng Native Organization plugin trực tiếp cho mô hình này vì plugin có semantics của department/position/member, gắn chặt với user assignments và data-scope theo department.

`DECIDED`: Mô hình kinh doanh nên giữ ba collection độc lập `organizations`, `brands`, `campuses`, với `belongsTo` từ con lên cha và `hasMany` ở chiều ngược lại. Đây là semantic fit trực tiếp và không buộc Brand/Campus trở thành department hoặc employee membership.

`TO_VERIFY_IN_RELEASE_SOURCE`: Native Page/UI Designer và ACL UI cụ thể của release exact hiện tại cần được kiểm tra trên runtime mới trước khi triển khai. Source đã chứng minh repository/collection/authorization primitives, nhưng task này không được phép tạo page hoặc sửa runtime.

`V3.2_DESIGN_READY`: Đủ bằng chứng để chuẩn bị implementation plan tối thiểu; chưa phải `V3.2_IMPLEMENTED`.

## 2. Verified NocoBase 3 baseline

Application manifest: `src/nocobase/package.json`.

Exact release set hiện tại:

| Package | Version | Evidence |
|---|---:|---|
| `@nocobase/app-server` | `2.0.0-beta.1` | Installed package manifest and lockfile. |
| `@nocobase/app-client` | `2.0.0-beta.2` | Installed package manifest and lockfile. |
| `@nocobase/db` | `1.0.0-beta.18` | Installed package manifest and lockfile. |
| `@nocobase/db-postgres` | `0.1.0-beta.3` | Installed package manifest and lockfile. |
| `@nocobase/app-plugin-database-explorer` | `1.0.0-beta.11` | Application dependency/registration. |
| `@nocobase/app-plugin-authorization` | `1.0.0-beta.25` | Application dependency/registration. |
| `@nocobase/app-plugin-users` | `2.0.0-beta.1` | Application dependency/registration. |

Application composition roots:

- `src/nocobase/server/plugins.ts` uses `defineServerPlugins([...])` and registers database explorer, users, authorization and other official plugins.
- `src/nocobase/database/main/migrations/` is the application-owned migration root.
- `@nocobase/db` exposes the collection builder and relation definitions.
- `@nocobase/app-server` exposes repository routes and collection metadata/artifact handling.

`SUPPORTED`: The application is an official NocoBase 3 app workspace, not a NocoBase 2 FlowEngine app. The source uses TypeScript application/plugin composition roots and the installed package APIs.

## 3. Native Organization plugin assessment

Package metadata was inspected from the official npm package `@nocobase/app-plugin-organization@3.0.0-beta.1`. It is not installed in this application. Its peer requirements include:

```text
@nocobase/app-server ^5.0.0-beta.24
@nocobase/db ^3.0.0-beta.1
@nocobase/app-client ^4.0.0-beta.25
@nocobase/app-plugin-authentication ^3.0.0-beta.1
@nocobase/app-plugin-authorization ^3.0.0-beta.1
@nocobase/app-plugin-users ^3.0.0-beta.1
@nocobase/i18n ^3.0.0-beta.1
@nocobase/authorization ^3.0.0-beta.1
```

Therefore it cannot be added to the current exact release set without a broad NocoBase release upgrade. That is outside this research task and would invalidate the current V3.1 compatibility baseline.

### What the plugin actually models

Published package source evidence:

- `dist/database/migrations/202612100001_organization_create_tables.js` creates `organizationDepartments`, `organizationPositions` and `organizationAssignments`.
- `organizationDepartments` has `name`, `parentId`, `sort`, `status` and a self-referential parent foreign key.
- `organizationPositions` belongs to a department and has `isHead`, `isDefault`, `sort`, `status`.
- `organizationAssignments` links `userId` to `positionId`, with primary assignment and date/status fields; it has foreign keys to `user` and `organizationPositions`.
- `dist/shared/model.js` builds department trees, memberships, positions, heads and user assignments.
- `dist/server/services/business-departments.js` authorizes by user department memberships and supports `memberships`, `membershipsAndBelow` and department-specific scope logic.
- `dist/client/pages/departments.tsx` and `members.tsx` are custom department/member management screens, not generic business collection CRUD.

`SUPPORTED`: The plugin is focused on employees, departments, positions, memberships and reporting/data-scope semantics.

`UNSUPPORTED_FOR_THIS_DOMAIN`: No evidence shows first-class entities for legal Organizations, Brands, Campuses, campus addresses, operating hours or brand/campus business lifecycle. Mapping Brand and Campus into departments would distort their semantics and couple them to user membership/positions.

`DECIDED`: Do not reuse the plugin as the primary data model for Organization → Brand → Campus. Its general authorization concepts may be relevant later, but installing it is not justified and is currently version-incompatible.

## 4. Native collection and association capabilities

### Source evidence

Installed `@nocobase/db` source declarations:

- `src/nocobase/node_modules/@nocobase/db/dist/src/collection/builder/builder.d.ts`: `CollectionBuilder.createCollection()` and `createCollections()` are public builder methods.
- `src/nocobase/node_modules/@nocobase/db/dist/src/collection/types.d.ts`: collection definitions include `belongsTo()`, `hasMany()`, `belongsToMany()` and `unique(fields, options)`.
- `src/nocobase/node_modules/@nocobase/db/dist/src/collection/fluent/index.js`: relation and unique builders compile these definitions.
- `src/nocobase/node_modules/@nocobase/db/dist/src/schema/internal/knex/adapter.js`: unique constraints are emitted to the database adapter.
- `src/nocobase/node_modules/@nocobase/app-server/dist/router/repository-routes.js`: repository routes expose collection-backed read/write operations through the application server.
- `src/nocobase/node_modules/@nocobase/app-server/dist/database/collections-directory.js` and `collections-artifact.js`: application-owned collection metadata/artifacts are a supported source/build concern.

`SUPPORTED`: The installed release supports native collection definitions, scalar fields, one-to-many/many-to-one relations, unique constraints and application repository resources.

### Minimal proposed data model

The exact collection names below are a design proposal only; no database write was performed.

#### `organizations`

- `code`: string, required, unique.
- `name`: string, required.
- `description`: text, optional.
- `contact_email`: email/string, optional.
- `contact_phone`: string, optional.
- `status`: enum/string (`active`, `inactive`), required, default `active`.

#### `brands`

- `code`: string, required.
- `name`: string, required.
- `organization`: `belongsTo organizations`, required.
- `contact_email`, `contact_phone`: optional.
- `status`: active/inactive.
- Unique constraint: `(organization_id, code)` if the business rule permits the same brand code in different organizations; use globally unique `code` only if confirmed by owner.

#### `campuses`

- `code`: string, required.
- `name`: string, required.
- `brand`: `belongsTo brands`, required.
- `address_line`, `ward`, `province`: strings, optional until authoritative address data is available.
- `contact_email`, `contact_phone`: optional.
- `operating_hours`: structured JSON or a separate schedule collection only after the operating-hours shape is decided.
- `status`: active/inactive.
- Unique constraint: `(brand_id, code)` by default; globally unique code only if confirmed.

Inverse relations are `organizations hasMany brands`, `brands hasMany campuses`. This keeps parent identity as a normal foreign key and avoids a composite foreign key or polymorphic scope engine.

### Integrity assessment

`SUPPORTED`: Required `belongsTo` relation fields and database-level foreign keys are available in the DB builder; unique constraints can be declared on one or multiple fields.

`TO_VERIFY_IN_RELEASE_SOURCE`: Exact default behavior for deleting a parent with children (restrict, cascade, or application-level refusal) must be verified against the installed Postgres adapter before implementation. Recommended initial policy is restrict/refuse deletion and use inactive status, not cascade business data.

`DECIDED`: Start with simple parent foreign keys and scoped unique indexes. Do not use composite foreign keys unless a verified business requirement requires them. Parent-child validity is enforced by required relations plus database constraints; duplicate code scope is enforced by unique indexes.

## 5. Native admin UI assessment

`SUPPORTED`: The application includes the official database explorer plugin and app-server repository resources. Standard collection-backed resources are therefore available as the native foundation for list/read/create/update actions.

`TO_VERIFY_IN_RELEASE_SOURCE`: This research did not create a page or run browser interaction. The exact NocoBase 3 UI configuration surface for list/create/edit/detail pages, relation selectors, filters, sorting and validation must be verified in the target runtime before implementation.

`DECIDED`: Prefer native collection resource configuration and native UI blocks/actions. A custom React page is not justified by the current evidence. Custom UI should be considered only if a concrete native UI gap is demonstrated in runtime.

Expected native UI requirements to verify in the next phase:

- list/create/edit/detail for each collection;
- required `organization` selector for Brand;
- required `brand` selector for Campus;
- status filtering and sorting;
- related-record display from inverse relations;
- uniqueness/required-field error display.

## 6. Knowledge and ACL compatibility

This section is design-only. No Knowledge or ACL was implemented.

`DECIDED`: Relations from future knowledge documents to `organizations`, `brands` and `campuses` can use ordinary native relations. A document may belong to one campus or be shared across campuses through a separate many-to-many relation only if the business requirement confirms sharing; do not prebuild a generic grant engine.

`DECIDED`: Keep organization/brand/campus identifiers stable and separate from users, departments and roles. This leaves future Chatwoot integration mappings able to reference a brand or campus without requiring an employee membership record.

`TO_VERIFY_IN_RELEASE_SOURCE`: Exact record-level ACL/filter expression APIs and whether the installed Community release can combine role permissions with relation-based filters must be verified against the installed authorization package and a non-admin runtime user. No claim of end-to-end tenant isolation is made here.

`DEFERRED`: Knowledge approval, retrieval grounding, Organization/Brand/Campus data scopes, user assignment semantics and Chatwoot access filtering belong to later implementation phases.

Minimum decisions to avoid migration cost:

1. Use stable `code` fields and do not use display names as identifiers.
2. Keep explicit `belongsTo` parents on Brand and Campus.
3. Decide code uniqueness scope before migration; default recommendation is organization-scoped Brand codes and brand-scoped Campus codes.
4. Keep address components separate from free-form display text.
5. Keep `status` separate from deletion; do not cascade-delete business records by default.

## 7. Option comparison

| Criterion | A — Organization plugin | B — Native collections + native UI | C — Minimal official business plugin |
|---|---|---|---|
| Native capability reuse | High, but for departments/users | High | High if it delegates to native DB/UI |
| Semantic fit | Low for Brand/Campus | High | High |
| Complexity | High due version upgrade and coupling | Lowest | Medium |
| Upgrade compatibility | Blocked by current peer versions | Best within current release | Depends on public plugin APIs |
| Database integrity | Strong for its own model | Strong with relations/unique constraints | Can be strong, but custom responsibility grows |
| UI maintenance | Custom department/member UI | Native UI preferred | Native UI preferred; package owns only missing logic |
| Future Knowledge integration | Requires semantic adaptation | Direct relations | Direct relations if no shadow model is introduced |
| Future ACL compatibility | Department membership-centric | Can use native authorization after verification | May add unnecessary policy code |
| Operational risk | High: broad package upgrade | Low | Medium |

`DECIDED`: Option B is the minimal native-first choice. Option C is a fallback, not the starting point. Option A is rejected for this domain and current release set.

## 8. Recommended architecture

1. Keep the current NocoBase release set and official composition roots unchanged.
2. Define the three business collections with official database collection/migration APIs, or create them through the native collection manager if the runtime UI verification confirms it is sufficient.
3. Use native `belongsTo`/`hasMany`, required parent relations and scoped unique indexes.
4. Configure standard native list/form/detail UI and relation selectors.
5. Use native authorization for role/action permissions; verify relation-based record filtering before claiming tenant isolation.
6. Add no organization plugin, custom CRUD framework, custom ACL engine or custom UI unless a specific verified gap requires Option C.

## 9. Source evidence matrix

| Finding | Package/version | Source | Status |
|---|---|---|---|
| App uses official server composition root | app source | `src/nocobase/server/plugins.ts`, `defineServerPlugins` | SUPPORTED |
| Collection builder exists | `@nocobase/db@1.0.0-beta.18` | `dist/src/collection/builder/builder.d.ts`, `createCollection` | SUPPORTED |
| Native relations exist | `@nocobase/db@1.0.0-beta.18` | `dist/src/collection/types.d.ts`, `belongsTo`, `hasMany`, `belongsToMany` | SUPPORTED |
| Unique constraints exist | `@nocobase/db@1.0.0-beta.18` | `dist/src/collection/types.d.ts`, `unique`; Knex adapter | SUPPORTED |
| Repository resources exist | `@nocobase/app-server@2.0.0-beta.1` | `dist/router/repository-routes.js` | SUPPORTED |
| Organization plugin is department/member oriented | `@nocobase/app-plugin-organization@3.0.0-beta.1` | published `dist/database/migrations/*`, `dist/shared/model.js`, `dist/server/services/business-departments.js` | SUPPORTED |
| Organization plugin fits Brand/Campus | organization plugin | no business entities or fields for Brand/Campus found | UNSUPPORTED_FOR_THIS_DOMAIN |
| Current release can install organization plugin | organization plugin | peer requirements require app-server 5/db 3/app-client 4 | UNSUPPORTED |
| Native UI can satisfy exact CRUD design | current app release | no page/runtime mutation allowed in this task | TO_VERIFY |
| Relation-based ACL isolation | current authorization release | non-admin runtime test not run by research-only task | TO_VERIFY |

## 10. Open questions and risks

- Confirm whether the owner wants Brand code uniqueness global or scoped to Organization, and Campus code uniqueness global or scoped to Brand.
- Verify parent deletion behavior on the actual Postgres adapter before allowing delete actions.
- Verify native UI resource/page configuration in the isolated candidate runtime.
- Verify exact authorization filter syntax and non-admin relation isolation before Knowledge/Chatwoot scope work.
- Decide whether operating hours are a simple text/JSON field or a separate `campus_schedules` collection; do not encode assumptions in the first migration.
- The published Organization plugin belongs to a newer release cohort and should not be added as a one-off dependency to this app.

## 11. Implementation readiness

`V3.2_DESIGN_READY`

This is a research conclusion only. The next approved task may prepare an implementation plan and runtime verification. It must not be interpreted as permission to create collections, run migrations, import data or alter the current NocoBase runtime.
