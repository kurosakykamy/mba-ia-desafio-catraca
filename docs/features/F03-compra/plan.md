# F03 — Compra, Vagas & Gateway — Plano

1. `src/domain/gateway.ts` — decisão determinística pelo final do cartão + validação de formato.
2. `src/domain/purchase.ts` — `purchaseTicket`: validação, transação com `FOR UPDATE`, contagem
   de ocupadas, inserção de ticket + payment job.
3. `src/worker/payments.ts` — polling com `FOR UPDATE SKIP LOCKED`, update condicional
   (`WHERE status = 'pending'`); ligado ao boot em `src/server.ts`.
4. `src/domain/tickets.ts` — labels de status em português, consulta de ingressos do
   participante.
5. `src/domain/events.ts` — adicionar `listPublishedEvents`/`availableSeats` (reuso de F02).
6. `src/routes/storefront.ts` — vitrine, página de evento/compra, "Meus ingressos".
7. Testes unitários (`tests/unit/gateway.test.ts`): tabela de decisão completa, validação de
   cartão.
8. Testes de integração (`tests/integration/purchase.test.ts`): R05, R06, R07 (caso simples),
   cartão inválido, R08 (aprovação/recusa + liberação de vaga), R09 (unicidade de código), "Meus
   ingressos", cross-feature F01→F03 e F02→F03.
9. Teste de concorrência (`tests/concurrency/burst.test.ts`): 30 compras simultâneas, 5 rodadas,
   evento novo a cada rodada — o teste mais importante do projeto.
10. `make gates` do zero.
11. Smoke test manual contra containers reais, com o gateway **não acelerado**: compra com cartão
    final `0001`, pendente logo após, confirmado em até ~5s sem nenhuma intervenção manual (prova
    que o worker roda sozinho em produção).
12. Avaliação independente contra `contract.md`.
