# Customization Workspace

## Repository layout

Hạ tầng và tài liệu nằm ở root repository; source ứng dụng NocoBase nằm trong
`src/nocobase/`. Vì vậy mọi lệnh package/build chạy trong `src/nocobase`, còn
`compose.yaml`, `.env.example` và `scripts/` vẫn được quản lý ở root.

## Verified Core integration

NocoBase 3 source is kept outside this repository at
`/mnt/nvme/projects/nocobase-v3-dev` for development reference. The pinned Core
checkout is `88bc9ebbfea34933a713c04926267786f1cb3378`.

The official app template uses these composition roots under `src/nocobase/`:

- `server/plugins.ts` — server plugin imports and `defineServerPlugins([...])`.
- `client/plugins.ts` — client plugin imports and contribution order.
- `cli/plugins.ts` — only when a plugin contributes CLI commands.

Plugin package exports use source entrypoints during development and compiled
`dist` entrypoints under `publishConfig.exports` for production. The exact
pattern is verified against `packages/examples/app-plugin-routes-example`.

## Smoke plugin

`src/nocobase/packages/app-plugin-smoke` is a server-only, no-database plugin. Its verified
intended registration is an import in the application scaffold's
`src/nocobase/server/plugins.ts`, appended to the existing plugin array:

```ts
import smoke from '@business-assistant/app-plugin-smoke/server';
// ... existing official plugins
smoke,
```

It contributes `GET /api/businessAssistantSmoke` and returns a harmless marker.
It has no collections, migrations, external calls, or client UI.

## Application scaffold

The application scaffold was instantiated with the official Core `create-app`
tool using the local template path from the pinned Core checkout. The generated
application files are now in this repository; the Core checkout remains
external and untouched.

The smoke package is included through the workspace and registered in
`src/nocobase/server/plugins.ts` using the official composition root.

## Status

- `SOURCE_PASS`: plugin package and exports prepared.
- `SOURCE_VERIFIED`: registration roots and production export convention.
- `RUNTIME_PASS`: `NOT_RUN` — current runtime was not restarted.
- `SCAFFOLD_PASS`: PASS — official local template instantiation.
- `WORKSPACE_PASS`: `BLOCKED` — dependency installation needs the NocoBase
  registry, which returned HTTP 530 during validation.
- `BUILD_PASS`: `NOT_RUN` pending dependency resolution.
