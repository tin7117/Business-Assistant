#!/usr/bin/env bash
set -Eeuo pipefail
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)"
cd "$ROOT"
docker compose ps
curl -fsS http://127.0.0.1:13000/main/api/healthz
curl -sS -o /dev/null -w 'Chatwoot HTTP %{http_code}\n' http://127.0.0.1:13001/
printf '\n'
