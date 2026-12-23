# Business Assistant

**Business Assistant** is an open-source-first, multi-tenant enterprise AI assistant platform. It connects customer conversations across social channels to business knowledge and approved operational workflows, while providing internal AI assistants for employees and managers.

**Status:** Architecture and planning; no V3 runtime or production functionality is claimed. **Repository:** independent greenfield project; **not** a branch, rename, or direct upgrade of Business-System.

## Product goals
1. **Customer service:** Assist customers on Facebook Messenger, Zalo (subject to supported integration), Telegram, and website live chat through Chatwoot, with reliable human handoff.
2. **Enterprise knowledge:** Answer from approved organization, brand, and campus knowledge with attributable evidence; abstain or escalate when information is insufficient.
3. **Internal assistants:** Support authorized staff with role-scoped business information and approved actions.
4. **Business operations:** Capture and track customer requests (first use case: parent campus tours); integrate calendars or other services only after reliable core workflows.
5. **Multi-tenancy:** Serve multiple organizations and brands without cross-tenant data disclosure.

## Architecture direction (to be verified)
- **NocoBase 3 Core**: intended application/data/knowledge/agent platform. Verify actual free source, licensing, extension APIs, ACL and Knowledge/Agent features against pinned source before implementation.
- **Chatwoot**: conversation hub and human-agent inbox.
- **PostgreSQL**: existing shared infrastructure, **dedicated owner-created database `nocobase_v3`**.
- **Redis**: reuse existing infrastructure with isolated namespace/credentials as supported.
- **LLM**: configurable provider, with model-only conversation clearly separated from evidence-backed business claims.
- **Integration layer**: smallest supported native NocoBase 3 extension for Chatwoot webhook/dispatch; no separate gateway unless a demonstrated technical constraint requires it.

## Core domain
`Organization → Brand → Campus`; campus schedules; Knowledge spaces/documents/approval; AI Agent and authorization; Chatwoot integration mapping; conversation/session; event ledger; parent tour requests. Exact schema follows NocoBase 3 native capabilities.

## Non-goals for initial release
No unverified automatic bookings, no blanket claim of native vector RAG, no migration of NocoBase 2.x database or plugin code, no paid-feature bypass, no production Chatwoot webhook cutover during bootstrap.

## Documentation
- [Project vision, scope and success metrics](docs/PROJECT_VISION.vi.md)
- [Architecture and infrastructure](docs/ARCHITECTURE.vi.md)
- [Roadmap](docs/ROADMAP.vi.md)
- [Execution plan](docs/IMPLEMENTATION_PLAN.vi.md)
- [Codex kickoff](docs/CODEX_KICKOFF.vi.md)

## Provenance
The separate historical project [Business-System](https://github.com/tin7117/Business-System) supplies **reference behavior and lessons**, not V3 source ownership or a migration mandate. Its Renew line was frozen at the R3b boundary. Any transfer requires deliberate re-design and verification.

## Start dev
SERVICES=$(docker compose -f compose.yaml -f compose.dev.yaml config --services | grep -v '^nocobase$')
docker compose -f compose.yaml -f compose.dev.yaml up -d $SERVICES
