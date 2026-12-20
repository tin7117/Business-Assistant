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

The authoritative V2 source consistently uses `draft` for the organization, brand and five campuses. V3 now preserves the vocabulary `draft`/`active`/`inactive`; no status is remapped.

## Expected hierarchy cross-check

`BUSY_BEES → SMALL_WONDER → QUAN_4, THU_DUC, GO_VAP, BINH_LOI, BINH_THANH`.

No records are imported by this document alone.

V3.2 owner acceptance does not change this mapping. Reconciliation of the complete five-campus seed against the current dev database is deferred and this document remains source mapping only.

`STATUS_MAPPING_RESOLVED`: source vocabulary is `draft`; no automatic mapping was applied. Seed asset: `seeds/organization-foundation.json`. Execution: `node scripts/seed-organization-foundation.mjs <base-api-url>`.
