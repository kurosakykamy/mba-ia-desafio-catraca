#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."

docker compose -f compose.yml up -d --build

echo "catraca: aguardando o servico ficar pronto..."
for _ in $(seq 1 60); do
  if curl -fsS http://localhost:3000/health >/dev/null 2>&1; then
    echo "catraca: pronto em http://localhost:3000 (seed carregada)"
    exit 0
  fi
  sleep 1
done

echo "catraca: timeout esperando o servico subir" >&2
docker compose -f compose.yml logs --tail=100
exit 1
