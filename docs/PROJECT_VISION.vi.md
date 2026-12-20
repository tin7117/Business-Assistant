# Business Assistant — Project vision and goals
Date: 2026-12-20 | Status: Proposed baseline

## 1. Problem
Businesses operate multiple brands, locations, customer channels and knowledge sources. Customer-service agents repeatedly answer questions, while internal teams need scoped access to company information. Generic LLM responses may confidently invent policies, availability or pricing, creating operational risk.

## 2. Vision
A **business-native, multi-tenant AI assistant platform** where AI can converse naturally, find relevant **authorized** business evidence, execute explicitly approved business operations and transfer control to a human when appropriate.

## 3. Target users
- Enterprise administrators: configure organizations, brands, campuses, agents, channels, permissions and knowledge.
- Knowledge owners: create, review, approve, archive and audit knowledge.
- Customer service staff: supervise AI, take over conversations and inspect handoff context.
- Managers and employees: internal assistants with access scoped to their real authorization.
- Customers/parents: ask questions and submit requests via social channels.

## 4. Core capabilities
**P0 — Foundation:** organizations/brands/campuses; tenant separation; application administration; configurable AI providers; health/observability.
**P1 — Knowledge:** approved knowledge lifecycle, scoped retrieval, evidence references, deterministic policy for unsupported claims; no unauthorized/pending documents.
**P2 — Omnichannel service:** Chatwoot inbox mapping, webhook authenticity, inbound deduplication, conversation context, AI reply, human takeover, outbound reconciliation.
**P3 — Internal AI:** role-based staff assistants, tools with least privilege and audit trail.
**P4 — Business workflows:** structured parent tour requests and later other actions; never confuse requested with confirmed booking.
**P5 — Scale/operations:** tenant onboarding, monitoring, backups, performance and security regression.

## 5. First demonstration tenant
Busy Bees → Small Wonder → five campuses (Quận 4, Thủ Đức, Gò Vấp, Bình Lợi, Bình Thạnh). Historical 78 FAQs are **reference data** and must be imported only after source/license/authorization review. Their historical approval statuses (5 verified, 73 pending_review) are not upgraded automatically.

## 6. Non-functional requirements
- Tenant/role authorization is enforced server-side **before** knowledge candidate ranking and before action execution.
- No knowledge answer without attributable authorized evidence; LLM citation alone is not proof.
- Human takeover and inbound/outbound idempotency are mandatory.
- Configurable integrations and secrets; no hardcoded brand/campus/knowledge scope.
- Source-pinned, repeatable deployment, migrations, backup/restore and audit logs.
- Performance and cost targets are **to be set from measured baselines**, not invented estimates.

## 7. Acceptance / success
Demo tenant can manage org structure and reviewed knowledge; a real non-admin agent retrieves only authorized evidence; Chatwoot test inbox handles end-to-end messages without duplicate sends; human takeover blocks AI outbound; parent tour request is persisted idempotently with honest status; negative cross-tenant tests pass. Production requires explicit owner signoff.

## 8. Out of scope initially
Unverified autonomous decision-making, unrestricted internet answers about business policy, automatic confirmed reservations, complex enterprise billing and migration of old database internals.
