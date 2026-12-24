import { defineMigration } from '@nocobase/db';

export default defineMigration({
  name: '202612220001_add_space_binding_grants',
  async up({ builder }) {
    await builder.addField('knowledgeSpaceBindings', { name: 'grantedPermissionSets', type: 'json', defaultValue: [] });
    await builder.addField('knowledgeSpaceBindings', { name: 'grantedUserIds', type: 'json', defaultValue: [] });
  },
  async down() {
    // Nullable metadata fields are retained for rollback safety.
  },
});
