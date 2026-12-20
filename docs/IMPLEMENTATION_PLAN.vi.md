# Business Assistant — Engineering implementation plan

## Working model
New repository `tin7117/Business-Assistant`, default branch `main`. No Git history, source or migration automatically copied from `Business-System`. Use issues/PRs for implementation and approvals. Prefer small, testable changes.

## Step 0 — Verify platform before coding
Pin official NocoBase 3 Core release and inspect package sources, license, Node/pnpm requirements, app bootstrap, database migrations, auth/ACL, Knowledge search, Agent execution, sessions, plugins/hooks, Hono endpoints, background jobs and API stability. Record SOURCE_VERIFIED/DOCS_ONLY/NOT_VERIFIED with links, exact file paths and negative findings. Document fallback options and decision points.

## Step 1 — Source scaffold (Codex initial assignment)
Initialize official NocoBase 3 Core application workspace in this repo; separate compose overlay, Dockerfile only if needed, `.env.example`, version lockfile, scripts, health checks, CI/lint/tests, local dev docs. Prepare PostgreSQL connection via environment referencing existing owner-created `nocobase_v3`; never store secrets. Do not execute schema changes or deploy yet. Preserve existing infra.

## Step 2 — Data/domain model
Native-first organization, brand, campus, schedule. Identify native equivalents before custom tables. Add tenant scope/constraints and migrations. Define mapping from historical data with review statuses. Do not import before explicit approval.

## Step 3 — Knowledge and Agents
Native knowledge lifecycle, approved-only ingestion, principal-scoped retrieval, evidence source IDs and citations; 0–N candidate serialization and grounding checks for high-risk claims. Measure retrieval quality in Vietnamese. Agents must use verified execution principals and tool permissions.

## Step 4 — Chatwoot Bridge
Port **behavior**, not 2.x implementation. Resolve dynamic account/inbox, secrets and agent mapping; verify actual webhook signature/event format; reserve inbound events with unique keys, deliver outbound with claim/reconcile, block AI when human takes over, preserve conversation identity. Test on separate inbox.

## Step 5 — Parent tour workflow
Define native model and action, multi-turn missing-field collection, input validation, campus-scoped authorization, requested/confirmed states and idempotent updates. Google Calendar/sheets connector optional after core acceptance.

## Step 6 — Production readiness
Negative ACL/cross-tenant tests, idempotency and concurrency, backup/restore, observability, load and token-cost benchmarks, secrets handling, recovery runbook. Explicit owner signoff.

## Operational restrictions
- Database `nocobase_v3` exists; never create/drop/reset it.
- Keep shared PostgreSQL/Redis/Chatwoot and old NocoBase 2 runtime unchanged.
- No deployment, migration, restart, public endpoint, Chatwoot webhook changes or production outbound without owner approval.
- Keep source-only evidence distinct from actual runtime PASS.
