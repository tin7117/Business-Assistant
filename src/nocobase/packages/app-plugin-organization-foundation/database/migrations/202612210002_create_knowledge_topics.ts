import { defineMigration } from '@nocobase/db';

export default defineMigration({
  name: '202612210002_create_knowledge_topics',
  async up({ builder }) {
    await builder.createCollection('knowledgeTopics', (collection) => {
      collection.increments('id');
      collection.string('name', { length: 255, nullable: false });
      collection.unique(['name'], { name: 'uq_knowledge_topics_name' });
    });
  },
  async down({ builder }) {
    await builder.dropCollection('knowledgeTopics');
  },
});
