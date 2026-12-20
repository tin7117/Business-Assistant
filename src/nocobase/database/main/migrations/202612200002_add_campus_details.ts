import { defineMigration, type MigrationDefinition } from '@nocobase/db';

const migration: MigrationDefinition = defineMigration({
  name: '202612200002_add_campus_details',

  async up({ builder }) {
    await builder.addField('campuses', { name: 'description', type: 'text', nullable: true });
    await builder.addField('campuses', { name: 'openingHours', type: 'json', nullable: true });
    await builder.addField('campuses', { name: 'addressLine', type: 'text', nullable: true });
    await builder.addField('campuses', { name: 'province', type: 'string', length: 255, nullable: true });
    await builder.addField('campuses', { name: 'mapUrl', type: 'string', length: 1024, nullable: true });

  },

  async down({ builder }) {
    await builder.dropField('campuses', 'openingHours');
    await builder.dropField('campuses', 'description');
  },
});

export default migration;
