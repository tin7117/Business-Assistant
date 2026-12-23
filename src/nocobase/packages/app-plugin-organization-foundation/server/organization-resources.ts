import { defineCompositeResource } from '@nocobase/authorization/core';
import { defineDatabasePermission } from '@nocobase/app-plugin-authorization/server';

const crud = (name: string) => defineDatabasePermission((p: any) =>
  p.collection(name)
    .title(name)
    .read((r: any) => r.allFields().recordAccess('allRecords'))
    .create((w: any) => w.allFields().recordAccess('allRecords'))
    .update((w: any) => w.allFields().recordAccess('allRecords'))
    .delete(),
);
export const organizationResources = [
  ['organizations', defineCompositeResource('main.organizations', (r: any) => r.title('Main: Organizations').action('read', (a: any) => a.title('Read').grant('organizations', crud('organizations'))).action('create', (a: any) => a.title('Create').grant('organizations', crud('organizations'))).action('update', (a: any) => a.title('Update').grant('organizations', crud('organizations'))).action('delete', (a: any) => a.title('Delete').grant('organizations', crud('organizations'))))],
  ['brands', defineCompositeResource('main.brands', (r: any) => r.title('Main: Brands').action('read', (a: any) => a.title('Read').grant('brands', crud('brands'))).action('create', (a: any) => a.title('Create').grant('brands', crud('brands'))).action('update', (a: any) => a.title('Update').grant('brands', crud('brands'))).action('delete', (a: any) => a.title('Delete').grant('brands', crud('brands'))))],
  ['campuses', defineCompositeResource('main.campuses', (r: any) => r.title('Main: Campuses').action('read', (a: any) => a.title('Read').grant('campuses', crud('campuses'))).action('create', (a: any) => a.title('Create').grant('campuses', crud('campuses'))).action('update', (a: any) => a.title('Update').grant('campuses', crud('campuses'))).action('delete', (a: any) => a.title('Delete').grant('campuses', crud('campuses'))))],
  ['campusSchedules', defineCompositeResource('main.campus_schedules', (r: any) => r.title('Main: Campus Schedules').action('read', (a: any) => a.title('Read').grant('campus_schedules', crud('campus_schedules'))).action('create', (a: any) => a.title('Create').grant('campus_schedules', crud('campus_schedules'))).action('update', (a: any) => a.title('Update').grant('campus_schedules', crud('campus_schedules'))).action('delete', (a: any) => a.title('Delete').grant('campus_schedules', crud('campus_schedules'))))],
] as const;
