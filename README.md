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

_TODO, preenchido ao final da implementação (ver `docs/prd.md` e os `spec.md` de cada feature
para as decisões já tomadas por feature). Perguntas que esta seção responde:_

- Qual stack foi usada e por quê?
- Como R07 (lotação sob concorrência) foi garantida?
- Como a resposta assíncrona do gateway de pagamento foi implementada?
- Como a avaliação de cada feature foi isolada do implementador?

## Regras de entrega

- Um projeto por repositório.
- Os PRs da wave paralela continuam visíveis no GitHub mesmo após o merge (as branches podem
  ser apagadas).
