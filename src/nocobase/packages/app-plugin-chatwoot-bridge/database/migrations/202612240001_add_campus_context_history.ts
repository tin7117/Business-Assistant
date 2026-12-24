import { defineMigration } from '@nocobase/db';

export default defineMigration({
  name: '202612240001_add_campus_context_history',
  async up({ builder }) {
    await builder.createCollection('campusContextChangeLog', (c) => {
      c.increments('id');
      c.integer('contextId', { nullable: false });
      c.integer('eventId', { nullable: true });
      c.integer('oldCampusId', { nullable: true });
      c.integer('newCampusId', { nullable: true });
      c.string('source', { length: 32, nullable: false });
      c.text('matchedText', { nullable: true });
      c.datetime('createdAt', { nullable: false });
      c.foreignKey('contextId', {
        references: { collection: 'chatwootConversationContexts', fields: ['id'] },
        name: 'fk_campus_context_change_log_context',
      });
      c.index(['contextId'], { name: 'idx_campus_context_change_log_context' });
    });
  },
  async down({ builder }) { await builder.dropCollection('campusContextChangeLog'); },
});
