# V3.1 — Dependency Resolution Evidence

Ngày kiểm tra: 2026-12-20. Branch: `feature/v3-runtime-bootstrap`. Baseline: `db78c63`.

## Kết luận

**WORKSPACE_BLOCKED.** Registry `npm.nocobase.ai` hiện trả HTTP 530. Public npm registry có nhiều package tương ứng, nhưng không cung cấp đầy đủ exact versions của pinned Core. Không tự đổi version và không tạo lockfile không tương thích.

| Check | Status |
|---|---|
| Registry diagnosis | PASS |
| Dependency compatibility | BLOCKED |
| Workspace resolution | BLOCKED |
| `pnpm install` | BLOCKED |
| Lockfile generation | NOT_RUN |
| Frozen-lockfile validation | NOT_RUN |
| Core integrity | PASS |
| Existing runtime isolation | PASS |

## Environment

```text
Node: v24.22.3
npm: 11.19.1
pnpm: 12.30.1
packageManager declared by app: pnpm@11.7.0
Core commit: 88bc9ebbfea34933a713c04926267786f1cb3378
```

Project scope mapping in `src/nocobase/.npmrc`:

```text
@nocobase:registry=https://npm.nocobase.ai
strict-peer-dependencies=false
```

User-level npm configuration points to the public default registry and contains no exposed credential in the inspected output. No global configuration was changed.

## Exact failure

Bounded probe:

```text
curl -I https://npm.nocobase.ai/@nocobase%2fapp-server
HTTP/2 530
server: cloudflare
```

Bounded installation from `src/nocobase`:

```text
timeout 45s pnpm install --no-frozen-lockfile
exit=124
progress: resolved 68, reused 68, downloaded 0, added 0
```

The failure is metadata/package resolution, before tarball download: the log reports HTTP 530 for `@nocobase/app-server`, `@nocobase/app-client`, `@nocobase/db`, `@nocobase/ai-employee`, authentication, workflow, authorization, users, file, notification, scheduler, config, queue, jobs and other official packages. No `pnpm-lock.yaml` or application `node_modules` was produced.

## Public npm comparison

The following exact versions from `src/nocobase/package.json` were verified with `npm view <package>@<version> --registry=https://registry.npmjs.org`:

- Available exactly: `@nocobase/app-server@2.0.0-beta.1`, `@nocobase/db@1.0.0-beta.18`, `@nocobase/app-plugin-api-keys@1.0.0-beta.13`, `@nocobase/app-plugin-authorization@1.0.0-beta.25`, `@nocobase/app-plugin-database-explorer@1.0.0-beta.11`, `@nocobase/app-plugin-i18n@1.0.0-beta.13`, `@nocobase/app-plugin-notification-in-app@1.0.0-beta.22`, `@nocobase/app-plugin-notification-providers@0.2.0-beta.10`, `@nocobase/app-plugin-scheduler@1.0.0-beta.14`, `@nocobase/app-plugin-users@2.0.0-beta.1`, `@nocobase/app-plugin-workflow@2.0.0-beta.1`, `@nocobase/config@0.1.0-beta.2`, `@nocobase/db-sqlite@0.1.0-beta.4`, `@nocobase/service-provider@0.0.2-beta.1`, `@nocobase/snowflake@1.0.0-beta.3`, `@nocobase/authorization@1.0.0-beta.12`, `@nocobase/queue@0.1.0-beta.8`, `@nocobase/jobs@0.1.0-beta.2`, `@nocobase/i18n@1.0.0-beta.5`, `@nocobase/caching@0.1.0-beta.2`, `@nocobase/ai-employee@0.2.0-beta.8`, `@nocobase/repository-input@0.1.0-beta.2`, `@nocobase/app-cli@1.0.0-beta.14`, `@nocobase/ai-employee-avatars@1.0.2`, `@nocobase/app-plugin-template-print@0.0.2-beta.0`, `@nocobase/app-testing@0.1.0-beta.1`, `@nocobase/app-websocket@0.0.1`, `@nocobase/drive@0.1.0-beta.4`, `@nocobase/hub-cli@1.0.0-beta.1`, `@nocobase/logging@0.1.0-beta.6` and `@nocobase/session@0.1.0-beta.2`.
- Missing exact but newer matching ranges exist: `@nocobase/app-plugin-ai-employee` has beta.1/beta.2; authentication has beta.33+; file has beta.40+; notification has beta.27+; app-client has beta.2.
- Missing entirely at the pinned version: `@nocobase/app-skills@0.1.0-beta.24` and `@nocobase/dev-config@0.1.0-beta.18`.

The newer public versions cannot be selected silently: this application is pinned to the Core source at `88bc9...`, whose local package manifests use the older versions. A version bump changes the compatibility premise and requires owner approval.

## Local Core and cache inspection

The pinned Core checkout contains source manifests with the exact versions, for example:

```text
packages/app/app-server                 @nocobase/app-server 2.0.0-beta.1
packages/app/app-client                 @nocobase/app-client 2.0.0-beta.1
packages/libs/db                        @nocobase/db 1.0.0-beta.18
packages/plugins/app-plugin-ai-employee @nocobase/app-plugin-ai-employee 3.0.0-beta.0
packages/app/app-skills                 @nocobase/app-skills 0.1.0-beta.24
```

The Core checkout is clean and its packages do not currently contain compiled `dist/` directories. Therefore `pnpm pack` from the checkout cannot yet produce production tarballs for packages whose manifests publish `dist`. The existing pnpm store does not provide a verified complete set of matching package tarballs/metadata sufficient for an offline application install.

## Options evaluated

### Option 1 — public npm registry

Partially feasible. It has many exact packages, but not all required pinned versions. Switching the scope to npmjs would still fail on missing exact packages or would resolve newer versions. Not implemented.

### Option 2 — local tarballs from pinned Core

Technically compatible in principle, but not currently ready: the source checkout has no compiled package distributions. Building packages in the actual Core checkout would violate the no-modification boundary; building a temporary copy and packaging all required transitive packages would be a larger, unverified resolution path. Not implemented without explicit approval.

### Option 3 — existing pnpm store

Not sufficient. No verified complete matching set was found, and using opaque store files would not provide a reproducible lockfile or package provenance.

## Safety checks

- Core checkout remains clean.
- No package manager global setting was changed.
- No package version or project `.npmrc` was changed.
- No database, container, shared service or runtime configuration was changed.
- No secret, token or credential was included in this evidence.

## Required owner decision

Choose one of the following before implementation:

1. Approve changing the five range-compatible packages to verified public npm versions and resolve the two packages that are absent from npmjs; or
2. Approve a temporary-copy build/pack workflow from the pinned Core source, followed by committing only relative `.vendor-tarballs/*.tgz` and a generated lockfile; or
3. Restore an authorized/reachable `npm.nocobase.ai` path for the exact pinned packages.

Until one option is approved and technically available, the correct status remains `WORKSPACE_BLOCKED`.
