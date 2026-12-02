# Novo construtor de provas: a folha é o ecrã (design)

Estado: aprovado pelo responsável do produto em 2026-12-02. Issue de origem: creative-mode/kixi-frontend#875 (a fase 1, o índice das questões, está na PR #885).

## Intenção e porquê

O professor que monta uma prova no Kixi tem, em média, pouca literacia digital. Hoje o construtor (`components/exam/exam-builder.tsx`) é um formulário de cinco cartões ao lado de uma pré-visualização só de leitura: antes de escrever a primeira questão pede escola, disciplina e turma, o tipo de cada questão escolhe-se num menu e a resposta correcta marca-se num ícone sem nome. É o oposto do que faz o Word funcionar para esse mesmo professor:

- **o papel é a interface** (o que escreve é o que sai impresso);
- **não obriga a decidir antes de fazer** (escreve onde quer, as decisões vêm depois, numa barra sempre no mesmo sítio);
- **errar não custa** (desfazer está sempre à mão).

O desenho: a folha de prova, no centro, passa a ser a superfície de trabalho; as ferramentas ficam numa barra superior; os ajudantes e complementos ficam em laterais que se abrem e fecham. Com a identidade do Kixi, não uma cópia do Word.

Isto é uma **suposição de produto**, não um resultado de investigação com professores. Está declarada na secção "Hipóteses a validar".

## Objectivos

1. Um professor chega à folha e começa a escrever a primeira questão sem preencher mais nada.
2. Editar uma questão é clicar nela, na folha, e alterá-la ali.
3. Tudo o que age sobre a questão em foco (tipo, cotação, fórmula, figura, resposta correcta, mover, apagar) está na barra do topo.
4. Escola, turma, cabeçalho e regras ficam em "Definições", numa lateral, e só são exigidos para guardar/publicar.
5. O que já existe continua a valer: a validação, as regras de rótulos e respostas, o pedido ao backend e a impressão.

## Não objectivos

- Escrever uma prova como texto corrido, com um motor de texto rico (ver Abordagens, C).
- Mudar o backend, o contrato `ManualStatementRequest` ou a lógica de `toRequest`.
- Substituir já o builder actual: ficam lado a lado.
- Mudar o importador de OCR; só muda onde o seu resultado aparece.

## Anti-objectivos (seria falha, mesmo a funcionar)

- Perder as garantias de hoje: uma resposta correcta por questão de escolha múltipla, rótulos únicos, cotação por alínea, `[fórmula]` nunca publicado.
- Ficar tão parecido com o Word que o professor espere funções que não existem (negrito, tabelas livres).
- Impressão ou PDF diferentes dos de hoje.

## Restrições

- Reutilizar `ExamDraft`, `questionStatuses`, `problemDetails`, `toRequest`, `ExamSheet`, `QuestionEditor`, `FormulaInput`; sem dependência nova de editor de texto.
- Rota nova **ao lado** da actual: `app/exam-builder/novo/page.tsx` (`/manager/exam-builder/novo`). O builder actual não é removido nem alterado até aprovação.
- Next.js com mudanças de versão: ler `node_modules/next/dist/docs/` antes de escrever código de rota.
- Cada PR de frontend leva capturas antes/depois no corpo; corre localmente `self-review.js DEV`, `npm test`, `eslint`, `tsc`; sem símbolos fora de português nas linhas novas; PR só avança com o CI verde.
- Impressão: só a folha (`#exam-sheet`), como hoje.

## Abordagens consideradas

| | O que é | Custo / risco |
|---|---|---|
| A | Barra e painéis por cima do formulário actual | Barato; a folha continua só de leitura, não tem o toque do Word |
| **B (escolhida)** | **Folha editada no próprio papel**; barra no topo age na questão em foco; laterais com ajudantes | Médio; risco no encaixe dos controlos no aspecto de papel e na impressão |
| C | Editor de texto rico (ProseMirror/TipTap) com blocos questão/opção/fórmula | Semanas; dependência nova; perde garantias estruturais |

Escolhida pelo responsável do produto: **B**, com a barra de ferramentas **numa só faixa** (opção A do mockup de layout), no topo, e as laterais accionáveis.

## O desenho

### Estrutura do ecrã

```
┌───────────────────────────────────────────────────────────────────────────┐
│ KIXI  Teste de Física · 12ª   Guardado às 21:40 │ desf. refaz │ Questão▾ Fórmula Figura Resposta Cotação │ Imprimir  [Publicar] │
├────────────┬──────────────────────────────────────────────┬───────────────┤
│ Índice      │                                              │ Questão 2     │
│ Originais│              folha A4 (centro)               │ Escolha mult. │
│ Notas OCR│       a questão em foco tem o contorno       │ 3 valores     │
│ Definições│      verde e abre o seu editor no papel     │ Resposta: C   │
└────────────┴──────────────────────────────────────────────┴───────────────┘
```

- **Barra superior, uma faixa:** identidade e estado ("Guardado às…"), desfazer/refazer, ferramentas da questão em foco, Imprimir, Publicar. As acções agrupam-se; em ecrã estreito as menos usadas passam para um menu "mais".
- **Lateral esquerda (ajudantes, recolhível):** Índice das questões (o `IndiceQuestoes` da #885), Páginas originais, Notas do OCR, Definições (escola, disciplina, turma, cabeçalho, regras).
- **Lateral direita (contextual, recolhível):** propriedades da questão em foco (tipo, cotação, resposta correcta, resposta-modelo). Redundante com a barra de propósito: a barra é o atalho, a lateral é o detalhe.
- **Centro:** a folha. Sem questão em foco mostra-se como a folha impressa. A questão em foco mostra os editores existentes (`QuestionEditor`/`ItemEditor`/`OptionEditor`) dentro do papel, com o contorno do Kixi.

### Edição no papel

- Clicar numa questão torna-a "em foco": o seu bloco troca da vista impressa para o editor. As outras continuam a vista impressa. Só uma questão em foco de cada vez.
- Tecla Esc ou clicar fora devolve a vista impressa; Tab/Shift+Tab movem entre campos; as setas para cima e para baixo com Alt movem de questão.
- Primeira folha vazia: cabeçalho da escola em modo "Definições por preencher" e uma questão vazia já em foco. Nada bloqueia a escrita.
- "Guardar" e "Publicar" continuam a exigir escola, disciplina e turma; o motivo aparece junto ao botão e abre "Definições" com um clique.

### Identidade

Verde Kixi (`primary`), cantos redondos, tipografia do manager, fundo quente atrás da folha; a folha continua preta sobre branco (é um documento). Não copiar ícones nem terminologia do Word/Docs onde o Kixi já tem a sua.

### Fases

1. **Estrutura:** rota `/manager/exam-builder/novo`, barra superior de uma faixa, laterais recolhíveis com Índice e Definições (o conteúdo actual dos cartões), folha ao centro só de leitura. Sem edição no papel ainda.
2. **Edição no papel:** questão em foco com o editor no próprio papel; barra e lateral direita agem nela; teclado; impressão intacta.
3. **Ajudantes:** Páginas originais ao lado do campo, Notas do OCR accionáveis, fórmulas e figuras a partir da barra.
4. **Passagem:** feedback do teach leader; decidir se substitui o builder actual.

Cada fase é uma PR, com capturas antes/depois e o CI verde.

### Responsivo

Abaixo de `lg`, as laterais passam a gavetas abertas por botões da barra e a folha ocupa a largura; a barra mostra só as ferramentas principais e um menu "mais". O comportamento exacto fica ao construtor, validado com capturas em 390 px e 768 px.

## Decisões minhas (não vêm da conversa; corrija se discordar)

- **Lógica partilhada:** na fase 1 extraio de `exam-builder.tsx` o estado e as acções (rascunho, importar, guardar, publicar, guarda de alterações) para um hook `useExamBuilder`. O builder actual passa a usá-lo, sem mudar de comportamento, e o novo ecrã usa o mesmo. Razão: duas rotas a copiar 700 linhas divergiriam logo.
- **Rascunho partilhado:** as duas rotas usam o mesmo rascunho local (`saveDraft`/`loadDraft`); abrir uma prova numa continua-a na outra.
- **Como se chega ao novo:** URL directa e uma ligação discreta no cabeçalho do builder actual ("Experimentar o novo construtor"). Não muda o menu lateral.
- **Permissões e dados:** iguais ao builder actual (mesmas acções de servidor, mesmas escolhas de escola/turma).
- **Âncoras `#questao-n`:** mantêm-se, para o "Ir para a questão" e os testes e2e continuarem a funcionar.

## Hipóteses a validar (não são factos)

- O professor começa a escrever por cima, sem preencher escola/turma.
- As questões são sobretudo texto + opções A–D; fórmulas são excepção.
- O gabarito é uma segunda passagem.
- Muitos reaproveitam uma prova antiga.

Se uma delas falhar num teste com um professor, muda a fase 2, não a estrutura.

## O que fica ao construtor

- Nomes exactos, ícones, espaçamentos e atalhos de teclado (desde que Esc, Tab e Alt+setas façam o descrito).
- Como se reaproveita `QuestionEditor` dentro do papel sem duplicar lógica (extrair partes ou envolver).
- Estados vazios, mensagens e o comportamento exacto do menu "mais".
- Testes: unitários para qualquer função pura nova; verificação visual obrigatória para cada fase.

## Riscos

- Controlos de edição dentro do papel podem alterar a altura das questões e deslocar a folha enquanto se escreve: mitigar com um contentor de altura estável por questão.
- A impressão não pode mostrar controlos: testar `@media print` em cada fase.
- Duas rotas durante um tempo: o builder antigo e o novo partilham estado e lógica; qualquer mudança em `lib/exam/*` tem de servir os dois.
