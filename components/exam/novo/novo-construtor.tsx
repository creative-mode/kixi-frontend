'use client';

import { useMemo, useState, useSyncExternalStore, type KeyboardEvent } from 'react';
import Link from 'next/link';
import { ImageIcon, ListChecks, Plus, Settings, SlidersHorizontal, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Confirm } from '@/components/crud/confirm';
import { EMPTY_DRAFT, emptyQuestion, type ExamItem } from '@/lib/exam/schools';
import { move, questionStatuses } from '@/lib/exam/draft';
import { painelInicial, type PainelId } from '@/lib/exam/novo-layout';
import { useExamBuilder } from '../use-exam-builder';
import { ESTILO_IMPRESSAO } from '../estilo-impressao';
import { ExamImporter } from '../exam-importer';
import { ExamSheet } from '../exam-sheet';
import { QuestionEditor } from '../question-editor';
import { SavedExamCard } from '../builder/saved-exam-card';
import { DonationCard } from '../builder/donation-card';
import { OcrNotesCard } from '../builder/ocr-notes-card';
import { OriginalPagesCard } from '../builder/original-pages-card';
import { FooterPreviewCard } from '../builder/footer-preview-card';
import { EscolaDisciplinaCard } from '../builder/escola-disciplina-card';
import { CabecalhoCard } from '../builder/cabecalho-card';
import { RegrasCard } from '../builder/regras-card';
import { IndiceQuestoes } from '../builder/indice-questoes';
import { BarraSuperior } from './barra-superior';
import { Lateral, type PainelDaLateral } from './lateral';
import { FerramentasQuestao } from './ferramentas-questao';
import { PropriedadesQuestao } from './propriedades-questao';

/** Segue uma media query do ecrã; no servidor assume `false`. */
function useMedia(consulta: string) {
  return useSyncExternalStore(
    (aviso) => { const m = window.matchMedia(consulta); m.addEventListener('change', aviso); return () => m.removeEventListener('change', aviso); },
    () => window.matchMedia(consulta).matches,
    () => false,
  );
}
/** Em ecrã muito largo o painel abre ao lado da folha; abaixo disso é uma gaveta que só abre a pedido. */
const MUITO_LARGO = '(min-width: 1536px)';
/** Abaixo disto a folha é estreita demais para editar no papel: o editor abre numa janela. */
const MEDIO = '(min-width: 768px)';

const SAVED_AT = new Intl.DateTimeFormat('pt-PT', { timeZone: 'Africa/Luanda', hour: '2-digit', minute: '2-digit' });

/**
 * O construtor de provas com a folha como superfície de trabalho: barra de ferramentas em cima, ajudantes nas
 * laterais e a folha ao centro; clicar numa questão abre o seu editor no próprio papel. Usa a mesma lógica
 * (`useExamBuilder`) e o mesmo rascunho do construtor antigo.
 */
export function NovoConstrutor({ openImport = false, donationId = null }: { openImport?: boolean; donationId?: number | null }) {
  const b = useExamBuilder({ openImport, donationId });
  const {
    draft, setDraft, set, patchDraft, school, schools, ready, admin, choices, chosenClassId, setClassId, subject, subjectOptions,
    classOptions, terms, termId, setTermId, notes, setNotes, originais, pdfs, pdfFiles, relendo, repetirLeitura, paginasOriginais,
    originalAberto, setOriginalAberto, abrirOriginal, footerPreview, importOpen, setImportOpen, applyImport, saved, setSaved,
    pendingPublication, resumeFigurePublication, saving, save, toSave, problemas, parts, blocker, changedSinceSave, ready2print,
    confirm, setConfirm, unsavedDialog, trocarOriginais, setFooterPreview, donation, reading, readDonation,
    desfazerPasso, refazerPasso, podeDesfazerPasso, podeRefazerPasso,
  } = b;

  /** A questão em foco (posição em `draft.items`); a folha em branco abre com a primeira questão em foco. */
  const [focoBruto, setFoco] = useState<number | null | undefined>(undefined);
  const largo = useMedia(MUITO_LARGO);
  const noPapel = useMedia(MEDIO);
  /** `undefined` até o professor escolher: aí vale o que for por omissão no tamanho do ecrã. */
  const [escolhido, setEsquerda] = useState<PainelId | null | undefined>(undefined);
  const esquerda = escolhido === undefined ? (largo ? 'indice' : null) : escolhido;
  const [direita, setDireita] = useState<PainelId | null>(null);
  const [seccaoDefinicoes, setSeccaoDefinicoes] = useState<'escola' | 'cabecalho' | 'regras'>('escola');
  const items = draft.items;
  /** Abaixo de 2xl só cabe um painel ao lado da folha: abrir um fecha o da outra lateral. */
  const alterarEsquerda = (id: PainelId | null) => { setEsquerda(id); if (id && !largo) setDireita(null); };
  const alterarDireita = (id: PainelId | null) => { setDireita(id); if (id && !largo) setEsquerda(null); };
  // Uma questão apagada ou uma prova nova não deixam o foco numa posição que já não existe.
  // Sem escolha ainda, a folha em branco abre com a primeira questão em foco, mas só no papel (num telemóvel o editor é uma janela e não deve abrir sozinho).
  const inicial = noPapel && !items.some((x) => x.text.trim()) ? 0 : null;
  const escolhida = focoBruto === undefined ? inicial : focoBruto;
  const foco = escolhida !== null && escolhida < items.length ? escolhida : null;
  const item = foco !== null ? items[foco] ?? null : null;

  // O painel que pede atenção abre quando chega (notas do OCR, páginas originais).
  const temNotas = notes.length > 0;
  const temOriginais = !!originais && originais.length > 0;
  const [vistos, setVistos] = useState({ notas: false, originais: false });
  if (vistos.notas !== temNotas || vistos.originais !== temOriginais) {
    setVistos({ notas: temNotas, originais: temOriginais });
    // Só em ecrã muito largo: noutros, o painel é uma gaveta sobre a folha e não deve abrir sozinho.
    if ((temNotas || temOriginais) && largo) setEsquerda(painelInicial(temOriginais, temNotas));
  }

  const estados = useMemo(() => questionStatuses(items), [items]);
  const porResolver = estados.filter((e) => e.state !== 'ok').length;

  function alterarQuestao(indice: number, patch: Partial<ExamItem>) {
    setDraft((d) => ({ ...d, items: d.items.map((x, j) => (j === indice ? { ...x, ...patch } : x)) }));
  }
  function moverQuestao(indice: number, direcao: -1 | 1) {
    setDraft((d) => ({ ...d, items: move(d.items, indice, direcao) }));
    setFoco(indice + direcao);
  }
  function apagarQuestao(indice: number) {
    setDraft((d) => ({ ...d, items: d.items.filter((_, j) => j !== indice) }));
    setFoco(null);
  }
  function acrescentarQuestao() {
    set('items', [...items, emptyQuestion()]);
    setFoco(items.length);
  }
  /** «Ir para a questão N»: põe-na em foco e leva o ecrã até lá (o editor só existe na questão em foco). */
  function irPara(n: number, label?: string) {
    setFoco(n - 1);
    window.setTimeout(() => {
      const alvo = document.getElementById(`questao-${n}`);
      alvo?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const folha = label ? alvo?.querySelector<HTMLElement>(`[data-leaf="${n}${label}"]`) : null;
      (folha?.querySelector<HTMLElement>('textarea, input, select, button, [role="textbox"]') ?? alvo)?.focus({ preventScroll: true });
    }, 60);
  }
  /** A ferramenta Fórmula aciona o botão «Inserir fórmula» do enunciado da questão em foco. */
  function inserirFormula() {
    if (foco === null) return;
    document.getElementById(`questao-${foco + 1}`)?.querySelector<HTMLButtonElement>('button[aria-label="Inserir fórmula"], button[title="Inserir fórmula"]')?.click();
  }
  function aoTeclar(event: KeyboardEvent<HTMLElement>) {
    if (event.key === 'Escape' && foco !== null) { event.stopPropagation(); setFoco(null); return; }
    if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown') && foco !== null) {
      event.preventDefault();
      setFoco(Math.min(items.length - 1, Math.max(0, foco + (event.key === 'ArrowUp' ? -1 : 1))));
    }
  }

  const painelOriginais = temOriginais ? (
    <OriginalPagesCard originais={originais!} pdfs={pdfs} pdfFiles={pdfFiles} relendo={relendo} paginasOriginais={paginasOriginais} onRepetirLeitura={repetirLeitura} onOpenOriginal={setOriginalAberto} />
  ) : null;
  const paineisEsquerda: PainelDaLateral[] = [
    { id: 'indice', rotulo: 'Índice', icone: <ListChecks size={18} aria-hidden />, distintivo: porResolver, conteudo: <IndiceQuestoes items={items} onIr={(n) => irPara(n)} /> },
    {
      id: 'definicoes', rotulo: 'Definições', icone: <Settings size={18} aria-hidden />, conteudo: (
        <div className="grid gap-4">
          <div role="group" aria-label="Secções das definições" className="sticky top-0 z-10 grid grid-cols-3 gap-1 rounded-lg bg-muted p-1">
            {([['escola', 'Escola'], ['cabecalho', 'Cabeçalho'], ['regras', 'Regras']] as const).map(([id, rotulo]) => (
              <button key={id} type="button" aria-pressed={seccaoDefinicoes === id} onClick={() => setSeccaoDefinicoes(id)} className={cn('min-h-10 rounded-md px-1 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', seccaoDefinicoes === id ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground')}>
                {rotulo}
              </button>
            ))}
          </div>
          {seccaoDefinicoes === 'escola' && <EscolaDisciplinaCard ready={ready} schools={schools} schoolId={school?.id} choices={choices} chosenClassId={chosenClassId} subject={subject} subjectOptions={subjectOptions} classOptions={classOptions} admin={admin} onSchool={(value) => set('schoolId', value)} onSubject={(value) => set('subject', value)} onClass={setClassId} terms={terms} termId={termId} onTerm={setTermId} />}
          {seccaoDefinicoes === 'cabecalho' && <CabecalhoCard draft={draft} onPatch={patchDraft} subject={subject} />}
          {seccaoDefinicoes === 'regras' && <RegrasCard draft={draft} onPatch={patchDraft} />}
        </div>
      ),
    },
    ...(temOriginais ? [{ id: 'originais' as const, rotulo: 'Originais', icone: <ImageIcon size={18} aria-hidden />, conteudo: <>{painelOriginais}{footerPreview && <FooterPreviewCard footerPreview={footerPreview} />}</> }] : []),
    ...(temNotas ? [{ id: 'notas' as const, rotulo: 'Notas do OCR', icone: <Sparkles size={18} aria-hidden />, distintivo: notes.length, conteudo: <OcrNotesCard notes={notes} onIrParaQuestao={irPara} onDismiss={() => setNotes([])} /> }] : []),
  ];
  const paineisDireita: PainelDaLateral[] = [
    { id: 'questao', rotulo: 'Questão', icone: <SlidersHorizontal size={18} aria-hidden />, conteudo: <PropriedadesQuestao item={item} indice={foco ?? 0} onChange={(patch) => foco !== null && alterarQuestao(foco, patch)} /> },
  ];

  const titulo = draft.title.trim() || `${draft.kind} – ${subject || 'Disciplina'}`;
  const estado = saved ? (changedSinceSave ? 'Alterações por guardar' : `Guardado às ${SAVED_AT.format(new Date(saved.savedAt))}`) : null;
  const motivo = [parts.toSave, parts.toPublish, blocker].filter(Boolean).join(' ') || null;

  // Fundo da mesa de trabalho: cinzento-esverdeado do verde Kixi com pontos subtis, para a folha branca se destacar.
  return (
    <div className="min-h-dvh bg-[color-mix(in_srgb,var(--primary)_7%,#eef1ec)] bg-[radial-gradient(circle,color-mix(in_srgb,var(--primary)_16%,transparent)_1px,transparent_1.2px)] bg-[length:20px_20px] [&_#exam-sheet]:shadow-[0_2px_16px_rgba(18,28,21,0.16)] print:bg-white">
      <style>{ESTILO_IMPRESSAO}</style>
      <BarraSuperior
        titulo={titulo}
        estado={estado}
        ferramentas={(
          <FerramentasQuestao
            item={item}
            indice={foco ?? 0}
            total={items.length}
            onChange={(patch) => foco !== null && alterarQuestao(foco, patch)}
            onRemove={() => foco !== null && apagarQuestao(foco)}
            onMove={(direcao) => foco !== null && moverQuestao(foco, direcao)}
            desfazer={desfazerPasso}
            refazer={refazerPasso}
            podeDesfazer={podeDesfazerPasso}
            podeRefazer={podeRefazerPasso}
            onFormula={inserirFormula}
          />
        )}
        onImportar={() => setImportOpen((v) => !v)}
        onGuardar={() => save(false)}
        onPublicar={() => save(true)}
        onImprimir={() => window.print()}
        guardarDesativado={!toSave}
        publicarDesativado={!toSave || problemas.length > 0}
        imprimirDesativado={!ready2print}
        aGuardar={saving}
        motivo={motivo}
      />
      <div className="flex items-start">
        <Lateral lado="esquerda" paineis={paineisEsquerda} aberto={esquerda} onAlterar={alterarEsquerda} />
        <main className="min-w-0 flex-1 px-3 py-6 md:px-6" onKeyDown={aoTeclar}>
          <div className="mx-auto grid max-w-[794px] gap-4 print:max-w-none">
            <p className="print:hidden"><Link href="/exam-builder" className="text-xs font-medium text-muted-foreground hover:underline">Voltar ao construtor anterior</Link></p>
            {donationId !== null && <DonationCard donationId={donationId} donation={donation} reading={reading} ready={ready} onRead={readDonation} />}
            {importOpen && <div className="print:hidden"><ExamImporter onExtracted={applyImport} onClose={() => setImportOpen(false)} /></div>}
            {saved && (
              <div className="print:hidden">
                <SavedExamCard
                  saved={saved}
                  pendingPublication={pendingPublication}
                  onResume={() => pendingPublication && void resumeFigurePublication(pendingPublication)}
                  onNewExam={() => setConfirm({
                    title: 'Começar uma prova nova?',
                    description: 'O rascunho atual será limpo. A prova já guardada continua disponível.',
                    action: 'Começar nova prova',
                    destructive: true,
                    run: () => { setDraft(EMPTY_DRAFT); setNotes([]); setFooterPreview(null); trocarOriginais(null); setSaved(null); setFoco(0); },
                  })}
                  saving={saving}
                />
              </div>
            )}
            <ExamSheet
              school={school}
              draft={draft}
              foco={foco !== null && noPapel ? {
                indice: foco,
                renderizar: (i) => (
                  <QuestionEditor
                    item={items[i]}
                    index={i}
                    total={items.length}
                    onChange={(patch) => alterarQuestao(i, patch)}
                    onRemove={() => apagarQuestao(i)}
                    onMove={(direcao) => moverQuestao(i, direcao)}
                    onOpenOriginal={temOriginais ? abrirOriginal : undefined}
                    papel
                  />
                ),
              } : null}
              onQuestao={setFoco}
            />
            {foco !== null && !noPapel && (
              <Dialog open onOpenChange={(aberto) => { if (!aberto) setFoco(null); }}>
                <DialogContent className="max-h-[90dvh] overflow-y-auto p-3">
                  <DialogHeader><DialogTitle>Questão {foco + 1}</DialogTitle></DialogHeader>
                  <QuestionEditor
                    item={items[foco]}
                    index={foco}
                    total={items.length}
                    onChange={(patch) => alterarQuestao(foco, patch)}
                    onRemove={() => apagarQuestao(foco)}
                    onMove={(direcao) => moverQuestao(foco, direcao)}
                    onOpenOriginal={temOriginais ? abrirOriginal : undefined}
                  />
                </DialogContent>
              </Dialog>
            )}
            <Button type="button" variant="outline" size="sm" className="justify-self-start bg-card print:hidden" onClick={acrescentarQuestao}><Plus aria-hidden /> Questão</Button>
          </div>
        </main>
        <Lateral lado="direita" paineis={paineisDireita} aberto={direita} onAlterar={alterarDireita} />
      </div>
      <Confirm state={confirm} onClose={() => setConfirm(null)} />
      <Dialog open={originalAberto !== null} onOpenChange={(aberto) => { if (!aberto) setOriginalAberto(null); }}>
        <DialogContent className="max-w-3xl">
          <DialogHeader><DialogTitle>{originalAberto?.name}</DialogTitle></DialogHeader>
          {originalAberto?.kind === 'image' ? (
            <img src={originalAberto.url} alt={`Página original ${originalAberto.name}`} className="max-h-[70dvh] w-full rounded-lg border object-contain" />
          ) : (
            <p className="text-sm text-muted-foreground">
              Pré-visualização de PDF em tamanho real não cabe aqui.{' '}
              <a href={originalAberto?.url} target="_blank" rel="noreferrer" className="font-medium text-primary hover:underline">Abrir {originalAberto?.name} num separador</a>.
            </p>
          )}
        </DialogContent>
      </Dialog>
      {unsavedDialog}
    </div>
  );
}
