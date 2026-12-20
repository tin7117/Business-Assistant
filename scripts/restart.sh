#!/usr/bin/env bash
set -Eeuo pipefail

ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)"
cd "$ROOT"
timeout_seconds="${RESTART_HEALTH_TIMEOUT_SECONDS:-180}"
[[ "$timeout_seconds" =~ ^[1-9][0-9]*$ ]] || { printf '%s\n' 'ERROR: invalid health timeout' >&2; exit 1; }

case "${1:-}" in
  --help|-h) printf '%s\n' 'Usage: scripts/restart.sh [--status] [--help]' 'Restarts only the NocoBase service; shared infrastructure is untouched.'; exit 0 ;;
  --status) exec docker compose ps ;;
  '') ;;
  *) printf 'ERROR: unsupported argument: %s\n' "$1" >&2; exit 1 ;;
esac

docker compose config --quiet
docker compose up -d --no-deps --force-recreate --no-build --pull never nocobase
deadline=$((SECONDS + timeout_seconds))
while :; do
  id="$(docker compose ps -q nocobase)"
  [[ -n "$id" ]] || { (( SECONDS < deadline )) || exit 1; sleep 2; continue; }
  state="$(docker inspect -f '{{.State.Status}}' "$id")"
  health="$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$id")"
  if [[ "$state" == running && "$health" == healthy ]]; then break; fi
  (( SECONDS < deadline )) || { printf 'ERROR: NocoBase health timeout (%s)\n' "$health" >&2; exit 1; }
  sleep 2
done
curl -fsS http://127.0.0.1:13000/main/api/healthz >/dev/null
printf '%s\n' 'RESTART_PASS: NocoBase is healthy.'
