# Avaliação — F01 Plataforma & Harness — Relatório 01

- **Data**: 2026-12-14
- **Commit avaliado**: 243492f1862cfc79e57529fc512c25d288320e27
- **Ferramenta**: Claude Code (subagente de avaliação, contexto independente do implementador)
- **Modelo**: claude-sonnet-5[1m]

## Ambiente de avaliação

- WSL Ubuntu, Docker Desktop (engine ligado), `docker compose version` → `v2.38.2-desktop.1`.
- Node 22 via nvm (`nvm use 22` → `v22.24.0`). Node não está no PATH padrão do shell (só via nvm),
  conforme esperado.
- Antes de começar: `docker ps --filter name=catraca` vazio (nenhum container do produto no ar).
- Observação não-bloqueante: o diretório de trabalho já tinha `node_modules/` e `dist/` em disco
  (resíduo de atividade anterior), mas ambos estão em `.gitignore` e não são rastreados pelo git
  (`git ls-files | grep -E '^(node_modules|dist)/'` não retornou nada) — ou seja, um clone limpo de
  verdade não os teria. Isso não afeta o veredito de nenhum item abaixo, pois `scripts/gates.sh`
  roda `npm ci` (reinstala do zero) e `scripts/up.sh` builda a aplicação dentro do container.
- Ferramenta `make` **não está instalada** nesta WSL (`which make` → nada, `make gates` →
  `exit 127`). Como o contrato lista o comando como `bash scripts/gates.sh (= make gates)`, usei a
  forma `bash scripts/<nome>.sh` diretamente em todos os itens, que é textualmente equivalente ao
  `make <alvo>` segundo o próprio contrato e o `Makefile` do repo (cada alvo do `Makefile` só chama
  o script correspondente).

## Veredito por item

### F01-C1 — Clone limpo, subir com `scripts/up.sh` deixa o produto pronto com a seed carregada
**Veredito**: PASSOU
**Evidência**: `bash scripts/up.sh` builda as imagens, sobe `db` (aguarda `healthy`) e `app`, e termina com:
```
catraca: pronto em http://localhost:3000 (seed carregada)
EXIT_CODE=0
```
Em seguida, `curl -i http://localhost:3000/health`:
```
HTTP/1.1 200 OK
content-type: application/json; charset=utf-8
content-length: 15

{"status":"ok"}
```

### F01-C2 — Login com credencial da seed (organizador A) sem passo manual
**Veredito**: PASSOU
**Evidência**: `curl -i -X POST http://localhost:3000/login -d 'email=organizador.a@catraca.dev&password=catraca123'`:
```
HTTP/1.1 302 Found
location: /organizer
set-cookie: catraca_uid=usr_3d7cb8b17a76.swjv7WP6p9026RgasYZ88BOeRrQ9MKuZAIkkoo0sq60; Path=/; HttpOnly; SameSite=Lax
```

### F01-C3 — `scripts/down.sh` encerra tudo que a subida iniciou
**Veredito**: PASSOU
**Evidência**: `bash scripts/down.sh` removeu container `app`, container `db`, volume `catraca_catraca-db-data` e a network `catraca_default` (exit 0). Depois:
```
$ docker ps --filter name=catraca
CONTAINER ID   IMAGE     COMMAND   CREATED   STATUS    PORTS     NAMES
(vazio)

$ docker ps -a --filter name=catraca
(vazio, nenhum container nem parado)

$ curl --max-time 2 http://localhost:3000/health
curl: (7) Failed to connect to localhost port 3000 after 0 ms: Couldn't connect to server
```

### F01-C4 — Subir de novo logo após o down e repetir o login
**Veredito**: PASSOU
**Evidência**: `bash scripts/up.sh` (segunda vez) terminou com `catraca: pronto em http://localhost:3000 (seed carregada)` / `EXIT=0`, sem erro. Login repetido com as mesmas credenciais:
```
HTTP/1.1 302 Found
location: /organizer
set-cookie: catraca_uid=usr_81efc92385c6.pOLR+QuzHNOMR2ApnZVCzv412E8ORXxwzf6bSY0yRzU; Path=/; HttpOnly; SameSite=Lax
```
(O valor do cookie muda porque o volume do banco foi recriado do zero pelo down anterior, mas o login com as mesmas credenciais da seed volta a funcionar — exatamente o que o item pede.)

### F01-C5 — Seed idempotente (rodar duas vezes não falha nem duplica contas)
**Veredito**: PASSOU
**Evidência**:
```
=== seed run 1 ===
seed: 2 organizadores + 1 participante prontos
EXIT1=0
=== seed run 2 ===
seed: 2 organizadores + 1 participante prontos
EXIT2=0
=== psql count ===
    role     | count
-------------+-------
 participant |     1
 organizer   |     2
(2 rows)
```

### F01-C6 — `scripts/gates.sh` (= `make gates`) roda lint/typecheck/format/testes e passa
**Veredito**: PASSOU
**Evidência**: `make` não existe neste WSL, então rodei `bash scripts/gates.sh` diretamente (equivalente textual do contrato). Saída completa relevante:
```
== lint ==
> catraca@1.0.0 lint
> eslint .
(sem erros, exit 0)

== typecheck ==
> catraca@1.0.0 typecheck
> tsc -p tsconfig.json --noEmit
(sem erros, exit 0)

== format:check ==
> catraca@1.0.0 format:check
> prettier --check .
Checking formatting...
All matched files use Prettier code style!

== build + migrate (banco de teste) ==
migrate: schema applied

== testes automatizados (unit + integration + concorrencia) ==
> catraca@1.0.0 test
> vitest run

 ✓ tests/integration/auth.test.ts (4 tests) 346ms
 ✓ tests/integration/seed.test.ts (1 test) 215ms
 ✓ tests/integration/health.test.ts (1 test) 66ms

 Test Files  3 passed (3)
      Tests  6 passed (6)

== gates: OK ==
GATES_EXIT_CODE=0
```
Nota: nesta fase do projeto (apenas F01 implementada) a suíte de testes automatizados é só a de
F01 (auth, seed, health) — o contrato de F01 (ver nota final do arquivo) explicita que a rajada de
concorrência de F03+ só se aplica a partir da avaliação dessas features, então isso é esperado e
não é motivo de reprovação aqui.

### F01-C7 — Produto sobe sem chave de pagamento real, só com defaults de `src/config.ts`
**Veredito**: PASSOU
**Evidência**: Único arquivo de env no repo é `.env.example` (não há `.env` real):
```
$ find . -maxdepth 1 -name "*.env*"
./.env.example
```
`docker compose config` sem `.env` mostra apenas defaults de desenvolvimento, nenhuma chave de
gateway de pagamento real:
```
services:
  app:
    environment:
      DATABASE_URL: postgres://catraca:catraca@db:5432/catraca
      PARTNER_API_KEY: catraca_partner_dev_key
      PORT: "3000"
      SESSION_SECRET: dev-only-session-secret-change-me-please-32chars
```
Isso é consistente com o F01-C1/C4, onde `scripts/up.sh` subiu o produto com sucesso sem nenhum
`.env` presente.

### F01-C8 — Participante cria conta, entra e sai
**Veredito**: PASSOU
**Evidência** (email gerado: `eval.participant.1797280778@example.com`):
```
=== signup ===
HTTP/1.1 302 Found
location: /
set-cookie: catraca_uid=usr_780f5a62ede2...; Path=/; HttpOnly; SameSite=Lax

=== login (mesmas credenciais) ===
HTTP/1.1 302 Found
location: /
set-cookie: catraca_uid=usr_780f5a62ede2...; Path=/; HttpOnly; SameSite=Lax

=== logout ===
HTTP/1.1 302 Found
location: /login
set-cookie: catraca_uid=; Max-Age=0; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax
```

### F01-C9 — Guarda de papel de acesso em `/organizer`
**Veredito**: PASSOU
**Evidência**:
```
=== sem cookie ===
HTTP/1.1 401 Unauthorized
{"error":"unauthenticated"}

=== com cookie do participante criado em F01-C8 ===
HTTP/1.1 403 Forbidden
{"error":"forbidden"}

=== com cookie do organizador A (login fresco) ===
HTTP/1.1 200 OK
{"ok":true,"organizerId":"usr_3d7cb8b17a76"}
```

### F01-C10 — Sem rota de cadastro de organizador no produto
**Veredito**: PASSOU
**Evidência**: busca por `organizer.*signup|signup.*organizer` em `src/` não encontrou nenhuma
rota (`NO MATCH in src`). Tentativa direta na API:
```
$ curl -i -X POST http://localhost:3000/organizer/signup -d "name=Hacker&email=hacker@evil.com&password=x12345678"
HTTP/1.1 404 Not Found
{"message":"Route POST:/organizer/signup not found","error":"Not Found","statusCode":404}
```

## Resumo
10 de 10 itens aprovados. Nenhum item reprovado.

Observações não-bloqueantes registradas acima: (1) o binário `make` não está disponível nesta
máquina de avaliação, então todos os comandos foram executados via `bash scripts/<nome>.sh`
(textualmente equivalente, conforme o próprio contrato); (2) havia `node_modules/`/`dist/` residual
em disco antes do início (ambos gitignorados e não rastreados, portanto um clone limpo de verdade
não os teria) — não interferiu em nenhum veredito porque `up.sh` builda dentro de container e
`gates.sh` roda `npm ci` do zero.
