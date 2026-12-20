> **Superseded deployment decision (2026-12-20):** V3 **replaces** the old NocoBase application on localhost port 13000; shared services remain. See [RUNTIME_CUTOVER.vi.md](RUNTIME_CUTOVER.vi.md). The earlier parallel-port proposal is obsolete.

# Business Assistant — Runtime and infrastructure baseline
Date: 2026-12-20 | State: **SOURCE_VERIFIED_RENEW / V3_RUNTIME_NOT_VERIFIED**

## Verified reference
Source: `tin7117/Business-System`, branch `renew/native-ai-first`, `compose.yaml`, `.env.example`, `docs/planning/renew/R0_PROVISIONING_RUNBOOK.vi.md`, `docs/planning/renew/R1_R2_ARCHITECTURE_REPORT_FOR_R3_REVIEW.vi.md`. This is **repository configuration evidence**, not live `docker ps`/network/database inspection.

| Service | Renew compose setting | V3 decision |
|---|---|---|
| Compose project | `business-system` | independent project `business-assistant` |
| NocoBase DB | `nocobase-db`, `postgres:16`, port 5432 internal, named volume `nocobase_db` | reuse; **do not create/alter DB service** |
| Renew DB | `business_system_renew`, user `nocobase` | read-only historical baseline |
| V3 DB | owner-created `nocobase_v3` | same PostgreSQL server, verify DB exists, privileges and contents before any writes |
| NocoBase 2 | `nocobase`, image `business-system-nocobase:2.2.57-pg-client`, localhost `13000:80`, `nocobase_storage` | preserve |
| Chatwoot DB | `chatwoot-db`, `pgvector/pgvector:pg16`, dedicated `chatwoot_db` volume | preserve; **not** the NocoBase DB |
| Redis | `redis`, `redis:7-alpine`, auth enabled, `redis_data` | reuse; isolate V3 key prefix/DB if supported |
| Chatwoot | `chatwoot`, Rails app port `3000`, localhost `13001:3000`, `chatwoot_storage` | preserve; use test inbox |
| Sidekiq | `sidekiq`, same Chatwoot image, Redis | preserve |
| Time zone | `Asia/Ho_Chi_Minh` | use same time zone |
| Network | Docker Compose default network; expected `business-system_default` | **verify actual network name** before connecting V3 |

## Important distinctions
- The NocoBase PostgreSQL container `nocobase-db` is **not** `chatwoot-db`. The latter has pgvector image but does **not** imply pgvector is installed in `nocobase_v3` or available to V3 Knowledge.
- Renew `compose.yaml` uses `DB_DIALECT`, `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USER`, `DB_PASSWORD`, `APP_KEY`, `ENCRYPTION_FIELD_KEY` for **NocoBase 2**. Their NocoBase 3 equivalents are **NOT_VERIFIED**; do not assume drop-in compatibility.
- Actual service names, Docker network, exposed ports, image digests, DB credentials and permissions require read-only runtime verification.
- The public endpoint/tunnel for NocoBase 3 is not configured; existing Chatwoot/Telegram webhook must not be altered.
- Historical Chatwoot Renew demo account/inbox IDs are not V3 configuration; verify and create isolated test integration before use.

## V3 intended topology
```text
Existing Docker Compose project: business-system
  nocobase-db (PostgreSQL 16)
    ├── business_system_renew [PRESERVE]
    └── nocobase_v3          [OWNER-CREATED; DO NOT RESET]
  redis                     [PRESERVE]
  chatwoot + sidekiq         [PRESERVE]
  chatwoot-db                [PRESERVE]
  nocobase 2.2.57            [PRESERVE, localhost:13000]

New Docker Compose project: business-assistant
  nocobase3-app              [NEW; official runtime image/command TBD]
  separate app storage      [NEW]
  localhost:13000 (REUSE after old NocoBase is stopped)
  external Docker network → business-system_default (VERIFY NAME)
```

## Live verification checklist (read-only, before provisioning)
1. `docker compose -p business-system ps` and `docker network ls`; verify network actual name and attached containers.
2. Verify old NocoBase is stopped and `127.0.0.1:13000` is free before V3 starts; keep Chatwoot 13001.
3. Read image/version, volume mounts and service health without exposing secrets.
4. Check `nocobase_v3` existence, owner, grants and table inventory using approved read-only DB access; **no create/drop/reset/migrate**.
5. Verify NocoBase 3 official image/build, Node/pnpm versions, env variable names, application start command and required PostgreSQL extensions from pinned source.
6. Confirm resource capacity, backups, separate app storage and rollback plan.
7. Obtain explicit owner approval before deployment, schema changes, service restart, webhook edits or external calls.

## Status
Infrastructure mapping: SOURCE_VERIFIED (Renew compose only). V3 runtime deployed: NOT_RUN. V3 database existence: OWNER_REPORTED, NOT_INDEPENDENTLY_VERIFIED. No live server access or changes performed by this document.
