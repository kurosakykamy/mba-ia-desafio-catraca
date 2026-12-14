# Avaliação — F04 API de Parceiros — Relatório 01

- **Data**: 2026-12-14
- **Commit avaliado**: bcbf9a9c67bcc49ab97689fbaaf9d66657ab2388 (pos-merge dos PRs da wave W4 — F04 ‖ F05)
- **Ferramenta**: Claude Code (subagente de avaliação, contexto independente do implementador)
- **Modelo**: claude-sonnet-5[1m]

## Ambiente

Subido com `bash scripts/up.sh` (build + `docker compose up -d`, serviço pronto em
`http://localhost:3000`). Chave de parceiro usada: `catraca_partner_dev_key` (confere com
`README.md` e com o default em `src/config.ts`, `PARTNER_API_KEY`). Derrubado ao final com
`bash scripts/down.sh` — confirmado `docker ps -a --filter name=catraca` vazio e
`curl http://localhost:3000/health` sem resposta.

**Nota de metodologia**: F06 (Painel & Cancelamento) ainda não está implementada
(`docs/state.json` marca `F06` como `not_started`) — não existe rota HTTP para cancelar um
evento. Para exercitar os casos de contrato que exigem um evento **cancelado** (F04-C5), o
estado foi produzido com um `UPDATE events SET status='cancelled' ...` direto no Postgres do
container, após criar o evento normalmente via formulário do organizador. Isso é equivalente,
do ponto de vista da rota de parceiros, ao que uma futura F06 produziria: a lógica testada
(`purchaseTicket` em `src/domain/purchase.ts`) decide com base no valor de `events.status`,
não em como ele chegou lá.

## Veredito por item

### F04-C1 — Sem `X-Api-Key` nas três rotas
**Veredito**: PASSOU
**Evidência**:
```
GET /api/partner/events            -> HTTP 401 {"error":"unauthorized"}
POST /api/partner/events/fake-id/purchases -> HTTP 401 {"error":"unauthorized"}
GET /api/partner/tickets/fake-id   -> HTTP 401 {"error":"unauthorized"}
```

### F04-C2 — `X-Api-Key` inválida nas três rotas
**Veredito**: PASSOU
**Evidência**: mesmas três rotas com `-H "X-Api-Key: wrong_key"`, todas `HTTP 401
{"error":"unauthorized"}`.

### F04-C3 — `GET /api/partner/events` com draft, published e cancelled presentes
**Veredito**: PASSOU
**Evidência**: criados 1 evento em rascunho, 1 cancelado (via DB, ver nota acima) e 4
publicados simultaneamente no banco. `curl -H "X-Api-Key: catraca_partner_dev_key"
http://localhost:3000/api/partner/events` retornou (HTTP 200) apenas os 4 publicados:
```json
[{"id":"evt_39ba3d0e781f","name":"Evento Publicado 1797285197","startsAt":"2027-01-02T23:00:00.000Z","priceCents":2500,"availableSeats":3},
 {"id":"evt_9c34af99000f","name":"Evento SoldOut 1797285197","startsAt":"2027-01-03T23:00:00.000Z","priceCents":1500,"availableSeats":1},
 {"id":"evt_27d20e71dbec","name":"Evento Concorrencia 1797285197","startsAt":"2027-01-04T23:00:00.000Z","priceCents":2000,"availableSeats":5},
 {"id":"evt_2bf8f397ade5","name":"Evento C11 1797285197","startsAt":"2027-01-06T23:00:00.000Z","priceCents":1200,"availableSeats":5}]
```
Nem o id do evento em rascunho (`evt_bbaf168ec079`/`evt_cb970933dc7c`) nem o do cancelado
(`evt_f0bfdb4f43c5`) aparecem na lista. Campos `id`, `name`, `startsAt`, `priceCents`,
`availableSeats` presentes e corretos (conferidos contra a capacidade cadastrada no formulário
do organizador).

### F04-C4 — `cardNumber` de 3 dígitos em evento inexistente → 422 tem precedência sobre 404
**Veredito**: PASSOU
**Evidência**:
```
POST /api/partner/events/evento-inexistente-xyz/purchases {"buyerEmail":"a@a.com","cardNumber":"123"}
-> HTTP 422 {"error":"invalid_request"}
```

### F04-C5 — Evento inexistente, em rascunho e cancelado, corpo válido → 404 nos três casos
**Veredito**: PASSOU
**Evidência**:
```
POST .../events/evt_naoexiste000/purchases   -> HTTP 404 {"error":"event_not_available"}
POST .../events/evt_bbaf168ec079/purchases   (status=draft)     -> HTTP 404 {"error":"event_not_available"}
POST .../events/evt_f0bfdb4f43c5/purchases   (status=cancelled) -> HTTP 404 {"error":"event_not_available"}
```

### F04-C6 — Evento publicado sem vaga, corpo válido → 409 sold_out
**Veredito**: PASSOU
**Evidência**: evento `evt_9c34af99000f` publicado com capacidade 1. Primeira compra:
`HTTP 202 {"ticketId":"tkt_db62413a4f32","code":"WHT4CG4T","status":"pending"}` (ocupa a única
vaga). Segunda compra no mesmo evento: `HTTP 409 {"error":"sold_out"}`.

### F04-C7 — Compra válida em evento com vaga → 202
**Veredito**: PASSOU
**Evidência**:
```
POST /api/partner/events/evt_39ba3d0e781f/purchases {"buyerEmail":"c7@a.com","cardNumber":"4111111111110001"}
-> HTTP 202 {"ticketId":"tkt_1ec92261df60","code":"NYRU2C98","status":"pending"}
```

### F04-C8 — `GET /api/partner/tickets/{id}` existente e inexistente
**Veredito**: PASSOU
**Evidência**:
```
GET /api/partner/tickets/tkt_1ec92261df60
-> HTTP 200 {"ticketId":"tkt_1ec92261df60","code":"NYRU2C98","eventId":"evt_39ba3d0e781f","status":"pending","checkedIn":false}

GET /api/partner/tickets/tkt_naoexiste0000
-> HTTP 404 {"error":"ticket_not_found"}
```
Os 5 campos exigidos (`ticketId`, `code`, `eventId`, `status`, `checkedIn`) estão presentes e
corretos.

### F04-C9 — 30 requisições simultâneas em evento novo de lotação 5 → exatamente 5×202 e 25×409, repetível
**Veredito**: PASSOU
**Evidência**: 30 `curl` em paralelo (background + `wait`) contra `POST
/api/partner/events/{id}/purchases`, cartão `4111111111110002` (recusa em 2-5s, irrelevante
para a contagem de vagas que é síncrona). Rodado duas vezes, em dois eventos novos de
capacidade 5 distintos (cada evento só suporta uma rodada, já que não há cancelamento
disponível no produto ainda para liberar vaga):
```
Rodada 1 (evt_27d20e71dbec): 5 x "202", 25 x "409"
Rodada 2 (evt_b3ee8d96b915): 5 x "202", 25 x "409"
```
Resultado idêntico nas duas rodadas — exatamente 5×202 e 25×409, sem excesso de vagas
concedidas.

### F04-C10 — Cross-feature F02→F04: evento criado em rascunho, depois publicado
**Veredito**: PASSOU
**Evidência**: evento `evt_cb970933dc7c` criado com capacidade 7, em rascunho.
`GET /api/partner/events` antes de publicar: id ausente da lista (`grep` não encontrou
`evt_cb970933dc7c` no JSON). Após `POST /organizer/events/evt_cb970933dc7c/publish` (HTTP 302):
```
GET /api/partner/events -> contém {"id":"evt_cb970933dc7c","name":"Evento C10 1797285197","startsAt":"2027-01-05T23:00:00.000Z","priceCents":3000,"availableSeats":7}
```
`availableSeats` reflete a capacidade (7) definida em F02, sem nenhuma venda ainda.

### F04-C11 — Cross-feature F03→F04: compra com cartão de aprovação rápida, aguardar worker
**Veredito**: PASSOU
**Evidência**: compra em `evt_2bf8f397ade5` com cartão `4111111111110001` (sufixo `0001`,
aprovação em 2-5s):
```
POST .../purchases -> HTTP 202 {"ticketId":"tkt_87ece8c3d3ef","code":"JD3CN2Z9","status":"pending"}
GET  .../tickets/tkt_87ece8c3d3ef  (logo após) -> status:"pending"
(aguardado 8s)
GET  .../tickets/tkt_87ece8c3d3ef  (depois)    -> status:"confirmed", checkedIn:false
```
Confirma que a API de parceiros usa o mesmo gateway/worker assíncrono de F03 (`purchaseTicket`
em `src/domain/purchase.ts`, compartilhado entre vitrine e parceiro).

## Resumo
11 de 11 itens aprovados.

Observação não bloqueante para o item F04-C5/F04-C10: como F06 (cancelamento) ainda não foi
implementada, o cenário de "evento cancelado" foi produzido via escrita direta no banco em vez
de uma jornada ponta-a-ponta pela UI. Isso não é uma falha de F04 — a rota de parceiros reage
corretamente ao campo `events.status`, que é exatamente o que ela deve fazer independentemente
de qual feature o altera.
