# Avaliação — F03 Compra, Vagas & Gateway — Relatório 02

- **Data**: 2026-12-14
- **Commit avaliado**: 9a0eb1abd61e9f9b5beae6e0de24cd779063c476 (2026-12-14 18:14:37 -0300)
- **Ferramenta**: Claude Code (subagente de avaliação, contexto independente do implementador)
- **Modelo**: claude-sonnet-5[1m]
- **Relatório anterior**: eval-01.md (11/11 itens, contrato tinha 11 itens; este relatório cobre
  os 12 itens atuais, reexecutando todas as verificações do zero, inclusive as 11 antigas)

## Veredito por item

### F03-C1 — Vagas disponíveis = lotação − ocupadas
**Veredito**: PASSOU
**Evidência**: Ambiente subido via `bash scripts/up.sh` (gateway não acelerado). Evento
`evt_6af2842d6804`, lotação 3, publicado. Vitrine antes da compra: `3 vaga(s)`. Participante
(`participante@catraca.dev`) comprou 1 ingresso (cartão `4000000000000001`, resposta
`302 Found` → `/my-tickets`). Vitrine depois da compra: `2 vaga(s)` (3 − 1 ocupada = 2).

### F03-C2 — Resposta da compra não espera o gateway lento
**Veredito**: PASSOU
**Evidência**: Evento `evt_9605ffa6066f`, lotação 5, publicado. Compra com cartão final `0003`
(aprova em 30–40s no modo padrão, não acelerado). Medição com `date +%s` antes/depois do `curl`:
`tempo de resposta (s): 0` (resposta em menos de 1 segundo, muito antes dos 30s). `/my-tickets`
logo em seguida mostra `<td>C2GatewayLento</td><td>pendente</td><td>SP5B5S5Z</td>`.

### F03-C3 — Esgotado após lotação 1
**Veredito**: PASSOU
**Evidência**: Evento `evt_7c6b5d3b5ef0`, lotação 1, publicado. Primeira compra (cartão
`4000000000000001`): `status=302` (sucesso). Segunda compra (mesmo participante): `status=409`,
corpo HTML contém `<p role="alert">Ingressos esgotados</p>`.

### F03-C4 — Lotação nunca excede sob concorrência (30 compras simultâneas × lotação 5, 5 rodadas)
**Veredito**: PASSOU
**Evidência**: `bash scripts/gates.sh` rodado do zero nesta reavaliação (npm ci, subida de
Postgres de teste descartável via `compose.test.yml`, lint, typecheck, format:check, build,
migrate, e toda a suíte automatizada) — saída final `== gates: OK ==`, `EXIT_CODE=0`. No relatório
do Vitest:

```
✓ tests/concurrency/burst.test.ts (1 test) 308ms
  ✓ F03 — R07 lotacao sob concorrencia (30 compras simultaneas, lotacao 5) > 5 rodadas, cada
    uma em evento novo, dao exatamente 5 sucessos e 25 recusas 307ms
Test Files  8 passed (8)
     Tests  36 passed (36)
```

Não me limitei à saída do teste: reli `tests/concurrency/burst.test.ts` para confirmar que ele
testa exatamente o que afirma — 5 rodadas (`for (let round = 1; round <= 5; round++)`), cada uma
contra um evento publicado **novo** (`freshPublishedEvent(organizerId, { capacity: 5 })`, nome
único por timestamp+random), disparando `Promise.all` com exatamente 30 chamadas de
`purchaseTicket` verdadeiramente simultâneas, e exigindo exatamente `{ created: 5, soldOut: 25 }`
e `other: []` em cada rodada. O mecanismo de serialização continua sendo `SELECT ... FOR UPDATE`
dentro de uma transação Postgres em `src/domain/purchase.ts` (linha 41), que serializa as compras
concorrentes do mesmo evento e é o ponto único que garante R07.

### F03-C5 — Cartão com menos de 16 dígitos é rejeitado antes de criar o ingresso
**Veredito**: PASSOU
**Evidência**: Evento `evt_9a42b2c7ea44`, lotação 3, publicado. Vagas antes: `3 vaga(s)`. Compra
com `cardNumber=123` (3 dígitos): `status=422`. Vagas depois: `3 vaga(s)` (inalteradas — nenhum
ingresso foi criado).

### F03-C6 — Gateway aprova rápido → `pending` vira `confirmed`
**Veredito**: PASSOU
**Evidência**: Evento `evt_7860efb9711a`, lotação 5, publicado (ambiente não acelerado: aprovação
rápida em 2–5s). Compra com cartão final `0001` (`status=302`). Logo após as duas compras deste
bloco (C6+C7), vitrine mostra `3 vaga(s)` (2 ocupadas, ambas `pending`). Após aguardar 10s,
`/my-tickets` do comprador C6 mostra `<td>C6C7GatewayRapido</td><td>confirmado</td><td>MVKMUS6R</td>`.

### F03-C7 — Gateway recusa rápido → `declined` e vaga liberada
**Veredito**: PASSOU
**Evidência**: Mesmo evento do C6, segundo comprador (conta nova). Compra com cartão final `0002`
(`status=302`). Após aguardar 10s, `/my-tickets` mostra
`<td>C6C7GatewayRapido</td><td>recusado</td><td>C8KRD3GM</td>` e a vitrine volta a `4 vaga(s)`
(era `3` logo após as duas compras pendentes; a recusa liberou a vaga — a confirmação do outro
ingresso manteve a vaga ocupada, por isso `4`, não `5`).

### F03-C8 — Códigos de ingresso não se repetem
**Veredito**: PASSOU
**Evidência**: Evento `evt_0108a6dd6143`, lotação 60, publicado. Um participante comprou 50
ingressos em sequência (cartão `4000000000000001`, todos aceitos). Extraídos os 50 códigos de
`/my-tickets` via regex `<td>[A-Z0-9]{8}</td>`: `total codigos: 50`, `total unicos (sort -u): 50`
— nenhuma repetição.

### F03-C9 — "Meus ingressos" mostra evento, status (pt) e código
**Veredito**: PASSOU
**Evidência**: Em todas as consultas `/my-tickets` acima (C1, C2, C6, C7, C8, C10, C11), a página
sempre retornou uma tabela com colunas Evento / Status / Código corretamente populadas — ex.:
`<td>C6C7GatewayRapido</td><td>confirmado</td><td>MVKMUS6R</td>`. Status exibidos em português
(`pendente`, `confirmado`, `recusado`), conforme `TICKET_STATUS_LABEL_PT` em
`src/domain/tickets.ts`.

### F03-C10 _(cross-feature F01→F03)_ — Conta criada → compra → "Meus ingressos" vinculado exatamente a ela
**Veredito**: PASSOU
**Evidência**: Evento `evt_69b432ea997d`, lotação 5, publicado. Criada conta nova
(`c10-novo-<timestamp>@example.com`) via `POST /signup`; na sequência, sem passo extra,
`POST /events/:id/purchase` (cartão `4000000000000001`) retornou `302`. `/my-tickets` dessa mesma
sessão mostra `<td>C10NovaConta</td><td>pendente</td><td>DPZAGR4R</td>`. Para confirmar o vínculo
exato à conta (e não a qualquer sessão), criei uma SEGUNDA conta nova
(`c10-outro-<timestamp>@example.com`) e seu `/my-tickets` retornou
`<p>Você ainda não comprou nenhum ingresso.</p>` — isolamento por participante confirmado.

### F03-C11 _(cross-feature F02→F03)_ — Rascunho não vende; preço versionado por compra
**Veredito**: PASSOU
**Evidência**: Evento `evt_94aca179360b` criado em **rascunho**, preço R$ 50,00, lotação 5.
- Vitrine não lista o evento em rascunho (`grep -c` do nome na vitrine = `0`).
- Tentativa de compra direta no rascunho: `status=404`, corpo `{"error":"event_not_available"}`.
  **Nota em relação ao eval-01**: o relatório anterior registrou uma divergência de nomenclatura
  aqui — a rota da vitrine retornava `event_not_found` em vez de `event_not_available` para este
  caso. Reli `src/routes/storefront.ts` (rota `POST /events/:id/purchase`) e `src/domain/purchase.ts`
  nesta reavaliação: a rota não pré-filtra mais por status antes de chamar `purchaseTicket`
  (comentário no código: "Nao pre-filtra por status: purchaseTicket relê o evento com FOR UPDATE
  dentro da própria transação e é a única fonte da verdade"), e o `kind: "event_not_available"`
  devolvido por `purchaseTicket` quando `event.status !== "published"` é propagado corretamente
  como `{"error":"event_not_available"}`. A divergência registrada no eval-01 foi corrigida —
  confirmado ao vivo nesta reavaliação, não apenas por leitura de código.
- Após publicar o evento: vitrine passa a listar (`5 vaga(s)`, preço `R$ 50.00`); compra agora é
  aceita (`status=302`).
- Preço do evento alterado via `POST /organizer/events/:id/edit` para R$ 80,00 (`status=302`).
  Nova compra aceita (`status=302`).
- Consulta direta ao Postgres (`docker exec catraca-db-1 psql`) confirma o requisito central:
  ```
     code   | price_cents_at_purchase
  ----------+-------------------------
   9RMKPWX9 |                    5000   (comprado antes da mudança de preço)
   XA3ANCQ2 |                    8000   (comprado depois da mudança de preço)
  ```
  e o evento atual tem `price_cents = 8000`. O ingresso anterior manteve o preço antigo (R$ 50,00)
  e o novo ingresso usou o preço novo (R$ 80,00).

### F03-C12 — Default do gateway segue a tabela do brief sem nenhuma env var `GATEWAY_*`
**Veredito**: PASSOU
**Evidência**: Li `src/config.ts` diretamente — os fallbacks de `intEnv` são exatamente
`fastMinMs=2000`, `fastMaxMs=5000`, `slowMinMs=30000`, `slowMaxMs=40000` (linhas 23–26), usados
sempre que a respectiva env var está ausente ou vazia (`if (raw === undefined || raw === "")
return fallback;`).

Também li `tests/unit/config-gateway-defaults.test.ts` linha a linha antes de aceitar o resultado:
o teste salva os valores atuais de `GATEWAY_FAST_MIN_MS`, `GATEWAY_FAST_MAX_MS`,
`GATEWAY_SLOW_MIN_MS`, `GATEWAY_SLOW_MAX_MS`, faz `delete process.env[name]` para cada uma, chama
`vi.resetModules()` e só então importa `../../src/config.js` — ou seja, prova os defaults reais
independentemente de qualquer `GATEWAY_*` exportada por `scripts/gates.sh` para o resto da suíte
(que usa valores acelerados: `GATEWAY_FAST_MIN_MS=50` etc.). O `afterEach` restaura os valores
originais e roda `vi.resetModules()` de novo, então não há vazamento de estado para os demais
testes.

Rodei `bash scripts/gates.sh` do zero nesta reavaliação (ver F03-C4) e confirmei, na saída do
Vitest: `✓ tests/unit/config-gateway-defaults.test.ts (1 test) 2ms` dentro de
`Test Files 8 passed (8)` / `Tests 36 passed (36)`.

## Resumo
12 de 12 itens aprovados (F03-C1 a F03-C12).

**F03-C4** (item mais crítico): reexecutado do zero com `bash scripts/gates.sh` (não me apoiei no
relatório anterior) — Postgres de teste descartável subido, lint/typecheck/format/build/migrate
passaram, e a suíte completa (`8 passed / 36 passed`) incluiu `tests/concurrency/burst.test.ts`
verde. O arquivo de teste foi relido integralmente nesta reavaliação e confirma 5 rodadas, cada
uma em evento publicado novo, 30 compras verdadeiramente simultâneas via `Promise.all` contra
lotação 5, exigindo exatamente 5 sucessos e 25 recusas por rodada — protegido por
`SELECT ... FOR UPDATE` em `src/domain/purchase.ts`.

**F03-C12** (item novo desde eval-01): confirmado tanto por leitura de `src/config.ts` (defaults
`2000/5000/30000/40000` ms, exatamente a tabela do brief) quanto pela execução do teste dedicado
`tests/unit/config-gateway-defaults.test.ts`, que remove todas as env vars `GATEWAY_*` e reseta os
módulos antes de importar `config` — prova os defaults reais, não os valores acelerados usados
pelo resto da suíte de gates.

Nenhuma ressalva nova nesta rodada. A única observação do eval-01 (divergência de nomenclatura
`event_not_found` vs. `event_not_available` na compra de evento em rascunho via vitrine) **não se
reproduziu**: a rota agora delega inteiramente a `purchaseTicket`, que retorna
`event_not_available` corretamente, confirmado ao vivo nesta reavaliação.
