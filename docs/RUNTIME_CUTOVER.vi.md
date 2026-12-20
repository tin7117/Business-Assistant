# Business Assistant — NocoBase 2 → 3 replacement cutover

## Owner decision (2026-12-20)
- Stop **only** the old NocoBase 2.2.57 application.
- Keep existing PostgreSQL `nocobase-db`, Redis `redis`, Chatwoot `chatwoot`, Sidekiq `sidekiq`, Chatwoot PostgreSQL `chatwoot-db`, their volumes, and existing tunnels untouched.
- Use **independent** `tin7117/Business-Assistant/compose.yaml` with a single NocoBase 3 service, joining the existing shared Docker network. Do not launch a duplicate infrastructure stack.
- Reuse host localhost port `13000` **after** old NocoBase has stopped; Chatwoot stays on localhost `13001`.
- Connect to the **owner-created** database `nocobase_v3` on existing `nocobase-db`; keep `business_system_renew` and its storage intact.
- New V3 app key, encryption key and dedicated app volume. Avoid old NocoBase storage reuse.

## Critical caveats
`compose.yaml` is a **transition template**. Image tag, startup command, internal port, persistent storage path and actual V3 environment variable names are NOT yet verified against pinned NocoBase 3 Core source. NocoBase 2 variable names in Compose are explicitly candidate mappings. Codex must fix these before runtime approval.

The Docker network `business-system_default` is inferred from Renew Compose project name, not independently checked against the live Docker daemon. The old `nocobase-db` service may require its Compose project to remain up. Stopping the entire old Compose project via `docker compose down` would also stop shared services and is **prohibited**.

## Controlled runbook — not executed
1. Read-only: `docker compose -p business-system ps`, `docker network ls`, `docker ps --format 'table {{.Names}}\t{{.Image}}\t{{.Ports}}'`; verify shared services and network.
2. Read-only: verify `nocobase_v3` exists and inspect grants/table inventory without changing the database; confirm backup/rollback for both DBs and storage.
3. Pin official NocoBase 3 image/version and verify Compose runtime env names, storage path and internal HTTP port from source. Validate `docker compose config` with safe placeholders.
4. Ensure no in-flight old NocoBase jobs or webhook deliveries; disable old NocoBase Chatwoot routing or isolate test inbox, without changing live Chatwoot webhook until explicitly approved.
5. After owner approval, stop **only** old NocoBase service: from **Business-System project directory** use `docker compose -p business-system stop nocobase` (do not run `down`). Confirm 13000 is free. Existing PostgreSQL/Redis/Chatwoot/Sidekiq must remain healthy.
6. After separate approval for DB schema writes and deploy, start V3 from **Business-Assistant directory** using `docker compose up -d nocobase`; monitor health and migration logs. Do not assume that first boot is read-only; many apps initialize schema automatically.
7. Validate V3 application health, DB identity `nocobase_v3`, shared service health, storage isolation and no old DB changes. Only then proceed to Knowledge/Agents/Chatwoot test inbox.
8. Rollback: stop V3 service only, restore old NocoBase service/port using its original Compose project, preserving V3 DB for analysis. Do not use `down -v` or delete shared resources.

## Acceptance evidence
- Old NocoBase stopped; shared services remain healthy; port 13000 owned only by V3.
- New V3 container connects to `nocobase_v3`, not `business_system_renew`.
- Existing Chatwoot on 13001 and both PostgreSQL instances untouched.
- NocoBase 3 image/command/env verified; health and source/version evidence captured.
- No production Chatwoot routing until separate integration approval.

**Current state:** Compose template committed; cutover NOT_EXECUTED; V3 runtime NOT_VERIFIED.
