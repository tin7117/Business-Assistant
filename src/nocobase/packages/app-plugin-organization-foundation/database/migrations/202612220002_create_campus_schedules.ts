import { defineMigration } from '@nocobase/db';

export default defineMigration({
  name: '202612220002_create_campus_schedules',
  async up({ builder }) {
    await builder.createCollection('campus_schedules', (collection) => {
      collection.increments('id');
      collection.string('externalId', { length: 128, nullable: true });
      collection.integer('campusId', { nullable: false });
      collection.string('scheduleType', { length: 32, defaultValue: 'operating_hours', nullable: false });
      collection.integer('weekday', { nullable: false });
      collection.string('opensAt', { length: 5, nullable: true });
      collection.string('closesAt', { length: 5, nullable: true });
      collection.string('timezone', { length: 64, nullable: true });
      collection.boolean('appointmentRequired', { nullable: true });
      collection.date('effectiveFrom', { nullable: true });
      collection.date('effectiveTo', { nullable: true });
      collection.string('status', { length: 32, defaultValue: 'draft', nullable: false });
      collection.json('sourceIds', { nullable: true });
      collection.json('sourceFaqIds', { nullable: true });
      collection.date('verifiedAt', { nullable: true });
      collection.text('notesInternal', { nullable: true });
      collection.index(['campusId', 'weekday'], { name: 'idx_campus_schedule_campus_weekday' });
      collection.index(['status'], { name: 'idx_campus_schedule_status' });
    });
  },
  async down({ builder }) {
    await builder.dropCollection('campus_schedules');
  },
});
