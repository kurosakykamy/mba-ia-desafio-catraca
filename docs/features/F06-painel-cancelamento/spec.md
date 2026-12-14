# F06 — Painel & Cancelamento — Spec

Decisões técnicas. Critérios de aceite: ver `docs/prd.md` → "F06 — Painel & Cancelamento".

## Cancelamento: uma transação, não um job

`src/domain/events.ts#cancelEvent` faz tudo numa única transação (`withTransaction`): trava o
evento (`FOR UPDATE`), confirma que está `published`, marca `cancelled`, e em seguida
`UPDATE tickets SET status='refunded' WHERE status='confirmed'` e
`... status='cancelled' WHERE status='pending'` — ambos no mesmo evento. Por ser síncrono dentro
de uma transação, "em até 10 segundos" (R11) não é uma promessa de timing — é instantâneo por
construção, medido em testes (`< 1s`).

## Por que resposta tardia não reabre nada

O worker de pagamentos (F03, `src/worker/payments.ts`) já fazia
`UPDATE tickets SET status = $x WHERE id = $1 AND status = 'pending'` desde antes de F06 existir
— essa condicional é o que torna o cancelamento imune a resposta tardia, sem nenhuma mudança no
worker. Depois que `cancelEvent` move um ticket de `pending` para `cancelled`, a cláusula
`WHERE status = 'pending'` do worker não encontra mais a linha, e a atualização vira um no-op.
Testado de duas formas: com o worker acelerado (`tests/integration/cancellation.test.ts`) e
manualmente contra o gateway real, não acelerado — comprado com cartão final `0003` (aprova em
30–40s), cancelado em seguida, aguardado 45s reais: o ingresso permanece `cancelled`.

## Painel é uma consulta, não um contador mantido

`src/domain/dashboard.ts#getDashboard` agrega direto da tabela `tickets` a cada chamada — sem
contador incremental para manter sincronizado, sem risco de drift. Confirmados inclui quem já fez
check-in (R12); check-ins é um subconjunto, não uma categoria à parte. Receita soma
`price_cents_at_purchase` (gravado por F03 no momento da compra) só dos confirmados — estorno
nunca entra, porque o ticket já não está mais com `status='confirmed'` quando é somado.

## Reuso de F02/F03/F04/F05

- Isolamento (quem pode cancelar) reusa `getEventForOrganizer` de F02.
- `cancelEvent` só aceita eventos `published` — eventos cancelados por partner/storefront
  compras e o worker de F03 continuam funcionando sem nenhuma mudança neles.
- Ingressos comprados pela API (F04) são contados e transicionados exatamente como os da
  vitrine — a consulta e o `UPDATE` não distinguem `channel`.
- Check-ins (F05) aparecem no painel porque `checked_in` já é uma coluna da mesma tabela
  `tickets` consultada pelo painel.

## UI

Botão "Cancelar evento" na página de gestão, visível só quando `status === 'published'`, com
confirmação de navegador (`onsubmit="return confirm(...)"`) — sem critério de design envolvido,
só para evitar cliques acidentais num irreversível.
