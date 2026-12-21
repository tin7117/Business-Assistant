# Business Assistant — Product and engineering roadmap

Milestones are **sequential gates**, not calendar promises. All statuses start PLANNED.

| Phase | Goal | Deliverable | Acceptance gate |
|---|---|---|---|
| V3.0 Discovery | Validate NocoBase 3 Core | Pinned version/license/source audit, capability matrix, gaps | Source-verifiable APIs, Community license, architecture decision |
| V3.1 Foundation | Bootstrap independent project | Official app scaffold, isolated compose/env, CI/unit tests, backup/rollback plan | Build PASS; infrastructure isolation; runtime NOT_RUN until approval |
| V3.2 Organization | Multi-tenant structure | Organizations, brands, campuses, schedules, native admin | `PASS_OWNER_ACCEPTED` |
| V3.3-A Knowledge assessment | Xác minh capability và kiến trúc | Official native Knowledge audit, V2 source audit, Vietnamese retrieval assessment | `V3.3_A_RESEARCH_CORRECTED` |
| V3.3-B Knowledge runtime validation | Xác minh runtime Knowledge disposable | Official plugin, migrations, UI, CRUD, search, scope/access and AI path evidence | `V3.3_B_BLOCKED` — CRUD blocked by Knowledge permission provisioning |
| V3.4 Chatwoot | AI customer-service integration | Dynamic account/inbox mapping, authenticated inbound, agent reply, dedupe, takeover | Test inbox E2E, retry/race/handoff PASS |
| V3.5 Internal Agents | Staff assistants | Role-scoped agent configurations and tool access | Real execution-principal and negative privilege tests |
| V3.6 Business actions | Parent tour workflow | Validated multi-turn requests, persistence, status, optional sync | No false booking confirmation, idempotent create/update |
| V3.7 Hardening | Readiness | Security regression, 1k/10k FAQ benchmark, backups, logs, ops docs | Owner GO/NO-GO; production NOT_READY until approval |

## Priorities
**Must-have MVP:** V3.0–V3.4 with approved evidence, human handoff and tenant isolation. **Next:** V3.5–V3.6. **Before production:** V3.7. If native Knowledge/Agents are not source-verified, pause the relevant milestone and compare alternatives rather than quietly implementing custom RAG.

## Status definitions
PLANNED: design only. IN_PROGRESS: implementation started. PASS: tests/evidence linked. BLOCKED: unmet dependency. NOT_RUN: runtime not executed. NOT_VERIFIED: assertion lacks source/runtime proof.

## Decision gates
- After V3.0: confirm NocoBase 3 Core is viable.
- After V3.1: approve isolated deployment/database migrations.
- After V3.3: approve Knowledge architecture and evidence policy.
- After V3.4: approve channel routing beyond test inbox.
- After V3.7: explicit production decision.
