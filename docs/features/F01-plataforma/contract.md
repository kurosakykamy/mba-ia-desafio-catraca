# F01 — Plataforma & Harness — Contrato

## Pré-requisitos de ambiente

- Docker Engine + Docker Compose v2 (`docker compose version`) rodando.
- Git.
- Node.js 22.x no PATH (necessário para `make gates`; não é necessário para `make up`, que builda
  a aplicação dentro do container).
- `bash`.
- Repositório em um clone limpo: sem `node_modules/`, sem containers `catraca*` previamente
  rodando (`docker ps --filter name=catraca` vazio).

## Itens verificáveis

| ID      | Como verificar                                                                                                                                                                                                | Evidência esperada                                                                                                                                      |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F01-C1  | Clone limpo, rodar `bash scripts/up.sh` (= `make up`)                                                                                                                                                         | Termina com `catraca: pronto em http://localhost:3000`; `curl http://localhost:3000/health` responde `200 {"status":"ok"}`                              |
| F01-C2  | Com o produto no ar, `curl -i -X POST http://localhost:3000/login -d 'email=organizador.a@catraca.dev&password=catraca123'`                                                                                   | `302` com `Location: /organizer` e um `Set-Cookie: catraca_uid=...` — prova que a seed carregou sem passo manual                                        |
| F01-C3  | `bash scripts/down.sh` (= `make down`), depois `docker ps --filter name=catraca` e `curl --max-time 2 http://localhost:3000/health`                                                                           | `docker ps` não lista nenhum container; `curl` falha (conexão recusada)                                                                                 |
| F01-C4  | Logo após F01-C3, rodar `bash scripts/up.sh` de novo e repetir o login de F01-C2                                                                                                                              | Sobe sem erro; login volta a responder `302` com as mesmas credenciais                                                                                  |
| F01-C5  | Dentro do container `app`: `docker compose exec app node dist/db/seed.js` duas vezes seguidas, depois `docker compose exec db psql -U catraca -d catraca -c "SELECT role, count(*) FROM users GROUP BY role"` | Nenhum comando falha; resultado é exatamente `organizer, 2` e `participant, 1`                                                                          |
| F01-C6  | `bash scripts/gates.sh` (= `make gates`)                                                                                                                                                                      | Código de saída `0`; saída mostra lint, typecheck, format:check e os testes automatizados (`vitest`) passando                                           |
| F01-C7  | `docker compose config` sem nenhum arquivo `.env` presente                                                                                                                                                    | Nenhuma variável de chave de pagamento real é exigida; o serviço `app` sobe com os defaults do `src/config.ts`                                          |
| F01-C8  | `POST /signup` com nome/e-mail/senha novos, depois `POST /login` com as mesmas credenciais, depois `POST /logout` com o cookie recebido                                                                       | Signup responde `302` com cookie; login responde `302`; logout responde `302` para `/login` e limpa o cookie (`Set-Cookie` com `Max-Age=0` ou expirado) |
| F01-C9  | `GET /organizer` sem cookie; `GET /organizer` com cookie de um participante recém-criado (F01-C8); `GET /organizer` com cookie do organizador A (F01-C2)                                                      | `401 {"error":"unauthenticated"}`; `403 {"error":"forbidden"}`; `200` com `{"ok":true,"organizerId":"..."}`                                             |
| F01-C10 | Buscar no código e tentar `POST /organizer/signup` ou rota equivalente                                                                                                                                        | Nenhuma rota de cadastro de organizador existe no produto (`404` em qualquer tentativa)                                                                 |

## Mapeamento de critérios do PRD (F01)

| Critério do PRD                                                                                 | Item(ns) do contrato |
| ----------------------------------------------------------------------------------------------- | -------------------- |
| Clone limpo + comando de subida deixa o produto acessível com a seed carregada, sem outro passo | F01-C1, F01-C2       |
| Derrubar encerra tudo que a subida iniciou                                                      | F01-C3               |
| Rodar a seed duas vezes seguidas não falha nem duplica as contas                                | F01-C5               |
| Comando de gates roda os testes automatizados e passa na `main`                                 | F01-C6               |
| Produto sobe sem nenhuma chave de pagamento real configurada                                    | F01-C7               |
| Participante cria conta, entra e sai                                                            | F01-C8               |
| Contas de organizador só existem pela seed; sem cadastro de organizador pelo produto            | F01-C10              |
| (infraestrutura reusada por F02) guarda de papel de acesso                                      | F01-C9               |

Nota: "visitante vê a vitrine sem login" (parte do mesmo bullet do PRD) é responsabilidade de F03
(quem implementa a vitrine) e é coberto no contrato de F03, não aqui. "Gates roda a rajada de
concorrência de F03" só se aplica a partir da avaliação de F03/F04/F05/F06, quando esses testes
já existem no mesmo comando `make gates`.
