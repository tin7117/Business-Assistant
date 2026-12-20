# V2 → V3 Organization Seed Mapping

## Authoritative source

The source is `Business-System/docs/planning/R1_NATIVE_MODEL.json`, cross-checked against `Business-System/scripts/r1-identity-seed.mjs`. Both are source-only and the latter explicitly has `DRY_RUN_ONLY`; no V2 database was read or modified.

## Mapping

| V2/source field | V3 field | Rule |
|---|---|---|
| organization `code` | `organizations.code` | Preserve, global key. |
| organization `name` | `organizations.name` | Preserve. |
| organization `status` | `organizations.status` | Map only to approved enum; source `draft` is not accepted by V3 schema, so seed uses `active` only after owner approval; otherwise source is blocked. |
| brand `organization_code` | `brands.organizationId` | Resolve `organizations` by `code`; never use a copied ID. |
| brand `code`, `name` | `brands.code`, `brands.name` | Preserve. |
| campus `brand_code` | `campuses.brandId` | Resolve `brands` by `code`; never use a copied ID. |
| campus `address_line` | `campuses.address` | Preserve exact source value. |
| campus `province` | `campuses.city` | Preserve as source-provided city/province value because V3 schema has `city`, not `province`. |
| campus `ward` | `campuses.ward` | Preserve. |
| campus `phone`, `email`, `timezone` | same V3 fields | Preserve when present; missing values remain null/default. |
| `legacy_reference` and unsupported fields | omitted | Not part of approved V3 schema; no automatic schema expansion. |

## Important status decision

The authoritative V2 source uses `draft`, while the approved V3 schema uses only `active`/`inactive`. This is an unresolved semantic mismatch. It must be decided before applying the seed; the implementation must not silently convert `draft` to `active` because that would change publication/lifecycle meaning. Seed import is therefore `SEED_SOURCE_BLOCKED` until the owner chooses a mapping or approves adding `draft` to the V3 status enum.

## Expected hierarchy cross-check

`BUSY_BEES → SMALL_WONDER → QUAN_4, THU_DUC, GO_VAP, BINH_LOI, BINH_THANH`.

No records are imported by this document alone.

`STATUS_MAPPING_BLOCKED`: source vocabulary is `draft`; no automatic mapping was applied. `SEED_NOT_RUN`: native auto-ID is also blocked because `createOne` requires an explicit `values.id` in this release/runtime.
