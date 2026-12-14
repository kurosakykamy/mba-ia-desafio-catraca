#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."

# A seed ja roda automaticamente no boot do app (ver src/server.ts). Este script existe para
# rodar manualmente, sem reiniciar o container — e idempotente em qualquer um dos dois casos.
docker compose -f compose.yml exec -T app node dist/db/seed.js
