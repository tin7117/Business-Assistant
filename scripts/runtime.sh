#!/usr/bin/env bash
set -Eeuo pipefail

ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)"
cd "$ROOT"

BASE=(docker compose -f compose.yaml)
DEV=(docker compose -f compose.yaml -f compose.dev.yaml)
DEV_NAME="business-assistant-nocobase-dev-1"
RUNTIME_NAME="business-assistant-nocobase-1"

die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }
require_docker() {
  command -v docker >/dev/null 2>&1 || die 'Docker is not available'
  docker compose version >/dev/null 2>&1 || die 'Docker Compose is not available'
}
container_running() {
  [[ "$(docker inspect -f '{{.State.Running}}' "$1" 2>/dev/null || true)" == true ]]
}
ask_stop() {
  local name="$1"
  read -r -p "$name is running. Stop it? [y/N] " answer
  [[ "$answer" =~ ^[Yy]$ ]] || die 'Operation cancelled'
  docker stop "$name" >/dev/null
}
wait_http() {
  local timeout="${START_HEALTH_TIMEOUT_SECONDS:-180}"
  local deadline=$((SECONDS + timeout))
  while (( SECONDS < deadline )); do
    local code
    code="$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:13000/main || true)"
    if [[ "$code" != 000 ]]; then
      printf 'NocoBase ready: http://127.0.0.1:13000/main (HTTP %s)\n' "$code"
      return 0
    fi
    sleep 2
  done
  return 1
}

init() {
  require_docker
  [[ -f .env ]] || die '.env is missing; create it from .env.example'
  [[ -f config.yml ]] || die 'config.yml is missing'
  "${BASE[@]}" config --quiet
  "${DEV[@]}" config --quiet
  printf '%s\n' 'INIT_PASS: Docker, Compose, .env and config.yml are valid.'
}

start_dev() {
  require_docker
  if container_running "$DEV_NAME"; then
    printf '%s\n' 'Development is already running; nothing to do.'
    return 0
  fi
  container_running "$RUNTIME_NAME" && ask_stop "$RUNTIME_NAME"
  "${DEV[@]}" up -d nocobase-dev
  wait_http || { "${DEV[@]}" logs --tail=100 nocobase-dev >&2; return 1; }
}

start_runtime() {
  require_docker
  if container_running "$RUNTIME_NAME"; then
    printf '%s\n' 'Runtime is already running; nothing to do.'
    return 0
  fi
  container_running "$DEV_NAME" && ask_stop "$DEV_NAME"
  "${BASE[@]}" up -d nocobase
  wait_http || { "${BASE[@]}" logs --tail=100 nocobase >&2; return 1; }
}

status() {
  require_docker
  "${DEV[@]}" ps
  printf '\nNocoBase: '
  curl -s -o /dev/null -w 'HTTP %{http_code}\n' http://127.0.0.1:13000/main || true
  printf 'Chatwoot: '
  curl -s -o /dev/null -w 'HTTP %{http_code}\n' http://127.0.0.1:13001/ || true
}

stop() {
  require_docker
  container_running "$DEV_NAME" && docker stop "$DEV_NAME" >/dev/null && printf '%s\n' 'Stopped Development.'
  container_running "$RUNTIME_NAME" && docker stop "$RUNTIME_NAME" >/dev/null && printf '%s\n' 'Stopped runtime.'
}

update() {
  require_docker
  container_running "$DEV_NAME" || die 'Development runtime must be running for source/plugin update.'
  local target="${1:-}"
  [[ -n "$target" ]] || die 'Usage: scripts/runtime.sh update <package>|all'
  if [[ "$target" == all ]]; then
    docker exec "$DEV_NAME" pnpm build
  else
    docker exec "$DEV_NAME" pnpm --filter "$target" build
  fi
  printf '%s\n' "UPDATE_PASS: $target build completed in Development runtime."
}

workflow_build() {
  require_docker
  container_running "$DEV_NAME" || die 'Development runtime must be running to build workflow artifacts.'
  docker exec -w /workspace "$DEV_NAME" pnpm nocobase workflow build
  printf '%s\n' \
    'WORKFLOW_BUILD_PASS: new Artifact revision(s) written to dist/workflows from current source.' \
    'Enable the new hash for the desired workflow key from the NocoBase admin UI (Workflow management > Enable new version), or POST /api/workflows/<hash>/enable.'
}

case "${1:-}" in
  init) init ;;
  start-dev) start_dev ;;
  start) start_runtime ;;
  status) status ;;
  stop) stop ;;
  update) shift; update "${1:-}" ;;
  workflow-build) workflow_build ;;
  -h|--help|help|'')
    printf '%s\n' \
      'Usage: scripts/runtime.sh {init|start-dev|start|status|stop|update|workflow-build}' \
      '  init           Validate local configuration and Compose files' \
      '  start-dev      Start source-mounted NocoBase Development runtime' \
      '  start          Start NocoBase runtime image' \
      '  status         Show containers and HTTP status' \
      '  stop           Stop NocoBase dev/runtime only' \
      '  update         Build one package or all packages in Development: update <package>|all' \
      '  workflow-build Build a new workflow Artifact revision from workflows/ source into dist/workflows (does not enable it)'
    ;;
  *) die "Unknown command: $1" ;;
esac
