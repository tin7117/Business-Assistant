# Business Assistant — isolated infrastructure bootstrap

The reference source is [Renew compose](https://github.com/tin7117/Business-System/blob/renew/native-ai-first/compose.yaml). See [runtime inventory](../docs/RUNTIME_INFRASTRUCTURE.vi.md).

**Do not copy Renew compose and run it again.** That would create duplicate PostgreSQL/Redis/Chatwoot services and may conflict with existing ports/volumes.

## Current stage
Only `.env.infrastructure.example` and the runtime inventory are prepared. No executable V3 Compose has been committed because official NocoBase 3 Core image, environment schema, startup command and internal port have not yet been verified. Codex must source-verify these before creating a deployable `infra/compose.yaml`.

## Required deployment behavior
- New project `business-assistant` connects to existing external network (likely `business-system_default`; verify).
- Only one new NocoBase 3 application service plus dedicated app storage; no PostgreSQL/Redis/Chatwoot duplicates.
- DB target: existing `nocobase_v3`; no create/drop/reset.
- New host port suggested `127.0.0.1:13002` if free.
- Credentials injected through protected environment/secrets, not committed.
- Never modify Renew app, Chatwoot webhook, existing tunnel or shared infra without explicit approval.

## Next steps for Codex
1. Inspect live Docker network/ports and PostgreSQL DB with read-only commands only after access is authorized.
2. Verify official NocoBase 3 Core app bootstrap from pinned source.
3. Generate supported Dockerfile/compose and env mapping; run `docker compose config` locally/offline where possible.
4. Record exact runtime evidence and request deployment approval before any `up`, migrations or restarts.
