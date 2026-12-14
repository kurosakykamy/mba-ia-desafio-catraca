# Avaliação — F02 Eventos & Área do Organizador — Relatório 01

- **Data**: 2026-12-14
- **Commit avaliado**: 43aed65c0b71c2c7c2dbb5e02726b561abea1a39
- **Ferramenta**: Claude Code (subagente de avaliação, contexto independente do implementador)
- **Modelo**: claude-sonnet-5[1m]

## Veredito por item

### F02-C1 — Criar evento (rascunho)
**Veredito**: PASSOU
**Evidência**: Logado como `organizador.a@catraca.dev` (cookie de sessão via `POST /login`),
`POST /organizer/events` com nome="Evento C1", início futuro (2027-06-15T10:00), local="Bar
Central", lotação=5, preço="100.00":

```
HTTP/1.1 302 Found
location: /organizer/events/evt_2d9b1350205e
```

`GET /organizer/events/evt_2d9b1350205e` → `200 OK`, corpo contém `<p>Status: rascunho</p>`.

### F02-C2 — Data de início no passado → 422
**Veredito**: PASSOU
**Evidência**: `POST /organizer/events` com `startsAt=2020-01-01T10:00` (demais campos válidos) →

```
HTTP/1.1 422 Unprocessable Entity
```

Corpo: `<li>data de início precisa estar no futuro</li>`.

### F02-C3 — Lotação 0 → 422
**Veredito**: PASSOU
**Evidência**: `POST /organizer/events` com `capacity=0` (demais campos válidos) →

```
HTTP/1.1 422 Unprocessable Entity
```

Corpo: `<li>lotação precisa ser um inteiro maior ou igual a 1</li>`.

### F02-C4 — Publicar; publicar de novo → 409
**Veredito**: PASSOU
**Evidência**: Evento criado em rascunho (`evt_83fb0eed5a1e`). Primeiro `POST
.../publish`:

```
HTTP/1.1 302 Found
location: /organizer/events/evt_83fb0eed5a1e
```

`GET` subsequente mostra `<p>Status: publicado</p>`. Segundo `POST .../publish` no mesmo
evento:

```
HTTP/1.1 409 Conflict
{"error":"not_publishable"}
```

### F02-C5 — Lotação nunca menor que as ocupadas
**Veredito**: PASSOU
**Evidência**: Evento `evt_8fa0d7046bfd` criado com lotação 2. Inserção direta de 2 tickets
`pending` via `docker compose exec -T db psql`:

```sql
INSERT INTO tickets (id, event_id, code, buyer_email, channel, status, price_cents_at_purchase)
VALUES ('tk-c5-1', 'evt_8fa0d7046bfd', 'CODEC51', 'buyer1@example.com', 'storefront', 'pending', 10000);
INSERT INTO tickets (id, event_id, code, buyer_email, channel, status, price_cents_at_purchase)
VALUES ('tk-c5-2', 'evt_8fa0d7046bfd', 'CODEC52', 'buyer2@example.com', 'storefront', 'pending', 10000);
```
(confirmado via `SELECT` que as 2 linhas existem com `status=pending`).

`POST .../edit` com `capacity=1`:

```
HTTP/1.1 409 Conflict
{"error":"capacity_below_occupied"}
```

`POST .../edit` com `capacity=3` (mesmo evento, logo em seguida):

```
HTTP/1.1 302 Found
location: /organizer/events/evt_8fa0d7046bfd
```

### F02-C6 — Editar preço
**Veredito**: PASSOU
**Evidência**: Evento `evt_9a168311c2d8` criado com `priceReais=100.00`. `POST .../edit` com
`priceReais=150.00`:

```
HTTP/1.1 302 Found
location: /organizer/events/evt_9a168311c2d8
```

`GET` da página de gestão em seguida mostra `<input name="priceReais" value="150.00" ...>`.

### F02-C7 — Página de gestão com endereço próprio
**Veredito**: PASSOU
**Evidência**: Dois eventos criados pelo mesmo organizador A: "Evento C7 Alpha Unique"
(`evt_d2930abbb2f2`) e "Evento C7 Beta Unique" (`evt_7254c1ab7257`).
`GET /organizer/events/evt_d2930abbb2f2` contém "Evento C7 Alpha Unique" e não contém "Evento
C7 Beta Unique" (grep count: 3 ocorrências de Alpha, 0 de Beta).
`GET /organizer/events/evt_7254c1ab7257` contém "Evento C7 Beta Unique" e não contém "Evento C7
Alpha Unique" (grep count: 3 ocorrências de Beta, 0 de Alpha).

### F02-C8 — Isolamento entre organizadores
**Veredito**: PASSOU
**Evidência**: Organizador A cria evento `evt_977a1c699cc7` ("Evento C8 IsolacaoA"). Logado
como organizador B (`organizador.b@catraca.dev`), comparando contra um id inexistente
(`does-not-exist-123456`):

| Tentativa de B                           | Status | Corpo                   |
| ----------------------------------------- | ------ | ------------------------ |
| `GET` evento de A                         | 404    | `{"error":"not_found"}` |
| `GET` id inexistente                      | 404    | `{"error":"not_found"}` |
| `POST .../edit` evento de A               | 404    | `{"error":"not_found"}` |
| `POST .../edit` id inexistente            | 404    | `{"error":"not_found"}` |
| `POST .../publish` evento de A            | 404    | `{"error":"not_found"}` |
| `POST .../publish` id inexistente         | 404    | `{"error":"not_found"}` |

Todas as respostas são byte-a-byte idênticas (`content-length: 21`, mesmo corpo JSON) entre o
evento real de A e o id inexistente — não há vazamento de informação (ex.: não retorna `403`
nem mensagem diferenciando "existe mas não é seu"). `GET /organizer` de B não contém "Evento C8
IsolacaoA" (grep count: 0).

### F02-C9 — Cross-feature F01→F02 (guard de sessão habilita fluxo completo)
**Veredito**: PASSOU
**Evidência**: Login único via `POST /login` com `organizador.a@catraca.dev` / `catraca123`
(credenciais da seed, conforme README/contrato F01), reutilizando o cookie de sessão
(`catraca_uid=...`) resultante em todas as chamadas subsequentes (C1, C4, C5, C6, C7: múltiplas
criações de evento, edições e publicações) sem nenhum novo passo de autenticação. Todas as
chamadas autenticadas tiveram sucesso (302/200 conforme esperado), confirmando que o guard de
sessão de F01 (`requireRole("organizer", ...)`) autoriza o fluxo completo de F02 com uma única
autenticação.

## Resumo
9 de 9 itens aprovados. Nenhuma reprovação.
