# F04 — API de Parceiros — Plano

1. `src/routes/partner.ts` — hook de autenticação por `X-Api-Key` escopado ao plugin; três
   rotas, todas delegando a `src/domain/{events,purchase,tickets}.ts` já existentes.
2. Registrar `partnerRoutes` em `src/app.ts` (ponto de conflito esperado com F05, que também
   adiciona uma linha de registro no mesmo arquivo).
3. `tests/integration/partner.test.ts` — autenticação (401 nas 3 rotas, chave errada, chave
   precede corpo), listagem (só publicados, `availableSeats` correto), ordem de erros da compra
   (422→404→409, inclusive a precedência entre eles), resposta de sucesso, consulta de ticket
   (200 com 5 campos, 404 `ticket_not_found`), cross-feature F03→F04.
4. `tests/concurrency/partner-burst.test.ts` — rajada de 30 requisições HTTP simultâneas via
   `app.inject`, repetindo a prova de R07 pela rota real da API.
5. `make gates` do zero.
6. Smoke test manual contra containers reais com `curl` (espelhando os passos 2, 4, 6-8, 16 do
   Fluxo do avaliador).
7. Branch `feat/f04-partner-api`, desenvolvida em worktree separada, alternando commits com
   `feat/f05-checkin` para a prova de paralelismo.
8. PR contra `main`, merge após resolver o conflito esperado em `src/app.ts`.
9. Avaliação independente contra `contract.md`, feita após o merge de ambas as branches na
   `main` (o estado "real" da feature é o pós-merge).
