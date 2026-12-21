import { defineMigration } from '@nocobase/db';

export default defineMigration({
  name: '202612210003_create_knowledge_space_bindings',
  async up({ builder }) {
    await builder.createCollection('knowledgeSpaceBindings', (collection) => {
      collection.increments('id');
      collection.string('spaceId', { length: 128, nullable: false });
      collection.string('entityType', { length: 32, nullable: false });
      collection.string('entityId', { length: 128, nullable: false });
      collection.boolean('enabled', { defaultValue: true, nullable: false });
      collection.string('status', { length: 32, defaultValue: 'valid', nullable: false });
      collection.string('displayName', { length: 255, nullable: true });
      collection.unique(['entityType', 'entityId'], { name: 'uq_knowledge_space_binding_entity' });
      collection.unique(['spaceId'], { name: 'uq_knowledge_space_binding_space' });
      collection.index(['enabled', 'status'], { name: 'idx_knowledge_space_binding_active' });
    });
  },
  async down({ builder }) {
    await builder.dropCollection('knowledgeSpaceBindings');
  },
});
