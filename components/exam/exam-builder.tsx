'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Check, Printer, Save, ScanText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Spinner } from '@/components/ui/spinner';
import { EMPTY_DRAFT } from '@/lib/exam/schools';
import { distributeScore, unscored } from '@/lib/exam/draft';
import { cn } from '@/lib/utils';
import { ExamImporter } from './exam-importer';
import { ExamSheet } from './exam-sheet';
import { Confirm } from '@/components/crud/confirm';
import { SavedExamCard } from './builder/saved-exam-card';
import { DonationCard } from './builder/donation-card';
import { OcrNotesCard } from './builder/ocr-notes-card';
import { FooterPreviewCard } from './builder/footer-preview-card';
import { OriginalPagesCard } from './builder/original-pages-card';
import { EscolaDisciplinaCard } from './builder/escola-disciplina-card';
import { CabecalhoCard } from './builder/cabecalho-card';
import { QuestoesCard } from './builder/questoes-card';
import { RegrasCard } from './builder/regras-card';
import { useExamBuilder } from './use-exam-builder';
import { ESTILO_IMPRESSAO } from './estilo-impressao';
import type { PendingFigurePublication, SavedExam } from './builder/types';
export type { PendingFigurePublication, SavedExam };
const SAVED_AT = new Intl.DateTimeFormat('pt-PT', { timeZone: 'Africa/Luanda', hour: '2-digit', minute: '2-digit' });

export function ExamBuilder({ openImport = false, donationId = null }: { openImport?: boolean; donationId?: number | null }) {
  /** Abaixo de `lg` a folha vem depois de sete cartões: o alternador mostra uma coisa de cada vez. */
  const [view, setView] = useState<'editar' | 'previsualizar'>('editar');
  /** Em ecrãs largos pode ocultar-se a pré-visualização para dar espaço a escrever. */
  const [previewCollapsed, setPreviewCollapsed] = useState(false);
  const {
    schools,
    draft,
    setDraft,
    ready,
    saving,
    admin,
    choices,
    setClassId,
    termId,
    setTermId,
    terms,
    importOpen,
    setImportOpen,
    notes,
    setNotes,
    footerPreview,
    setFooterPreview,
    originais,
    originalAberto,
    setOriginalAberto,
    pdfs,
    pdfFiles,
    relendo,
    trocarOriginais,
    saved,
    setSaved,
    pendingPublication,
    donation,
    reading,
    confirm,
    setConfirm,
    unsavedDialog,
    school,
    set,
    patchDraft,
    subjectOptions,
    subject,
    classOptions,
    chosenClassId,
    save,
    resumeFigurePublication,
    applyImport,
    irParaQuestao,
    repetirLeitura,
    abrirOriginal,
    readDonation,
    detalhes,
    problemas,
    total,
    paginasOriginais,
    ready2print,
    parts,
    changedSinceSave,
    toSave,
    blocker,
    hasSummary,
    describeSave,
    describePublish,
  } = useExamBuilder({ openImport, donationId });

  /** Troca a vista e volta ao alternador: sem isto a página ficava a meio da vista anterior. */
  function showView(next: 'editar' | 'previsualizar') {
    if (next === view) return;
    setView(next);
    requestAnimationFrame(() => document.getElementById('construtor-vista')?.scrollIntoView({ block: 'start' }));
  }

  return (
    <div className="mx-auto max-w-7xl p-6 md:p-8 lg:p-10">
      <style>{ESTILO_IMPRESSAO}</style>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4 print:hidden">
        <div>
          <h1 className="text-[26px] font-extrabold leading-tight tracking-tight">Montar prova</h1>
          <p className="mt-1 text-muted-foreground">Segue o modelo oficial: só o logótipo, a escola e a disciplina mudam.</p>
          <Link href="/exam-builder/novo" className="-ml-2 mt-0.5 inline-flex min-h-10 items-center px-2 text-sm font-medium text-primary hover:underline">Experimentar o novo construtor</Link>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => { setImportOpen((v) => !v); setView('editar'); }} aria-expanded={importOpen} disabled={pendingPublication !== null}>
            <ScanText aria-hidden /> Importar de imagem
          </Button>
          <Button variant="outline" onClick={() => save(false)} disabled={!toSave} aria-describedby={describeSave}>
            <Save aria-hidden /> Guardar
          </Button>
          <Button onClick={() => save(true)} disabled={!toSave || problemas.length > 0} aria-describedby={describePublish}>
            {saving ? <Spinner className="size-4" /> : <Check aria-hidden />}
            Publicar
          </Button>
          <Button variant="outline" onClick={() => window.print()} disabled={!ready2print}>
            <Printer aria-hidden /> Imprimir / guardar PDF
          </Button>
          <Button variant="outline" className="hidden lg:inline-flex" aria-pressed={previewCollapsed} aria-label={previewCollapsed ? 'Mostrar a pré-visualização' : 'Ocultar a pré-visualização'} onClick={() => setPreviewCollapsed((v) => !v)}>
            {previewCollapsed ? 'Mostrar' : 'Ocultar'} pré-visualização
          </Button>
          {saved ? <span className="self-center text-xs text-muted-foreground" role="status">{changedSinceSave ? 'Alterações por guardar' : `Guardado às ${SAVED_AT.format(new Date(saved.savedAt))}`}</span> : null}
        </div>
      </div>

      {/* Botões e não âncoras `#…`: um link de fragmento dispara `popstate` e o guarda de alterações por guardar
          mostrava «Descartar alterações?» a quem só queria saltar para a secção. */}
      <nav aria-label="Avançar no construtor" className="mb-5 flex flex-wrap gap-2 print:hidden">
        {([['builder-dados', 'Dados'], ['builder-questoes', 'Questões'], ['builder-regras', 'Regras']] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            className="inline-flex min-h-10 items-center rounded-full border px-4 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
          >
            {label}
          </button>
        ))}
      </nav>

      {hasSummary && (
        <div id="construtor-pendencias" className="mb-6 grid gap-0.5 rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning print:hidden">
          {parts.toSave && <p id="construtor-faltas">{parts.toSave}</p>}
          {parts.toPublish && <p id="construtor-problemas">{parts.toPublish}</p>}
        </div>
      )}
      {blocker && <p id="construtor-estado" className="mb-6 text-sm text-muted-foreground print:hidden">{blocker}</p>}

      {saved && (
        <SavedExamCard
          saved={saved}
          pendingPublication={pendingPublication}
          onResume={() => pendingPublication && void resumeFigurePublication(pendingPublication)}
          onNewExam={() => setConfirm({
            title: 'Começar uma prova nova?',
            description: 'O rascunho atual será limpo. A prova já guardada continua disponível.',
            action: 'Começar nova prova',
            destructive: true,
            run: () => { setDraft(EMPTY_DRAFT); setNotes([]); setFooterPreview(null); trocarOriginais(null); setSaved(null); },
          })}
          saving={saving}
        />
      )}

      <div id="construtor-vista" role="group" aria-label="Vista do construtor" className="mb-4 grid scroll-mt-20 grid-cols-2 gap-1 rounded-lg border bg-muted p-1 lg:hidden print:hidden">
        {([['editar', 'Editar'], ['previsualizar', 'Pré-visualizar']] as const).map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={view === value}
            onClick={() => showView(value)}
            className={cn(
              'min-h-11 rounded-md px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
              view === value ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <div className={cn('grid grid-cols-[minmax(0,1fr)] items-start gap-6', previewCollapsed ? 'lg:grid-cols-[minmax(0,1fr)]' : 'lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]')}>
        <div className={cn('grid grid-cols-[minmax(0,1fr)] gap-4 print:hidden', view !== 'editar' && 'max-lg:hidden')}>
          {donationId !== null && <DonationCard donationId={donationId} donation={donation} reading={reading} ready={ready} onRead={readDonation} />}

          {importOpen && <ExamImporter onExtracted={applyImport} onClose={() => setImportOpen(false)} />}
          <Confirm state={confirm} onClose={() => setConfirm(null)} />

          {notes.length > 0 && <OcrNotesCard notes={notes} onIrParaQuestao={irParaQuestao} onDismiss={() => setNotes([])} />}

          {originais && originais.length > 0 && <OriginalPagesCard originais={originais} pdfs={pdfs} pdfFiles={pdfFiles} relendo={relendo} paginasOriginais={paginasOriginais} onRepetirLeitura={repetirLeitura} onOpenOriginal={setOriginalAberto} />}

          <Dialog open={originalAberto !== null} onOpenChange={(aberto) => { if (!aberto) setOriginalAberto(null); }}>
            <DialogContent className="max-w-3xl">
              <DialogHeader>
                <DialogTitle>{originalAberto?.name}</DialogTitle>
              </DialogHeader>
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

          {footerPreview && <FooterPreviewCard footerPreview={footerPreview} />}

          <EscolaDisciplinaCard ready={ready} schools={schools} schoolId={school?.id} choices={choices} chosenClassId={chosenClassId} subject={subject} subjectOptions={subjectOptions} classOptions={classOptions} admin={admin} onSchool={(value) => set('schoolId', value)} onSubject={(value) => set('subject', value)} onClass={setClassId} terms={terms} termId={termId} onTerm={setTermId} />

          <CabecalhoCard draft={draft} onPatch={patchDraft} subject={subject} />

          <QuestoesCard items={draft.items} onItems={(items) => set('items', items)} distribute={() => set('items', distributeScore(draft.items, 20))} total={total} unscoredCount={unscored(draft.items)} questionCount={draft.items.filter((i) => i.text.trim()).length} problemas={detalhes} onIrParaQuestao={irParaQuestao} onOpenOriginal={abrirOriginal} originalAtivo={!!originais} />

          <RegrasCard draft={draft} onPatch={patchDraft} />
        </div>

        <div className={cn('exam-preview min-w-0 overflow-x-auto lg:sticky lg:top-24', view !== 'previsualizar' && 'max-lg:hidden', previewCollapsed && 'lg:hidden')}>
          <ExamSheet school={school} draft={draft} />
        </div>
      </div>
      {unsavedDialog}
    </div>
  );
}

