#!/bin/bash
set -uo pipefail
cd "$(dirname "$0")/.."

cleanup() {
  docker compose -f compose.test.yml down -v --remove-orphans >/dev/null 2>&1 || true
}
trap cleanup EXIT

fail() {
  echo "gates: FALHOU em: $1" >&2
  exit 1
}

echo "== instalando dependencias =="
npm ci || fail "npm ci"

echo "== subindo postgres de teste (compose.test.yml, descartavel) =="
docker compose -f compose.test.yml up -d || fail "subir postgres de teste"

echo "== aguardando postgres de teste =="
ready=false
for _ in $(seq 1 30); do
  if docker compose -f compose.test.yml exec -T db pg_isready -U catraca -d catraca >/dev/null 2>&1; then
    ready=true
    break
  fi
  sleep 1
done
[ "$ready" = true ] || fail "postgres de teste nao ficou pronto"

export TZ="America/Sao_Paulo"
export DATABASE_URL="postgres://catraca:catraca@localhost:5433/catraca"
export PARTNER_API_KEY="catraca_partner_dev_key"
export SESSION_SECRET="dev-only-session-secret-change-me-please-32chars"
# Gateway acelerado so para os gates. O modo padrao do produto (sem estas env vars) segue a
# tabela do brief — ver AGENTS.md.
export GATEWAY_FAST_MIN_MS=50
export GATEWAY_FAST_MAX_MS=150
export GATEWAY_SLOW_MIN_MS=300
export GATEWAY_SLOW_MAX_MS=600
export WORKER_POLL_MS=25

echo "== lint =="
npm run lint || fail "lint"

echo "== typecheck =="
npm run typecheck || fail "typecheck"

echo "== format:check (docs/features/**/evaluations/** fica fora, ver .prettierignore) =="
npm run format:check || fail "format:check"

echo "== build + migrate (banco de teste) =="
npm run build || fail "build"
node dist/db/migrate.js || fail "migrate"

echo "== testes automatizados (unit + integration + concorrencia) =="
npm run test || fail "testes automatizados"

echo "== gates: OK =="
