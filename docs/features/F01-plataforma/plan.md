# F01 — Plataforma & Harness — Plano

1. Projeto Node 22 + TypeScript (`package.json`, `tsconfig.json`), scripts `build`/`lint`/
   `typecheck`/`format:check`/`test`.
2. `compose.yml` + `Dockerfile` (multi-stage: build com `devDependencies`, runtime só com
   produção) + `compose.test.yml` (Postgres descartável).
3. `src/config.ts` — leitura central de env vars, com os defaults exatos do gateway simulado do
   brief.
4. `src/db/{schema.sql, pool.ts, migrate.ts}` — schema completo (users/events/tickets/
   payment_jobs) e migração idempotente.
5. `src/domain/{ids.ts, password.ts, users.ts}` — geração de ID/código, hash de senha, repositório
   de usuários com upsert e verificação de credenciais.
6. `src/db/seed.ts` — 2 organizadores + 1 participante, upsert por e-mail.
7. `src/web/session.ts` — cookie assinado, `request.currentUser`, `logIn`/`logOut`,
   `requireRole`.
8. `src/routes/auth.ts` (signup/login/logout) e `src/routes/organizer.ts` (placeholder protegido,
   prova de que o guard funciona — F02 substitui o conteúdo, mantém o guard).
9. `src/app.ts`/`src/server.ts` — monta o Fastify, roda `migrate()`+`seed()` no boot antes de
   `listen`.
10. `scripts/{up,down,seed,gates}.sh` + `Makefile`.
11. Testes (`tests/integration/{health,seed,auth}.test.ts`) cobrindo health check, idempotência
    da seed e o ciclo signup/login/logout + guarda de papel (visitante, participante, organizador).
12. Validação manual de ponta a ponta contra containers reais: `make up` → login com credenciais
    da seed → `make down` (porta morta, `docker ps` limpo) → `make up` de novo (idempotente).
13. README: comandos, endereços, credenciais, chave de parceiro.
14. Avaliação independente contra `contract.md`.
