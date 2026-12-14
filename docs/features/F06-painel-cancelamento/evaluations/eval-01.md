# Avaliação — F06 Painel & Cancelamento — Relatório 01

- **Data**: 2026-12-14
- **Commit avaliado**: bd2773047b2b26859d1dc64a8e6437050f6030e8 (2026-12-14 19:09:32 -0300)
- **Ferramenta**: Claude Code (subagente de avaliação, contexto independente do implementador)
- **Modelo**: claude-sonnet-5[1m]

## Metodologia

Ambiente subido com `bash scripts/up.sh` (clone limpo, seed carregada). Fluxos conduzidos via
`curl` autenticado (cookie jar para a sessão do organizador A, header `X-Api-Key:
catraca_partner_dev_key` para a API de parceiros), usando cartões de 16 dígitos terminados em
`0001` (aprovação rápida) e `0003` (aprovação lenta), conforme a tabela do gateway simulado.
Foram criados 5 eventos publicados pelo Organizador A, cada um isolando um subconjunto de itens
do contrato para manter os números exatos e auditáveis. Ao final, ambiente derrubado com
`bash scripts/down.sh` (confirmado: containers, volume e rede removidos).

## Veredito por item

### F06-C1 — Painel: confirmados e check-ins (check-in não reduz confirmados)
**Veredito**: PASSOU
**Evidência**: Evento A (`evt_0423d80549d9`, lotação 5), dois ingressos comprados via API de
parceiros com cartão `...0001`, aguardados 7s para confirmação, check-in feito em um deles
(`M4VYCZVD` → HTTP 200). Painel do organizador:
```
Confirmados: 2
Pendentes: 0
Check-ins: 1
Vagas disponíveis: 3
Receita: R$ 200.00
Estornados: 0
```
Confirmados permaneceu em 2 mesmo após o check-in de um dos dois — check-in não reduz
confirmados, exatamente como exigido.

### F06-C2 — Painel: pendentes e vagas disponíveis
**Veredito**: PASSOU
**Evidência**: Evento B (`evt_f3aaf770b275`, lotação 3), um ingresso comprado e confirmado
(aguardados 7s), um segundo ingresso comprado e consultado o painel imediatamente em seguida
(antes do gateway resolver). Painel:
```
Confirmados: 1
Pendentes: 1
Check-ins: 0
Vagas disponíveis: 1
Receita: R$ 100.00
Estornados: 0
```
Pendentes = 1 e Vagas disponíveis = 1 (3 − 2 ocupadas), conforme exigido.

### F06-C3 — Receita pelo preço vigente em cada compra
**Veredito**: PASSOU
**Evidência**: Evento C (`evt_3117cee11e85`, lotação 10, preço inicial R$ 100,00). Dois
ingressos comprados e confirmados a R$ 100,00; preço editado para R$ 150,00; um terceiro
ingresso comprado e confirmado a R$ 150,00. Painel final:
```
Confirmados: 3
Pendentes: 0
Check-ins: 0
Vagas disponíveis: 7
Receita: R$ 350.00
Estornados: 0
```
Receita = 100 + 100 + 150 = R$ 350,00, exatamente o valor exigido (preço gravado na compra,
`price_cents_at_purchase`, não o preço atual do evento).

### F06-C4 — Cancelamento transiciona ingressos em até 10s
**Veredito**: PASSOU
**Evidência**: Evento D (`evt_1c05e22dd187`, lotação 3), um ingresso confirmado (D1,
`tkt_8fcdd54b62a9`) e um pendente (D2, `tkt_993a200021cc`, comprado imediatamente antes do
cancelamento, ainda não resolvido pelo gateway). Cancelamento:
```
POST /organizer/events/evt_1c05e22dd187/cancel -> HTTP 302
tempo de resposta do próprio request de cancelamento: ~0.0137s
```
Consulta imediata via API de parceiros, logo após o cancelamento:
```
GET /api/partner/tickets/tkt_8fcdd54b62a9 -> status: "refunded"   (era confirmado)
GET /api/partner/tickets/tkt_993a200021cc -> status: "cancelled"  (era pendente)
```
`status` do evento virou `cancelled` (confirmado por rejeição subsequente de novo
cancelamento/edição/publicação — ver C5). Transição ocorreu de forma síncrona, bem dentro da
janela de 10s do brief.

### F06-C5 — Cancelamento é irreversível
**Veredito**: PASSOU
**Evidência**: Sobre o mesmo evento D, já cancelado:
```
POST /organizer/events/evt_1c05e22dd187/cancel  -> HTTP 409 (cancelar de novo)
POST /organizer/events/evt_1c05e22dd187/edit    -> HTTP 409 (editar)
POST /organizer/events/evt_1c05e22dd187/publish -> HTTP 409 (publicar de novo)
```
As três tentativas foram rejeitadas.

### F06-C6 — Evento cancelado sai de circulação
**Veredito**: PASSOU
**Evidência**: Sobre o evento D cancelado:
```
GET / (vitrine)                 -> nome do evento D não aparece (grep -c = 0)
GET /api/partner/events         -> id do evento D não aparece na listagem (grep -c = 0)
POST /api/partner/events/evt_1c05e22dd187/purchases
  -> {"error":"event_not_available"}  HTTP 404
```
Não aparece na vitrine nem na API de parceiros, e a tentativa de compra responde exatamente
`404 event_not_available`.

### F06-C7 — Resposta tardia do gateway não reabre o ingresso
**Veredito**: PASSOU
**Evidência**: Evento E (`evt_f9674d3af973`, lotação 5). Ingresso S1 (`tkt_4e8bb099cb12`)
comprado com cartão terminado em `0003` (aprovação lenta, 30–40s reais) via API de parceiros.
O evento foi cancelado no mesmo segundo da compra (delta registrado = 0s), quando S1 ainda
estava `pending`:
```
GET /api/partner/tickets/tkt_4e8bb099cb12 (logo após o cancelamento) -> status: "cancelled"
```
Em seguida aguardei de verdade até 46 segundos reais desde o instante da compra (além da janela
máxima de 30–40s do gateway lento) e consultei de novo:
```
(após 46s reais desde a compra)
GET /api/partner/tickets/tkt_4e8bb099cb12 -> {"ticketId":"tkt_4e8bb099cb12","code":"6NQB8JCV",
  "eventId":"evt_f9674d3af973","status":"cancelled","checkedIn":false}   HTTP 200
```
O ingresso permaneceu `cancelled` mesmo depois que a resposta de aprovação do gateway lento já
deveria ter chegado — a resposta tardia não o reabriu. O código confirma a causa raiz: o worker
de pagamentos (`src/worker/payments.ts`) usa `UPDATE tickets SET status = $1 WHERE id = $2 AND
status = 'pending'`, uma atualização condicional que vira no-op depois que o cancelamento já
fechou o ingresso.

### F06-C8 — Números exatos do painel pós-cancelamento
**Veredito**: PASSOU
**Evidência**: Mesmo evento D do C4/C5/C6 (1 confirmado + 1 pendente antes do cancelamento),
painel consultado logo após o cancelamento:
```
Confirmados: 0
Pendentes: 0
Check-ins: 0
Vagas disponíveis: 0
Receita: R$ 0.00
Estornados: 1
```
Bate exatamente com os números exigidos (Confirmados 0, Pendentes 0, Check-ins 0, Vagas
disponíveis 0, Receita R$ 0,00, Estornados 1). Nota cosmética sem impacto no critério: o painel
exibe o valor com ponto decimal (`R$ 0.00`) em vez da vírgula brasileira (`R$ 0,00`); o valor
numérico está correto.

### F06-C9 — Cross-feature F04→F06 (ingresso de parceiro também transiciona ao cancelar)
**Veredito**: PASSOU
**Evidência**: Evento E, ingresso P1 (`tkt_308ee1d0a120`) comprado via API de parceiros com
cartão `...0001`, aguardado 7s e confirmado:
```
GET /api/partner/tickets/tkt_308ee1d0a120 (antes do cancelamento) -> status: "confirmed"
```
Após o cancelamento do evento E:
```
GET /api/partner/tickets/tkt_308ee1d0a120 -> status: "refunded"
```
O ingresso comprado pelo canal de parceiros transicionou de `confirmed` para `refunded`
exatamente como os ingressos da vitrine no evento D (C4) — mesmo motor de cancelamento, sem
distinção de canal.

### F06-C10 — Cross-feature F05→F06 (check-in não é removido do painel)
**Veredito**: PASSOU
**Evidência**: Mesma consulta do C1 (evento A), após o check-in de um dos dois ingressos
confirmados:
```
Confirmados: 2
Check-ins: 1
```
Check-ins contabiliza o ingresso com check-in feito, e Confirmados continua incluindo-o (não
há dupla contagem nem subtração) — check-in é um subconjunto de confirmados, não uma categoria à
parte.

## Resumo
10 de 10 itens aprovados.
