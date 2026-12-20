# V3.1 — Dependency Resolution V2

Ngày kiểm tra: 2026-12-20. Branch: `feature/v3-runtime-bootstrap`. Baseline: `0e6940a`.

## Kết luận

**WORKSPACE_PASS.** Dependency set đã được chuyển sang các version exact có trên public npm registry chính thức, lockfile đã tạo và cả install thường lẫn frozen-lockfile đều thành công. Không build app/image và không thay đổi runtime theo đúng phạm vi task.

| Check | Status |
|---|---|
| Registry diagnosis (`npmjs.org`) | PASS |
| Dependency compatibility | PASS |
| Workspace resolution | PASS |
| `pnpm install` | PASS, exit 0 |
| Lockfile generation | PASS |
| Frozen-lockfile validation | PASS, exit 0 |
| Core integrity | PASS |
| Existing runtime isolation | PASS |

## Registry and release-set verification

Project scope mapping trong `src/nocobase/.npmrc` hiện là:

```ini
@nocobase:registry=https://registry.npmjs.org
```

Tất cả package `@nocobase/*` trong manifest hiện dùng exact version, không còn `^`, `~`, `*` hoặc `latest`. Metadata được kiểm tra bằng `npm view` với registry công khai chính thức và bounded timeout.

Các thay đổi version:

| Package | Old | New exact | Evidence |
|---|---:|---:|---|
| `@nocobase/app-client` | `2.0.0-beta.1` | `2.0.0-beta.2` | Public npm metadata; peer của AI Employee/authentication/file/notification yêu cầu `^2.0.0-beta.2`. |
| `@nocobase/app-plugin-ai-employee` | `3.0.0-beta.0` | `3.0.0-beta.1` | Published exact package; peer `app-server ^2.0.0-beta.1`, `app-client ^2.0.0-beta.2`, auth `^2.0.0-beta.2`. |
| `@nocobase/app-plugin-authentication` | `2.0.0-beta.1` | `2.0.0-beta.2` | Peer-compatible release with app-client beta.2 and app-server beta.1. |
| `@nocobase/app-plugin-file` | `1.0.0-beta.19` | `1.0.0-beta.20` | Peer-compatible release with app-client beta.2 and app-server beta.1. |
| `@nocobase/app-plugin-notification` | `1.0.0-beta.23` | `1.0.0-beta.24` | Peer-compatible release with auth beta.2 and authorization beta.25. |
| `@nocobase/app-skills` | `0.1.0-beta.24` | `0.1.0-beta.25` | Next published package version; peer requirements match existing Playwright/Prettier. |
| `@nocobase/dev-config` | `0.1.0-beta.18` | `0.1.0-beta.19` | Next published package version; peers match the app's existing toolchain. |
| Other `@nocobase/*` entries | ranges / old exact | same version, exact-pinned | Exact versions verified available on npmjs; no unnecessary upgrade. |

No package rename was required. `@nocobase/app-plugin-ai-employee` is published at `3.0.0-beta.1`; therefore the existing imports in `src/nocobase/server/plugins.ts` remain unchanged. `@nocobase/app-plugin-agents` was inspected but is not a replacement for this source registration because the existing package is available and its public metadata has the expected server export.

## Installation evidence

Commands run from `src/nocobase/`:

```bash
pnpm install
# exit 0

pnpm install --frozen-lockfile
# exit 0
```

The final output for both commands was `Already up to date` using pnpm `11.7.0`. Workspace listing resolved:

```text
business-assistant:1.0.0-beta.56
@business-assistant/app-plugin-smoke:0.1.0
```

The first install after changing the registry resolved 1,522 packages and created the lockfile. It initially stopped at the generated postinstall because the Skills synchronizer rejected the local non-NocoBase package name. The minimal fix was to change the app postinstall to the supported scoped command:

```json
"postinstall": "nocobase skills sync --package @nocobase/app-skills"
```

The smoke plugin remains a workspace dependency and remains registered in `src/nocobase/server/plugins.ts`; it was not renamed or removed.

## Lockfile hygiene

Verified in `src/nocobase/pnpm-lock.yaml`:

- `npm.nocobase.ai` references: 0.
- Absolute host paths (`/mnt/nvme`, `/home/huynhtin`): 0.
- Registry integrity entries matching `sha512-`: 1,522.
- `pnpm install --frozen-lockfile`: exit 0.

The lockfile is committed together with the manifest changes and contains no secret or runtime configuration.

## Isolation checks

- `git -C /mnt/nvme/projects/nocobase-v3-dev status --short`: clean; Core was not modified.
- Existing container was not restarted or replaced. Its recorded start time remained `2026-12-20T10:38:16.757362139Z` and image remained `business-assistant:nocobase3-bootstrap`.
- No database, PostgreSQL, Redis, Chatwoot or Sidekiq command was executed.
- No `.env` or `config.yml` was staged/tracked.
- No build, Docker image build, migration or runtime validation was performed in this task.

## Files changed

- `src/nocobase/.npmrc`
- `src/nocobase/package.json`
- `src/nocobase/packages/app-plugin-smoke/package.json`
- `src/nocobase/pnpm-lock.yaml`
- This evidence report

Next step, requiring a separate task/approval: run typecheck/build, construct a separate candidate image and validate it in an isolated runtime.
