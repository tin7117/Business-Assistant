# Codex prompt — Business Assistant runtime bootstrap

Repository: `https://github.com/tin7117/Business-Assistant`, default branch `main`. Work on a feature branch and open a PR. Read `README.md`, `docs/ARCHITECTURE.vi.md`, `docs/RUNTIME_CUTOVER.vi.md`, `docs/RUNTIME_INFRASTRUCTURE.vi.md`, `docs/CODEX_KICKOFF.vi.md`, `compose.yaml`, `.env.example` and `.env.infrastructure.example` first.

## Owner decisions
- Business-Assistant is a **new independent repository**, not a branch of Business-System.
- **NocoBase 3 Core replaces NocoBase 2** on host localhost port `13000`. Owner will stop only old NocoBase service at cutover. Do not run `docker compose down` on old project.
- Reuse existing PostgreSQL `nocobase-db`, Redis `redis`, Chatwoot `chatwoot`, Sidekiq and `chatwoot-db` on their existing Docker network; **no duplicate infrastructure**. Keep Chatwoot on `13001`.
- PostgreSQL DB `nocobase_v3` **already created by owner**. Do not create/drop/reset it or touch `business_system_renew`.
- **No V3 suffix on application env keys:** `NOCOBASE_IMAGE`, `NOCOBASE_CONTAINER_PORT`, `NOCOBASE_STORAGE_PATH`. Database name `nocobase_v3` remains unchanged as an existing physical identifier.
- New isolated NocoBase app storage and secrets. Never reuse Renew storage or app encryption keys.

## Task
1. Audit official NocoBase 3 Core source, pinned release, license, supported Docker build/runtime, actual internal port, config.yml/env schema and persistent storage path. Verify whether `pnpm create @nocobase/app@beta` and the proposed image `business-assistant:3.0.0-beta` are appropriate; do not assume a guessed image tag is official or production-ready.
2. Scaffold supported NocoBase 3 application in this repository. Create Dockerfile, pinned dependency versions/lockfile and build scripts as necessary. Use `NOCOBASE_IMAGE` for the locally built image (tag version based on verified pinned source).
3. **Correct `compose.yaml`** to the verified NocoBase 3 config and mount layout; existing NocoBase 2 env keys are only placeholders. Keep a single app service and external network. Align `.env.example`, `.env.infrastructure.example`, docs and scripts; eliminate outdated parallel-runtime/13002 instructions and deprecated `NOCOBASE_V3_*`/ `BA_V3_*` references. Avoid renaming the actual `nocobase_v3` database.
4. Add a safe preflight script/runbook: read-only check existing network, old app port release, DB presence/permissions and service health. No automatic stopping of old NocoBase, DB migrations, webhook reroute or server deployment.
5. Validate build/typecheck/tests and `docker compose config` using dummy credentials; do not use live secrets. Record exact source links, pinned image/version, commands, PASS/BLOCKED and unverified items in `docs/evidence/RUNTIME_BOOTSTRAP.vi.md`.
6. Commit and push a feature branch, open PR and update Issue #1 with evidence. **STOP for owner approval before any runtime changes**.

## Acceptance
Independent source and Compose, correct NocoBase 3 runtime contract, app port 13000 after V2 stops, database `nocobase_v3`, shared services preserved, no live infrastructure changes and no V3 suffix on application env keys.
