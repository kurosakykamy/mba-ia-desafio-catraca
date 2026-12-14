# Avaliação — F05 Check-in — Relatório 01

- **Data**: 2026-12-14
- **Commit avaliado**: bcbf9a9c67bcc49ab97689fbaaf9d66657ab2388 (pos-merge dos PRs #1 e #2)
- **Ferramenta**: Claude Code (subagente de avaliação, contexto independente do implementador)
- **Modelo**: claude-sonnet-5[1m]

## Ambiente

Subido com `bash scripts/up.sh` (build + `docker compose up -d`, saúde confirmada em
`http://localhost:3000/health`). Testes executados via `curl` (black-box), autenticando como
`organizador.a@catraca.dev`, `organizador.b@catraca.dev` e `participante@catraca.dev` (sessão por
cookie) e via API de parceiros (`X-Api-Key: catraca_partner_dev_key`). Dois eventos publicados
foram criados para o teste:

- `EVT_A = evt_a633f3e18bfa` (organizador A) — evento principal dos testes.
- `EVT_B = evt_0d8353dda73b` (organizador B) — usado só para gerar um código de ingresso de
  "outro evento" (F05-C2).

Ingressos gerados via API de parceiros (cartões 0001 = aprova rápido, 0002 = recusa rápido,
0003 = aprova lento) e um via vitrine (storefront, F03) com cartão 0001. Ao final, `EVT_A` foi
cancelado com um `UPDATE events SET status='cancelled'` direto no Postgres do container (F06 —
cancelamento pela aplicação — ainda não existe; isso só prepara o cenário, não é avaliação de
F05). Ambiente derrubado com `bash scripts/down.sh` ao final (sem portas nem containers do
projeto remanescentes).

## Veredito por item

### F05-C1 — Check-in com código que não existe
**Veredito**: PASSOU
**Evidência**:
```
$ curl -s -b orgA.jar --data-urlencode "code=CODE_DOES_NOT_EXIST_123" \
    http://localhost:3000/organizer/events/evt_a633f3e18bfa/checkin
...
<p role="status">Ingresso inválido para este evento</p>
```

### F05-C2 — Check-in no evento A com código de ingresso do evento B
**Veredito**: PASSOU
**Evidência**: Ingresso `tkt_00ec2397238b` (código `SSPNNMT8`) comprado via API de parceiros no
`EVT_B` (organizador B), confirmado (cartão 0001). Check-in desse código no `EVT_A`:
```
$ curl -s -b orgA.jar --data-urlencode "code=SSPNNMT8" \
    http://localhost:3000/organizer/events/evt_a633f3e18bfa/checkin
...
<p role="status">Ingresso inválido para este evento</p>
```
Mesma mensagem de F05-C1, confirmando que o check-in valida pertencimento ao evento antes de
olhar o status do ingresso.

### F05-C3 — Evento cancelado, check-in com código do mesmo evento
**Veredito**: PASSOU
**Evidência**: `EVT_A` cancelado via SQL direto:
```
$ docker compose exec -T db psql -U catraca -d catraca \
    -c "UPDATE events SET status='cancelled' WHERE id='evt_a633f3e18bfa';"
UPDATE 1
$ docker compose exec -T db psql -U catraca -d catraca \
    -c "SELECT id,status FROM events WHERE id='evt_a633f3e18bfa';"
        id        |  status
------------------+-----------
 evt_a633f3e18bfa | cancelled
```
Check-in usando o código `V78JR4YY` (ingresso `tkt_19df1e90291c`, status `confirmed` e já com
`checkedIn=true` de um teste anterior — ou seja, "já utilizado"):
```
$ curl -s -b orgA.jar --data-urlencode "code=V78JR4YY" \
    http://localhost:3000/organizer/events/evt_a633f3e18bfa/checkin
...
<p role="status">Evento cancelado</p>
```
A mensagem de evento cancelado prevalece mesmo sobre um ingresso que já daria "já utilizado" —
confirma a ordem de prioridade de R10 lida em `src/domain/checkin.ts`
(`resolveCheckinMessage`: pertencimento → cancelado → confirmado → já usado → liberado).

### F05-C4 — Check-in com ingresso pendente (e recusado) num evento não cancelado
**Veredito**: PASSOU
**Evidência**: testado com dois status diferentes, ambos antes do cancelamento do evento:

Pendente (ingresso `tkt_dab6385ea917`, código `94BCV74V`, comprado com cartão de aprovação lenta
0003, check-in feito antes do gateway resolver):
```
$ curl -s -b orgA.jar --data-urlencode "code=94BCV74V" \
    http://localhost:3000/organizer/events/evt_a633f3e18bfa/checkin
...
<p role="status">Ingresso não confirmado</p>
```

Recusado (ingresso `tkt_8fb53906950e`, código `CT9CQHSN`, comprado com cartão de recusa rápida
0002; confirmado via API de parceiros que o status chegou a `declined` antes do check-in):
```
$ curl -s -H "X-Api-Key: catraca_partner_dev_key" \
    http://localhost:3000/api/partner/tickets/tkt_8fb53906950e
{"ticketId":"tkt_8fb53906950e","code":"CT9CQHSN","eventId":"evt_a633f3e18bfa","status":"declined","checkedIn":false}
$ curl -s -b orgA.jar --data-urlencode "code=CT9CQHSN" \
    http://localhost:3000/organizer/events/evt_a633f3e18bfa/checkin
...
<p role="status">Ingresso não confirmado</p>
```
(Os status `cancelled`/`refunded` não foram exercitados porque a feature de cancelamento — F06 —
ainda não existe no repositório; pendente e recusado já cobrem o caminho "qualquer status
diferente de confirmed".)

### F05-C5 — Check-in duas vezes seguidas com ingresso confirmado
**Veredito**: PASSOU
**Evidência**: ingresso `tkt_19df1e90291c` (código `V78JR4YY`), confirmado via API de parceiros
(cartão 0001, aguardado ~7s e confirmado via `GET /api/partner/tickets/{id}` com
`"status":"confirmed"` antes do teste):
```
$ curl -s -b orgA.jar --data-urlencode "code=V78JR4YY" .../checkin   # 1a vez
<p role="status">Entrada liberada</p>
$ curl -s -b orgA.jar --data-urlencode "code=V78JR4YY" .../checkin   # 2a vez
<p role="status">Ingresso já utilizado</p>
```

### F05-C6 — Após check-in, `checked_in = true` e `status` continua `confirmed`
**Veredito**: PASSOU
**Evidência**: consulta via API de parceiros logo após o check-in do item anterior:
```
$ curl -s -H "X-Api-Key: catraca_partner_dev_key" \
    http://localhost:3000/api/partner/tickets/tkt_19df1e90291c
{"ticketId":"tkt_19df1e90291c","code":"V78JR4YY","eventId":"evt_a633f3e18bfa","status":"confirmed","checkedIn":true}
```

### F05-C7 — Organizador B tenta check-in no evento do organizador A (cross-feature F02→F05)
**Veredito**: PASSOU
**Evidência**: comparação lado a lado do check-in pelo organizador B num evento que não é dele
versus o check-in pelo organizador A num ID de evento inexistente:
```
$ curl -s -i -b orgB.jar --data-urlencode "code=V78JR4YY" \
    http://localhost:3000/organizer/events/evt_a633f3e18bfa/checkin
HTTP/1.1 404 Not Found
content-type: application/json; charset=utf-8
content-length: 21
{"error":"not_found"}

$ curl -s -i -b orgA.jar --data-urlencode "code=V78JR4YY" \
    http://localhost:3000/organizer/events/evt_doesnotexist/checkin
HTTP/1.1 404 Not Found
content-type: application/json; charset=utf-8
content-length: 21
{"error":"not_found"}
```
Status code, cabeçalhos e corpo idênticos nos dois casos — mesmo mecanismo de isolamento de F02
(`getEventForOrganizer` filtra por `organizer_id`, sem vazar diferença entre "existe mas não é
seu" e "não existe").

### F05-C8 — Compra pela vitrine (F03), aguardar confirmação do gateway, então check-in
**Veredito**: PASSOU
**Evidência**: compra feita autenticado como `participante@catraca.dev` via
`POST /events/evt_a633f3e18bfa/purchase` com cartão `4000000000000001` (aprovação rápida):
```
$ curl -s -i -b part.jar --data-urlencode "cardNumber=4000000000000001" \
    http://localhost:3000/events/evt_a633f3e18bfa/purchase
HTTP/1.1 302 Found
location: /my-tickets
```
Após ~7s, `GET /my-tickets` mostra o ingresso já `confirmado` com código `3ANPPQBG`. Check-in:
```
$ curl -s -b orgA.jar --data-urlencode "code=3ANPPQBG" .../checkin
<p role="status">Entrada liberada</p>
```
A mensagem reflete corretamente o status `confirmed` produzido pelo fluxo assíncrono de F03.

## Resumo
8 de 8 itens aprovados.
