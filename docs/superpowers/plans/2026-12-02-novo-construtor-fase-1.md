# Novo construtor de provas, fase 1 (estrutura): plano de implementação

> **Para quem executa:** usar superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans, tarefa a tarefa. Os passos usam caixas `- [ ]`.

**Objectivo:** uma rota nova `/manager/exam-builder/novo` com barra superior de uma faixa, laterais recolhíveis (Índice, Definições, Originais, Notas do OCR) e a folha de prova ao centro, só de leitura, a usar a mesma lógica do builder actual.

**Arquitectura:** extrair o estado e as acções de `components/exam/exam-builder.tsx` para um hook `useExamBuilder`; o builder actual passa a consumi-lo sem mudar de comportamento e o ecrã novo consome o mesmo hook. Os cartões existentes em `components/exam/builder/*` são reaproveitados como conteúdo dos painéis laterais.

**Tecnologia:** Next.js (App Router; ler `node_modules/next/dist/docs/` antes de escrever a rota), React, Tailwind, `lucide-react`, testes com `node --test` em `lib/**`.

**Desenho:** `docs/superpowers/specs/2026-12-02-novo-construtor-de-provas-design.md` (fase 1 de 4).

**Pré-requisito:** a PR #885 (índice das questões, `IndiceQuestoes`, `questionStatuses`) está integrada em `DEV`. Partir de `origin/DEV` actualizado.

## Restrições globais

- Rota nova ao lado da actual; o builder actual não muda de comportamento nem de aparência.
- Sem dependência nova. Sem editor de texto rico.
- Mesmo rascunho local (`saveDraft`/`loadDraft`) nas duas rotas; mesmas acções de servidor e permissões.
- Âncoras `#questao-n` e `data-testid` existentes mantêm-se.
- Impressão: só `#exam-sheet`, como hoje (`@media print` do builder actual).
- Texto da interface em português de Portugal/Angola, sem símbolos fora do português nas linhas novas (a auto-revisão rejeita-os; usar `lucide-react` para ícones).
- Cada PR: capturas antes/depois no corpo (`docs/visual-evidence/<issue>-<tema>/`), `self-review.js`, `npm test`, `eslint`, `tsc` locais e CI verde antes de avançar.

## Pontos de revisão (o que a fase 1 pode partir sem ninguém dar por isso)

- O rascunho editado na rota nova aparece na antiga e vice-versa (o mesmo `saveDraft`).
- O guarda de alterações por guardar (`useUnsavedChanges`) continua a funcionar na rota nova, incluindo o botão Voltar.
- Abaixo de `lg` (768 px e 390 px) não há scroll horizontal e as laterais abrem como gavetas.
- Imprimir na rota nova mostra só a folha, sem barra nem laterais.
- Prova vazia: `/novo` abre sem erros e sem exigir escola nem turma para ver a folha.

---

### Tarefa 1: extrair `useExamBuilder` (sem mudar comportamento)

**Ficheiros:**
- Criar: `components/exam/use-exam-builder.ts`
- Modificar: `components/exam/exam-builder.tsx` (o estado, os efeitos e as funções saem; o JSX fica)

**Interfaces:**
- Produz: `useExamBuilder(options: { openImport?: boolean; donationId?: number | null }): ExamBuilderApi`, com `export type ExamBuilderApi = ReturnType<typeof useExamBuilder>`. Devolve tudo o que o JSX actual lê (rascunho `draft`/`set`/`patchDraft`, `saved`, `saving`, `school`/`schools`, `choices`, `notes`, `originais`, `footerPreview`, `problemas`, `total`, e as acções `save`, `applyImport`, `irParaQuestao`, `repetirLeitura`, `abrirOriginal`, `readDonation`, `unsavedDialog`, etc.). A lista exacta é a que o `tsc` exigir ao mover o código.
- Consome: nada de tarefas anteriores.

- [ ] **Passo 1:** em `exam-builder.tsx` (DEV), mover para `use-exam-builder.ts` tudo desde `const [view…` até ao último `useMemo`/função usado pelo JSX (linhas 88 a 578 no commit `04c619f`), excepto `view`, `previewCollapsed` e `showView`, que ficam no componente por serem só da apresentação antiga.
- [ ] **Passo 2:** o hook devolve um objecto com os nomes que o JSX usa; `ExamBuilder` chama `const b = useExamBuilder({ openImport, donationId })` e o JSX lê `b.<nome>` (ou desestrutura).
- [ ] **Passo 3: verificar.** Executar `npx tsc --noEmit`, `npx eslint components/exam lib/exam`, `npm test`. Esperado: sem erros novos (os erros pré-existentes de módulos em falta no ambiente local não contam) e todos os testes a passar.
- [ ] **Passo 4: verificar comportamento.** Com `KIXI_MOCK=true npx next dev --webpack -p 3002`, abrir `/manager/exam-builder`, importar um ficheiro, editar uma questão, guardar o rascunho; comparar com `origin/DEV` (captura antes/depois sem diferenças).
- [ ] **Passo 5: commit.** `refactor(exam-builder): extrair useExamBuilder (sem mudar comportamento) (#875)`.

### Tarefa 2: lógica pura das laterais

**Ficheiros:**
- Criar: `lib/exam/novo-layout.ts`
- Teste: `lib/exam/novo-layout.test.ts`

**Interfaces:**
- Produz: `export type PainelId = 'indice' | 'definicoes' | 'originais' | 'notas'` e `export function alternarPainel(aberto: PainelId | null, clicado: PainelId): PainelId | null` (clicar no painel aberto fecha-o; clicar noutro troca; só um painel aberto por lateral).
- Produz: `export function painelInicial(temOriginais: boolean, temNotas: boolean): PainelId | null` (primeiro que existir por esta ordem: `notas`, `originais`, `indice`; `null` só se nada existir).

- [ ] **Passo 1: teste.** `alternarPainel('indice', 'indice') === null`, `alternarPainel('indice', 'definicoes') === 'definicoes'`, `alternarPainel(null, 'notas') === 'notas'`; `painelInicial(false, false) === 'indice'`, `painelInicial(true, true) === 'notas'`, `painelInicial(true, false) === 'originais'`.
- [ ] **Passo 2:** `node --test lib/exam/novo-layout.test.ts` falha (módulo em falta).
- [ ] **Passo 3:** implementar as duas funções em `lib/exam/novo-layout.ts`.
- [ ] **Passo 4:** o teste passa. Commit `feat(exam-builder): lógica das laterais do novo construtor (#875)`.

### Tarefa 3: ecrã novo (barra, laterais, folha)

**Ficheiros:**
- Criar: `app/exam-builder/novo/page.tsx` (igual a `app/exam-builder/page.tsx`, a renderizar `NovoConstrutor`; `metadata.title = 'Montar prova (novo) · Kixi Manager'`)
- Criar: `components/exam/novo/novo-construtor.tsx`, `barra-superior.tsx`, `lateral.tsx`
- Reutilizar sem alterar: `components/exam/builder/{escola-disciplina-card,cabecalho-card,regras-card,original-pages-card,ocr-notes-card,saved-exam-card,footer-preview-card}.tsx`, `IndiceQuestoes`, `ExamSheet`

**Interfaces:**
- Consome: `useExamBuilder` (tarefa 1), `alternarPainel`, `painelInicial`, `PainelId` (tarefa 2).
- Produz: `BarraSuperior(props: { titulo: string; estado: string | null; onImportar(): void; onGuardar(): void; onPublicar(): void; onImprimir(): void; guardarDesativado: boolean; publicarDesativado: boolean; motivo: string | null; onAbrirPainel(id: PainelId): void })` (uma faixa: nome da prova, estado "Guardado às…"/"Alterações por guardar", Importar, Guardar, Publicar, Imprimir, botão de Definições; `motivo` é o texto que explica botões desactivados, visível e ligado por `aria-describedby`).
- Produz: `Lateral(props: { lado: 'esquerda' | 'direita'; paineis: { id: PainelId; rotulo: string; icone: ReactNode; conteudo: ReactNode }[]; aberto: PainelId | null; onAlterar(id: PainelId | null): void })` (trilho de ícones com rótulo; o painel aberto mostra o `conteudo`; Esc fecha; abaixo de `lg` o painel abre como gaveta sobre a folha com fundo que fecha ao clicar).
- Produz: `NovoConstrutor(props: { openImport?: boolean; donationId?: number | null })`, o equivalente de `ExamBuilder` para o ecrã novo.

- [ ] **Passo 1:** `page.tsx` da rota nova (ler primeiro os docs de rotas do Next em `node_modules/next/dist/docs/`).
- [ ] **Passo 2:** `NovoConstrutor` chama `useExamBuilder`, renderiza `BarraSuperior`, uma `Lateral` à esquerda com os painéis Índice (`IndiceQuestoes`), Definições (os três cartões existentes empilhados), Originais e Notas (só se existirem dados), e ao centro a folha (`ExamSheet`) sobre um fundo quente, centrada e com largura de A4.
- [ ] **Passo 3:** `Imprimir` chama `window.print()`; replicar o `<style>` `@media print` do builder actual para mostrar só `#exam-sheet`.
- [ ] **Passo 4:** usar `useUnsavedChanges` através do hook (já vem de dentro) e confirmar que o diálogo "Descartar alterações?" aparece ao sair com alterações.
- [ ] **Passo 5: verificar.** `tsc`, `eslint`, `npm test`; abrir `/manager/exam-builder/novo` em 1440, 768 e 390 px; abrir cada painel; importar um ficheiro e ver o painel de Notas aberto por omissão (`painelInicial`); imprimir (pré-visualização) mostra só a folha.
- [ ] **Passo 6: commit.** `feat(exam-builder): estrutura do novo construtor (barra, laterais, folha) (#875)`.

### Tarefa 4: ligação no construtor actual e entrega

**Ficheiros:**
- Modificar: `components/exam/exam-builder.tsx` (cabeçalho: ligação discreta "Experimentar o novo construtor" para `/exam-builder/novo`, usando `Link` e o mesmo `BASE` do ficheiro)
- Criar: `docs/visual-evidence/875-novo-construtor-fase-1/` (capturas)

- [ ] **Passo 1:** acrescentar a ligação (texto simples, `variant="ghost"`), sem símbolos fora de português.
- [ ] **Passo 2:** capturas com o mock: rota nova em 1440, 768 e 390 px (barra, laterais abertas e fechadas, folha), e a ligação no builder antigo.
- [ ] **Passo 3:** correr localmente `node .github/scripts/self-review.js DEV` (depois de commitar), `npm test`, `eslint`, `tsc`; empurrar só com tudo limpo.
- [ ] **Passo 4:** PR para `DEV` com `Refs #875`, capturas no corpo (`blob/<sha>/…?raw=true`) e a lista do que fica para as fases 2 a 4. Ler o CI depois de terminar; não abrir outra PR antes de estar verde.
- [ ] **Passo 5: commit** `feat(exam-builder): ligação ao novo construtor e evidência da fase 1 (#875)`.

## Entrega numa só PR (decisão do teach leader)

O teach leader pediu **uma única PR** com tudo, por ser mais fácil de rever do que três. As tarefas 1 a 4 acima e as 5 a 8 abaixo (antigas fases 2 e 3) vão na mesma branch `feat/875-novo-construtor`, partida da branch da #885 (o índice) para a rota nova compilar; quando a #885 for integrada a diferença encolhe. A decisão de substituir o builder actual (fase 4) é humana e fica fora do código. Os commits mantêm-se por tarefa para a PR se poder ler por commit. A tarefa 4 passa a ser a última (ligação + evidência + PR).

### Tarefa 5: desfazer e refazer

**Ficheiros:** criar `lib/exam/historico.ts` e `lib/exam/historico.test.ts`; modificar `components/exam/use-exam-builder.ts`.

**Interfaces:**
- Produz: `export interface Historico<T> { passado: T[]; presente: T; futuro: T[]; ultimoEm: number }`; `criarHistorico<T>(inicial: T): Historico<T>`; `registar<T>(h: Historico<T>, proximo: T, agora: number, janelaMs?: number, limite?: number): Historico<T>` (alterações dentro de `janelaMs`, por omissão 800, fundem-se no mesmo passo; `limite` por omissão 100); `desfazer<T>(h): Historico<T>`; `refazer<T>(h): Historico<T>`; `podeDesfazer`, `podeRefazer` (booleanos).
- Produz no hook: `desfazer(): void`, `refazer(): void`, `podeDesfazer: boolean`, `podeRefazer: boolean`.

- [ ] Teste: registar dois valores no mesmo instante funde-os (um só passo a desfazer); registar com intervalo maior que a janela cria dois passos; desfazer e refazer repõem o valor; registar depois de desfazer apaga o futuro; o limite descarta os passos mais antigos.
- [ ] Implementar as funções puras; ligar ao hook em volta de `set`/`patchDraft`/`setDraft` do rascunho (importar uma prova e `Começar nova prova` contam como um passo).
- [ ] `node --test lib/exam/historico.test.ts` passa; commit.

### Tarefa 6: questão em foco, editada no papel

**Ficheiros:** modificar `components/exam/exam-sheet.tsx` (prop opcional) e `components/exam/novo/novo-construtor.tsx`; criar `components/exam/novo/questao-em-foco.tsx`.

**Interfaces:**
- Modifica: `ExamSheet` aceita `foco?: { indice: number; renderizar: (indice: number) => ReactNode }`; a questão com esse índice mostra o nó devolvido em vez do bloco impresso; sem `foco` o comportamento é o de hoje.
- Produz: `QuestaoEmFoco(props: { item: ExamItem; indice: number; total: number; onChange(patch: Partial<ExamItem>): void; onRemove(): void; onMove(direction: -1 | 1): void; onOpenOriginal?(pageIndex: number): void })` que envolve o `QuestionEditor` existente com o contorno do Kixi e `id="questao-<n>"`.
- Produz no ecrã novo: estado `foco: number | null`; clicar numa questão da folha põe-na em foco; Esc ou clicar fora tira o foco; Alt mais seta para cima ou para baixo muda de questão; a folha continua a imprimir só o impresso.

- [ ] Verificar com capturas: folha sem foco, questão em foco, questão a mudar de altura ao escrever (a folha não pode saltar: dar à questão em foco `min-height` igual à altura do bloco impresso).
- [ ] `tsc`, `eslint`, `npm test`; commit.

### Tarefa 7: barra de ferramentas da questão e lateral direita

**Ficheiros:** modificar `components/exam/novo/barra-superior.tsx`; criar `components/exam/novo/ferramentas-questao.tsx` e `components/exam/novo/propriedades-questao.tsx`.

**Interfaces:**
- Produz: `FerramentasQuestao(props: { item: ExamItem | null; indice: number; total: number; onChange(patch: Partial<ExamItem>): void; onRemove(): void; onMove(direction: -1 | 1): void; desfazer(): void; refazer(): void; podeDesfazer: boolean; podeRefazer: boolean })`: desfazer, refazer, tipo (usa `convertKind`; pergunta antes se apagar alíneas, como `QuestionEditor`), cotação (`CotaçãoInput`), mover, apagar; desactivadas e com o motivo quando não há questão em foco.
- Produz: `PropriedadesQuestao(props: { item: ExamItem | null; indice: number })`: estado (`questionStatuses`), resposta-modelo e figuras; lateral direita recolhível.

- [ ] `tsc`, `eslint`, `npm test`; capturas da barra com e sem foco; commit.

### Tarefa 8: ajudantes no contexto da questão

**Ficheiros:** modificar `components/exam/novo/novo-construtor.tsx`, `lateral.tsx`.

- [ ] Quando a questão em foco tem `sourcePageIndex` e há originais, o painel Originais abre nessa página (usa `abrirOriginal` do hook).
- [ ] Os avisos do painel Notas e os alvos do índice levam à questão e põem-na em foco (usa `irParaQuestao` e o foco).
- [ ] A ferramenta Fórmula da barra abre o construtor de fórmulas no enunciado da questão em foco (`FormulaInput` expõe um `ref` imperativo `abrirConstrutor()`).
- [ ] `tsc`, `eslint`, `npm test`; capturas; commit.

## Fora desta PR

Substituir o builder actual (decisão do teach leader depois de o experimentar) e inserir figuras novas à mão pela barra (hoje só chegam por OCR).
