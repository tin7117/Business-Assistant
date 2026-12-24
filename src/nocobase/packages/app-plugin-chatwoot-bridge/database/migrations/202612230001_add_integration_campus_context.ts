import { defineMigration } from '@nocobase/db';

export default defineMigration({
  name: '202612230001_add_integration_campus_context',
  async up({ builder }) {
    await builder.addField('chatwootIntegrations', { name: 'organizationId', type: 'integer', nullable: true });
    await builder.addField('chatwootIntegrations', { name: 'brandId', type: 'integer', nullable: true });
    await builder.addField('chatwootIntegrations', { name: 'allowedCampusIds', type: 'json', nullable: true });
    await builder.createCollection('chatwootConversationContexts', (c) => {
      c.increments('id');
      c.integer('integrationId', { nullable: false });
      c.integer('chatwootConversationId', { nullable: false });
      c.string('sessionId', { length: 255, nullable: false });
      c.integer('activeCampusId', { nullable: true });
      c.unique(['integrationId', 'chatwootConversationId'], { name: 'uq_chatwoot_context_integration_conversation' });
      c.index(['sessionId'], { name: 'idx_chatwoot_context_session' });
    });
  },
  async down({ builder }) { await builder.dropCollection('chatwootConversationContexts'); await (builder as any).removeField('chatwootIntegrations', 'allowedCampusIds'); await (builder as any).removeField('chatwootIntegrations', 'brandId'); await (builder as any).removeField('chatwootIntegrations', 'organizationId'); },
});
