import { Flags } from '@oclif/core';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { AppCommand } from '@nocobase/app-cli';
import { databaseManagerToken } from '@nocobase/db';
import { workflowServiceToken } from '@nocobase/app-plugin-workflow/server';

export default class R3cTrigger extends AppCommand {
  static summary = 'Run one synthetic R3-C AI workflow execution.';
  static flags = {
    actor: Flags.string({ description: 'Optional execution principal username. Defaults to the enabled Integration principal.' }),
  };

  async run() {
    const { flags } = await this.parse(R3cTrigger);
    return this.withApp(async ({ app }) => {
      process.env.R3C_OUTBOUND_DISABLED = '1';
      await app.start();
      const db: any = app.container.resolve(databaseManagerToken).connection();
      const integrations = await db.repository('chatwootIntegrations').findMany({ filter: { enabled: true }, limit: 2 });
      const integration = integrations.find((row: any) => row.aiEmployeeUsername && row.executionPrincipalRef) ?? integrations[0];
      if (!integration) throw new Error('No enabled Chatwoot integration configured');
      const principalName = flags.actor || integration.executionPrincipalRef;
      if (!principalName) throw new Error('Integration has no execution principal configured');
      const principals = await db.repository('user').findMany({ filter: { username: principalName }, limit: 2 });
      const principal = principals[0];
      if (!principal?.id) throw new Error(`Execution principal not found: ${principalName}`);
      if (!integration.aiEmployeeUsername) throw new Error('Integration has no AI Employee configured');
      if (!integration.workflowKey) throw new Error('Integration has no workflow configured');
      const workflow = app.container.resolve(workflowServiceToken) as any;
      await workflow.synchronizeDeploymentArtifacts();
      const workflowRepositoryPath = '/app/dist/node_modules/@nocobase/app-plugin-workflow/dist/server/repositories/workflow-repository.js';
      const workflowRepoModule: any = await import(workflowRepositoryPath);
      const workflowRepository = new workflowRepoModule.WorkflowRepository(db, workflow);
      const artifactRoot = path.resolve(process.cwd(), 'dist/workflows', integration.workflowKey);
      const artifactHashes = (await readdir(artifactRoot)).filter((name) => /^[a-f0-9]{64}$/.test(name));
      if (artifactHashes.length) await workflowRepository.enable(artifactHashes.sort().at(-1));
      const sessionId = '9b8d6e24-6f8a-4b8d-9c4e-2a7d1f5e9031';
      if (!integration.workflowKey) throw new Error('Integration has no workflow configured');
      const receipt = await workflow.trigger(
        integration.workflowKey,
        {
          eventId: '60',
          content: 'Small Wonder có bao nhiêu cơ sở?',
          sessionId,
          employee: integration.aiEmployeeUsername,
          actorId: String(principal.id),
          integrationId: String(integration.id),
          chatwootConversationId: '21',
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
