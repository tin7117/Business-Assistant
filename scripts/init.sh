#!/usr/bin/env bash
set -Eeuo pipefail

ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)"
cd "$ROOT"

die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }
command -v docker >/dev/null 2>&1 || die 'Docker is not available'
docker compose version >/dev/null 2>&1 || die 'Docker Compose is not available'
[[ -f .env ]] || die '.env is missing; create it from .env.example and set secrets'
[[ -f config.yml ]] || die 'config.yml is missing; initialize it from the built image first'

docker network inspect "${SHARED_DOCKER_NETWORK:-business-system_default}" >/dev/null \
  || die 'shared Docker network is not available'

docker compose config --quiet
docker compose run --rm --no-deps nocobase node dist/cli/index.js config check --connect
printf '%s\n' 'INIT_PASS: configuration and database connectivity verified.'
printf '%s\n' 'Run scripts/restart.sh to recreate only the NocoBase service.'
