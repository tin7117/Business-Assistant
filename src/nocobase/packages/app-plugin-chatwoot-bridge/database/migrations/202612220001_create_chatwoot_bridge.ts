import { defineMigration } from '@nocobase/db';

export default defineMigration({
  name: '202612220001_create_chatwoot_bridge',
  async up({ builder }) {
    await builder.createCollection('chatwootIntegrations', (c) => {
      c.increments('id');
      c.string('name', { length: 255, nullable: false });
      c.integer('chatwootAccountId', { nullable: false });
      c.integer('chatwootInboxId', { nullable: false });
      c.string('aiEmployeeUsername', { length: 255, nullable: false });
      c.string('executionPrincipalRef', { length: 255, nullable: false });
      c.string('accessTokenRef', { length: 255, nullable: false });
      c.string('webhookSecretRef', { length: 255, nullable: true });
      c.string('chatwootBaseUrl', { length: 1024, nullable: false });
      c.boolean('enabled', { defaultValue: false, nullable: false });
      c.unique(['chatwootAccountId', 'chatwootInboxId'], { name: 'uq_chatwoot_integration_account_inbox' });
    });
    await builder.createCollection('socialEvents', (c) => {
      c.increments('id');
      c.string('externalEventId', { length: 512, nullable: false });
      c.integer('integrationId', { nullable: false });
      c.integer('accountId', { nullable: false });
      c.integer('inboxId', { nullable: false });
      c.integer('conversationId', { nullable: false });
      c.integer('messageId', { nullable: false });
      c.string('eventType', { length: 64, nullable: false });
      c.string('messageType', { length: 64, nullable: true });
      c.string('senderType', { length: 64, nullable: true });
      c.text('content', { nullable: true });
      c.string('status', { length: 32, defaultValue: 'received', nullable: false });
      c.string('requestId', { length: 255, nullable: true });
      c.string('turnId', { length: 255, nullable: true });
      c.string('executionId', { length: 255, nullable: true });
      c.string('outboundStatus', { length: 32, defaultValue: 'disabled', nullable: false });
      c.integer('outboundMessageId', { nullable: true });
      c.text('error', { nullable: true });
      c.date('receivedAt', { nullable: false });
      c.date('processedAt', { nullable: true });
      c.unique(['externalEventId'], { name: 'uq_social_events_external_event' });
      c.index(['accountId', 'inboxId', 'conversationId'], { name: 'idx_social_events_conversation' });
      c.index(['status'], { name: 'idx_social_events_status' });
    });
  },
  async down({ builder }) { await builder.dropCollection('socialEvents'); await builder.dropCollection('chatwootIntegrations'); },
});
