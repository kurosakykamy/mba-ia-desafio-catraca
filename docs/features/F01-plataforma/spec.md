# F01 — Plataforma & Harness — Spec

Decisões técnicas. Critérios de aceite: ver `docs/prd.md` → "F01 — Plataforma & Harness".

## Stack

Node.js 22 LTS + TypeScript, Fastify 5 como servidor HTTP, PostgreSQL 16 como banco, Docker
Compose como orquestração local. Sem ORM — acesso a dados via `pg` com SQL explícito (ver
justificativa em `docs/prd.md`/`AGENTS.md` sobre `SELECT ... FOR UPDATE` para R07, que será usado
a partir de F03; manter o mesmo padrão de acesso desde F01 evita uma segunda camada depois).

Views são HTML gerado por funções TypeScript (`src/web/html.ts`), sem engine de templates — não
há critério de design/qualidade visual no brief, e isso elimina uma dependência e sua superfície
de versão/API.

## Sessão e autenticação

Cookie assinado (`@fastify/cookie` com `secret`) guardando apenas o `userId`; cada requisição
resolve `request.currentUser` lendo e verificando o cookie, sem store de sessão separado (sem
necessidade de escalar horizontalmente nem sobreviver a reinício de processo durante os testes —
fora do escopo do desafio). Senha com `scrypt` (`node:crypto`, sem dependência nativa extra),
formato armazenado `scrypt:<saltHex>:<hashHex>`.

Guarda de papel: `requireRole(role)` como `preHandler` do Fastify. Sem sessão → `401
unauthenticated`; sessão com papel errado → `403 forbidden`. Nenhum dado é consultado antes dessa
checagem.

## Banco de dados

Schema único (`src/db/schema.sql`) aplicado por `src/db/migrate.ts` com `CREATE TABLE IF NOT
EXISTS` — idempotente por construção, sem necessidade de tabela de controle de migrações nesta
fase do projeto. Tabelas `users`, `events`, `tickets`, `payment_jobs` (as três últimas usadas a
partir de F02/F03, já no schema desde já para não exigir migração incremental).

IDs são strings com prefixo (`usr_`, `evt_`, `tkt_`, `job_`) seguido de hex aleatório.

## Seed

`src/db/seed.ts` faz upsert por e-mail (`ON CONFLICT (email) DO UPDATE`), preservando o `id`
existente e reescrevendo nome/hash de senha/papel. Roda automaticamente no boot do servidor
(`src/server.ts`), antes de `listen`, então `make up` já entrega o ambiente com a seed carregada
sem passo manual — e repetir `make up` não duplica nem falha.

Contas: dois organizadores (`organizador.a@catraca.dev`, `organizador.b@catraca.dev`) e um
participante (`participante@catraca.dev`), senha `catraca123` para os três — documentado no
README.

## Harness

- `compose.yml` (`name: catraca`): serviços `db` (Postgres com healthcheck) e `app` (build do
  `Dockerfile`, depende de `db` saudável). `make up`/`scripts/up.sh` builda, sobe e aguarda
  `GET /health` responder antes de retornar.
- `make down`/`scripts/down.sh`: `docker compose down -v --remove-orphans` — remove containers,
  rede e volume, garantindo que a subida seguinte comece de um banco limpo (a idempotência da
  seed cobre esse caso de qualquer forma).
- `compose.test.yml` (`name: catraca-test`, porta 5433, `tmpfs`): Postgres descartável só para
  `make gates`. Os testes automatizados rodam como processo Node nativo (Vitest), não dentro de
  um container — o avaliador já tem Node LTS nativo, então containerizar a execução dos testes
  não compraria nada.
- `make gates`/`scripts/gates.sh`: `npm ci`, sobe `compose.test.yml`, espera o Postgres,
  roda lint, typecheck, `format:check` (exclui `docs/features/**/evaluations/**` via
  `.prettierignore` — relatórios de avaliação são imutáveis), build, migração do banco de teste e
  `vitest run`. `trap cleanup EXIT` garante que o Postgres de teste é derrubado mesmo se algum
  passo falhar.
- Gateway simulado: o modo padrão (sem nenhuma env var `GATEWAY_*`) segue a tabela do brief.
  `scripts/gates.sh` exporta janelas curtas só para a própria execução dos gates — nunca para
  `make up`.

## Testes

Fastify `app.inject()` em vez de abrir uma porta real — mais rápido, determinístico, e exercita
exatamente o mesmo código de rota que roda em produção. `vitest.config.ts` roda arquivos de teste
sequencialmente (`fileParallelism: false`) para manter o raciocínio simples sobre o estado
compartilhado do Postgres de teste; cada teste usa e-mails/dados próprios (gerados com
`randomUUID`) para não colidir entre si.
