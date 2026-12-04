# Limpeza do gestor (#933)

Método: Playwright (Chromium) contra `next dev` com `KIXI_MOCK=true`, sessão de admin (e de professor no início), a 375 px
(`isMobile`, toque) e 1280 px, página a página. Em cada rota procurou-se (a) conteúdo redundante, (b) conteúdo que dilui o
foco, (c) problemas de hierarquia, densidade, ação primária, estados vazios, tabelas em telemóvel e alvos de toque.
Capturas «antes» e «depois» em esta pasta.

## Decisões por rota

| Rota | Problema | Decisão |
|---|---|---|
| `/` (Painel) | 12 cartões «Cadastros» (Estudantes, Turmas, Cursos…) repetem o menu lateral; subtítulo genérico; «Novo ano letivo» como ação primária do painel; botão «Atualizar» sozinho numa linha (já atualiza de 60 em 60 s); descrições dos cartões repetem o título («Turmas / Desempenho por turma») | Removidos os cartões, o botão de ano letivo, o «Atualizar» e as descrições redundantes. Fica o aviso «N enunciados esperam revisão» (tem função) e os indicadores. Testes dos cartões (#389) e do erro das contagens retirados |
| Todas as listas CRUD (`/classes`, `/subjects`, `/courses`, `/teachers`, `/institutions`, …) | Migalha «Início > Turmas» por cima do título «Turmas» (repete-o); subtítulo da entidade repete o menu; mosaico do ícone repete o ícone do menu; em 375 px a tabela de 5–6 colunas escorre na horizontal e as ações ficam fora do ecrã | `PageHead` só mostra a ligação «Turmas» com seta para trás nas páginas de detalhe/formulário; sem ícone nem subtítulo por omissão. Em telemóvel cada linha é um cartão (título, pares rótulo/valor, ações com alvo de 44 px); a tabela fica a partir de `md` |
| `/statements` | Tabela inutilizável em 375 px (Estado e Ações fora do ecrã); nota de rodapé sobre o OCR | Cartões em telemóvel; nota removida |
| `/exam-rooms`, `/exam-rooms/new`, sala, `/coordenacao` | Subtítulos que repetem o título/menu; ícone de porta no cabeçalho; «Voltar às salas» com 20 px | `RoomHead` sem ícone, subtítulo opcional (mantido só na sala, onde traz o estado, a turma e a janela), voltar com 44 px; copy do assistente e das listas retirada |
| `/school-year` | Colunas «Ano letivo», «Início» e «Fim» diziam o mesmo (2025 – 2026 / 2025 / 2026); «Criado em» e «Últ. atualização» de pouco uso; cartão «Anos Letivos Ativos» repete o título; ícone e subtítulo no cabeçalho | Colunas fundidas: «Ano letivo» e «Atualizado em»; cartão-cabeçalho, ícone e subtítulo removidos |
| `/pautas` | Subtítulo repete o menu; quatro filtros empilhados (300 px de altura) em telemóvel; «12.ª 12B» (a classe repetida no nome da turma) | Subtítulo removido; filtros em 2 colunas; `classLabel` não repete a classe quando o nome da turma já a traz |
| `/planos` | Cada plano dizia o mesmo três vezes: selo «Pauta homologada» + frase «A pauta está fechada e homologada…» (e idem aberta/anulada); subtítulo com a lista P1/P2/MAC; descrição «Lembretes» | Frases removidas quando o selo já diz o estado (mantidas as de agendamento, que dão a próxima ação); subtítulo reduzido à regra |
| `/avisos` | Subtítulo repete o menu | Removido |
| `/materiais` | Descrição repete o menu e o formulário | Removida (`description` passa a opcional) |
| `/moderacao`, `/moderacao/publicacoes`, `/moderacao/auditoria` | Sem margem nem largura máxima (conteúdo colado ao bordo em 375 px e cortado à direita); cartão «Por decidir, por motivo» + título «Por decidir» repetiam o separador ativo; subtítulos repetidos | Contentor com `max-w-6xl p-4 md:p-8`; motivos em linha de selos sem cartão; `h2` repetidos removidos; subtítulos só com a regra («só o administrador decide») |
| `/donations`, `/verification`, `/tarefas` (cabeçalho) | Subtítulos que descrevem o menu | Reduzidos à regra relevante ou removidos |
| `/desempenho` | Subtítulo repete o menu; descrições repetem o título («Alunos / Os que precisam de ajuda primeiro») | Removidas/encurtadas |
| `/professor` (Início) | Subtítulo vazio; duas ligações em linha inteira («Desempenho da turma», «Estilo do tutor») são o menu repetido; descrições dos dois cartões repetem o título | Removidas as duas ligações e as descrições; ficam os três atalhos de ação e as duas listas |
| `/professor/tutor` | Texto de apresentação de 4 linhas | Reduzido a 2 |
| `/exam-builder` | Chips «Dados/Questões/Regras» com 26 px e ligação «Experimentar o novo construtor» com 20 px (levantamento #917); «Inserir fórmula» e «Ver fórmula» com 28 px; texto de abertura de 3 linhas; descrições dos cartões «Escola e disciplina» e «Questões» repetem o que os campos já dizem; aviso da escala de 20 valores verboso; campos do cabeçalho empilhados (6 linhas) | Chips e ligação com 40 px de altura; botões de fórmula 40 px em mobile (28 px a partir de `md`); abertura numa frase; descrições removidas/encurtadas; campos do cabeçalho em 2 colunas (Tipo ocupa a linha inteira) |

## Registado, fora do âmbito desta ronda

- Apresentação do enunciado/folha da prova (`components/exam/exam-sheet.tsx`, `estilo-impressao.ts`): padding tratado por outro agente.
- `/exam-builder/novo` (construtor novo, ecrã próprio): barra de ferramentas com botões de 32 px (`size-8`). Fica para quando o
  construtor novo substituir o atual; já tem a ligação a partir do antigo.
- Forms Camunda e tarefas (#911): não tocados.
- `/institutions/:id/structure` e o assistente de sala já usam secções na mesma página; nada a fundir.
- Subtítulo da sala em curso (`/exam-rooms/:id`): mantido, traz estado, turma e janela.
- `nav-rules.buildCrumbs` deixou de ser usado pelo `PageHead` (mantido, tem teste).
- Ambiente: o `next dev` sobre o `node_modules` ligado por symlink ao Windows falha com Turbopack/webpack
  (`@emotion/is-prop-valid`); as capturas foram feitas com `node_modules` copiado de outro worktree.
