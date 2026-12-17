# F05 — Check-in — Contrato

## Pré-requisitos de ambiente

Mesmos de F01/F02/F03 (já avaliadas). Produto no ar, com um evento publicado contendo ingressos
em diferentes status (pendente, confirmado, confirmado+check-in).

## Itens verificáveis

| ID                               | Como verificar                                                                                            | Evidência esperada                                                                                                           |
| -------------------------------- | --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| F05-C1                           | Check-in com um código que não existe                                                                     | `Ingresso inválido para este evento`                                                                                         |
| F05-C2                           | Check-in no evento A com o código de um ingresso do evento B                                              | `Ingresso inválido para este evento`                                                                                         |
| F05-C3                           | Evento cancelado; check-in com um código que pertence a esse mesmo evento                                 | `Evento cancelado`, qualquer que seja o status do ingresso                                                                   |
| F05-C4                           | Check-in com código de ingresso pendente (e também recusado/cancelado/estornado) num evento não cancelado | `Ingresso não confirmado` em todos os casos                                                                                  |
| F05-C5                           | Check-in duas vezes seguidas com o código de um ingresso confirmado                                       | Primeira: `Entrada liberada`. Segunda: `Ingresso já utilizado`                                                               |
| F05-C6                           | Após o check-in bem-sucedido, consultar o ingresso direto no banco (ou via API de parceiros)              | `checked_in = true`, `status` continua `confirmed`                                                                           |
| F05-C7 _(cross-feature F02→F05)_ | Organizador B tenta check-in no evento do organizador A                                                   | `404`, idêntico ao de um evento inexistente — mesmo mecanismo de isolamento de F02                                           |
| F05-C8 _(cross-feature F03→F05)_ | Comprar um ingresso pela vitrine ou pela API, aguardar o gateway confirmar, então fazer o check-in        | A mensagem reflete o status real produzido por F03 (`pending` → `Ingresso não confirmado`; `confirmed` → `Entrada liberada`) |

## Mapeamento de critérios do PRD (F05)

| Critério do PRD                                  | Item(ns) do contrato                   |
| ------------------------------------------------ | -------------------------------------- |
| Ordem exata das 5 mensagens de R10               | F05-C1, F05-C2, F05-C3, F05-C4, F05-C5 |
| Check-in marca `checked_in` sem alterar `status` | F05-C6                                 |
| Cross-feature F02→F05                            | F05-C2, F05-C7                         |
| Cross-feature F03→F05                            | F05-C8                                 |

Nota sobre o cross-feature F02→F05: o texto do critério #5 do PRD ("um código de outro evento
resulta em `Ingresso inválido para este evento`") é exatamente `F05-C2`; `F05-C7` prova a outra
metade da aresta — o isolamento da própria página de gestão onde o check-in vive (organizador B
não acessa o check-in do evento de A).
