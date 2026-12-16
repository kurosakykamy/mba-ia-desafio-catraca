# F02 — Eventos & Área do Organizador — Contrato

## Pré-requisitos de ambiente

Mesmos de F01 (ver `docs/features/F01-plataforma/contract.md`). Adicional: F01 já avaliada e
produto subindo com a seed carregada.

## Itens verificáveis

| ID                               | Como verificar                                                                                                                                                            | Evidência esperada                                                                                                               |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| F02-C1                           | Logado como organizador A, `POST /organizer/events` com nome/local/lotação 5/preço 100,00/data futura                                                                     | `302` para `/organizer/events/{id}`; `GET` nesse endereço mostra "Status: rascunho"                                              |
| F02-C2                           | `POST /organizer/events` com data de início no passado                                                                                                                    | `422`                                                                                                                            |
| F02-C3                           | `POST /organizer/events` com lotação `0`                                                                                                                                  | `422`                                                                                                                            |
| F02-C4                           | Criar evento (rascunho), `POST .../publish`; repetir `POST .../publish` no mesmo evento                                                                                   | Primeira: `302`, página mostra "Status: publicado". Segunda: `409`                                                               |
| F02-C5                           | Criar evento lotação 2; inserir 2 tickets `pending` direto no banco (simula vaga ocupada, já que F03 não existe); `POST .../edit` com lotação `1`; depois com lotação `3` | Lotação `1` → `409`; lotação `3` → `302`                                                                                         |
| F02-C6                           | Criar evento preço 100,00; `POST .../edit` com preço 150,00                                                                                                               | `302`; `GET` da página de gestão mostra `150.00`                                                                                 |
| F02-C7                           | Criar dois eventos distintos (A e B) como o mesmo organizador; `GET` na página de gestão de cada um                                                                       | Página do evento A contém o nome de A e não o de B, e vice-versa                                                                 |
| F02-C8                           | Organizador A cria evento; organizador B tenta `GET`/`POST .../edit`/`POST .../publish` nesse evento, e `GET` num id inexistente                                          | Todas as tentativas de B respondem `404`, idênticas às do id inexistente; a lista `GET /organizer` de B não contém o evento de A |
| F02-C9 _(cross-feature F01→F02)_ | Login com as credenciais do organizador A da seed (`organizador.a@catraca.dev` / `catraca123`, do contrato de F01) seguido de criação e gestão de um evento               | O guard de sessão de F01 autoriza o fluxo completo de F02 sem nenhum passo extra de autenticação                                 |

## Mapeamento de critérios do PRD (F02)

| Critério do PRD                                                                                                                                        | Item(ns) do contrato   |
| ------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------- |
| Evento exige nome, início futuro, local, lotação ≥ 1, preço > 0 (R01)                                                                                  | F02-C1, F02-C2, F02-C3 |
| Evento nasce rascunho e publicar transiciona (R02)                                                                                                     | F02-C1, F02-C4         |
| Lotação nunca menor que as ocupadas; aumentar é aceito; preço novo vale daqui pra frente (R03)                                                         | F02-C5, F02-C6         |
| Página de gestão com endereço próprio (R04)                                                                                                            | F02-C7                 |
| Isolamento entre organizadores, inclusive por URL direta (R13)                                                                                         | F02-C8                 |
| Cross-feature F01→F02 (sessão/papel de organizador habilita criar/gerenciar evento)                                                                    | F02-C9                 |
| Cross-feature F02→F06 (a página de gestão só exibe o painel ao organizador dono; outro organizador, mesmo com o endereço direto, não vê nenhum número) | F02-C8                 |

Nota: "rascunho não aparece na vitrine nem aceita compra" e "publicado aparece na vitrine" (parte
do mesmo bullet do PRD que cobre R02) são responsabilidade do contrato de F03, que é quem
implementa a vitrine e o motor de compra.

Nota sobre o cross-feature F02→F06: o painel (F06) vive dentro da mesma página de gestão cujo
isolamento `F02-C8` já verifica — o guard de `GET /organizer/events/:id` responde `404` a quem não
é o dono antes de o painel ser renderizado, então não há número do painel a vazar separadamente do
restante da página. A prova automatizada com números reais (evento publicado, 2 confirmados, 1
check-in; acesso pelo organizador B, pelo participante da seed e por visitante deslogado) está em
`tests/integration/dashboard.test.ts` → `cross-feature F02->F06: painel de A nao vaza para B,
participante nem visitante`.
