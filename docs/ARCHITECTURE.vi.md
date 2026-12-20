# Business Assistant — Architecture and infrastructure

## Intended logical flow
Customer (Facebook/Zalo/Telegram/Web) → Chatwoot → authenticated NocoBase 3 integration endpoint → conversation/session resolver → authorized Agent/Knowledge/tools → outbound delivery ledger → Chatwoot. Human takeover is checked before AI outbound. Internal employees use separately authenticated Agent entrypoints.

## Platform boundary
NocoBase 3 Core is a **candidate foundation**. Verify official repository/tag, license, actual free Knowledge search/indexing, agent execution, authorization identity, plugin lifecycle, API/webhook extension and persistent sessions before committing to the design. Do not assume 2.x APIs are compatible.

## Domain boundaries
- Organization: top-level tenant; brand: subordinate business; campus: physical/service location.
- Knowledge: native knowledge objects where available; approved status, scope, source ID and version.
- Authorization: principal → tenant/role → allowed resources; conversational campus focus never expands permissions.
- AI Agent: configured model, skills/tools, execution principal and evidence policy.
- Integration: provider/channel/account/inbox mapping, secrets, enabled state, routing and audit.
- Conversation: external Chatwoot conversation key, session state, takeover flag and context window.
- Delivery: unique inbound external event ID, outbound claim/complete, reconciliation on uncertainty.
- Parent tour: campus, contact, requested time, status and optional external sync ID.

## Existing infrastructure — reuse, do not replace
| Resource | Decision |
|---|---|
| PostgreSQL server | Reuse current server |
| PostgreSQL database | `nocobase_v3`, **already created by owner**; never recreate/drop/reset |
| Redis | Reuse service, isolate keys/namespace or logical DB if supported |
| Chatwoot | Reuse current deployment, use **separate test inbox** before any live mapping |
| NocoBase 2.x Renew | Historical reference only; leave running and untouched |
| NocoBase 3 | New isolated service, volumes, credentials, port and env |
| Reverse proxy/tunnel | Existing services remain intact; no webhook/public route changes without approval |

## Security and reliability
Webhook authentication/signature verification must match the actual Chatwoot version; never copy an assumed HMAC scheme without source/traffic verification. Use strict timeouts, deduplication and safe retry/reconciliation. Validate principal, tenant, knowledge scope and approval status server-side. Audit AI decisions and tool calls without leaking secrets or sensitive messages.

## Native-first decision rule
1. Use verified free native features.
2. If a required capability is absent, propose a minimal supported extension and tests.
3. If no safe extension exists, mark BLOCKED and request a decision; do not patch core or recreate proprietary features.
4. Never assert RAG, ACL, or Chatwoot integration as complete before E2E verification.

## Infrastructure change control
Docs/scaffold first. Separate approval before connecting to live database, migrations, container starts, service restarts, Chatwoot webhook changes or external message delivery.
