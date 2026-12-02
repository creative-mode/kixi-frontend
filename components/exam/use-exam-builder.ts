'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { criarHistorico, desfazer, podeDesfazer, podeRefazer, refazer, registar } from '@/lib/exam/historico';
import { toast } from 'sonner';
import { reportActionError } from '@/lib/notify-session-expired';
import { approveStatement, createManualStatement, getStatementForReview, getStatementFull, listTerms, myInstitutions, publishManualStatement, reviewChoices, setStatementVisible, updateManualStatement, type ReviewChoices, type StatementInput } from '@/app/actions/crud';
import { extractDonation, getDonation, linkDonationStatement } from '@/app/actions/donations';
import type { DonationDetail } from '@/lib/donations/model';
import { fetchCurrentUser } from '@/lib/auth';
import { classChoices, subjectChoices } from '@/lib/exam/curriculum';
import { clearDraft, draftHasContent, EMPTY_DRAFT, loadDraft, saveDraft, type ExamDraft, type School } from '@/lib/exam/schools';
import { listQuestionImages, uploadQuestionImage } from '@/app/actions/media';
import { applyServerIds, applyUpdateIdentities, figuresOf, problemDetails, toRequest, toUpdateRequest, totalScore } from '@/lib/exam/draft';
import { renderPdfPageToImage, pdfPageCount } from '@/lib/exam/pdf';
import { mergePageRetry } from '@/lib/exam/retry';
import { flattenSourcePages, pageAtSources } from '@/lib/exam/sources';
import { streamExamOcr } from '@/lib/exam/ocr-stream';
import { ocrProvenance, termIdFrom } from '@/lib/exam/provenance';
import { missingToSave, readinessParts, saveBlocker } from '@/lib/exam/readiness';
import { draftFromExtraction, type ExamExtraction, type ImportedNote } from '@/lib/exam/extraction';
import type { OriginalPage } from './exam-importer';
import { type ConfirmState } from '@/components/crud/confirm';
import { useUnsavedChanges } from '@/components/crud/use-unsaved-changes';
import type { PendingFigurePublication, SavedExam } from './builder/types';

/** Anexa apenas os recortes ainda ausentes; a ordem e a legenda identificam cada recorte
 *  porque a prova acabou de ser criada e, portanto, não tem imagens pré-existentes. */
async function attachMissingFigures(statementId: number, figures: ReturnType<typeof figuresOf>) {
  if (figures.length === 0) return { failed: 0 };
  const statement = await getStatementFull(statementId);
  if (!statement.ok) return { failed: figures.length };
  const questions = Array.isArray(statement.data.questions) ? statement.data.questions as Record<string, unknown>[] : [];
  const questionIds = new Map(questions
    .filter((question) => question.parentId == null && typeof question.number === 'number' && typeof question.id === 'number')
    .map((question) => [Number(question.number), Number(question.id)]));
  const nextOrder = new Map<number, number>();
  let failed = 0;

  for (const figure of figures) {
    const questionId = questionIds.get(figure.number);
    if (!questionId) { failed += 1; continue; }
    const orderIndex = nextOrder.get(questionId) ?? 0;
    nextOrder.set(questionId, orderIndex + 1);
    const existing = await listQuestionImages(questionId);
    if (!existing.ok) { failed += 1; continue; }
    if (existing.data.some((image) => Number(image.orderIndex) === orderIndex && String(image.caption ?? '') === (figure.caption.trim() || ''))) continue;

    try {
      const blob = await (await fetch(figure.dataUrl)).blob();
      const extension = blob.type === 'image/jpeg' ? 'jpg' : blob.type.split('/')[1] || 'png';
      const file = new File([blob], `questao-${figure.number}-${orderIndex + 1}.${extension}`, { type: blob.type });
      const form = new FormData();
      form.set('file', file);
      form.set('questionId', String(questionId));
      form.set('orderIndex', String(orderIndex));
      form.set('caption', figure.caption);
      const uploaded = await uploadQuestionImage(form);
      if (!uploaded.ok) failed += 1;
    } catch {
      failed += 1;
    }
  }
  return { failed };
}

export function useExamBuilder({ openImport = false, donationId = null }: { openImport?: boolean; donationId?: number | null }) {
  const [schools, setSchools] = useState<School[]>([]);
  const [subjectIds, setSubjectIds] = useState<Record<string, number>>({});
  const [draft, setDraftState] = useState<ExamDraft>(EMPTY_DRAFT);
  /** Desfazer e refazer: toda a alteração do rascunho passa por `setDraft`, que a regista (as seguidas fundem-se). */
  const historico = useRef(criarHistorico<ExamDraft>(EMPTY_DRAFT));
  const setDraft = useCallback((next: ExamDraft | ((d: ExamDraft) => ExamDraft)) => {
    const proximo = typeof next === 'function' ? next(historico.current.presente) : next;
    historico.current = registar(historico.current, proximo, Date.now());
    setDraftState(proximo);
  }, []);
  const desfazerPasso = () => { historico.current = desfazer(historico.current); setDraftState(historico.current.presente); };
  const refazerPasso = () => { historico.current = refazer(historico.current); setDraftState(historico.current.presente); };
  const podeDesfazerPasso = podeDesfazer(historico.current);
  const podeRefazerPasso = podeRefazer(historico.current);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [admin, setAdmin] = useState<boolean | null>(null);
  const [choices, setChoices] = useState<ReviewChoices | null>(null);
  const [classId, setClassId] = useState('');
  const [termId, setTermId] = useState('');
  const [terms, setTerms] = useState<{ value: number; label: string }[]>([]);
  const [importOpen, setImportOpen] = useState(openImport);
  const [notes, setNotes] = useState<ImportedNote[]>([]);
  const [footerPreview, setFooterPreview] = useState<{ dataUrl: string; pageIndex: number | null; text: string[] } | null>(null);
  /** As páginas originais lidas pelo OCR, lado a lado com o rascunho. A posse
   *  dos URLs é daqui: revogam-se ao trocar, ao limpar e ao sair. */
  const [originais, setOriginais] = useState<OriginalPage[] | null>(null);
  const originaisRef = useRef<OriginalPage[] | null>(null);
  const [originalAberto, setOriginalAberto] = useState<OriginalPage | null>(null);
  /** Nº de páginas de cada PDF dos originais (chave = object URL); imagens contam 1. */
  const [pdfs, setPdfs] = useState(new Map<string, number>());
  /** Os PDF reconstituídos dos URLs, para reler uma página sem novo upload do ficheiro. */
  const pdfFiles = useRef(new Map<string, File>());
  /** A página a reler, enquanto corre (chave `${url}#${page}`): uma de cada vez. */
  const [relendo, setRelendo] = useState<string | null>(null);

  function trocarOriginais(next: OriginalPage[] | null) {
    for (const o of originaisRef.current ?? []) URL.revokeObjectURL(o.url);
    originaisRef.current = next;
    pdfFiles.current.clear();
    setPdfs(new Map());
    setOriginais(next);
  }

  useEffect(() => () => {
    for (const o of originaisRef.current ?? []) URL.revokeObjectURL(o.url);
    originaisRef.current = null;
    pdfFiles.current.clear();
  }, []);

  // Conta as páginas de cada PDF dos originais uma vez: sem isto, «Repetir a
  // leitura» não sabe que páginas existem. Imagens não precisam — contam 1.
  useEffect(() => {
    let alive = true;
    for (const o of originais ?? []) {
      if (o.kind !== 'pdf' || pdfs.has(o.url)) continue;
      void (async () => {
        try {
          const blob = await (await fetch(o.url)).blob();
          const f = new File([blob], o.name, { type: 'application/pdf' });
          pdfFiles.current.set(o.url, f);
          const n = await pdfPageCount(f);
          if (alive && n != null) setPdfs((cur) => (cur.get(o.url) === n ? cur : new Map(cur).set(o.url, n)));
        } catch {
          // Sem PDF legível fica sem painel de páginas; o cartão continua a abrir no dialog.
        }
      })();
    }
    return () => { alive = false; };
  }, [originais, pdfs]);
  const [saved, setSaved] = useState<SavedExam | null>(null);
  const [pendingPublication, setPendingPublication] = useState<PendingFigurePublication | null>(null);
  const [donation, setDonation] = useState<DonationDetail | null>(null);
  const [reading, setReading] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const draftDecisionPending = useRef(false);
  const builderDirty = ready && draftHasContent(draft) && (saved === null || saved.snapshot !== JSON.stringify(draft));
  const { dialog: unsavedDialog } = useUnsavedChanges(builderDirty, 'O rascunho local volta na próxima visita, mas as alterações ainda não foram publicadas.');

  // As escolas vêm do backend: só aquelas a que o professor está afiliado (o administrador vê todas).
  useEffect(() => {
    // O construtor abre sempre limpo (#362). O rascunho em localStorage já não entra
    // sozinho: um professor que voltasse para montar outra prova encontrava o
    // formulário preenchido com a prova anterior, de outra escola ou de há semanas,
    // sem o ter pedido. Se houver trabalho por guardar, pergunta-se — e só nesse caso.
    const anterior = loadDraft();
    const continueDraft = () => {
      setDraft(anterior);
      if (anterior.savedStatementId) {
        setSaved({
          id: anterior.savedStatementId,
          title: anterior.title.trim() || 'Prova guardada',
          published: anterior.savedPublished === true,
          snapshot: JSON.stringify(anterior),
          savedAt: anterior.savedAt ?? new Date().toISOString(),
        });
      }
    };
    const hasDraft = draftHasContent(anterior);
    let task: number | undefined;
    if (hasDraft) {
      draftDecisionPending.current = true;
      task = window.setTimeout(() => setConfirm({
          title: 'Continuar o rascunho?',
          description: 'Há um rascunho guardado localmente. Pode retomá-lo ou começar do zero. Começar do zero descarta definitivamente este rascunho local; a prova já guardada continua disponível.',
          action: 'Continuar rascunho',
          cancelLabel: 'Começar do zero',
          requireChoice: true,
          onCancel: () => { clearDraft(); draftDecisionPending.current = false; },
          run: () => { continueDraft(); draftDecisionPending.current = false; },
        }), 0);
    } else clearDraft();
    // Os trimestres são opcionais: se não carregarem, a prova guarda-se sem trimestre, como antes.
    listTerms().then((r) => { if (r.ok) setTerms(r.data); });
    myInstitutions().then((res) => {
      if (!res.ok) reportActionError(res.error);
      else setSchools(res.data.map((i) => ({ id: String(i.id), name: i.name, logo: i.logo ?? '', subjects: [] })));
      setReady(true);
    });
    return () => { if (task !== undefined) window.clearTimeout(task); };
  }, [setDraft]);
  // Um rascunho vazio não se guarda: assim «começar do zero» deixa a chave mesmo
  // limpa, em vez de a reescrever vazia no instante a seguir ao aviso.
  useEffect(() => {
    if (!ready || draftDecisionPending.current) return;
    if (draftHasContent(draft)) saveDraft(draft);
    else clearDraft();
  }, [confirm, draft, ready]);
  // Uma doação aberta no construtor: os dados dela, para o administrador ver de onde vem a prova.
  useEffect(() => {
    if (donationId === null) return;
    getDonation(donationId).then((res) => (res.ok ? setDonation(res.data) : reportActionError(res.error)));
  }, [donationId]);
  // #763: quando a doação já está ligada a uma escola, o construtor abre nessa
  // escola — desde que esteja entre as que este administrador pode usar. Uma
  // escolha já feita no rascunho não é substituída.
  useEffect(() => {
    const linked = donation?.institutionId;
    if (linked == null || !ready) return;
    setDraft((current) => {
      if (current.schoolId) return current;
      if (!schools.some((option) => option.id === String(linked))) return current;
      return { ...current, schoolId: String(linked) };
    });
  }, [donation, ready, schools, setDraft]);
  useEffect(() => { fetchCurrentUser().then((u) => setAdmin(!!u?.roles.includes('ADMIN'))); }, []);

  const school = useMemo(() => schools.find((s) => s.id === draft.schoolId) ?? schools[0], [schools, draft.schoolId]);
  const schoolId = school?.id;
  const set = <K extends keyof ExamDraft>(k: K, v: ExamDraft[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const patchDraft = (patch: Partial<ExamDraft>) => setDraft((d) => ({ ...d, ...patch }));

  // Escola → turmas da escola (ao professor, as que lhe estão atribuídas) → disciplinas do currículo do
  // curso dessas turmas (ao professor, as que dá). O backend recusa o resto ("A teacher must choose the class they teach").
  useEffect(() => {
    if (!schoolId || admin == null) return;
    let alive = true;
    reviewChoices(Number(schoolId), !admin).then((r) => {
      if (!alive) return;
      if (!r.ok) return void reportActionError(r.error);
      setChoices(r.data);
      setSubjectIds(Object.fromEntries(r.data.subjects.map((x) => [x.label, x.value])));
      // O OCR só acerta o nome da disciplina se ela estiver entre as da escola.
      setSchools((all) => all.map((x) => (x.id === schoolId ? { ...x, subjects: r.data.subjects.map((y) => y.label) } : x)));
      setDraft((d) => (d.subject && !r.data.subjects.some((y) => y.label === d.subject) ? { ...d, subject: '' } : d));
    });
    return () => { alive = false; };
  }, [schoolId, admin, setDraft]);

  // Só as disciplinas do currículo da turma escolhida (ou de qualquer turma, enquanto não há turma).
  const subjectOptions = choices ? subjectChoices(choices, classId ? Number(classId) : null) : [];
  // Trocar a turma por uma que não dá a disciplina escolhida deixa-a como não escolhida (deriva-se, não se limpa num efeito):
  // assim nunca se grava um par turma+disciplina que o servidor recusa.
  const subject = !choices || subjectOptions.some((o) => o.label === draft.subject) ? draft.subject : '';
  const subjectId = subject ? subjectIds[subject] : undefined;
  const classOptions = choices ? classChoices(choices, subjectId) : [];
  // Uma turma escolhida que deixou de servir (outra escola ou disciplina) conta como não escolhida:
  // deriva-se em vez de se limpar num efeito, e o select volta a "Escolher…" porque o valor não existe.
  const chosenClassId = classOptions.some((c) => String(c.value) === classId) ? classId : '';
  const classChosen = admin === true || chosenClassId !== '';

  /**
   * `true` publica a prova, `false` deixa-a guardada à espera.
   *
   * Publicar é create → approve → visible, e a ordem não é um detalhe: o passo do
   * meio é o gate, e publicar só por visibility punha a prova à vista dos alunos
   * sem nunca o ter corrido. Se o gate chumbar a prova fica criada e oculta, e a
   * mensagem do servidor — que nomeia as questões em falta — aparece no ecrã.
   */
  async function save(publish: boolean) {
    if (!school || !subject || pendingPublication) return;
    setSaving(true);
    const payload = {
      institutionId: Number(school.id),
      subjectId: subjectIds[subject],
      // A turma é o único âmbito que o cliente nomeia; o curso vem dela.
      // O ano letivo também: sem ele a prova não entra em nenhum ranking.
      ...(chosenClassId ? (() => {
        const chosen = classOptions.find((c) => String(c.value) === chosenClassId);
        return { classId: Number(chosenClassId), courseId: chosen?.courseId ?? null, schoolYearId: chosen?.schoolYearId ?? null };
      })() : {}),
      title: draft.title.trim() || `${draft.kind} – ${subject}`,
      examType: draft.kind,
      ...(draft.duration !== '' ? { durationMinutes: draft.duration } : {}),
      ...(draft.variant.trim() ? { variant: draft.variant.trim() } : {}),
      instructions: draft.rules.filter(Boolean).join('\n') || null,
      // O trimestre escolhido e, se a prova veio do OCR, o id da leitura e a confiança (kixi#648): o enunciado fica `source=ocr`.
      ...(termIdFrom(termId) !== null ? { termId: termIdFrom(termId) } : {}),
      ...ocrProvenance(draft),
      // O gabarito viaja no próprio pedido: `ManualStatementRequest.Option.correct` é
      // honrado na criação, por isso marcar a resposta certa não custa um segundo pedido.
      questions: toRequest(draft.items),
    };
    const figures = figuresOf(draft.items);
    if (saved) {
      const chosen = chosenClassId ? classOptions.find((option) => String(option.value) === chosenClassId) : undefined;
      const statement: StatementInput = {
        institutionId: Number(school.id),
        subjectId: subjectIds[subject],
        title: payload.title,
        examType: draft.kind,
        durationMinutes: draft.duration === '' ? null : Number(draft.duration),
        variant: draft.variant.trim() || null,
        instructions: draft.rules.filter(Boolean).join('\n') || null,
        totalMaxScore: totalScore(draft.items),
        schoolYearId: chosen?.schoolYearId ?? null,
        termId: termIdFrom(termId),
        classId: chosenClassId ? Number(chosenClassId) : null,
        courseId: chosen?.courseId ?? null,
      };
      const updated = await updateManualStatement(saved.id, statement, toUpdateRequest(draft.items), saved.published);
      setSaving(false);
      if (!updated.ok) return toast.error(updated.error);
      const identifiedDraft = applyUpdateIdentities(draft, updated.data.identities);
      setDraft(identifiedDraft);
      if (updated.data.failed.length > 0) {
        toast.error(`A prova ficou parcialmente guardada. ${updated.data.failed[0]} As alterações continuam no rascunho; tente guardar novamente.`);
        return;
      }

      const savedAt = new Date().toISOString();
      const shouldPublish = publish || saved.published;
      const savedDraft = {
        ...identifiedDraft,
        savedStatementId: saved.id,
        savedAt,
        savedPublished: false,
      };
      const updatedExam: SavedExam = {
        ...saved,
        title: statement.title,
        published: false,
        snapshot: JSON.stringify(savedDraft),
        savedAt,
      };
      setDraft(savedDraft);
      setSaved(updatedExam);
      if (figures.length > 0) {
        const pending = { ...updatedExam, figures, publish: shouldPublish };
        setPendingPublication(pending);
        await resumeFigurePublication(pending);
        return;
      }
      if (shouldPublish) {
        const approved = await approveStatement(saved.id);
        if (!approved.ok) return toast.error(`Prova guardada, mas não publicada: ${approved.error}`);
        const visible = await setStatementVisible(saved.id, true);
        if (!visible.ok) return toast.error(`Prova aprovada, mas continua oculta: ${visible.error}`);
      }
      const completedDraft = { ...savedDraft, savedPublished: shouldPublish };
      setDraft(completedDraft);
      setSaved({ ...updatedExam, published: shouldPublish, snapshot: JSON.stringify(completedDraft) });
      toast.success(shouldPublish ? 'Prova atualizada e publicada.' : 'Prova guardada. Fica oculta até a publicar.');
      return;
    }

    // Com imagens OCR, primeiro cria-se sempre um registo oculto. O caminho de publicação
    // só é autorizado depois de confirmar todos os recortes no servidor.
    const res = publish && figures.length === 0
      ? await publishManualStatement(payload)
      : await createManualStatement({ ...payload, visible: false });
    setSaving(false);
    if (!res.ok) return reportActionError(res.error);
    const id = Number(res.data.id);
    const savedAt = new Date().toISOString();
    const full = await getStatementForReview(id);
    const savedDraft = {
      ...(full.ok ? applyServerIds(draft, full.data) : draft),
      savedStatementId: id,
      savedAt,
      savedPublished: publish && figures.length === 0,
    };
    if (!full.ok) toast.error(`A prova foi guardada, mas não foi possível carregar os ids para futuras alterações: ${full.error}`);
    setDraft(savedDraft);
    const savedExam: SavedExam = {
      id,
      title: String(res.data.title ?? payload.title),
      published: publish && figures.length === 0,
      snapshot: JSON.stringify(savedDraft),
      savedAt,
    };
    setSaved(savedExam);
    const pending = figures.length > 0 ? { ...savedExam, published: false, figures, publish } : null;
    if (pending) setPendingPublication(pending);
    // A prova nasceu de uma doação: liga-as, e a doação passa a «convertida». Falhar aqui não
    // desfaz a prova (já existe); avisa-se para a ligação se refazer na doação.
    if (donationId !== null) {
      const linked = await linkDonationStatement(donationId, Number(res.data.id));
      if (linked.ok) setDonation(linked.data);
      else toast.error(`A prova ficou criada, mas não ficou ligada à doação: ${linked.error}`);
    }
    if (pending) {
      await resumeFigurePublication(pending);
      return;
    }
    toast.success(publish ? 'Prova publicada. Os alunos já a podem simular.' : 'Prova guardada. Fica oculta até a publicar.');
  }

  async function resumeFigurePublication(pending: PendingFigurePublication) {
    setSaving(true);
    const result = await attachMissingFigures(pending.id, pending.figures);
    if (result.failed > 0) {
      setSaving(false);
      setPendingPublication(pending);
      setSaved({ ...pending, published: false });
      toast.error(`${result.failed} recorte(s) não foram anexados. A prova continua oculta; tente novamente para retomar.`);
      return;
    }
    if (pending.publish) {
      const approved = await approveStatement(pending.id);
      if (!approved.ok) {
        setSaving(false);
        setPendingPublication(pending);
        toast.error(`Os recortes foram anexados, mas a aprovação falhou: ${approved.error}`);
        return;
      }
      const visible = await setStatementVisible(pending.id, true);
      if (!visible.ok) {
        setSaving(false);
        setPendingPublication(pending);
        toast.error(`A prova foi aprovada, mas continua oculta: ${visible.error}`);
        return;
      }
      setSaved({ ...pending, published: true });
      toast.success('Prova publicada. Os alunos já a podem simular.');
    } else {
      setSaved({ ...pending, published: false });
      toast.success('Prova guardada com todos os recortes. Continua oculta até a publicar.');
    }
    setPendingPublication(null);
    setSaving(false);
  }

  /**
   * O que o OCR leu vira rascunho. Não se guarda nada: o professor corrige aqui e só depois grava.
   * Substituir um rascunho com conteúdo pede confirmação, porque o OCR trocava tudo de uma vez.
   */
  function commitImport(extraction: ExamExtraction, names: string, originals?: OriginalPage[], meta?: { requestId: string }): boolean {
    const imported = draftFromExtraction(extraction, { subjects: school?.subjects ?? [] });
    if (imported.items.length === 0) {
      setNotes(imported.notes);
      setFooterPreview(imported.footerPreview ?? null);
      trocarOriginais(originals ?? null);
      toast.error('Não foi possível ler questões nesta imagem.');
      return false;
    }
    // A proveniência da leitura (kixi#648): o id do pedido OCR e a confiança global seguem no pedido ao guardar. Uma nova
    // leitura substitui a anterior, e sem id válido o rascunho não leva proveniência nenhuma.
    const provenance = ocrProvenance({ ocrRequestId: meta?.requestId, ocrConfidence: extraction.overall_confidence ?? undefined });
    setDraft((d) => ({ ...d, ...imported.patch, ocrRequestId: provenance.ocrRequestId, ocrConfidence: provenance.ocrConfidence, items: imported.items }));
    setNotes(imported.notes);
    setFooterPreview(imported.footerPreview ?? null);
    trocarOriginais(originals ?? null);
    setSaved(null);
    setImportOpen(false);
    toast.success(`Prova lida (${names}): ${imported.items.length} questões. Reveja o que o OCR percebeu.`);
    return true;
  }

  function applyImport(extraction: ExamExtraction, names: string, originals?: OriginalPage[], meta?: { requestId: string }): boolean {
    // O OCR substitui o cabeçalho inteiro, por isso também se confirma quando só
    // escola, disciplina ou duração foram preenchidas.
    if (draftHasContent(draft)) {
      setConfirm({
        title: 'Substituir o rascunho?',
        description: 'Importar substitui as questões e o cabeçalho que já escreveu.',
        action: 'Importar e substituir',
        destructive: true,
        run: () => { commitImport(extraction, names, originals, meta); },
      });
      return false;
    }
    return commitImport(extraction, names, originals, meta);
  }

  /** Leva à questão indicada (as notas dizem «Ir para a questão N», as pendências
   *  «Rever a questão N»): faz scroll e entrega o foco, para rato, teclado e leitor
   *  de ecrã. Com `label` (uma alínea, ex.: `a`), o foco vai ao controlo da alínea,
   *  não ao fieldset inteiro. */
  function irParaQuestao(n: number, label?: string) {
    const alvo = document.getElementById(`questao-${n}`);
    if (!alvo) {
      toast.error(`A questão ${n} já não está nesta posição. Procure-a pelo número no editor.`);
      return;
    }
    alvo.scrollIntoView({ behavior: 'smooth', block: 'start' });
    window.setTimeout(() => {
      const leaf = label ? alvo.querySelector<HTMLElement>(`[data-leaf="${n}${label}"]`) : null;
      const controlo = leaf?.querySelector<HTMLElement>('textarea, input, select, button, [role="textbox"]');
      if (controlo) { controlo.focus({ preventScroll: true }); return; }
      (alvo as HTMLElement).focus({ preventScroll: true });
    }, 350);
  }

  /** «Repetir a leitura» de uma página de PDF do original: renderiza a página, lê-a
   *  de novo e troca, no rascunho, as questões que vieram dela. O resto do rascunho
   *  fica como estava — é a correção local, sem ler a prova outra vez. */
  async function repetirLeitura(o: OriginalPage, page: number, pageIndex: number) {
    if (relendo) return;
    setRelendo(`${o.url}#${page}`);
    try {
      const f = pdfFiles.current.get(o.url) ?? null;
      if (!f) { toast.error(`Não foi possível abrir «${o.name}» para reler a página ${page}.`); return; }
      const image = await renderPdfPageToImage(f, page);
      if (!image) { toast.error(`Não foi possível renderizar a página ${page} de «${o.name}».`); return; }
      const form = new FormData();
      form.append('files', image, image.name);
      const extraction = await streamExamOcr(form, { onUploadProgress: () => undefined, onEvent: () => undefined });
      const imported = draftFromExtraction(extraction, { subjects: school?.subjects ?? [] }, { sourcePageIndex: pageIndex });
      if (imported.items.length === 0) {
        toast.error(`A página ${page} de «${o.name}» não rendeu questões. Nada mudou.`);
        return;
      }
      const merged = mergePageRetry(draft.items, imported.items, pageIndex);
      if (merged.ambiguous) {
        const message = `As questões da página ${page} não puderam ser localizadas no rascunho. Acrescentar as ${imported.items.length} que o OCR leu ao fim da prova?`;
        if (!window.confirm(message)) return;
        setDraft((d) => ({ ...d, items: [...d.items, ...imported.items] }));
      } else {
        setDraft((d) => ({ ...d, items: merged.items }));
      }
      // As notas desta leitura entram sem repetir o que o rascunho já mostrava.
      setNotes((cur) => [...cur, ...imported.notes.filter((n) => !cur.some((c) => c.text === n.text))]);
      setSaved(null);
      toast.success(`Página ${page} relida: ${merged.ambiguous ? imported.items.length : merged.added} questão(ões) no lugar de ${merged.replaced}.`);
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : 'A releitura da página falhou.');
    } finally {
      setRelendo(null);
    }
  }

  /** Abre o original de onde uma questão saiu (a página ao índice global da leitura). */
  function abrirOriginal(pageIndex: number) {
    const list = originais ?? [];
    const alvo = pageAtSources((i) => (list[i]?.kind === 'image' ? 1 : pdfs.get(list[i].url) ?? 1), list.length, pageIndex);
    if (!alvo) {
      toast.error('A página deste original já não está entre as páginas lidas.');
      return;
    }
    setOriginalAberto(list[alvo.sourceIndex]);
  }

  /** O OCR sobre os ficheiros da doação: o mesmo caminho do importador, sem ficheiros novos. */
  async function readDonation() {
    if (donationId === null) return;
    setReading(true);
    const res = await extractDonation(donationId);
    setReading(false);
    if (!res.ok) return void reportActionError(res.error);
    applyImport(res.data, donation?.reference ?? `doação ${donationId}`);
  }

  /** Problemas com destino: cada linha tem as questões/alíneas que a explicam. */
  const detalhes = problemDetails(draft.items);
  const problemas = detalhes.map((d) => d.message);
  const total = totalScore(draft.items);
  /** Páginas por original, na ordem global da leitura (índice 0-based): imagens
   *  contam 1; um PDF conta o que já foi apurado (até lá, 1). */
  const contagens = originais?.map((o) => (o.kind === 'image' ? 1 : pdfs.get(o.url) ?? 1)) ?? [];
  const paginasOriginais = flattenSourcePages(originais ?? [], contagens);
  const ready2print = !!school && !!subject && draft.items.some((i) => i.text.trim());
  const canSave = ready2print && classChosen;
  /** O motivo dos botões desativados, em texto: um `title` não chega a quem usa toque ou teclado. */
  const parts = readinessParts(
    missingToSave({ hasSchool: !!school, hasSubject: !!subject, hasClass: classChosen, hasQuestion: draft.items.some((i) => i.text.trim()) }),
    problemas.length,
  );
  const changedSinceSave = saved !== null && saved.snapshot !== JSON.stringify(draft);
  const unchangedSinceSave = saved !== null && !changedSinceSave;
  const toSave = canSave && !saving && !unchangedSinceSave && pendingPublication === null;
  /** Quando não é por falta de dados: a gravar, já guardada ou a publicação por retomar. */
  const blocker = saveBlocker({ saving, unchangedSinceSave, pendingPublication: pendingPublication !== null });
  const hasSummary = parts.toSave !== null || parts.toPublish !== null;
  // Cada botão aponta só para o que o explica: «Guardar» ativo não deve ler os problemas que só travam «Publicar».
  const describeSave = [parts.toSave && 'construtor-faltas', blocker && 'construtor-estado'].filter(Boolean).join(' ') || undefined;
  const describePublish = [parts.toSave && 'construtor-faltas', parts.toPublish && 'construtor-problemas', blocker && 'construtor-estado'].filter(Boolean).join(' ') || undefined;

  return {
    desfazerPasso,
    refazerPasso,
    podeDesfazerPasso,
    podeRefazerPasso,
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
    schoolId,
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
  };
}
