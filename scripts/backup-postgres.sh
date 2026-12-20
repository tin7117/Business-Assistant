#!/usr/bin/env bash
set -Eeuo pipefail

ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)"
cd "$ROOT"
umask 077
command -v docker >/dev/null 2>&1 || { printf '%s\n' 'ERROR: Docker is not available' >&2; exit 1; }

timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
target="${BACKUP_DIR:-/mnt/nvme/backups/business-assistant/postgres-${timestamp}}"
[[ ! -e "$target" ]] || { printf 'ERROR: backup directory exists: %s\n' "$target" >&2; exit 1; }
mkdir -p "$target"

service='nocobase-db'
container="$(docker compose ps -q "$service")"
[[ -n "$container" ]] || { printf '%s\n' 'ERROR: nocobase-db container is not running' >&2; exit 1; }

dump="$target/nocobase_v3.dump.partial"
docker compose exec -T "$service" sh -lc \
  'pg_dump --username="$POSTGRES_USER" --dbname=nocobase_v3 --format=custom --no-owner --no-acl' > "$dump"
[[ -s "$dump" ]] || { printf '%s\n' 'ERROR: empty PostgreSQL dump' >&2; exit 1; }
docker compose exec -T "$service" pg_restore --list < "$dump" >/dev/null
mv -- "$dump" "$target/nocobase_v3.dump"
sha256sum "$target/nocobase_v3.dump" > "$target/SHA256SUMS"
printf 'BACKUP_PASS directory=%s file=nocobase_v3.dump\n' "$target"
