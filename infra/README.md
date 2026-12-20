# Business Assistant — infrastructure bootstrap

**Current owner decision:** stop only NocoBase 2, keep PostgreSQL/Redis/Chatwoot/Sidekiq and shared volumes, run NocoBase 3 on the freed localhost port 13000 using independent [compose.yaml](../compose.yaml). Use existing owner-created database `nocobase_v3`. See [cutover runbook](../docs/RUNTIME_CUTOVER.vi.md).

The committed Compose is a **template**, not a verified deployable configuration. Codex must verify official NocoBase 3 Core image, environment variable schema, internal port and persistent storage path and then validate `docker compose config`. The shared Docker network name must be verified at runtime.

Never use `docker compose down` on the old Business-System stack, since that would stop shared infrastructure. Never delete or reset existing databases/volumes. Source and config changes do not authorize server deployment.
