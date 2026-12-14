# Avaliação — F03 Compra, Vagas & Gateway — Relatório 01

- **Data**: 2026-12-14
- **Commit avaliado**: c5ef17c5df483daa8c1ed5f40b0b771236d5d507 (2026-12-14 18:02:32 -0300)
- **Ferramenta**: Claude Code (subagente de avaliação, contexto independente do implementador)
- **Modelo**: claude-sonnet-5[1m]

## Veredito por item

### F03-C1 — Vagas disponíveis = lotação − ocupadas
**Veredito**: PASSOU
**Evidência**: Evento criado com lotação 3 (`evt_9eea2951161a`), publicado. Vitrine antes da compra:
`3 vaga(s)`. Participante autenticado comprou 1 ingresso (cartão `4000000000000001`, resposta
`302` para `/my-tickets`). Vitrine depois da compra: `2 vaga(s)` (3 − 1 ocupada = 2).

### F03-C2 — Resposta da compra não espera o gateway lento
**Veredito**: PASSOU
**Evidência**: Evento `evt_82e5f72490e6`, lotação 5, publicado. Compra com cartão final `0003`
(aprova em 30–40s no modo padrão, não acelerado — ambiente subido via `scripts/up.sh`). Medição
com `date +%s` antes/depois do `curl`: `tempo de resposta: 0s` (resposta em menos de 1 segundo,
muito antes dos 30s). `/my-tickets` logo em seguida mostra o ingresso com status `pendente`
(código `68N4949J`).

### F03-C3 — Esgotado após lotação 1
**Veredito**: PASSOU
**Evidência**: Evento `evt_778b6da381b8`, lotação 1, publicado. Primeira compra (cartão
`4000000000000001`): `status=302` (sucesso, redireciona para `/my-tickets`). Segunda compra
(mesmo participante): `status=409`, corpo HTML contém `<p role="alert">Ingressos esgotados</p>`.

### F03-C4 — Lotação nunca excede sob concorrência (30 compras simultâneas × lotação 5, 5 rodadas)
**Veredito**: PASSOU
**Evidência**: `bash scripts/gates.sh` rodado do zero (lint, typecheck, format:check, build,
migrate, testes automatizados) — saída final `== gates: OK ==`. No relatório do Vitest:
`✓ tests/concurrency/burst.test.ts (1 test) 283ms` dentro de `Test Files 7 passed (7)` /
`Tests 35 passed (35)`.

Além de confiar no relatório, li o arquivo `tests/concurrency/burst.test.ts` linha a linha para
confirmar que ele testa o que diz testar:
- `for (let round = 1; round <= 5; round++)` — exatamente 5 rodadas.
- Em cada rodada, `freshPublishedEvent(organizerId, { capacity: 5 })` (ver
  `tests/helpers/events.ts`) cria um evento **novo de verdade**: nome com `Date.now()` +
  sufixo aleatório, `createEvent` seguido de `publishEvent` — não é o mesmo evento reaproveitado
  entre rodadas.
- `Promise.all(Array.from({ length: 30 }, ...))` dispara exatamente 30 chamadas de
  `purchaseTicket` simultâneas (concorrência real contra o Postgres via `withTransaction` +
  `SELECT ... FOR UPDATE` em `src/domain/purchase.ts`, que serializa as transações do mesmo
  evento — é o mecanismo que garante R07).
- A asserção por rodada exige exatamente `{ created: 5, soldOut: 25 }` e `other: []` (nenhum
  resultado fora de `created`/`sold_out`), ou seja, 5 sucessos e 25 recusas, repetido
  identicamente nas 5 rodadas — bate com o item do contrato.

### F03-C5 — Cartão com menos de 16 dígitos é rejeitado antes de criar o ingresso
**Veredito**: PASSOU
**Evidência**: Evento `evt_1c8426b54c78`, lotação 3, publicado. Vagas antes: `3 vaga(s)`. Compra
com `cardNumber=123` (3 dígitos): `status=422`, corpo contém
`<p role="alert">cartão precisa ter 16 dígitos</p>`. Vagas depois: `3 vaga(s)` (inalteradas —
nenhum ingresso foi criado).

### F03-C6 — Gateway aprova rápido → `pending` vira `confirmed`
**Veredito**: PASSOU
**Evidência**: Evento `evt_4359da0938cd`, lotação 5, publicado (ambiente não acelerado: aprovação
rápida em 2–5s, worker a cada 250ms por padrão). Compra com cartão final `0001`. Logo após a
compra, vitrine mostra `4 vaga(s)` (pendente ocupa vaga). Após aguardar 8s, `GET /my-tickets`
mostra `<td>confirmado</td>` para o ingresso (código `DVZPSGYN`).

### F03-C7 — Gateway recusa rápido → `declined` e vaga liberada
**Veredito**: PASSOU
**Evidência**: Mesmo evento do C6. Compra com cartão final `0002` (outro participante). Logo após
a compra: `3 vaga(s)` (2 ocupadas: o confirmado do C6 + este pendente). Após aguardar 8s,
`/my-tickets` mostra `<td>recusado</td>` (código `QXFCCPP3`) e a vitrine volta a `4 vaga(s)`
(vaga liberada pela recusa).

### F03-C8 — Códigos de ingresso não se repetem
**Veredito**: PASSOU
**Evidência**: Evento `evt_6eea2a20727b`, lotação 60, publicado. Um participante comprou 50
ingressos em sequência (todos `status=302`). Extraídos os 50 códigos da página `/my-tickets`:
`50 /tmp/c8_codes.txt` linhas, `sort -u` também resultou em `50` — nenhuma repetição.

### F03-C9 — "Meus ingressos" mostra evento, status (pt) e código
**Veredito**: PASSOU
**Evidência**: Em todos os testes acima com participantes autenticados (C1, C2, C6, C7, C10,
C11), `GET /my-tickets` sempre retornou uma tabela com colunas Evento / Status / Código,
populadas corretamente — ex.: no C6, `<td>Evento C6C7 ...</td><td>confirmado</td><td>DVZPSGYN</td>`.
Os status são exibidos em português (`pendente`, `confirmado`, `recusado`), conforme
`TICKET_STATUS_LABEL_PT` em `src/domain/tickets.ts`.

### F03-C10 _(cross-feature F01→F03)_ — Conta criada → compra → "Meus ingressos" vinculado exatamente a ela
**Veredito**: PASSOU
**Evidência**: Evento `evt_e4a4d0b8e0ab`, lotação 5, publicado. Criada conta nova
(`c10-novo@example.com`) via `POST /signup`; na sequência, sem nenhum passo extra,
`POST /events/:id/purchase` (cartão `4000000000000001`) retornou `302`. `GET /my-tickets` dessa
mesma sessão mostra o ingresso (`Evento C10 ...`, `pendente`, código `MJNH6FGD`). Para confirmar o
vínculo exato à conta (e não a qualquer sessão), criei uma SEGUNDA conta nova
(`c10-outro@example.com`) e seu `/my-tickets` retornou "Você ainda não comprou nenhum ingresso." —
isolamento por participante confirmado.

### F03-C11 _(cross-feature F02→F03)_ — Rascunho não vende; preço versionado por compra
**Veredito**: PASSOU (com uma observação)
**Evidência**: Evento `evt_4f6b1154717e` criado em **rascunho**, preço R$ 50,00, lotação 5.
- Vitrine não lista o evento em rascunho (`grep -c` do nome na vitrine = `0`).
- Tentativa de compra direta (`POST /events/:id/purchase`) no rascunho: `status=404`, corpo
  `{"error":"event_not_found"}` — a compra é rejeitada e nenhum ingresso é criado.
  **Observação**: o contrato descreve a evidência esperada como a compra respondendo
  `event_not_available` (o nome do `kind` usado internamente em
  `src/domain/purchase.ts`/`PurchaseResult`). Na rota de vitrine
  (`src/routes/storefront.ts`), existe uma checagem prévia (`getEventById` + `status !==
  "published"`) que intercepta esse caso ANTES de chamar `purchaseTicket`, retornando o literal
  `"event_not_found"` em vez de `"event_not_available"`. O branch `event_not_available` dentro da
  rota só seria alcançado por uma corrida rara (evento despublicado entre a checagem e a
  transação). Funcionalmente o resultado é o mesmo (404, compra recusada, nada criado), mas o
  literal da string diverge do texto do contrato. Não encontrei no PRD/AGENTS.md uma exigência de
  string exata para a resposta da vitrine (diferente da API de parceiros, onde isso é contratual);
  por isso considero o item cumprido no aspecto comportamental, mas registro a divergência de
  nomenclatura para follow-up.
- Após publicar o evento: vitrine passa a listar (`5 vaga(s)`, preço `R$ 50.00`); compra agora é
  aceita (`status=302`).
- Preço do evento alterado via `POST /organizer/events/:id/edit` para R$ 80,00 (`status=302`).
  Nova compra aceita (`status=302`).
- Consulta direta ao Postgres (`docker exec catraca-db-1 psql`) confirma o requisito central do
  item:
  ```
     code   | price_cents_at_purchase
  ----------+-------------------------
   B3P33E4J |                    5000   (comprado antes da mudança de preço)
   63KGBFNT |                    8000   (comprado depois da mudança de preço)
  ```
  e o evento atual tem `price_cents = 8000`. O ingresso anterior manteve o preço antigo (R$ 50,00)
  e o novo ingresso usou o preço novo (R$ 80,00) — exatamente o que o contrato exige.

## Resumo
11 de 11 itens aprovados (F03-C1 a F03-C11).

O item mais crítico, **F03-C4 (concorrência)**, passou de forma robusta: `bash scripts/gates.sh`
rodou do zero (incluindo subida de um Postgres descartável, lint, typecheck, format:check, build,
migrate e toda a suíte de testes) e terminou com `== gates: OK ==`. O arquivo
`tests/concurrency/burst.test.ts` foi lido integralmente e confirmado: 5 rodadas, cada uma em um
evento publicado novo (nome único por timestamp+random, criado e publicado na hora), disparando
30 compras verdadeiramente simultâneas (`Promise.all`) contra lotação 5, exigindo exatamente 5
sucessos e 25 recusas em cada rodada — sem nenhum resultado de outro tipo. A proteção vem de
`SELECT ... FOR UPDATE` dentro de uma transação Postgres em `src/domain/purchase.ts`, que
serializa as compras concorrentes do mesmo evento.

Única ressalva registrada (não rebaixou o veredito): em F03-C11, a resposta da vitrine para
compra de evento em rascunho usa o literal `event_not_found` em vez do `event_not_available`
citado no texto do contrato — divergência de nomenclatura entre a checagem de rota e o `kind`
interno de `purchaseTicket`, sem impacto no comportamento observável (compra continua sendo
corretamente recusada, com 404, sem criar ingresso).
