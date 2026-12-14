# F06 — Painel & Cancelamento — Plano

1. `src/domain/dashboard.ts` — `getDashboard`, agregação direta na tabela `tickets`.
2. `src/domain/events.ts` — `cancelEvent` (transação única: trava, valida, cancela evento,
   transiciona ingressos) e `NotPublishedError`.
3. `src/routes/organizer.ts` — seção de painel na página de gestão; botão/rota de cancelamento;
   `managementPage` passa a receber o `Dashboard` calculado pela rota.
4. Testes de integração (`tests/integration/dashboard.test.ts`): check-in não reduz confirmados,
   pendentes contados à parte, receita soma só confirmados pelo preço vigente em cada compra.
5. Testes de integração (`tests/integration/cancellation.test.ts`): transição síncrona
   (confirmado→estornado, pendente→cancelado), irreversibilidade (cancelar/editar/publicar de
   novo rejeitados), saída da vitrine e da API, imunidade a resposta tardia do worker, números
   exatos do painel pós-cancelamento (réplica do passo 14 do fluxo do avaliador), cross-feature
   F04→F06 (ingresso da API transicionado igual ao da vitrine).
6. `make gates` do zero.
7. Smoke test manual contra containers reais com o gateway **não acelerado**: réplica dos passos
   12–14 do Fluxo do avaliador — T5 (cartão lento) e T6 (cartão rápido) comprados, T6 confirmado,
   evento cancelado antes dos 30s de T5, painel conferido, e T5 permanece `cancelled` 45s depois
   (bem além da janela de resposta lenta).
8. Avaliação independente contra `contract.md`.
