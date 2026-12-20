# Customization Workspace

## Verified Core integration

NocoBase 3 source is kept outside this repository at
`/mnt/nvme/projects/nocobase-v3-dev` for development reference. The pinned Core
checkout is `88bc9ebbfea34933a713c04926267786f1cb3378`.

The official app template uses these composition roots:

- `server/plugins.ts` — server plugin imports and `defineServerPlugins([...])`.
- `client/plugins.ts` — client plugin imports and contribution order.
- `cli/plugins.ts` — only when a plugin contributes CLI commands.

Plugin package exports use source entrypoints during development and compiled
`dist` entrypoints under `publishConfig.exports` for production. The exact
pattern is verified against `packages/examples/app-plugin-routes-example`.

## Smoke plugin

`packages/app-plugin-smoke` is a server-only, no-database plugin. Its verified
intended registration is an import in the application scaffold's
`server/plugins.ts`, appended to the existing plugin array:

```ts
import smoke from '@business-assistant/app-plugin-smoke/server';
// ... existing official plugins
smoke,
```

It contributes `GET /api/businessAssistantSmoke` and returns a harmless marker.
It has no collections, migrations, external calls, or client UI.

## Current limitation

The running image was built from the official Core checkout's default template,
not from a generated Business-Assistant application scaffold. Therefore the
smoke plugin is source-ready but not included in the current runtime image.
Adding it requires a generated application workspace and a new image build; it
must not be achieved by patching the Core checkout or restarting the current
container without approval.

## Status

- `SOURCE_PASS`: plugin package and exports prepared.
- `SOURCE_VERIFIED`: registration roots and production export convention.
- `RUNTIME_PASS`: `NOT_RUN` — current runtime was not restarted.
- `BUILD_PASS`: `BLOCKED` pending generated application workspace integration;
  official scaffold download did not complete.
