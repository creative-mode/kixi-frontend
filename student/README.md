# Kixi · App do aluno

Next.js 16 (App Router) + React 19 + TypeScript. Interface mobile-first do aluno, com o design system **Kixi v6 "Ecrã portátil, a cores"** (Press Start 2P + Plus Jakarta Sans, tokens em CSS variables, só o tema claro, no modelo de rede social: barra lateral, coluna central e coluna da direita).

```bash
cd student
npm install
KIXI_MOCK=true npm run dev      # demonstração local em http://localhost:3003/aluno (ou `KIXI_MOCK=true npm run dev:all` na raiz)
npm run build
```

No PowerShell, use `$env:KIXI_MOCK='true'; npm run dev`; no `cmd.exe`, use
`set KIXI_MOCK=true && npm run dev`. Também pode definir `KIXI_MOCK=true` no
`student/.env.local` e arrancar sem prefixar o comando.

## Rotas

| Rota | Ecrã |
| --- | --- |
| `/entrar`, `/cadastro` | Entrar e criar conta, com painel de apresentação em ecrãs largos |
| `/onboarding` | Ligar à escola (opcional): o código de matrícula, para a conta que ainda não está matriculada |
| `/inicio` | Com turma, as abas «Turma» (feed da escola: publicar, aplaudir, comentar) e «Para ti» (feed recomendado, `?feed=para-ti`); sem turma, só o «Para ti» com um convite discreto para se ligar à escola. Cada item recomendado diz porquê |
| `/provas` | Só da escola do aluno: enunciados (filtros de disciplina, tipo e ano; `scope=school`) e salas de prova. Sem escola mostra o convite para se ligar e o caminho para Explorar e para o treino livre |
| `/pesquisa` | Pesquisa e Explorar: enunciados de TODAS as escolas (filtros de escola, ano, tipo e disciplina), escolas, professores e alunos |
| `/prova/[id]` | Sala de prova real: começa ou retoma a tentativa, cronómetro do servidor, enunciado com imagens, caixa de resposta aberta, mapa de questões e entrega com confirmação |
| `/resultado` | Nota, respostas certas, domínio por tema e questões a rever |
| `/ranking` | A turma: média por aluno (turma, escola ou amigos) |
| `/tutor` | Conversa com o tutor, com a fonte de cada resposta |
| `/perfil` | Perfil com os dados reais da conta, atividade, desempenho, guardados, edição de nome e foto, e definições (reduzir movimento, +25% de tempo) |

## Estrutura

- `styles/theme.css`: tokens (cores, raios, tipo) e fonte Plus Jakarta Sans.
- Estilo: Tailwind v4 + componentes shadcn (`components/ui`) sobre os tokens do design system partilhado (`design-system/README.md`; `npm run ds:sync` na raiz). Em ecrãs largos há barra lateral e painel à direita; no telemóvel, barra superior e separadores em baixo.
- `components/brand.tsx`, `icon.tsx`, `user-avatar.tsx`, `mastery.tsx`: marca, ícones, avatar e barra de domínio. `components/Shell.tsx`: navegação. `components/AuthShell.tsx`: ecrã de entrada/cadastro.
- `lib/data.ts`: dados de exemplo do **conteúdo** (feed, provas, ranking, tutor). O perfil do aluno já não vem daqui.

## Dados do aluno

O perfil, a matrícula e a edição de nome e foto falam com o backend:

- `lib/api.ts`: cliente único. Carrega o token do cookie `auth_token`, trata Problem Details (RFC 9457) e distingue o 401 sem corpo que a camada de segurança devolve.
- `lib/types.ts`: os DTOs do backend. `MeResponse` mistura `snake_case` (`first_name`, `school_year_id`) com `camelCase` — é assim que vem, não corrigir.
- `lib/me.ts`: `GET /me`, uma vez por request. Devolve três estados, e a distinção importa: `unauthorized` (401) leva ao login, `unknown` (rede caída, 500) deixa o aluno passar e `ok` é a única resposta que mostra o convite para se ligar à escola (`LinkSchoolCard`). Tratar tudo como "sem perfil" trancava o aluno fora do feed quando o servidor tinha um problema.
- `lib/guard.ts`: sessão viva e papel de aluno. Partilhado entre o shell e o onboarding.
- `lib/me-context.tsx`: publica o perfil aos ecrãs cliente, para haver uma só fonte de verdade do nome e da turma.
- `lib/mock/backend.ts`: com `KIXI_MOCK=true` explícito responde em processo a `/me`, `/enrollments`, `/institutions`, `/courses`, `/classes` e ao resto, com as mesmas regras do backend, incluindo os filtros por escola. O modo não é ativado por omissão; o servidor recusa arrancar se `KIXI_MOCK` estiver ausente ou inválido. `KIXI_MOCK_FAULT=500` ou `=timeout` injecta uma falha de propósito, para o estado `unknown` de `lib/me.ts` deixar de ser código morto: sem isso, uma regressão que mandasse o aluno para o login quando o servidor cai passava todos os testes.

## A sala de prova

`/prova/[id]` é a única parte do aluno que escreve no servidor a cada resposta, e por
isso tem as suas próprias regras, todas a repetir decisões que o backend já tomou
(`creative-mode/kixi`, `services/backend-api`):

- `lib/exam-rules.ts`: o que se decide sem rede e sem React, para `node --test` chegar a
  tudo. Uma questão é de escolha quando **tem opções**, não quando o `questionType` diz
  `multiple_choice`: essa coluna é texto livre sem enum (`Question.java:50`) e a correção
  ramifica por `!options.isEmpty()` (`SimulationSubmissionService.java:98`). O prazo vem do
  `deadline` do servidor, que já traz o +25% e a tolerância (`SimulationDeadlineService.java:89`)
  — e é `null` quando a prova não tem limite de tempo, o que é um caso real.
- A resposta é criada com `POST` e alterada com `PUT`: **não há upsert**, um segundo `POST`
  da mesma pergunta dá 409 (`SimulationAnswerService.java:97`). Por isso o `answerId` volta
  em cada gravação e viaja com a seguinte.
- A acção volta a ler o enunciado antes de gravar, em vez de confiar no formulário: é o
  servidor que diz se a pergunta é de escolha.
- `lib/mock/simulation.ts`: a aritmética do prazo, a correcção e a nota do servidor, em
  código puro para os testes. O mock usa as mesmas, para a sala não ser desenhada contra
  prazos e notas que o servidor real não produz.


Criar conta não pede o código da escola: o aluno entra no início e pode fazer simulações. O vínculo à escola (o código de matrícula, em `/onboarding`) é opcional e é o que abre o que é da escola: feed e ranking da turma e as salas de prova. Sem ele, o início, a turma, o ranking, o perfil e as salas de prova mostram o convite `LinkSchoolCard`.

A escola da turma é a do curso, nunca escolhida à parte: `Class` não tem escola própria, e a base de dados garante a igualdade com uma chave estrangeira composta. O `/me` responde com a escola da turma quando há matrícula, e com a escola da ligação administrativa quando não há — por isso um aluno que se matriculou sozinho vê a escola preenchida (creative-mode/kixi#100).


## Ranking e comparação entre escolas

O ecrã `/ranking` fala com `GET /leaderboard` (kixi#117, #121, #189, ADR-0013). O cliente só envia o que
o contrato aceita: `scope` (`class`, `school`, `friends`, `global`), `period` (`all`, `month`) e `metric`
(`average`, `xp`). O grupo nunca vai no pedido: o backend resolve-o pela matrícula do aluno.

- **Global**: compara com alunos de outras escolas, só com consentimento (`PUT /leaderboard/consent`; sem ele
  o `GET` responde 403 e a página oferece o interruptor). Cada aluno conta pelo percentil dentro da própria
  escola, e os outros aparecem como "Aluno de outra escola", sem nome nem escola. Uma escola só entra com pelo
  menos 10 alunos com nota e consentimento, por isso o ecrã pode estar vazio e explica porquê.
- **Estados**: a carregar, erro com a mensagem do servidor, vazio (com a razão de cada aba) e grupo pequeno.
- O mock (`lib/mock/backend.ts`) responde aos quatro scopes com as mesmas regras, em `lib/mock/global-ranking.ts`
  e `lib/mock/friends.ts`, que têm testes.

## basePath

A app é servida em `/aluno`, e o Next não aplica esse prefixo de forma uniforme. Duas regras
que já custaram um 404:

- **`redirect()` numa server action quer o caminho cru.** O Next escreve o valor no cabeçalho
  `x-action-redirect` e é o cliente que lhe acrescenta o basePath. `redirect('/inicio')` chega
  a `/aluno/inicio`; `redirect('/aluno/inicio')` chega a `/aluno/aluno/inicio`, que não existe.
  Vale para `lib/auth-actions.ts` e `lib/enrollment-actions.ts`.
- **`redirect()` num Server Component quer o caminho com o prefixo.** Aí o Next aplica-o
  durante o render. Vale para `lib/guard.ts` e para as páginas.

`<Link>`, `router.push()` e `<form>` sem `action` tratam do prefixo sozinhos. Um `action`
escrito à mão num `<form>` não trata, que é porque os dois passos GET do onboarding não o
têm: sem `action` o formulário submete para o URL actual, que já traz `/aluno`.

Consequência aceite: sem JavaScript, o `Location` da server action vem sem o prefixo e o login
termina em 404. Os formulários de sessão são submitidos por JavaScript de qualquer maneira
(`useActionState`), e corrigir isto exigiria um URL absoluto montado a partir de um cabeçalho
do pedido, que é uma superfície de open redirect que não vale um 404 sem JavaScript.

