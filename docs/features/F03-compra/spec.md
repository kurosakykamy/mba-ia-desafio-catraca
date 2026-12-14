# F03 — Compra, Vagas & Gateway — Spec

Decisões técnicas. Critérios de aceite: ver `docs/prd.md` → "F03 — Compra, Vagas & Gateway".

## O motor de compra é uma função, não uma rota

`src/domain/purchase.ts` exporta `purchaseTicket(input)`, usada pela rota da vitrine
(`POST /events/:id/purchase`) e, a partir de F04, pela API de parceiros. A mesma transação, as
mesmas regras — por construção, não por disciplina de manter dois caminhos sincronizados
(cross-feature F03→F04).

## Lock e transação (R05, R06, R07)

```
BEGIN
  SELECT * FROM events WHERE id = $1 FOR UPDATE     -- serializa por evento
  se nao existe ou status != 'published'  -> event_not_available
  occupied = COUNT(tickets WHERE event_id = $1 AND status IN ('pending','confirmed'))
  se occupied >= capacity                 -> sold_out
  INSERT tickets (status='pending', price_cents_at_purchase = event.price_cents, code = <novo>)
  INSERT payment_jobs (process_after = now() + delay, outcome)
COMMIT
```

`FOR UPDATE` na linha do evento é o único ponto de serialização: nenhuma segunda transação lê a
contagem de ocupadas enquanto a primeira não commitar. Isso é o que garante R07 sob concorrência
— provado pelo teste `tests/concurrency/burst.test.ts` (30 compras simultâneas, lotação 5,
exatamente 5 sucessos e 25 recusas, repetido em 5 rodadas com evento novo a cada uma).

Validação de formato (e-mail, cartão com 16 dígitos) acontece **antes** de abrir a transação —
corpo inválido nunca ocupa vaga nem cria ingresso.

## Gateway assíncrono (R06, R08)

`src/domain/gateway.ts#decideGatewayOutcome` decide resultado e atraso pelo final do cartão **no
momento da compra** — determinístico, sem I/O externo (gateway simulado). O resultado é gravado
em `payment_jobs` e resolvido depois por `src/worker/payments.ts`, que faz polling
(`WORKER_POLL_MS`, default 250ms) e usa `FOR UPDATE SKIP LOCKED` para não competir consigo mesmo
se houver mais de um worker.

A atualização do ingresso é condicional: `UPDATE tickets SET status = $x WHERE id = $1 AND
status = 'pending'`. Isso não é só sobre F03 — é a base que torna o cancelamento de F06 imune a
resposta tardia (a condição falha silenciosamente se o ingresso já foi fechado por outro caminho).

Janelas de atraso vêm de `src/config.ts` (`GATEWAY_FAST_*`/`GATEWAY_SLOW_*`), default = tabela do
brief. `scripts/gates.sh` exporta janelas curtas só para os testes.

## Vitrine e "Meus ingressos" (R07, R09)

`src/routes/storefront.ts`: `GET /` lista publicados com vagas disponíveis (`Ingressos
esgotados` quando zero); `GET /events/:id` é a página de compra; `POST /events/:id/purchase`
exige participante autenticado (`requireRole('participant')`, reusa o guard de F01); `GET
/my-tickets` lista os ingressos do participante logado (evento, status em português via
`TICKET_STATUS_LABEL_PT`, código).

## Reuso de F02

`availableSeats`/`occupiedSeats`/`listPublishedEvents` vivem em `src/domain/events.ts` (F02) e
são chamados por F03 sem duplicar lógica. O contrato desta feature verifica diretamente que
rascunho não aceita compra e que mudança de preço/lotação em F02 só afeta compras feitas depois
— itens que a tarefa original de F02 previa testar lá, mas que só fazem sentido com o motor de
compra existindo (ver nota em `docs/features/F02-eventos/contract.md`).
