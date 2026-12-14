# F04 — API de Parceiros — Contrato

## Pré-requisitos de ambiente

Mesmos de F01/F02/F03 (já avaliadas). Produto no ar via `npm run up`/`scripts/up.sh`. Chave de
parceiro documentada no README (`catraca_partner_dev_key`).

## Itens verificáveis

| ID                                | Como verificar                                                                                 | Evidência esperada                                                                                                |
| --------------------------------- | ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| F04-C1                            | `curl` nas três rotas sem `X-Api-Key`                                                          | `401` com `{"error":"unauthorized"}` nas três                                                                     |
| F04-C2                            | `curl` nas três rotas com `X-Api-Key` inválida                                                 | `401` com `{"error":"unauthorized"}` nas três                                                                     |
| F04-C3                            | `GET /api/partner/events` com evento em rascunho, um publicado e um cancelado presentes        | Lista só o publicado, com `id`, `name`, `startsAt`, `priceCents`, `availableSeats` corretos                       |
| F04-C4                            | `POST /api/partner/events/{id}/purchases` com `cardNumber` de 3 dígitos num evento inexistente | `422 invalid_request` (não `404`) — corpo inválido tem precedência                                                |
| F04-C5                            | `POST .../purchases` em evento inexistente, em rascunho e em cancelado, corpo válido           | `404 event_not_available` nos três casos                                                                          |
| F04-C6                            | `POST .../purchases` em evento publicado sem vaga, corpo válido                                | `409 sold_out`                                                                                                    |
| F04-C7                            | `POST .../purchases` válida em evento com vaga                                                 | `202 {ticketId, code, status:"pending"}`                                                                          |
| F04-C8                            | `GET /api/partner/tickets/{id}` de um ticket existente (qualquer canal) e de um inexistente    | Existente: `200` com `ticketId`, `code`, `eventId`, `status`, `checkedIn`. Inexistente: `404 ticket_not_found`    |
| F04-C9                            | 30 requisições simultâneas de compra contra evento novo de lotação 5, via `curl`/HTTP real     | Exatamente 5×`202` e 25×`409`, repetível                                                                          |
| F04-C10 _(cross-feature F02→F04)_ | Evento criado em rascunho, depois publicado                                                    | Antes de publicar: não aparece em `GET /api/partner/events`. Depois: aparece, com `availableSeats` refletindo F02 |
| F04-C11 _(cross-feature F03→F04)_ | Compra pela API com cartão de aprovação rápida; aguardar o worker; consultar o ticket          | Status evolui de `pending` para `confirmed`, pelo mesmo gateway/worker de F03                                     |

## Mapeamento de critérios do PRD (F04)

| Critério do PRD                                                      | Item(ns) do contrato   |
| -------------------------------------------------------------------- | ---------------------- |
| As três rotas exigem `X-Api-Key`; sem/errada → 401                   | F04-C1, F04-C2         |
| `GET /events` lista só publicados, com `availableSeats` correto      | F04-C3                 |
| Ordem de erro 422 → 404 → 409                                        | F04-C4, F04-C5, F04-C6 |
| Resposta de compra aceita                                            | F04-C7                 |
| `GET /tickets/{id}` com os 5 campos; inexistente 404                 | F04-C8                 |
| Compras pela API contam na lotação como as da vitrine (concorrência) | F04-C9                 |
| Cross-feature F02→F04                                                | F04-C10                |
| Cross-feature F03→F04                                                | F04-C11                |
