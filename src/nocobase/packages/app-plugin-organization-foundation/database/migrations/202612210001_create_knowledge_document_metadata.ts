import { defineMigration } from '@nocobase/db';

export default defineMigration({
  name: '202612210001_create_knowledge_document_metadata',
  async up({ builder }) {
    await builder.createCollection('knowledgeDocumentMetadata', (collection) => {
      collection.increments('id');
      collection.string('documentId', { length: 64, nullable: false });
      collection.string('topic', { length: 255, nullable: true });
      collection.json('sourceIds', { nullable: true });
      collection.unique(['documentId'], { name: 'uq_knowledge_document_metadata_document' });
      collection.index(['topic'], { name: 'idx_knowledge_document_metadata_topic' });
    });
  },
  async down({ builder }) {
    await builder.dropCollection('knowledgeDocumentMetadata');
  },
});
