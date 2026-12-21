import { defineCompositeResource } from '@nocobase/authorization/core';
import { defineDatabasePermission } from '@nocobase/app-plugin-authorization/server';

const permission = (collection: string) =>
  defineDatabasePermission((p) =>
    p.collection(collection).read('*').create('*').update('*').delete(),
  );

export const organizationResources = Object.fromEntries(
  ['organizations', 'brands', 'campuses', 'campus_schedules'].map((collection) => [
    collection,
    defineCompositeResource(`business.${collection}`, (r) =>
      r
        .title(collection)
        .action('view', (a) => a.title('View').grant(collection, permission(collection)))
        .action('create', (a) => a.title('Create').grant(collection, permission(collection)))
        .action('edit', (a) => a.title('Edit').grant(collection, permission(collection)))
        .action('delete', (a) => a.title('Delete').grant(collection, permission(collection))),
    ),
  ]),
);
