# F02 — Eventos & Área do Organizador — Spec

Decisões técnicas. Critérios de aceite: ver `docs/prd.md` → "F02 — Eventos & Área do
Organizador".

## Modelo de domínio

`src/domain/events.ts` concentra as regras: validação (nome/local não vazios, data futura,
lotação inteira ≥ 1, preço > 0 — R01), transição rascunho→publicado (R02) e a regra de lotação
nunca menor que as vagas ocupadas (R03). Vagas ocupadas é calculada direto na tabela `tickets`
(`COUNT(*) WHERE status IN ('pending','confirmed')`) — a tabela já existe desde o schema de F01;
como F03 (compra) ainda não existe, o valor é sempre 0 em produção até lá, mas a consulta já está
correta e não precisa ser revisitada quando F03 chegar.

Erros de domínio são classes dedicadas (`ValidationError`, `NotFoundError`,
`CapacityBelowOccupiedError`, `NotDraftError`, `EventCancelledError`) que as rotas traduzem para
HTTP (`422`, `404`, `409`). `EventCancelledError` já existe no domínio mesmo sem F06 (cancelamento)
implementada ainda — defesa em profundidade que não precisa de retrabalho depois.

## Isolamento por organizador (R13)

Toda leitura/escrita que precisa respeitar posse usa `getEventForOrganizer(id, organizerId)`,
que filtra por `WHERE id = $1 AND organizer_id = $2` numa única consulta. "Não existe" e "não é
meu" produzem exatamente o mesmo resultado (`null` → `404 {"error":"not_found"}`) por construção,
não por disciplina do desenvolvedor em lembrar de checar depois. `getEventById` (sem filtro de
dono) existe à parte, para uso futuro por F03/F04 (vitrine e API de parceiros não checam posse,
checam status).

## Página de gestão (R04)

Endereço `/organizer/events/:id`, protegido pelo mesmo `requireRole('organizer')` de F01. Rotas:

- `GET /organizer` — lista dos eventos do organizador logado (substitui o placeholder JSON de
  F01; é a prova viva do critério cross-feature F01→F02).
- `GET /organizer/events/new` / `POST /organizer/events` — formulário e criação.
- `GET /organizer/events/:id` — página de gestão: status, formulário de edição (se não
  cancelado), botão de publicar (se rascunho).
- `POST /organizer/events/:id/edit` — edição.
- `POST /organizer/events/:id/publish` — publicação.

Views são HTML gerado por função (`src/web/html.ts`, já usado por F01), sem engine de templates —
mesma decisão de F01, mesmo motivo (nenhum critério de design).

## Formato de formulário

Preço é digitado em reais (`priceReais`, ex. `"100.00"`) e convertido para centavos no servidor
(`src/web/format.ts`); datas usam `<input type="datetime-local">`, por isso o processo precisa de
`TZ=America/Sao_Paulo` fixo (adicionado a `compose.yml` e `scripts/gates.sh` nesta feature) —
sem isso, `new Date("2027-01-15T20:00")` seria interpretado no fuso do processo, que por padrão
em container é UTC, descasando da hora que o organizador digitou.

## Fora do escopo desta feature

Vitrine pública e aceite de compras (tanto para rascunho quanto publicado) são responsabilidade
de F03 — o contrato desta feature não cobre "rascunho não aceita compra" nem "visitante vê
vitrine", que aparecem no contrato de F03.
