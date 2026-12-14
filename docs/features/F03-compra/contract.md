# F03 — Compra, Vagas & Gateway — Contrato

## Pré-requisitos de ambiente

Mesmos de F01/F02. F02 já avaliada (evento, publicação, isolamento funcionando).

## Itens verificáveis

| ID                                | Como verificar                                                                                                                                   | Evidência esperada                                                                                                                                                                                                                  |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F03-C1                            | Criar evento publicado, lotação 3; comprar 1 ingresso; consultar vagas disponíveis do evento                                                     | Disponíveis = 2 (lotação − 1 ocupada)                                                                                                                                                                                               |
| F03-C2                            | Comprar com cartão final `0003` (aprova em 30–40s) e medir o tempo de resposta da compra                                                         | Resposta chega em poucos segundos (bem antes dos 30s), ingresso criado com status `pending`                                                                                                                                         |
| F03-C3                            | Evento publicado lotação 1: comprar uma vez (sucesso), tentar comprar de novo                                                                    | Primeira compra sucesso; segunda: vitrine mostra `Ingressos esgotados`                                                                                                                                                              |
| F03-C4                            | `npm run gates` (inclui `tests/concurrency/burst.test.ts`)                                                                                       | 5 rodadas de 30 compras simultâneas contra evento novo de lotação 5 cada, todas dando exatamente 5 sucessos e 25 recusas                                                                                                            |
| F03-C5                            | Comprar com `cardNumber` de 3 dígitos                                                                                                            | Compra rejeitada antes de criar o ingresso; vagas disponíveis do evento não mudam                                                                                                                                                   |
| F03-C6                            | Comprar com cartão final `0001` (aprova rápido); esperar o worker processar; consultar o ingresso                                                | Status passa de `pending` para `confirmed`                                                                                                                                                                                          |
| F03-C7                            | Comprar com cartão final `0002` (recusa rápido); esperar o worker processar; consultar vagas disponíveis                                         | Status vira `declined`; vaga é liberada (disponíveis volta a subir)                                                                                                                                                                 |
| F03-C8                            | Criar muitos ingressos (ex.: 50) e comparar os códigos                                                                                           | Nenhum código se repete                                                                                                                                                                                                             |
| F03-C9                            | Participante autenticado compra um ingresso e abre "Meus ingressos"                                                                              | Vê o evento, o status (em português) e o código do ingresso comprado                                                                                                                                                                |
| F03-C10 _(cross-feature F01→F03)_ | Fluxo completo: criar conta de participante (F01) → comprar → "Meus ingressos"                                                                   | O ingresso aparece vinculado exatamente à conta que fez login, sem nenhum passo extra                                                                                                                                               |
| F03-C11 _(cross-feature F02→F03)_ | Evento em rascunho: tentar comprar e checar a vitrine; publicar; tentar de novo. Depois, mudar o preço do evento (F02) e comprar outra vez       | Rascunho: vitrine não lista o evento e a compra responde `event_not_available`. Publicado: aparece na vitrine e a compra é aceita. Após mudar o preço, o ingresso anterior mantém o preço antigo e o novo ingresso usa o preço novo |
| F03-C12                           | Ler `src/config.ts` (ou rodar `tests/unit/config-gateway-defaults.test.ts`, que remove todas as env vars `GATEWAY_*` antes de importar o módulo) | Sem nenhuma env var `GATEWAY_*` definida, os defaults são exatamente `fastMinMs=2000`, `fastMaxMs=5000`, `slowMinMs=30000`, `slowMaxMs=40000` — a tabela do brief                                                                   |

## Mapeamento de critérios do PRD (F03)

| Critério do PRD                                                            | Item(ns) do contrato |
| -------------------------------------------------------------------------- | -------------------- |
| Vagas ocupadas/disponíveis (R05)                                           | F03-C1               |
| Compra pendente, ocupa vaga, responde sem esperar (R06)                    | F03-C2               |
| Sem vaga → esgotados / sold_out; concorrência nunca excede a lotação (R07) | F03-C3, F03-C4       |
| Cartão sem 16 dígitos rejeitado antes do ingresso (R08, formato)           | F03-C5               |
| Gateway aprova/recusa, libera vaga na recusa (R08)                         | F03-C6, F03-C7       |
| Atraso configurável para testes, mas default sempre a tabela do brief      | F03-C12              |
| Código único; "Meus ingressos" com evento/status/código (R09)              | F03-C8, F03-C9       |
| Cross-feature F01→F03                                                      | F03-C10              |
| Cross-feature F02→F03                                                      | F03-C11              |
