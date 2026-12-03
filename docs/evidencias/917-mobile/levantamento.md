# Levantamento mobile (#917)

Método: Playwright (Chromium, `isMobile`, toque) contra `next start` com `KIXI_MOCK=true`, sessão de aluno (`12345`) e de
admin. Viewports 360x640, 375x667 e 390x844. Por rota mediu-se: `scrollWidth > innerWidth`, elementos fora do ecrã sem
ancestral com scroll, alvos de toque < 40 px, texto < 12 px, elementos fixos/sticky e texto cortado com reticências.
Estado inicial: DEV @ 7a31fa1.

## Resumo

- Aluno: 24 rotas x 3 viewports. **1 overflow horizontal real** (`/aluno/u/:id`, 415 px em 375). O resto sem deslocamento.
- Gestor: 29 rotas x 3 viewports. **Nenhum overflow horizontal**; as tabelas largas deslizam dentro do próprio contentor.
- Problema dominante: alvos de toque abaixo de 40 px (botões de ação em tabelas do gestor, ligações de texto, `.acao`).
- Barras fixas (barra inferior do aluno 79 px, cabeçalho do gestor 65 px) reservam espaço; nada tapado.
- Letra < 12 px: só a barra inferior (11,5 px, rótulos), insígnias de contagem (10 px) e o cabeçalho oficial da folha de prova (11 px, intencional).

## Aluno

| Rota | Viewport | Problema | Estado |
|---|---|---|---|
| `/aluno/u/:id` | 360, 375, 390 | Linha «Aceitar / Recusar» pedido de amizade com `w-full` + botão 48 px: transborda (scrollWidth 401/415/430) e empurra a página | corrigido (`flex-1 min-w-0`) |
| `/aluno/u/:id` | todos | Publicações coladas à margem esquerda (sem padding) e dois separadores seguidos acima de Denunciar | corrigido (`px-4`, separador duplicado removido) |
| `/aluno/u/:id` | todos | Ligação da escola 28 px de altura | corrigido (40 px) |
| `/aluno/notificacoes` | todos | «Marcar tudo como lido» 20 px, «Ver os avisos da escola» 20 px | corrigido (40 px) |
| `/aluno/discussao/:id` | todos | «Turma» (seta de voltar) 20 px; «Aceitar como resposta» 34 px | corrigido (40 px) |
| `/aluno/avisos` | todos | Ligação do aviso (`itel.example`) 20 px | corrigido (40 px) |
| Global (`globals.css .acao`) | todos | Ações das publicações (aplaudir, comentar) 34 px | corrigido (40 px) |
| Shell (todas) | todos | Ligação do logótipo 34 px de largura | corrigido (48 px) |
| `/aluno/inicio` | todos | Ligação «Nome, ver perfil» do cabeçalho do post 24 px; título de aviso com reticências (`Aviso de Instituto de Telecomu…`) | ver «Entregue ao outro agente» (post-card) / aceitável (o título completo abre ao tocar) |
| `/aluno/ranking` | todos | Interruptor de visibilidade 44x24 px | aceite: controlo de interruptor, rótulo adjacente tocável |
| `/aluno/publicar` | todos | `input.sr-only` (ficheiros) 1x1 | falso positivo (escondido de propósito) |
| `/aluno/metricas`, `/aluno/403` | todos | 404 (rotas inexistentes na pasta de navegação) | sem ecrã a corrigir |

## Gestor

| Rota | Viewport | Problema | Estado |
|---|---|---|---|
| Listas CRUD (`statements`, `classes`, `school-year`, `institutions`, `teachers`, `simulations`) | todos | Botões de ação por linha 36x44 (largura < 40) | corrigido (`Button size=sm` com ícone: `min-w-11` em mobile) |
| Todas as páginas CRUD | todos | Migalha «Início» 32 px | corrigido (44 px em mobile) |
| Todas | todos | Ligação «Manager» da barra 23 px | corrigido (44 px) |
| `/manager` | todos | «7/30/90 dias» 32 px; filtros de escola/turma 32 px; botão `>` da tabela de enunciados 24 px | corrigido (44 px em mobile; densidade de desktop intacta) |
| `/manager/exam-builder` | todos | Chips «Dados/Questões/Regras» 26 px; «Inserir fórmula» 28 px; ligação «Experimentar o novo construtor» 20 px | fora do alvo desta ronda: construtor com fluxo próprio; sem overflow |
| `/manager/desempenho`, `/manager/exam-rooms/new` | todos | Ligações «Ver a prova», «Voltar às salas» 20 px | ligações de texto isoladas; aceite |

## Entregue ao outro agente

Áreas fora do meu âmbito, apenas listadas:

- `student/components/post-card.tsx`: ligação «Nome, ver perfil» no cabeçalho de cada publicação com 24 px de altura em
  todos os viewports (`/aluno/inicio`, `/aluno/u/:id`).
- `/aluno/inicio`: campo «Nova publicação» 24 px de altura útil; título do aviso destacado cortado com reticências.
- `/aluno/sala/:id`: título `Matemática Discreta` cortado (`truncate`) no cabeçalho 15 px; sem overflow.
- `/aluno/prova/:id/detalhe` (`provas`): `select` «Todas as escolas» 36 px.
- `/aluno/resultado`, `/aluno/provas*`, `/aluno/turma`, `/aluno/pesquisa`: sem overflow horizontal em 360/375/390. `pesquisa`
  tem um botão `sr-only` de 1 px (falso positivo).
