import { Flags } from '@oclif/core';
import { AppCommand } from '@nocobase/app-cli';
import { databaseManagerToken } from '@nocobase/db';
import { workflowServiceToken } from '@nocobase/app-plugin-workflow/server';

export default class R3cTrigger extends AppCommand {
  static summary = 'Run one synthetic R3-C AI workflow execution.';
  static flags = {
    actor: Flags.string({ description: 'Execution principal username.', default: 'cskh_small_wonder' }),
  };

  async run() {
    const { flags } = await this.parse(R3cTrigger);
    return this.withApp(async ({ app }) => {
      process.env.R3C_OUTBOUND_DISABLED = '1';
      await app.start();
      const db: any = app.container.resolve(databaseManagerToken).connection();
      const principals = await db.repository('user').findMany({ filter: { username: flags.actor }, limit: 2 });
      const principal = principals[0];
      if (!principal?.id) throw new Error(`Execution principal not found: ${flags.actor}`);
      const integrations = await db.repository('chatwootIntegrations').findMany({ filter: { enabled: true }, limit: 2 });
      const integration = integrations.find((row: any) => row.aiEmployeeUsername === 'ai_assistant_service') ?? integrations[0];
      if (!integration) throw new Error('No enabled Chatwoot integration configured');
      const workflow = app.container.resolve(workflowServiceToken) as any;
      const sessionId = '9b8d6e24-6f8a-4b8d-9c4e-2a7d1f5e9031';
      const receipt = await workflow.trigger(
        integration.workflowKey || 'chatwoot-ai-response',
        {
          eventId: '60',
          content: 'Small Wonder có bao nhiêu cơ sở?',
          sessionId,
          employee: integration.aiEmployeeUsername || 'ai_assistant_service',
          actorId: String(principal.id),
        },
        { eventKey: 'r3c-synthetic-version-9-final-3' },
      );
      // workflow.trigger() is asynchronous; keep the CLI application alive
      // long enough for the single synthetic instruction and its diagnostics.
      await new Promise((resolve) => setTimeout(resolve, 30000));
      return { executionPrincipal: String(principal.id), workflow: receipt, outbound: 'disabled' };
    });
  }
}
