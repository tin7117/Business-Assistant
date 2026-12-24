import { defineMigration } from '@nocobase/db';

export default defineMigration({
  name: '202612220002_add_encrypted_chatwoot_secrets',
  async up({ builder }) {
    await builder.addField('chatwootIntegrations', { name: 'chatwootApiTokenEncrypted', type: 'string', length: 4096, nullable: true });
    await builder.addField('chatwootIntegrations', { name: 'webhookSecretEncrypted', type: 'string', length: 4096, nullable: true });
  },
  async down({ builder }) {
    // The release-set builder has no portable removeField operation. Rollback is
    // handled by the deployment rollback (the fields are nullable and inert).
  },
});
