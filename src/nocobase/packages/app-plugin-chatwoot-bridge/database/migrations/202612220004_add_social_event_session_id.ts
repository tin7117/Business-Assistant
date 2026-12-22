import { defineMigration } from '@nocobase/db';

export default defineMigration({
  name: '202612220004_add_social_event_session_id',
  async up({ builder }) {
    await builder.addField('socialEvents', { name: 'sessionId', type: 'string', length: 255, nullable: true });
  },
  async down() {},
});
