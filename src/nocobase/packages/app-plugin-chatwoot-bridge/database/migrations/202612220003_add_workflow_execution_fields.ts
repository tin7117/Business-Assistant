import { defineMigration } from '@nocobase/db';

export default defineMigration({
  name: '202612220003_add_workflow_execution_fields',
  async up({ builder }) {
    await builder.addField('chatwootIntegrations', { name: 'workflowKey', type: 'string', length: 255, nullable: true });
    await builder.addField('socialEvents', { name: 'workflowRunId', type: 'string', length: 255, nullable: true });
    await builder.addField('socialEvents', { name: 'aiResponse', type: 'text', nullable: true });
    await builder.addField('socialEvents', { name: 'sessionId', type: 'string', length: 255, nullable: true });
  },
  async down() {},
});
