import { defineMigration } from '@nocobase/db';

export default defineMigration({
  name: '202612250001_add_human_handoff_state',
  async up({ builder }) {
    await builder.addField('chatwootIntegrations', { name: 'handoffTeamId', type: 'integer', nullable: true });
    await builder.addField('chatwootConversationContexts', { name: 'awaitingHandoffConfirmation', type: 'boolean', defaultValue: false, nullable: false });
    await builder.addField('chatwootConversationContexts', { name: 'aiHandedOff', type: 'boolean', defaultValue: false, nullable: false });
    // `socialEvents.status`/`outboundStatus` are unconstrained free-text
    // columns (see 202612220001_create_chatwoot_bridge.ts): the new values
    // used by the handoff flow ('handed_off', 'suppressed') need no schema
    // change here.
  },
  async down({ builder }) {
    await (builder as any).removeField('chatwootConversationContexts', 'aiHandedOff');
    await (builder as any).removeField('chatwootConversationContexts', 'awaitingHandoffConfirmation');
    await (builder as any).removeField('chatwootIntegrations', 'handoffTeamId');
  },
});
