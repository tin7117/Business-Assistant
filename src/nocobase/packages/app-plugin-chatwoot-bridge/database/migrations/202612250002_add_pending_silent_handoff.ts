import { defineMigration } from '@nocobase/db';

export default defineMigration({
  name: '202612250002_add_pending_silent_handoff',
  async up({ builder }) {
    await builder.addField('chatwootConversationContexts', {
      name: 'pendingSilentHandoff',
      type: 'boolean',
      defaultValue: false,
      nullable: false,
    });
  },
  async down({ builder }) {
    await (builder as any).removeField('chatwootConversationContexts', 'pendingSilentHandoff');
  },
});
