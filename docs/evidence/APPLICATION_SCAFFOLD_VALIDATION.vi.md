# Application Scaffold Validation

## Status

- `SCAFFOLD_PASS`: PASS
- `WORKSPACE_PASS`: `BLOCKED`
- `BUILD_PASS`: `NOT_RUN`
- `IMAGE_PASS`: `NOT_RUN`
- `RUNTIME_PASS`: `NOT_RUN`
- `CORE_INTEGRITY`: PASS

## Selected bootstrap method

Option 2 was selected after source verification. The official `create-app`
implementation supports a local template path and explicitly packs it with
`pnpm pack` before instantiation. This was verified in:

`packages/tools/create-app/README.md`, section “When developing a template”.

The command executed from a temporary archive of the pinned Core source was:

```bash
node packages/tools/create-app/bin/run.js \
  business-assistant-generated-<timestamp> \
  --template ../../templates/app-template-default --json
```

Result: the application scaffold was created successfully, including
`package.json`, `pnpm-workspace.yaml`, client/server/CLI roots, Dockerfile,
config example and TypeScript configuration.

## Business-Assistant integration

Application source is kept under `src/nocobase/`; repository root remains the
runtime/infrastructure boundary.

Added/updated:

- `src/nocobase/package.json` from the official generated app, renamed to
  `business-assistant`;
- `src/nocobase/pnpm-workspace.yaml` with `packages/*`;
- `src/nocobase/server/plugins.ts` with the local smoke plugin registration;
- `src/nocobase/packages/app-plugin-smoke` as a workspace package;
- `src/nocobase/Dockerfile` and official source build configuration.

No Core package source was copied into this repository. The Core checkout
remains at the pinned commit and is clean.

## Dependency validation

The bounded install command was:

```bash
timeout 120s npx --yes pnpm@11.7.0 install --no-frozen-lockfile
```

It reached dependency resolution but repeated HTTP 530 responses for packages
from `https://npm.nocobase.ai`, including `@nocobase/app-server`,
`@nocobase/app-client` and application plugins. The process was stopped after
the bounded window. No runtime or database was touched.

Therefore no lockfile was generated and build/typecheck/image validation could
not be truthfully marked PASS.

## Runtime safety

- Existing NocoBase container was not restarted or replaced.
- `nocobase_v3` was not migrated or modified.
- No temporary database, volume or network was created.
- PostgreSQL, Redis, Chatwoot and Sidekiq were not changed.
- No secrets or `config.yml` were committed.

## Next prerequisite

Provide a working authenticated/reachable `npm.nocobase.ai` path or an approved
offline package cache/artifact for the pinned Core package set. Then rerun
`pnpm install`, generate the lockfile, run typecheck/build, build a candidate
image, and only afterward request isolated runtime approval.
