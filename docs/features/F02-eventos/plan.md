# F02 — Eventos & Área do Organizador — Plano

1. `compose.yml`/`scripts/gates.sh`: fixar `TZ=America/Sao_Paulo` (necessário para interpretar
   corretamente os formulários de data).
2. `src/domain/events.ts` — validação, CRUD, `occupiedSeats`, transições de status, erros de
   domínio.
3. `src/web/format.ts` — conversão reais↔centavos e formatação de `datetime-local`.
4. `src/routes/organizer.ts` — substituir o placeholder de F01 pela lista real de eventos,
   formulário de criação, página de gestão, edição e publicação, todos atrás do guard de F01.
5. Ajustar `tests/integration/auth.test.ts` (o teste de F01 que checava o placeholder JSON de
   `/organizer` passa a checar a lista HTML real — comportamento mudou porque F02 estende a
   mesma rota, não porque algo regrediu).
6. Testes de integração (`tests/integration/events.test.ts`): criação válida/inválida (R01),
   rascunho→publicado e publicar duas vezes (R02), lotação/preço na edição com vaga simulada
   via INSERT direto em `tickets` já que F03 não existe ainda (R03), endereço da página de
   gestão identifica o evento certo (R04), isolamento entre organizador A e B — leitura, edição e
   publicação (R13).
7. `make gates` do zero (lint, typecheck, format, testes).
8. Smoke test manual contra containers reais: criar evento, publicar, confirmar 404 para o
   organizador B.
9. Avaliação independente contra `contract.md`.
