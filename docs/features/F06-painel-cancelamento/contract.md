# F06 — Painel & Cancelamento — Contrato

## Pré-requisitos de ambiente

Mesmos de F01-F05 (já avaliadas). Produto no ar via `npm run up`/`scripts/up.sh`.

## Itens verificáveis

| ID                                | Como verificar                                                                                                           | Evidência esperada                                                                                                                                   |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| F06-C1                            | Dois ingressos confirmados num evento, um deles com check-in feito                                                       | Painel mostra Confirmados = 2, Check-ins = 1 (check-in não reduz confirmados)                                                                        |
| F06-C2                            | Um evento com 1 confirmado e 1 pendente, lotação 3                                                                       | Painel mostra Pendentes = 1, Vagas disponíveis = 1                                                                                                   |
| F06-C3                            | Vender 2 ingressos a R$ 100,00, mudar o preço para R$ 150,00, vender mais 1                                              | Receita = R$ 350,00                                                                                                                                  |
| F06-C4                            | Evento publicado com 1 confirmado e 1 pendente: cancelar e medir o tempo                                                 | `status` do evento vira `cancelled`; confirmado vira `refunded`, pendente vira `cancelled`; tudo em menos de 1 segundo (bem dentro dos 10s do brief) |
| F06-C5                            | Cancelar o mesmo evento de novo; tentar editar; tentar publicar                                                          | As três tentativas são rejeitadas                                                                                                                    |
| F06-C6                            | Evento cancelado: checar vitrine, listagem da API e tentar comprar                                                       | Não aparece na vitrine nem na API; compra responde `404 event_not_available`                                                                         |
| F06-C7                            | Comprar com cartão de aprovação lenta (30–40s reais), cancelar o evento antes da resposta, aguardar além da janela lenta | O ingresso permanece `cancelled` — a resposta tardia do gateway não o reabre                                                                         |
| F06-C8                            | Evento com 1 confirmado e 1 pendente: cancelar e consultar o painel                                                      | Confirmados 0, Pendentes 0, Check-ins 0, Vagas disponíveis 0, Receita R$ 0,00, Estornados 1 — os números exatos do passo 14 do Fluxo do avaliador    |
| F06-C9 _(cross-feature F04→F06)_  | Comprar um ingresso pela API de parceiros, depois cancelar o evento                                                      | O ingresso é transicionado (`refunded` ou `cancelled`, conforme seu status) exatamente como um da vitrine                                            |
| F06-C10 _(cross-feature F05→F06)_ | Fazer check-in de um ingresso confirmado, depois consultar o painel                                                      | Check-ins conta o ingresso, Confirmados continua incluindo-o                                                                                         |

## Mapeamento de critérios do PRD (F06)

| Critério do PRD                                                                                                                     | Item(ns) do contrato |
| ----------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| Painel: confirmados, pendentes, check-ins, vagas disponíveis (R05, R12)                                                             | F06-C1, F06-C2       |
| Receita pelo preço vigente em cada compra, só confirmados (R03, R12)                                                                | F06-C3               |
| Cancelamento transiciona ingressos em até 10s (R11)                                                                                 | F06-C4               |
| Cancelamento é irreversível (R11)                                                                                                   | F06-C5               |
| Evento cancelado sai de circulação e não vende mais (R11)                                                                           | F06-C6               |
| Resposta tardia do gateway não muda status fechado (R11)                                                                            | F06-C7               |
| Números do painel batem com o estado real dos ingressos (R12)                                                                       | F06-C8               |
| Cross-feature F04→F06                                                                                                               | F06-C9               |
| Cross-feature F05→F06                                                                                                               | F06-C10              |
| Cross-feature F03→F06 (a receita do painel soma o preço vigente na compra apenas dos confirmados; pendentes e recusados não entram) | F06-C3               |

Nota sobre o cross-feature F03→F06: `F06-C3` já exercita o cenário inteiro (dois ingressos a
R$ 100,00, mudança de preço, um a R$ 150,00, receita R$ 350,00 — só confirmados somam, pelo preço
de cada compra). A prova automatizada de que pendente e recusado ficam de fora está em
`tests/integration/dashboard.test.ts` → `cross-feature F03->F06: receita conta so confirmados —
pendente e recusado ficam de fora`.
