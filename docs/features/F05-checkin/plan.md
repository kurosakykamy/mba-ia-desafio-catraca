# F05 — Check-in — Plano

1. `src/domain/checkin.ts` — `resolveCheckinMessage`, função pura, 5 ramos na ordem de R10,
   strings em `CHECKIN_MESSAGES`.
2. `src/domain/tickets.ts` — adicionar `getTicketByCode` e `markCheckedIn` (reuso do módulo de
   F03).
3. `src/routes/organizer.ts` — adicionar seção de check-in na página de gestão e a rota
   `POST /organizer/events/:id/checkin`, reusando `getEventForOrganizer` de F02 para isolamento.
4. `tests/unit/checkin.test.ts` — os 5 ramos, mais o caso de precedência (código de outro evento
   vence mesmo com o evento cancelado).
5. `tests/integration/checkin.test.ts` — fluxo completo via HTTP (liberado → já utilizado → não
   confirmado → inválido), marcação de `checked_in` sem alterar `status`, cross-feature F02→F05
   (isolamento por evento e por organizador).
6. `make gates` do zero.
7. Smoke test manual contra containers reais, espelhando o passo 10 do Fluxo do avaliador.
8. Branch `feat/f05-checkin`, worktree separada, commits alternados com `feat/f04-partner-api`.
9. PR contra `main`, merge após resolver o conflito esperado em `src/app.ts`.
10. Avaliação independente contra `contract.md`, após o merge de ambas as branches.
