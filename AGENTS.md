# AGENTS.md

Porta de entrada para qualquer agente de código trabalhando neste repositório. Qualquer arquivo
específico de ferramenta (`CLAUDE.md`, etc.) aponta para este arquivo e não duplica o conteúdo
abaixo.

## O que é este projeto

**Catraca**: MVP de venda de ingressos para eventos pequenos, construído do zero por agentes em
modo SDD (Spec-Driven Development). A descrição completa do desafio está em
[`docs/brief.md`](docs/brief.md); as regras de comportamento R01–R13 citadas ali são a fonte da
verdade. O plano de entrega (features, decisões técnicas, tarefas) vive em `openspec/` — **local,
fora do git** (ver Regras do projeto).

## Comandos

```bash
npm run up      # sobe tudo a partir de clone limpo, com a seed carregada — sem nenhum outro passo
npm run down    # derruba tudo que a subida iniciou (nenhuma porta responde, docker ps limpo)
npm run gates   # roda lint, typecheck, format:check e testes automatizados, inclusive a rajada de concorrência
```

Pré-requisitos: Docker, Git, Node.js LTS (`npm` já vem com ele — é a única dependência real destes
comandos). Se `make` estiver disponível, `make up`/`make down`/`make gates` fazem a mesma coisa
(delegam para os mesmos scripts em `scripts/`) — conveniência, não requisito: a máquina do
avaliador só tem Linux/macOS, Docker, Git e Node.js LTS garantidos, **não `make`**, por isso os
comandos canônicos documentados são os `npm run`.

_Status: as 6 features do PRD (F01–F06) estão implementadas, avaliadas independentemente e
concluídas — ver `docs/state.json` para o status e o relatório mais recente de cada uma. O Fluxo
do avaliador (passos 1–17) foi executado de ponta a ponta contra um clone limpo da `main` e
passou integralmente. Review do professor de 2026-12-16 apontou que os critérios cross-feature #6
(F02→F06) e #9 (F03→F06) do PRD não tinham mapeamento em nenhum `contract.md`; corrigido mapeando
ambos a itens já existentes (`F02-C8`, `F06-C3`), sem criar nem reescrever item de contrato —
nenhuma feature precisou de reavaliação. Ver `docs/reviews/2026-12-16-review-professor.md`._

## Mapa dos artefatos

| Artefato                                   | Caminho                     |
| ------------------------------------------ | --------------------------- |
| Brief original do desafio                  | `docs/brief.md`             |
| PRD (features, grafo, waves, critérios)    | `docs/prd.md`               |
| Arquivo de estado do projeto               | `docs/state.json`           |
| Spec/plano/contrato/avaliações por feature | `docs/features/F0N-<nome>/` |
| README (manual de entrega)                 | `README.md`                 |

Features: F01 Plataforma & Harness, F02 Eventos & Área do Organizador, F03 Compra/Vagas/Gateway,
F04 API de Parceiros, F05 Check-in, F06 Painel & Cancelamento. Dependências, waves e critérios
cross-feature estão em `docs/prd.md`.

## Regras do projeto

**Git e ferramentas de planejamento**

- `openspec/`, `.claude/` e `docs/superpowers/` (planos de correção locais) nunca entram no git.
  A exclusão vive em `.git/info/exclude` (local, não clonado) e um hook `pre-commit` recusa
  qualquer commit que os tenha no stage. O `.gitignore` do repositório não os menciona.
- Nenhum `git commit` ou `git push` acontece sem confirmação explícita do responsável humano
  antes.
- Relatórios de avaliação são imutáveis: cada reavaliação cria um arquivo novo
  (`eval-02.md`, `eval-03.md`...) e nunca edita um relatório já commitado. Verificação:
  `git log --format="%h %ad" --date=iso -- docs/features/*/evaluations/*.md` mostra exatamente
  um commit por arquivo.

**Ambiente**

- Ambiente de desenvolvimento: WSL Ubuntu, repositório no filesystem Linux
  (`~/dev/...`), nunca em `/mnt/c`. A máquina do avaliador só tem Linux/macOS, Docker, Git e
  Node.js LTS — qualquer runtime além do Node roda em container.
- Modo padrão do produto usa o gateway de pagamento **simulado**, sem nenhuma chave real. Final
  do cartão decide o resultado: `0001` aprovado 2–5s, `0002` recusado 2–5s, `0003` aprovado
  30–40s, `0004` recusado 30–40s, qualquer outro recusado 2–5s. Cartão sem 16 dígitos é rejeitado
  antes de criar o ingresso. O atraso pode ser configurável para testes; o modo padrão segue
  sempre esta tabela.

**Processo de implementação e avaliação**

- Implementar as features na ordem das waves do PRD (`docs/prd.md`).
- Quem implementa uma feature **não** a avalia. Cada feature é avaliada contra o seu
  `contract.md` por um agente com contexto separado (nova sessão ou subagente de contexto
  vazio), que emite um relatório novo com data, commit avaliado, ferramenta, modelo e veredito
  por item com evidência.
- Item reprovado volta para correção e para uma nova avaliação — o relatório mais recente de
  cada feature precisa aprovar todos os itens antes de a feature ser dada como concluída em
  `docs/state.json`.
- Pelo menos uma wave do PRD (W4: F04 ‖ F05) é implementada em paralelo, em branches/worktrees
  separadas, integrada por dois PRs cujos commits se intercalam no tempo (primeiro commit de
  cada PR anterior ao último commit do outro).
- Toda aresta do grafo de dependências do PRD precisa de pelo menos uma linha de mapeamento em
  algum `contract.md` (o apontamento desse mapeamento pode ser um item de contrato já existente,
  não precisa ser criado um novo). Verificado automaticamente por
  `tests/unit/cross-feature-mapping.test.ts`, dentro de `npm run gates`.

**Invariantes cross-feature (onde a tentativa anterior falhou — não regredir)**

- Vagas ocupadas = pendentes + confirmados (R05). Compra nasce pendente, ocupa vaga na hora,
  responde sem esperar o gateway (R06). Recusa libera a vaga.
- Lotação nunca excede sob concorrência (R07): 30 compras simultâneas num evento de lotação 5
  dão exatamente 5×202 e 25×409, de forma repetível.
- Cancelamento (R11) é irreversível: confirmado→estornado, pendente→cancelado em até 10s;
  resposta tardia do gateway não muda esses status depois.
- Receita (R12) = soma do preço vigente na compra, só dos confirmados; estorno nunca é receita.
- Isolamento do organizador (R13) também vale por acesso direto à URL — resposta é a mesma para
  "não existe" e "não é meu".
- Mensagens de check-in (R10) são strings exatas, avaliadas na ordem da lista do brief.

## Verificação final

O "Fluxo do avaliador" (passos 1–17 em `docs/brief.md`) é o teste de aceite real, rodado contra
um clone limpo da `main` depois do último merge. Relatório verde por feature não substitui essa
verificação de ponta a ponta.
