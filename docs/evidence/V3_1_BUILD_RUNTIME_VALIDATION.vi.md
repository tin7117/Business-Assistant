# V3.1 — Build & Isolated Runtime Validation

Ngày kiểm tra: 2026-12-20. Branch: `feature/v3-runtime-bootstrap`. Baseline: `563a992`.

## Kết luận

**V3.1 READY cho baseline smoke plugin.** Plugin và application build thành công, candidate image được tạo, isolated runtime khởi động với database/volume/port riêng và smoke endpoint trả HTTP 200. Existing runtime và shared services không bị restart hoặc thay đổi.

| Stage | Status |
|---|---|
| Dependency compatibility | PASS |
| Plugin build | PASS |
| Application build | PASS |
| Image build | PASS |
| Isolated runtime | PASS |
| Smoke endpoint | PASS |
| Cleanup | PASS |
| Existing infrastructure integrity | PASS |

## Preflight

```text
Node v24.22.3
pnpm 11.7.0
NocoBase package set: exact-pinned npmjs release set
Smoke plugin: @business-assistant/app-plugin-smoke 0.1.0
```

Resolved top-level workspace:

```text
business-assistant:1.0.0-beta.56
@business-assistant/app-plugin-smoke:0.1.0 (workspace link)
@nocobase/app-server:2.0.0-beta.1
@nocobase/app-client:2.0.0-beta.2
@nocobase/app-plugin-ai-employee:3.0.0-beta.1
@nocobase/db:1.0.0-beta.18
@nocobase/db-postgres:0.1.0-beta.3
```

## Confirmed fix during validation

The first candidate image failed to start in the disposable runtime with:

```text
MissingDatabaseDriversError: Database connection "main" requires "@nocobase/db-postgres"
```

The pinned Core package manifest and public npm metadata confirmed `@nocobase/db-postgres@0.1.0-beta.3` as the PostgreSQL driver for `@nocobase/db@1.0.0-beta.18`. The minimal fix was adding this exact dependency to `src/nocobase/package.json`.

After the fix:

```text
pnpm install                         exit 0
pnpm install --frozen-lockfile       exit 0
pnpm build                           exit 0
docker build ...                     exit 0
```

No NocoBase Core source was modified.

## Plugin and application build

Commands run from `src/nocobase/`:

```bash
pnpm --filter @business-assistant/app-plugin-smoke typecheck
# exit 0

pnpm --filter @business-assistant/app-plugin-smoke build
# exit 0

pnpm typecheck
# exit 0

pnpm build
# exit 0
```

Application build output included `dist/client`, `dist/server`, `dist/cli`, `dist/package.json` and `dist/variables.json`. The build verified 22 server/database/CLI imports and generated one vendored workspace package. The compiled registration retained:

```text
import smoke from '@business-assistant/app-plugin-smoke/server';
```

The build emitted only non-blocking warnings for large frontend chunks, deprecated transitive packages and peer dependency issues.

## Candidate image

```bash
docker build --platform linux/amd64 \
  -t business-assistant:v3.1-smoke-candidate \
  src/nocobase
# exit 0
```

Image inspection:

```text
entrypoint: ["node", "dist/server/standalone.js"]
runtime root: /app
compiled plugin: /app/dist/server/plugins.js
```

The image contains the compiled application and does not require the host Core checkout at runtime. The existing image tag `business-assistant:nocobase3-bootstrap` was not overwritten.

## Isolated runtime evidence

Disposable resources used and then removed:

```text
container: business-assistant-v31-validation
database: business_assistant_v31_validation
volume: business_assistant_v31_validation_storage
host port: 127.0.0.1:13010
network: existing private business-system_default (no shared service restart)
```

The first isolated boot exposed the missing PostgreSQL driver described above. After rebuilding, the same isolated configuration reported `running healthy`.

Health endpoint:

```http
GET http://127.0.0.1:13010/main/api/healthz
HTTP/1.1 200 OK
{"ok":true,"app":{"name":"main","basePath":"/main"},"basePath":"/main"}
```

Smoke endpoint:

```http
GET http://127.0.0.1:13010/main/api/businessAssistantSmoke
HTTP/1.1 200 OK
{"data":{"ok":true,"plugin":"@business-assistant/app-plugin-smoke"}}
```

Runtime logs showed `App server listening on http://0.0.0.0:13000`, AI resources loaded and the smoke request completed with status 200. No plugin loading error was present. Expected non-blocking warnings concerned Better Auth base URL and in-memory jobs configuration.

## Cleanup and existing infrastructure

Cleanup was targeted only at disposable resources:

```text
database probe after cleanup: 0
container probe after cleanup: 0
volume probe after cleanup: 0
```

The candidate image was preserved as required. Existing runtime remained:

```text
business-assistant-nocobase-1: running, healthy
start time unchanged: 2026-12-20T10:38:16.757362139Z
business-system-nocobase-db-1: running, healthy
business-system-redis-1: running, healthy
business-system-chatwoot-1: running
business-system-chatwoot-db-1: running, healthy
business-system-sidekiq-1: running
```

No existing database, `/app/config.yml`, `/app/storage`, Chatwoot integration or webhook was modified.

## Plugin lifecycle and rollback

The smoke plugin was validated through application composition-root registration and actual HTTP behavior in the disposable runtime. No destructive unregister/disable operation was run. Rollback remains image-level: keep the current deployment on its existing image and select `business-assistant:v3.1-smoke-candidate` only in a separately approved compose change. The existing image tag and runtime container remain untouched.

## Integrity checks

- Core checkout at pinned commit remained clean.
- No `.env` or `config.yml` was staged or committed.
- No new public port was exposed; isolated port was bound to `127.0.0.1` only.
- No broad Docker cleanup command was used.
- No database migration was run against `nocobase_v3` or any legacy database.

## Scope boundary

This validates only the NocoBase 3 customization baseline and smoke plugin. It does not deploy the candidate image, modify the current runtime, create business modules, or begin V3.2 Organization Foundation.
