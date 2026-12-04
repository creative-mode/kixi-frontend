/**
 * A extração do OCR (`POST /api/v1/ocr/extract/exam`) convertida em rascunho do construtor.
 *
 * Pura e sem React: é a fronteira entre o que o OCR acha que leu e o que o professor vai rever,
 * por isso cada decisão aqui está testada. Importar **não persiste nada**: devolve um rascunho e
 * as notas que explicam o que ficou por decidir (disciplina que não existe, cotação em falta…).
 *
 * O tipo que o OCR infere (`dissertativa`, `multipla_escolha`, `verdadeiro_falso`, `composta`) mapeia
 * para o do construtor; as alíneas vêm em `subitems_content`. O gabarito nunca vem do OCR: um
 * verdadeiro/falso fica com as duas opções e nenhuma marcada, para o professor decidir.
 */
import { labelAt, newUid, normalizeSourceItemLabel, trueFalseOptions, type DraftImage, type DraftItem, type DraftOption, type DraftQuestion, type LeafKind } from './draft.ts';
import { KINDS, type ExamDraft } from './schools.ts';
import { mathContentFields, mathNeedsReview, type MathContentBlock, type MathFormula } from '../../student/lib/shared/math-types.ts';

export interface ExtractionOption { option_label?: string | null; option_text?: string | null }
export interface ExtractionSubitem {
  label?: string | null;
  text?: string | null;
  rawText?: string | null;
  cotacao?: number | null;
  type?: string | null;
  confidence?: number | null;
  formulas?: MathFormula[] | null;
  blocks?: MathContentBlock[] | null;
}
export interface ExtractionQuestion {
  number?: string | null;
  text?: string | null;
  rawText?: string | null;
  type?: string | null;
  cotacao?: number | null;
  confidence?: number | null;
  formulas?: MathFormula[] | null;
  blocks?: MathContentBlock[] | null;
  options?: ExtractionOption[] | null;
  subitems?: string[] | null;
  subitems_content?: ExtractionSubitem[] | null;
  groupLayout?: 'lettered' | 'brace' | null;
}
/** A region the OCR found on the page. `region` is `questao_<n>` for a figure, table or formula of question n,
 *  and `cabecalho`/`rodape` for the header and the signature (which are not shown in the builder). */
export interface ExtractionImage {
  region?: string | null;
  description?: string | null;
  kind?: string | null;
  /** The crop as a `data:image/png;base64,...` URL; absent when it could not be cut. */
  data_url?: string | null;
}
export interface ExtractionUnmappedContent {
  pageIndex?: number | null;
  text?: string | null;
  reason?: string | null;
  bbox?: number[] | null;
  zone?: string | null;
}
export interface ExtractionWarning { code?: string | null; field?: string | null; confidence?: number | null; message?: string | null }
export interface ExamExtraction {
  status?: 'success' | 'partial' | 'error' | null;
  errorMessage?: string | null;
  timings?: Record<string, number> | null;
  exam_type?: string | null;
  duration_minutes?: number | null;
  variant?: string | null;
  title?: string | null;
  instructions?: string | null;
  school_year_start?: number | null;
  school_year_end?: number | null;
  class_grade?: string | null;
  course_name?: string | null;
  subject_name?: string | null;
  total_max_score?: number | null;
  needs_review?: boolean | null;
  overall_confidence?: number | null;
  warnings?: ExtractionWarning[] | null;
  questions?: ExtractionQuestion[] | null;
  images_to_upload?: ExtractionImage[] | null;
  unmapped_content?: ExtractionUnmappedContent[] | null;
}

export interface ExtractionContext {
  /** Os nomes das disciplinas da escola escolhida: só nelas se pode classificar a prova. */
  subjects: string[];
}

/** Uma nota para o professor: o que foi lido, o que ficou por decidir. `question`
 *  é o número da questão (ordem de importação) quando o aviso é sobre uma só —
 *  o cartão pinta "Ir para a questão N". `anchor` aponta para um cartão fora das
 *  questões (o rodapé original). */
export interface ImportedNote {
  text: string;
  question?: number;
  anchor?: 'rodape';
}

export interface ImportedDraft {
  /** O que muda no cabeçalho do rascunho. Só leva o que a extração trouxe. */
  patch: Partial<ExamDraft>;
  items: DraftQuestion[];
  /** Notas para o professor: o que foi lido, o que ficou por decidir. */
  notes: ImportedNote[];
  /** Quantas folhas (questões ou alíneas) ficaram marcadas para rever. */
  reviewCount: number;
  /** Source-page footer crop for review only; it is not part of the printable exam. */
  footerPreview?: { dataUrl: string; pageIndex: number | null; text: string[] };
}

/** Abaixo disto o motor não estava seguro e a questão fica marcada para rever. */
export const REVIEW_BELOW = 0.8;

const FIELD_NAMES: Record<string, string> = {
  subjectName: 'a disciplina', subject: 'a disciplina', durationMinutes: 'a duração', title: 'o título',
  examType: 'o tipo de prova', classGrade: 'a classe', variant: 'a série', schoolYear: 'o ano letivo', totalMaxScore: 'a cotação total',
};

const norm = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const SMALL_WORDS = new Set(['e', 'de', 'da', 'do', 'das', 'dos', 'a', 'o', 'em', 'para']);
const initials = (value: string) => norm(value).split(' ').filter((w) => w && !SMALL_WORDS.has(w)).map((w) => w[0]).join('');

/** A disciplina da escola a que o nome extraído corresponde: igual sem acentos nem maiúsculas, ou a sigla
 *  de uma e o nome completo da outra (OGI ↔ Organização e Gestão Industrial). `null` quando nenhuma serve. */
export function matchSubject(extracted: string | null | undefined, subjects: readonly string[]): string | null {
  const wanted = norm(extracted ?? '');
  if (!wanted) return null;
  const exact = subjects.find((s) => norm(s) === wanted);
  if (exact) return exact;
  const compact = wanted.replace(/ /g, '');
  const byAcronym = subjects.find((s) => {
    const own = norm(s).replace(/ /g, '');
    return (compact.length >= 2 && compact.length <= 6 && initials(s) === compact) || (own.length >= 2 && own.length <= 6 && initials(extracted ?? '') === own);
  });
  return byAcronym ?? null;
}

const leafKind = (type: string | null | undefined, fallback: LeafKind): LeafKind => {
  const t = (type ?? '').toLowerCase();
  if (t === 'verdadeiro_falso') return 'true_false';
  if (t === 'multipla_escolha') return 'multiple_choice';
  if (t === 'dissertativa') return 'open';
  return fallback;
};

/** O «( )» que fica no fim de uma afirmação de verdadeiro/falso não faz parte do texto. */
const clean = (text: string | null | undefined) => (text ?? '').replace(/\s*\(\s*\)\s*\.?\s*$/, '').replace(/\s+/g, ' ').trim();

/** Keep the four printed Roman section breaks; flatten other OCR line wraps as before. */
function cleanQuestionText(text: string | null | undefined): string {
  const source = text ?? '';
  const pattern = /(?<![A-Za-z0-9])(VIII|VII|VI|V)\)\s*/gi;
  const markers = [...source.matchAll(pattern)];
  if (markers.map((marker) => marker[1].toUpperCase()).join(',') !== 'V,VI,VII,VIII') return clean(source);

  const prefix = clean(source.slice(0, markers[0].index));
  const sections = markers.map((marker, index) => {
    const start = marker.index! + marker[0].length;
    const end = markers[index + 1]?.index ?? source.length;
    return `${marker[1].toUpperCase()}) ${clean(source.slice(start, end))}`;
  });
  return [prefix, ...sections].filter(Boolean).join('\n');
}

function optionsFrom(raw: ExtractionOption[] | null | undefined): DraftOption[] {
  const used = new Set<string>();
  return (raw ?? [])
    .map((o, i) => ({ label: (o.option_label ?? '').trim().charAt(0).toUpperCase() || labelAt(i), text: (o.option_text ?? '').trim() }))
    .filter((o) => o.text)
    .map((o, i) => {
      // Um rótulo repetido é uma violação de UNIQUE no backend: o segundo recebe o próximo livre.
      let label = o.label;
      for (let n = 0; used.has(label); n += 1) label = labelAt(n);
      used.add(label);
      return { label: label || labelAt(i), text: o.text, correct: false };
    });
}

const points = (cotacao: number | null | undefined): number | '' => (typeof cotacao === 'number' && cotacao > 0 ? cotacao : '');

function itemFrom(sub: ExtractionSubitem, fallback: LeafKind, parentReview: boolean): DraftItem {
  const kind = leafKind(sub.type, fallback);
  const math = mathContentFields({ ...sub, rawText: sub.rawText ?? sub.text ?? '' });
  const confidenceReview = typeof sub.confidence === 'number' && sub.confidence < REVIEW_BELOW;
  const review = parentReview || confidenceReview || mathNeedsReview(math.formulas, math.blocks);
  const sourceLabel = normalizeSourceItemLabel(sub.label);
  return {
    ...(sourceLabel ? { label: sourceLabel } : {}),
    text: clean(sub.text),
    points: points(sub.cotacao),
    kind,
    options: kind === 'true_false' ? trueFalseOptions() : kind === 'multiple_choice' ? [{ label: 'A', text: '', correct: false }, { label: 'B', text: '', correct: false }] : [],
    ...math,
    ...(review ? { review: true } : {}),
  };
}

/** O que a leitura sabe sobre a proveniência de uma questão no original. */
export interface ExtractionOrigin {
  /** Índice 0-based da página original a que tudo o que a extração devolveu pertence («repetir uma página»). */
  sourcePageIndex?: number | null;
}

function questionFrom(q: ExtractionQuestion, warningReview = false, globalReview = false): { question: DraftQuestion; review: number } {
  const type = (q.type ?? '').toLowerCase();
  const math = mathContentFields({ ...q, rawText: q.rawText ?? q.text ?? '' });
  const review = globalReview || warningReview || (typeof q.confidence === 'number' && q.confidence < REVIEW_BELOW) || mathNeedsReview(math.formulas, math.blocks);
  const subs = (q.subitems_content ?? []).filter((s) => clean(s.text));
  const text = cleanQuestionText(q.text);
  // O número impresso sobrevive à revisão: «Repetir esta página» volta a identificar
  // as questões mantenendo o que a prova trazia («7», «7a»), mesmo que o construtor
  // as ordene por outra.
  const sourceNumber = (q.number ?? '').trim() || undefined;

  if (subs.length > 0 && (type === 'verdadeiro_falso' || type === 'composta' || type === 'dissertativa' || type === '')) {
    const fallback: LeafKind = type === 'verdadeiro_falso' ? 'true_false' : 'open';
    const items = subs.map((s) => ({ ...itemFrom(s, fallback, review), uid: newUid() }));
    // alguns subs podem ser undefined? itemFrom devolve DraftItem sempre
    return { question: { text, points: '', options: [], kind: 'group', items, ...(q.groupLayout === 'brace' ? { groupLayout: 'brace' as const } : {}), ...math, ...(review ? { review: true } : {}), ...(sourceNumber ? { sourceNumber } : {}) }, review: items.filter((item) => item.review).length };
  }
  if (type === 'verdadeiro_falso') {
    return { question: { text: clean(q.text) || text, points: points(q.cotacao), options: trueFalseOptions(), kind: 'true_false', ...math, ...(review ? { review: true } : {}), ...(sourceNumber ? { sourceNumber } : {}) }, review: review ? 1 : 0 };
  }
  const options = type === 'multipla_escolha' ? optionsFrom(q.options) : [];
  if (options.length > 0) {
    return { question: { text, points: points(q.cotacao), options, kind: 'multiple_choice', ...math, ...(review ? { review: true } : {}), ...(sourceNumber ? { sourceNumber } : {}) }, review: review ? 1 : 0 };
  }
  return { question: { text, points: points(q.cotacao), options: [], kind: 'open', ...math, ...(review ? { review: true } : {}), ...(sourceNumber ? { sourceNumber } : {}) }, review: review ? 1 : 0 };
}

const FIGURE_NAMES: Record<string, string> = { figure: 'Figura', table: 'Tabela', formula: 'Fórmula' };

/** The figures of one question: the crops the OCR cut out under it, in the order they have on the page. */
function imagesOf(number: string | null | undefined, regions: ExtractionImage[] | null | undefined): DraftImage[] {
  const wanted = (number ?? '').trim();
  if (!wanted) return [];
  return (regions ?? [])
    .filter((r) => r.region === `questao_${wanted}` && typeof r.data_url === 'string' && r.data_url.startsWith('data:image/'))
    .map((r, i) => ({
      dataUrl: r.data_url as string,
      caption: (r.description ?? '').trim() || `${FIGURE_NAMES[r.kind ?? 'figure'] ?? 'Figura'} ${i + 1}`,
      ...(r.kind ? { kind: r.kind } : {}),
    }));
}

/** O que o motor escreve numa opção quando ela é só uma fórmula e não a conseguiu ler. */
const FORMULA_PLACEHOLDER = /^\[\s*f[óo]rmula\s*\]$/i;

/**
 * Liga os recortes de fórmula às opções que o OCR leu como `[fórmula]`: a opção fica sem texto (o marcador
 * nunca chega à folha) e leva o seu recorte ao lado. As opções vêm depois do enunciado, por isso, se houver
 * mais recortes do que opções por preencher, valem os últimos, pela ordem em que estão na página.
 */
export function linkFormulaCrops(question: DraftQuestion, images: DraftImage[]): DraftQuestion {
  const slots = question.options.flatMap((option, i) => (FORMULA_PLACEHOLDER.test(option.text.trim()) ? [i] : []));
  if (slots.length === 0) return images.length > 0 ? { ...question, images } : question;
  const crops = images.filter((image) => image.kind === 'formula');
  const offset = Math.max(0, crops.length - slots.length);
  const used = new Set<DraftImage>();
  const options = question.options.map((option, i) => {
    const slot = slots.indexOf(i);
    if (slot < 0) return option;
    const crop = crops[offset + slot];
    if (crop) used.add(crop);
    return { ...option, text: '', ...(crop ? { image: crop } : {}) };
  });
  const rest = images.filter((image) => !used.has(image));
  return { ...question, options, ...(rest.length > 0 ? { images: rest } : {}) };
}

function examKind(type: string | null | undefined): string | null {
  const t = norm(type ?? '');
  if (!t) return null;
  const hit = (['exame', 'teste', 'trabalho', 'prova'] as const).find((k) => t.includes(k));
  return hit ? KINDS.find((k) => norm(k).startsWith(hit)) ?? null : null;
}

function gradeLabel(grade: string | null | undefined): string | null {
  const g = (grade ?? '').trim();
  if (!g) return null;
  return /^\d+$/.test(g) ? `${g}ª Classe` : g;
}

/**
 * O rascunho a partir da extração. Não toca em nada que a extração não trouxe, e devolve as notas
 * que o ecrã mostra por cima do editor.
 */
export function draftFromExtraction(extraction: ExamExtraction, ctx: ExtractionContext, origin: ExtractionOrigin = {}): ImportedDraft {
  const patch: Partial<ExamDraft> = {};
  const notes: ImportedNote[] = [];
  const nota = (text: string, extra?: Omit<ImportedNote, 'text'>) => notes.push({ text, ...extra });

  const title = (extraction.title ?? '').trim();
  if (title) patch.title = title;
  const kind = examKind(extraction.exam_type);
  if (kind) patch.kind = kind;
  const grade = gradeLabel(extraction.class_grade);
  if (grade) patch.grade = grade;
  if (typeof extraction.duration_minutes === 'number' && extraction.duration_minutes > 0) patch.duration = Math.round(extraction.duration_minutes);
  const variant = (extraction.variant ?? '').trim();
  if (variant) patch.variant = variant;
  if (extraction.school_year_start && extraction.school_year_end) patch.schoolYear = `${extraction.school_year_start}/${extraction.school_year_end}`;
  // «Cotação: de 0 a 20 valores.» do enunciado original não entra: a cotação é calculada a partir das questões.
  // O filtro é mesmo «começa por cotação» (c e ç, a e ã), não qualquer linha que comece por «cot».
  const rules = (extraction.instructions ?? '').split(/\r?\n/).map((r) => r.trim()).filter((r) => r && !/^\s*cota[cç][aã]o\b/i.test(r));
  if (rules.length > 0) patch.rules = rules;

  const name = (extraction.subject_name ?? '').trim();
  const subject = matchSubject(name, ctx.subjects);
  if (subject) patch.subject = subject;
  else if (name) {
    // A disciplina que o rascunho tinha não é a desta prova: deixa-se por escolher em vez de a manter calada.
    patch.subject = '';
    notes.push({ text: `A disciplina «${name}» não existe nesta escola. Escolha-a na lista ou peça a um administrador que a associe à escola.` });
  } else notes.push({ text: 'A prova não indica a disciplina. Escolha-a na lista.' });

  const kept = (extraction.questions ?? []).filter((q) => (q.text ?? '').trim() || (q.subitems_content ?? []).length > 0);
  const warnings = extraction.warnings ?? [];
  const reviewWarningCodes = new Set(['LOW_CONFIDENCE', 'LOW_CONFIDENCE_FORMULA', 'UNRECOGNIZED_FORMULA', 'UNKNOWN_QUESTION_TYPE']);
  const onlyScoringWarning = warnings.length > 0 && warnings.every((warning) => (warning.code ?? '').toUpperCase() === 'NO_COTACAO');
  const globalReview = (extraction.needs_review === true && !onlyScoringWarning) || warnings.some((warning) => {
    const code = (warning.code ?? '').toUpperCase();
    if (code === 'NATIVE_TEXT_GAP') return true;
    if (code !== 'LOW_CONFIDENCE_FORMULA' && code !== 'UNRECOGNIZED_FORMULA') return false;
    return !/^question_[^_]+(?:_|$)/i.test(warning.field ?? '');
  });
  const hasQuestionReviewWarning = (number: string | null | undefined) => {
    if (!number) return false;
    const expected = number.trim();
    return warnings.some((warning) => {
      if (!reviewWarningCodes.has((warning.code ?? '').toUpperCase())) return false;
      const match = (warning.field ?? '').match(/^question_([^_]+)(?:_|$)/i);
      return match?.[1] === expected;
    });
  };
  const built = kept.map((question) => questionFrom(question, hasQuestionReviewWarning(question.number), globalReview));
  // «Repetir esta página»: tudo o que esta leitura parcial devolveu veio de uma página
  // do original, por isso o índice dela acompanha as questões — é o que identifica as
  // questões desta página quando a leitura voltar a ser repetida.
  const items = built.map((b, i) => {
    const withUid: DraftQuestion = { uid: newUid(), ...b.question };
    const question: DraftQuestion = typeof origin.sourcePageIndex === 'number' && origin.sourcePageIndex >= 0
      ? { ...withUid, sourcePageIndex: origin.sourcePageIndex }
      : withUid;
    return linkFormulaCrops(question, imagesOf(kept[i].number, extraction.images_to_upload));
  });
  const footerImage = (extraction.images_to_upload ?? []).find(
    (image) => image.region === 'rodape' && typeof image.data_url === 'string' && image.data_url.startsWith('data:image/'),
  );
  const footerContent = (extraction.unmapped_content ?? []).filter((item) => item.zone === 'rodape' && item.text?.trim());
  if (footerContent.length > 0) {
    notes.push({
      text: `Rodapé separado das questões (página ${(footerContent[0].pageIndex ?? 0) + 1}): ${footerContent.map((item) => item.text!.trim()).join(' · ')}`,
      anchor: 'rodape',
    });
  }
  const figureCount = items.reduce((n, q) => n + (q.images?.length ?? 0), 0);
  const cropOptions = items.reduce((n, q) => n + q.options.filter((o) => o.image).length, 0);
  const reviewCount = built.reduce((n, b) => n + b.review, 0);
  // Números das questões (ordem de importação, a mesma do editor) para os
  // avisos apontarem: "Ir para a questão N".
  const isTF = (q: (typeof items)[number]) => q.kind === 'true_false' || (q.items ?? []).some((i) => i.kind === 'true_false');
  const primeiraQuestao = (pred: (q: (typeof items)[number], i: number) => boolean): number | undefined => {
    const i = items.findIndex(pred);
    return i === -1 ? undefined : i + 1;
  };
  const primeiraRever = primeiraQuestao((_, i) => built[i].review > 0);
  const primeiraTF = primeiraQuestao(isTF);
  const primeiraFigura = primeiraQuestao((q) => (q.images?.length ?? 0) > 0);
  const numeroQuestao = (field: string | null | undefined): number | undefined => {
    const match = (field ?? '').match(/^question_([^_]+)(?:_|$)/i);
    if (!match) return undefined;
    const i = kept.findIndex((q) => (q.number ?? '').trim() === match[1]);
    return i === -1 ? undefined : i + 1;
  };

  if (items.length === 0) nota('Não foi possível ler questões nesta imagem. Tente uma foto mais nítida e de frente, ou escreva as questões à mão.');
  const codes = new Set(warnings.map((w) => (w.code ?? '').toUpperCase()));
  const allUnscored = items.length > 0 && items.every((q) => (q.kind === 'group' ? (q.items ?? []).every((i) => i.points === '') : q.points === ''));
  if (codes.has('NO_COTACAO') || allUnscored) {
    nota('A prova não traz cotação. Use «Distribuir por igual» ou preencha a cotação de cada questão.');
  }
  for (const w of warnings) {
    if ((w.code ?? '').toUpperCase() !== 'LOW_CONFIDENCE' || !w.field) continue;
    if (w.field === 'subjectName' || w.field === 'subject') continue; // já tratada acima
    nota(`O motor ficou inseguro com ${FIELD_NAMES[w.field] ?? `«${w.field}»`}. Confirme-o.`, { question: numeroQuestao(w.field) });
  }
  if (codes.has('IMAGE_QUALITY')) {
    // #263: o próprio pré-processamento já apontou a razão (desfocada, escura, queimada); a
    // mensagem do motor é mais específica do que o genérico "não li questões" acima, por isso
    // substitui-o em vez de se somar a ele.
    const quality = (extraction.warnings ?? []).find((w) => (w.code ?? '').toUpperCase() === 'IMAGE_QUALITY');
    const genericIndex = notes.findIndex((n) => n.text === 'Não foi possível ler questões nesta imagem. Tente uma foto mais nítida e de frente, ou escreva as questões à mão.');
    if (genericIndex !== -1) notes.splice(genericIndex, 1);
    notes.unshift({ text: quality?.message ?? 'A imagem pode estar ilegível. Tente fotografar de novo com mais luz e sem tremer.' });
  }
  if (figureCount > 0) nota(`${figureCount} figura(s), tabela(s) ou fórmula(s) ficaram ligadas às questões. Confirme se cada uma está na questão certa; pode retirá-la.`, { question: primeiraFigura });
  if (cropOptions > 0) nota(`${cropOptions} opção(ões) são só fórmula e vieram como recorte do original: escreva cada uma (botão de fórmula) com o recorte ao lado.`, { question: items.findIndex((q) => q.options.some((o) => o.image)) + 1 });
  if (reviewCount > 0) nota(`${reviewCount} questão(ões) ficaram marcadas «rever»: o texto pode ter erros de leitura.`, { question: primeiraRever });
  if (items.some(isTF)) {
    nota('Marque Verdadeiro ou Falso em cada afirmação: o OCR não adivinha o gabarito.', { question: primeiraTF });
  }
  return {
    patch,
    items,
    notes,
    reviewCount,
    ...(footerImage ? {
      footerPreview: {
        dataUrl: footerImage.data_url as string,
        pageIndex: footerContent[0]?.pageIndex ?? null,
        text: footerContent.map((item) => item.text!.trim()),
      },
    } : {}),
  };
}
