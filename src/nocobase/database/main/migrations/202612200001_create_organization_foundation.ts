import { defineMigration, type MigrationDefinition } from '@nocobase/db';

const migration: MigrationDefinition = defineMigration({
  name: '202612200001_create_organization_foundation',

  async up({ builder }) {
    await builder.createCollection('organizations', (collection) => {
      collection.uuid('id').primary();
      collection.string('code', { length: 64 }).notNull();
      collection.string('name', { length: 255 }).notNull();
      collection.text('description').nullable();
      collection.string('website', { length: 512 }).nullable();
      collection.string('email', { length: 255 }).nullable();
      collection.string('phone', { length: 64 }).nullable();
      collection.text('address').nullable();
      collection.enum('status', { values: ['active', 'inactive'] as const }).notNull().defaultTo('active');
      collection.unique('code', { name: 'uq_organizations_code' });
    });

    await builder.createCollection('brands', (collection) => {
      collection.uuid('id').primary();
      collection.uuid('organizationId').notNull();
      collection
        .belongsTo('organization', 'organizations')
        .targetKey('id')
        .foreignKey('organizationId')
        .foreignKeyType('uuid')
        .constraints(true)
        .onDelete('restrict')
        .index();
      collection.string('code', { length: 64 }).notNull();
      collection.string('name', { length: 255 }).notNull();
      collection.text('description').nullable();
      collection.string('website', { length: 512 }).nullable();
      collection.string('email', { length: 255 }).nullable();
      collection.string('phone', { length: 64 }).nullable();
      collection.enum('status', { values: ['active', 'inactive'] as const }).notNull().defaultTo('active');
      collection.unique(['organizationId', 'code'], { name: 'uq_brands_organization_code' });
    });

    await builder.createCollection('campuses', (collection) => {
      collection.uuid('id').primary();
      collection.uuid('brandId').notNull();
      collection
        .belongsTo('brand', 'brands')
        .targetKey('id')
        .foreignKey('brandId')
        .foreignKeyType('uuid')
        .constraints(true)
        .onDelete('restrict')
        .index();
      collection.string('code', { length: 64 }).notNull();
      collection.string('name', { length: 255 }).notNull();
      collection.text('address').nullable();
      collection.string('city', { length: 255 }).nullable();
      collection.string('district', { length: 255 }).nullable();
      collection.string('ward', { length: 255 }).nullable();
      collection.string('phone', { length: 64 }).nullable();
      collection.string('email', { length: 255 }).nullable();
      collection.string('timezone', { length: 64 }).notNull().defaultTo('Asia/Ho_Chi_Minh');
      collection.enum('status', { values: ['active', 'inactive'] as const }).notNull().defaultTo('active');
      collection.unique(['brandId', 'code'], { name: 'uq_campuses_brand_code' });
    });
  },

  async down({ builder }) {
    await builder.dropCollection('campuses');
    await builder.dropCollection('brands');
    await builder.dropCollection('organizations');
  },
});

export default migration;
