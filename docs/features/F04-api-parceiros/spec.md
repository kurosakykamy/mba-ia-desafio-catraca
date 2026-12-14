# F04 — API de Parceiros — Spec

Decisões técnicas. Critérios de aceite: ver `docs/prd.md` → "F04 — API de Parceiros".

## Contrato fixo, implementação fina

`src/routes/partner.ts` é deliberadamente magro: autenticação por chave + tradução de
`PurchaseResult`/`Ticket` para o formato JSON fixo do brief. Toda a lógica de negócio (vagas,
gateway, status) já existe em `src/domain/{events,purchase,tickets}.ts` (F02/F03) — reuso, não
reimplementação (cross-feature F03→F04).

## Autenticação

`app.addHook('onRequest', ...)` registrado **dentro** do plugin `partnerRoutes`, aproveitando o
encapsulamento do Fastify: só afeta as rotas `/api/partner/*`, não vaza para `/organizer/*` ou a
vitrine. Roda antes de qualquer parsing de corpo — chave errada nunca chega a tocar o banco.

## Ordem de erros da compra é uma propriedade do domínio, não da rota

`purchaseTicket` (F03) já valida formato antes de abrir transação (`invalid_request`), depois
checa disponibilidade do evento dentro da transação (`event_not_available`), depois vaga
(`sold_out`) — exatamente a ordem 422→404→409 exigida pelo contrato fixo. A rota só traduz
`result.kind` para o HTTP correspondente; não há lógica de ordenação duplicada aqui.

## IDs e formato

IDs já são strings (prefixo + hex) desde F01/F02/F03. `startsAt` sai como ISO-8601
(`Date#toISOString()`). `checkedIn` é campo separado de `status`, consistente com R10 (será usado
por F05).

## Prova de concorrência pela via HTTP real

`tests/concurrency/partner-burst.test.ts` repete a prova de F03
(`tests/concurrency/burst.test.ts`), desta vez batendo na rota HTTP `/api/partner/events/:id/purchases`
— o cenário literal do passo 15 do Fluxo do avaliador (30 requisições simultâneas via `curl`
contra lotação 5). Confirma que a garantia de F03 (`SELECT ... FOR UPDATE`) vale também quando
exercitada pelo canal da API, não só pela função de domínio direto.
