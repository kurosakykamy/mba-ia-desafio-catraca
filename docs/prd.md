# PRD — Catraca

Fonte do comportamento: [`docs/brief.md`](brief.md), regras R01–R13. Este documento divide o
brief em features rastreáveis, declara como elas se encontram e define os critérios de aceite —
inclusive os que atravessam a fronteira entre features, que é onde a tentativa anterior deste
projeto quebrou (ver brief, parágrafo de abertura).

## Features

### F01 — Plataforma & Harness

Ambiente reprodutível (subir/derrubar/gates), seed idempotente, contas e sessão (participante,
organizador), guarda de papel de acesso.

- **Provides:** comandos `up`/`down`/`gates`; seed com 2 organizadores + 1 participante; cadastro,
  login e logout de participante; identidade de sessão (quem está logado e com qual papel) para
  todas as demais features; schema de banco e infraestrutura de migração.
- **Consumes:** nada — é a base de todas as outras.

### F02 — Eventos & Área do Organizador

Ciclo de vida do evento do ponto de vista de quem o organiza: criação, validação, rascunho,
publicação, edição, página de gestão e isolamento entre organizadores.

- **Provides:** criação/edição de evento com validação (nome, início futuro, local, lotação,
  preço); transição rascunho→publicado; página de gestão com endereço próprio por evento; lista
  de eventos do organizador; isolamento — um organizador só vê/opera os próprios eventos, inclusive
  por URL direta.
- **Consumes:** de **F01** — sessão e papel de organizador (quem está logado, para saber de quem
  são os eventos).

### F03 — Compra, Vagas & Gateway

O motor de vaga e ingresso: ocupação, resposta imediata, resolução assíncrona pelo gateway
simulado, vitrine e "Meus ingressos".

- **Provides:** cálculo de vagas ocupadas/disponíveis; transação de compra com proteção de
  concorrência; geração de código único de ingresso; gateway simulado (decisão pelo final do
  cartão + worker assíncrono); vitrine pública (eventos publicados); página "Meus ingressos".
- **Consumes:** de **F01** — conta e sessão do participante (dono da compra na vitrine, e de quem
  é "Meus ingressos"); de **F02** — status do evento (só publicado e não cancelado vende),
  lotação e preço vigentes.

### F04 — API de Parceiros

Canal de venda para sistemas externos, com contrato fixo de campos, códigos HTTP e ordem de
verificação de erros.

- **Provides:** `GET /api/partner/events`, `POST /api/partner/events/{eventId}/purchases`,
  `GET /api/partner/tickets/{ticketId}`; autenticação por `X-Api-Key`.
- **Consumes:** de **F02** — quais eventos estão publicados e seus dados (nome, início, preço,
  lotação) para a listagem; de **F03** — a mesma transação de compra e o mesmo motor de consulta
  de ingresso usados pela vitrine (reuso, não reimplementação).

### F05 — Check-in

Validação do código do ingresso na porta do evento, com mensagem determinada por uma lista
ordenada de situações.

- **Provides:** resolução da mensagem de check-in (cinco ramos, nesta ordem); marcação de
  `checked_in` sem alterar o status do ingresso.
- **Consumes:** de **F02** — a página de gestão (onde o campo de check-in vive) e o isolamento por
  organizador (só o dono faz check-in); de **F03** — o status do ingresso e o código único usado
  para localizá-lo.

### F06 — Painel & Cancelamento

Os seis números do evento e o encerramento irreversível de um evento publicado.

- **Provides:** painel (confirmados, pendentes, check-ins, vagas disponíveis, receita,
  estornados); cancelamento irreversível com transição em massa dos ingressos; imunidade do
  cancelamento a resposta tardia do gateway.
- **Consumes:** de **F02** — a página de gestão (onde painel e cancelamento vivem) e o estado
  "publicado" como pré-condição para cancelar; de **F03** — os ingressos, seus status e o
  `price_cents_at_purchase` (para a receita), e o mecanismo assíncrono do gateway (para a
  imunidade a resposta tardia); de **F04** — ingressos comprados pela API, que contam igual aos
  da vitrine; de **F05** — a contagem de check-ins.

## Grafo de dependências

```
        F01 Plataforma & Harness
         |                 \
         v                  v
        F02 Eventos ------> F03 Compra, Vagas & Gateway
         |      \    \        |      \
         |       \    \       |       \
         v        v    v      v        v
         |      F04 API    F05 Check-in
         |         |          |      |
         v         v          v      v
        F06 <---- F04 ------ F05 --->
         Painel & Cancelamento
```

Arestas (11, todas diretas — não apenas as transitivas):

| #   | De  | Para | O que atravessa                                 |
| --- | --- | ---- | ----------------------------------------------- |
| 1   | F01 | F02  | sessão e papel de organizador                   |
| 2   | F01 | F03  | conta e sessão de participante                  |
| 3   | F02 | F03  | status/lotação/preço do evento                  |
| 4   | F02 | F04  | quais eventos a API lista                       |
| 5   | F02 | F05  | página de gestão + isolamento                   |
| 6   | F02 | F06  | página de gestão + pré-condição de cancelamento |
| 7   | F03 | F04  | motor de compra e de consulta reusado           |
| 8   | F03 | F05  | status e código do ingresso                     |
| 9   | F03 | F06  | ingressos, status, preço histórico, gateway     |
| 10  | F04 | F06  | ingressos da API contam no painel/cancelamento  |
| 11  | F05 | F06  | contagem de check-ins no painel                 |

## Waves

| Wave   | Features     | Modo                                                                |
| ------ | ------------ | ------------------------------------------------------------------- |
| W1     | F01          | sequencial                                                          |
| W2     | F02          | sequencial                                                          |
| W3     | F03          | sequencial                                                          |
| **W4** | **F04, F05** | **paralelo — branches/worktrees simultâneas, integradas por 2 PRs** |
| W5     | F06          | sequencial                                                          |

W4 é a wave paralela: F04 e F05 consomem o mesmo upstream já pronto (F02 + F03), tocam arquivos
majoritariamente disjuntos e colidem em um ponto administrável (registro de rotas e testes de
integração) — ver `docs/features/F04-api-parceiros/plan.md` e
`docs/features/F05-checkin/plan.md` para a execução.

## Critérios de aceite por feature

Cada critério cita a(s) regra(s) do brief que verifica. Critérios marcados **[cross-feature]**
correspondem a uma aresta do grafo acima e aparecem também listados em
"Critérios cross-feature", na ordem das arestas.

### F01 — Plataforma & Harness

- Um clone limpo seguido do comando de subida deixa o produto acessível com a seed carregada, sem
  nenhum outro passo.
- Derrubar encerra tudo que a subida iniciou: nenhuma porta responde, nenhum container do projeto
  continua rodando.
- Rodar a seed duas vezes seguidas não falha nem duplica as contas.
- O comando de gates roda os testes automatizados, inclusive a rajada de concorrência de F03, e
  passa na `main`.
- O produto sobe e vende no modo simulado sem nenhuma chave de pagamento real configurada.
- Um participante cria a própria conta (nome, e-mail, senha), entra e sai; visitante não
  autenticado vê a vitrine sem login.
- As contas de organizador só existem pela seed; não há cadastro de organizador pelo produto.

### F02 — Eventos & Área do Organizador

- Evento exige nome, início futuro, local, lotação ≥ 1 e preço > 0; data no passado é rejeitada
  na criação e na edição (R01).
- Evento nasce rascunho; só publicado e não cancelado aparece na vitrine e aceita compra (R02).
- Reduzir a lotação abaixo das vagas ocupadas é rejeitado; aumentar é aceito. Mudança de preço
  vale só para compras feitas depois dela (R03).
- Cada evento tem página de gestão com endereço próprio, onde o organizador edita, publica,
  cancela, faz check-in e vê o painel (R04).
- Um organizador não vê nem opera eventos de outro organizador, inclusive por acesso direto à URL
  da página de gestão — o resultado é o mesmo para "não existe" e "não é meu" (R13).
- Participante e visitante não acessam a área de organizador por nenhum endereço.

### F03 — Compra, Vagas & Gateway

- Vagas ocupadas = pendentes + confirmados; disponíveis = lotação − ocupadas; evento cancelado
  tem 0 disponíveis (R05).
- A compra nasce pendente, ocupa a vaga imediatamente e é respondida sem esperar o gateway (R06).
- Sem vaga, a vitrine exibe `Ingressos esgotados` e a API responde `sold_out`; 30 compras
  simultâneas num evento de lotação 5 dão exatamente 5 sucessos e 25 recusas, de forma repetível
  (R07).
- O gateway simulado decide pelo final do cartão (tabela do brief); cartão sem 16 dígitos é
  rejeitado antes de criar o ingresso; aprovação confirma o ingresso, recusa libera a vaga (R08).
- Cada ingresso tem código único; "Meus ingressos" mostra evento, status e código de cada compra
  do participante (R09).

### F04 — API de Parceiros

- As três rotas exigem `X-Api-Key`; sem cabeçalho ou com chave inválida, `401 unauthorized`.
- `GET /api/partner/events` lista apenas publicados e não cancelados, com `availableSeats`
  correto.
- A ordem de erro da compra é `422 invalid_request` → `404 event_not_available` →
  `409 sold_out`.
- `GET /api/partner/tickets/{id}` retorna os cinco campos; inexistente dá `404 ticket_not_found`.
- Compras pela API não ficam vinculadas a conta de participante.

### F05 — Check-in

- A mensagem de check-in segue, nesta ordem, a primeira situação verdadeira: código inválido/de
  outro evento → `Ingresso inválido para este evento`; evento cancelado → `Evento cancelado`;
  não confirmado → `Ingresso não confirmado`; já utilizado → `Ingresso já utilizado`; senão →
  `Entrada liberada` (R10).
- O check-in bem-sucedido marca `checked_in` sem alterar o status do ingresso.

### F06 — Painel & Cancelamento

- O painel mostra Confirmados (inclusive com check-in), Pendentes, Check-ins, Vagas disponíveis,
  Receita (preço vigente na compra, só confirmados) e Estornados (R05, R12).
- Cancelar um evento publicado é irreversível: sai da vitrine e da API, não aceita mais compras,
  não pode ser editado nem republicado (R11).
- Em até 10 segundos do cancelamento, confirmados → estornados e pendentes → cancelados; resposta
  de gateway que chegue depois não muda esses status (R11).

## Critérios cross-feature

| #   | Aresta  | Critério                                                                                                                                                         | Passo do fluxo |
| --- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| 1   | F01→F02 | Com as credenciais do organizador A da seed, é possível entrar na área de organizador e criar/gerenciar um evento.                                               | 2              |
| 2   | F01→F03 | Um ingresso comprado por um participante autenticado aparece em "Meus ingressos" daquela mesma conta, com evento, status e código.                               | 5              |
| 3   | F02→F03 | Um evento em rascunho não aparece na vitrine nem aceita compra; publicá-lo o torna comprável. Mudar preço/lotação afeta só compras feitas depois.                | 2–4, 9         |
| 4   | F02→F04 | Evento em rascunho não aparece em `GET /api/partner/events`; publicado aparece com `priceCents`/`availableSeats` corretos.                                       | 2, 4           |
| 5   | F02→F05 | No check-in da página de gestão de um evento, um código de outro evento resulta em `Ingresso inválido para este evento`.                                         | 11             |
| 6   | F02→F06 | A página de gestão de um evento só exibe o painel ao organizador dono; outro organizador, mesmo com o endereço direto, não vê nenhum número.                     | 11             |
| 7   | F03→F04 | Uma compra pela API ocupa vaga e é resolvida pelo mesmo gateway simulado; o ticket consultado evolui de `pending` para `confirmed`/`declined` conforme o cartão. | 6–8            |
| 8   | F03→F05 | O status do ingresso (da compra/gateway) determina a mensagem de check-in: pendente dá `Ingresso não confirmado`, confirmado dá `Entrada liberada`.              | 10             |
| 9   | F03→F06 | A receita do painel soma o preço vigente na compra apenas dos ingressos confirmados; pendentes e recusados não entram.                                           | 9              |
| 10  | F04→F06 | Ingressos comprados pela API contam no painel e são transicionados pelo cancelamento exatamente como os da vitrine.                                              | 12–14          |
| 11  | F05→F06 | Um check-in realizado incrementa Check-ins no painel sem alterar Confirmados.                                                                                    | 10             |

## Regras R01–R13 citadas

| Regra | Onde                                |
| ----- | ----------------------------------- |
| R01   | F02                                 |
| R02   | F02, cross #3, #4                   |
| R03   | F02, F03(preço histórico), cross #3 |
| R04   | F02                                 |
| R05   | F03, F06                            |
| R06   | F03                                 |
| R07   | F03                                 |
| R08   | F03, cross #7                       |
| R09   | F03, cross #2                       |
| R10   | F05, cross #5, #8                   |
| R11   | F06                                 |
| R12   | F06, cross #9                       |
| R13   | F02, cross #6                       |

## Fora de escopo

- Deploy e qualquer ambiente além do local.
- Gateway de pagamento real, e-mail e notificações.
- App mobile e qualidade visual — nenhum critério avalia design.
- Cadastro de organizador pelo produto.
- Mais de um ingresso por compra, mapa de assentos, cancelamento ou transferência de ingresso
  pelo participante.
- Atualização em tempo real — recarregar a página para ver o status novo basta.
- Fuso horário como preocupação de produto — o fluxo de aceite só usa datas com folga de pelo
  menos um dia.
