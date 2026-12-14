# Catraca

Ticketing MVP para eventos pequenos: shows em bar, workshops, meetups.

> Este README é o manual de entrega do projeto. A descrição completa do desafio que originou o
> produto está em [`docs/brief.md`](docs/brief.md); as regras de negócio R01–R13 citadas abaixo
> vêm de lá.

## Como rodar

Pré-requisitos: Docker, Git e Node.js LTS (`npm` vem junto — é só o que este comando usa).

```bash
# subir tudo a partir de um clone limpo, com a seed carregada — sem nenhum outro passo
npm run up

# derrubar tudo que a subida iniciou (nenhuma porta responde, nenhum container do projeto continua rodando)
npm run down

# rodar os gates do projeto: lint, typecheck, format:check e testes automatizados (unit, integração, concorrência)
npm run gates
```

Se `make` estiver disponível, `make up`/`make down`/`make gates` fazem exatamente a mesma coisa
(delegam para os mesmos scripts em `scripts/`) — é só conveniência, não uma dependência adicional.
`npm run gates` precisa de Node.js 22 no PATH (roda os testes nativamente); `npm run
up`/`npm run down` só precisam de Docker — a aplicação é buildada dentro do container.

## Endereços

| Variável | Endereço                | Observação                                                          |
| -------- | ----------------------- | ------------------------------------------------------------------- |
| `$WEB`   | `http://localhost:3000` | Vitrine, área de organizador, "Meus ingressos"                      |
| `$API`   | `http://localhost:3000` | Mesma origem do `$WEB` — rotas em `/api/partner/*` (ver "Decisões") |

## Credenciais

Criadas pela seed (idempotente — rodar de novo, ou reiniciar o container, não duplica nem falha).

| Conta         | E-mail                      | Senha        |
| ------------- | --------------------------- | ------------ |
| Organizador A | `organizador.a@catraca.dev` | `catraca123` |
| Organizador B | `organizador.b@catraca.dev` | `catraca123` |
| Participante  | `participante@catraca.dev`  | `catraca123` |

Chave de parceiro (`X-Api-Key`): `catraca_partner_dev_key`

Nenhuma destas credenciais exige configuração — são os defaults de `src/config.ts` e
`src/db/seed.ts`. Para trocá-las, copie `.env.example` para `.env` antes de `make up`.

## Mapa dos artefatos

| Artefato                            | Caminho                                  |
| ----------------------------------- | ---------------------------------------- |
| PRD                                 | [`docs/prd.md`](docs/prd.md)             |
| Arquivo de estado do projeto        | [`docs/state.json`](docs/state.json)     |
| AGENTS.md                           | [`AGENTS.md`](AGENTS.md)                 |
| Brief original do desafio           | [`docs/brief.md`](docs/brief.md)         |
| F01 — Plataforma & Harness          | `docs/features/F01-plataforma/`          |
| F02 — Eventos & Área do Organizador | `docs/features/F02-eventos/`             |
| F03 — Compra, Vagas & Gateway       | `docs/features/F03-compra/`              |
| F04 — API de Parceiros              | `docs/features/F04-api-parceiros/`       |
| F05 — Check-in                      | `docs/features/F05-checkin/`             |
| F06 — Painel & Cancelamento         | `docs/features/F06-painel-cancelamento/` |

Cada pasta de feature contém `spec.md`, `plan.md`, `contract.md` e `evaluations/eval-NN.md`
(relatório mais recente aprovando todos os itens do contrato).

**PRs da wave paralela (W4 — F04 ‖ F05):**

- [#1 — feat(F04): API de Parceiros](https://github.com/kurosakykamy/mba-ia-desafio-catraca/pull/1)
- [#2 — feat(F05): Check-in](https://github.com/kurosakykamy/mba-ia-desafio-catraca/pull/2)

As duas branches foram desenvolvidas em worktrees separadas, com commits intercalados
(scaffold F04 → scaffold F05 → implementação F04 → implementação F05): o primeiro commit de
cada PR é anterior ao último commit do outro, conforme o histórico do repositório.

## Decisões

### Qual stack foi usada e por quê

Node.js 22 LTS + TypeScript + Fastify, PostgreSQL 16, Docker Compose. O avaliador só garante
Linux/macOS, Docker, Git e Node.js LTS — por isso Node é o único runtime usado fora de
container, e qualquer outra coisa (Postgres) roda containerizada. Sem ORM: acesso a dados via
`pg` com SQL explícito, porque o ponto mais cobrado do desafio (R07) depende de controlar
exatamente o `SELECT ... FOR UPDATE` de uma transação — um ORM atrapalharia mais do que ajudaria
aqui. Views são HTML gerado por função TypeScript (`src/web/html.ts`), sem engine de templates:
nenhum critério avalia design, e isso elimina uma dependência inteira. Detalhes por feature em
`docs/features/*/spec.md`.

### Como R07 (lotação sob concorrência) foi garantida

Todo o caminho de compra (`src/domain/purchase.ts#purchaseTicket`, compartilhado pela vitrine e
pela API de parceiros) abre uma transação que começa com
`SELECT * FROM events WHERE id = $1 FOR UPDATE`. Essa trava é o único ponto de serialização:
nenhuma segunda compra do mesmo evento lê a contagem de vagas ocupadas enquanto a primeira não
commitar ou dar rollback. 30 requisições simultâneas contra um evento de lotação 5 viram 30
transações em fila, não 30 leituras concorrentes da mesma contagem — por isso o resultado é
sempre exatamente 5 sucessos e 25 recusas, repetido de forma determinística.

Prova automatizada: `tests/concurrency/burst.test.ts` roda a rajada direto na função de domínio,
e `tests/concurrency/partner-burst.test.ts` repete o mesmo cenário batendo na rota HTTP real da
API de parceiros — ambos em 5 e 2 rodadas respectivamente, cada uma em um evento novo, dentro do
comando de gates. O passo 15 do Fluxo do avaliador foi além disso: repetido manualmente em pelo
menos 5 eventos novos distintos (ver relatórios de avaliação de F03/F04), sempre com o mesmo
resultado.

### Como a resposta assíncrona do gateway de pagamento foi implementada

O resultado (aprovado/recusado) e o atraso são decididos no momento da compra, pelo final do
cartão (`src/domain/gateway.ts`), e gravados numa tabela `payment_jobs` — não num `setTimeout`
em memória, que se perderia num restart e não seria inspecionável. Um worker
(`src/worker/payments.ts`) faz polling a cada 250ms (configurável), usando
`FOR UPDATE SKIP LOCKED` para pegar jobs vencidos sem competir consigo mesmo, e resolve cada um
com `UPDATE tickets SET status = $x WHERE id = $1 AND status = 'pending'`. Essa cláusula
condicional é o que torna o cancelamento de evento (R11) imune a resposta tardia: depois que um
ingresso pendente é cancelado numa transação de cancelamento, a condição `status = 'pending'` do
worker não encontra mais a linha, e a atualização vira um no-op — sem nenhuma lógica extra para
isso no worker, que não sabe nada sobre cancelamento.

O modo padrão do produto (sem nenhuma env var `GATEWAY_*` configurada) segue exatamente a tabela
do brief (2–5s rápido, 30–40s lento). `make gates`/`npm run gates` exporta janelas aceleradas só
para a própria execução dos testes — nunca para `make up`.

### Como a avaliação foi isolada do implementador

Cada feature foi avaliada por um **subagente novo, de contexto vazio** (sem acesso à conversa
que implementou o código), através da ferramenta de subagentes do Claude Code. O subagente
recebe só o caminho do `contract.md` da feature e o commit a avaliar — nunca o `spec.md`/`plan.md`
do implementador — e executa ele mesmo cada item do contrato (subindo o produto, rodando `curl`,
consultando o banco), em vez de confiar em alegações. Cada avaliação produz um relatório **novo**
em `docs/features/<feature>/evaluations/eval-NN.md`, nunca edita um relatório anterior; item
reprovado volta para correção e gera um relatório seguinte. A imutabilidade é verificável: `git
log --format="%h %ad" -- docs/features/*/evaluations/*.md` mostra exatamente um commit por
arquivo (ver passo 18 do Fluxo do avaliador).

## Regras de entrega

- Um projeto por repositório.
- Os PRs da wave paralela continuam visíveis no GitHub mesmo após o merge (as branches podem
  ser apagadas).
