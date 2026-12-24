import { decryptSecret } from './secret-crypto.js';

export interface ChatwootHandoffIntegration {
  chatwootBaseUrl: string;
  chatwootApiTokenEncrypted: string;
  handoffTeamId?: number | string | null;
}

export interface ChatwootHandoffTarget {
  accountId: number | string;
  conversationId: number | string;
}

/** Routes a conversation to a human: reopens it (in case it was auto-resolved)
 * and, when the integration has a configured team, assigns it there; with no
 * team configured it is left open and unassigned so it still surfaces in the
 * inbox's "unassigned" queue rather than silently staying with the bot.
 * Reuses the exact fetch/token pattern already used for outbound messages
 * (`workflows/chatwoot-ai-response/server/execute.ts`) instead of a new
 * secret-handling path. Endpoints are Chatwoot's stable public v1 API;
 * verify them against the deployed Chatwoot version before relying on this
 * in production (see docs/tasks/TASK_05, "Mở"). */
export async function performChatwootHandoff(
  integration: ChatwootHandoffIntegration,
  target: ChatwootHandoffTarget,
): Promise<void> {
  const base = `${String(integration.chatwootBaseUrl).replace(/\/$/, '')}/api/v1/accounts/${target.accountId}/conversations/${target.conversationId}`;
  const headers = {
    api_access_token: decryptSecret(integration.chatwootApiTokenEncrypted),
    'content-type': 'application/json',
  };
  const toggleStatus = await fetch(`${base}/toggle_status`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ status: 'open' }),
  });
  if (!toggleStatus.ok)
    throw new Error(`Chatwoot handoff toggle_status failed (${toggleStatus.status})`);
  const teamId = integration.handoffTeamId;
  if (teamId !== undefined && teamId !== null && String(teamId).trim() !== '') {
    const assign = await fetch(`${base}/assignments`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ team_id: Number(teamId) }),
    });
    if (!assign.ok)
      throw new Error(`Chatwoot handoff assignment failed (${assign.status})`);
  }
}
