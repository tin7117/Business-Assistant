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
  ['organizations', defineCompositeResource('organization.organizations', (r: any) => r.title('Organizations').action('read', (a: any) => a.title('Read').grant('organizations', crud('main.organizations'))).action('create', (a: any) => a.title('Create').grant('organizations', crud('main.organizations'))).action('update', (a: any) => a.title('Update').grant('organizations', crud('main.organizations'))).action('delete', (a: any) => a.title('Delete').grant('organizations', crud('main.organizations'))))],
  ['brands', defineCompositeResource('organization.brands', (r: any) => r.title('Brands').action('read', (a: any) => a.title('Read').grant('brands', crud('main.brands'))).action('create', (a: any) => a.title('Create').grant('brands', crud('main.brands'))).action('update', (a: any) => a.title('Update').grant('brands', crud('main.brands'))).action('delete', (a: any) => a.title('Delete').grant('brands', crud('main.brands'))))],
  ['campuses', defineCompositeResource('organization.campuses', (r: any) => r.title('Campuses').action('read', (a: any) => a.title('Read').grant('campuses', crud('main.campuses'))).action('create', (a: any) => a.title('Create').grant('campuses', crud('main.campuses'))).action('update', (a: any) => a.title('Update').grant('campuses', crud('main.campuses'))).action('delete', (a: any) => a.title('Delete').grant('campuses', crud('main.campuses'))))],
  ['campusSchedules', defineCompositeResource('organization.campusSchedules', (r: any) => r.title('Campus Schedules').action('read', (a: any) => a.title('Read').grant('campusSchedules', crud('main.campus_schedules'))).action('create', (a: any) => a.title('Create').grant('campusSchedules', crud('main.campus_schedules'))).action('update', (a: any) => a.title('Update').grant('campusSchedules', crud('main.campus_schedules'))).action('delete', (a: any) => a.title('Delete').grant('campusSchedules', crud('main.campus_schedules'))))],
] as const;
