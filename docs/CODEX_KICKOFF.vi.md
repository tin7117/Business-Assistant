# Codex — Initial implementation assignment for Business Assistant

**Target:** `tin7117/Business-Assistant` on `main` (or a new feature branch with PR). This is a NEW repository, not `Business-System` branch `v3/native-core`. Read README, PROJECT_VISION, ARCHITECTURE, ROADMAP, IMPLEMENTATION_PLAN, **docs/RUNTIME_INFRASTRUCTURE.vi.md**, **infra/README.md**, and **.env.infrastructure.example** first. Renew infrastructure facts are now inventoried from actual compose source; verify official V3 runtime variables before writing deployable config.

## Scope: V3.0 audit + V3.1 source-only bootstrap
1. Inspect repo, branch, status and available infrastructure documentation. Source of historical reference only: `tin7117/Business-System` frozen Renew R3b. Do not copy old 2.x runtime/plugin files, lockfiles, metadata or migration history.
2. Audit **official NocoBase 3 Core** source and license with pinned tag/commit. Verify Knowledge/Agents/ACL/session/plugin/Hono APIs, PostgreSQL support and Node toolchain; mark gaps UNKNOWN rather than assume.
3. Scaffold an official supported NocoBase 3 Core application (no hand-invented API contracts); commit version pins and lockfile.
4. Prepare isolated source-only compose configuration and `.env.example` for existing PostgreSQL `nocobase_v3`, Redis and Chatwoot. Distinct V3 service, port, volume, secrets. Do not run against existing live resources.
5. Add validation/test commands and CI where supported. Prepare DB migration definitions only when source-verified; **do not execute**. Add security/integration test plans for tenant ACL, Knowledge evidence, webhook signature, dedupe, takeover and retry.
6. Write `docs/evidence/V3_0_V3_1_BOOTSTRAP_REPORT.vi.md` with exact versions, source links/paths, changed files, commands and results, source-only PASS/BLOCKED, runtime NOT_RUN, DB NOT_TOUCHED, open questions and next owner approval.
7. Commit/push to this new repository and open PR or issue report for owner review. STOP.

## Hard restrictions
Do not create/drop/reset `nocobase_v3` (owner already created it). No migrations, deployment, service restarts, shared infrastructure edits, production webhook reroute, secrets, external LLM calls, live outbound, license bypass or core patch. Do not modify `Business-System`. If official V3 Core cannot be bootstrapped as assumed, stop and report blocker instead of inventing an unofficial scaffold.

## Definition of done
Official source-pinned scaffold; reproducible source build/test evidence; isolated infra configuration; clear API capability matrix; no runtime/DB mutations; explicit owner review gate.
