import type { AssessmentKind, AssessmentPayload, Assessment, Audience, GradeEntry, LinkItem, MaterialPayload } from '@/types/classwork';

/** Regras do formulário de materiais e notas, sem React: o servidor volta a validar tudo, isto só poupa a viagem. */

export const MAX_FILES = 5;
export const MAX_LINKS = 5;
export const MAX_FILE_MB = 15;
export const MAX_FILE_BYTES = MAX_FILE_MB * 1024 * 1024;
/** O que o seletor de ficheiros oferece; quem decide é o servidor, pelo conteúdo. */
export const FILE_ACCEPT = '.pdf,.docx,.xlsx,.pptx,.odt,.ods,.odp,.jpg,.jpeg,.png,.webp,.gif,.txt,.csv,.md,.mp4,.m4v,.mov,.webm,.mp3';
const FILE_EXT = new Set(FILE_ACCEPT.split(',').map((e) => e.slice(1)));

export const KIND_OPTIONS: { value: AssessmentKind; label: string }[] = [
  { value: 'TESTE', label: 'Teste' },
  { value: 'TRABALHO', label: 'Trabalho' },
  { value: 'PARTICIPACAO', label: 'Participação' },
  { value: 'OUTRO', label: 'Outro' },
];
export const kindLabel = (kind: string): string => KIND_OPTIONS.find((k) => k.value === kind)?.label ?? 'Outro';
export const audienceLabel = (audience: Audience, recipients: number): string =>
  audience === 'CLASS' ? 'Turma toda' : recipients === 1 ? '1 aluno' : `${recipients} alunos`;

const pt = new Intl.NumberFormat('pt-PT', { maximumFractionDigits: 2 });
export const formatNumber = (n: number): string => pt.format(n);
export const scoreText = (score: number, max: number): string => `${formatNumber(score)} / ${formatNumber(max)}`;

/** «7,5» ou «7.5» → 7.5; vazio ou inválido → null. Máximo de duas casas, como o servidor. */
export function parseScore(text: string): number | null {
  const t = text.trim().replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

export function isHttpUrl(value: string): boolean {
  try {
    const u = new URL(value.trim());
    return (u.protocol === 'http:' || u.protocol === 'https:') && !u.username && !u.password && value.trim().length <= 500;
  } catch {
    return false;
  }
}

/** `null` quando o ficheiro pode seguir; senão a frase para o professor. */
export function fileProblem(name: string, size: number): string | null {
  const ext = name.includes('.') ? name.slice(name.lastIndexOf('.') + 1).toLowerCase() : '';
  if (!FILE_EXT.has(ext)) return `«${name}»: este tipo de ficheiro não é aceite. Use PDF, Word, Excel, PowerPoint, imagem, texto, áudio ou vídeo.`;
  if (size === 0) return `«${name}» está vazio.`;
  if (size > MAX_FILE_BYTES) return `«${name}» passa dos ${MAX_FILE_MB} MB.`;
  return null;
}

export interface MaterialForm {
  assignmentId: number | null;
  title: string;
  note: string;
  audience: Audience;
  studentIds: number[];
  links: { url: string; label: string }[];
  fileIds: number[];
}

export function materialProblem(form: MaterialForm): string | null {
  if (!form.assignmentId) return 'Escolha a turma e a disciplina.';
  if (!form.title.trim()) return 'Dê um título ao material.';
  if (form.title.trim().length > 160) return 'O título passa dos 160 caracteres.';
  if (form.note.trim().length > 1000) return 'A nota passa dos 1000 caracteres.';
  if (form.audience === 'STUDENTS' && form.studentIds.length === 0) return 'Escolha pelo menos um aluno, ou partilhe com a turma toda.';
  const links = form.links.filter((l) => l.url.trim());
  if (links.some((l) => !isHttpUrl(l.url))) return 'Os links têm de começar por http:// ou https://.';
  if (!form.note.trim() && links.length === 0 && form.fileIds.length === 0) return 'Junte um ficheiro, um link ou uma nota.';
  return null;
}

export function materialPayload(form: MaterialForm): MaterialPayload {
  const links: LinkItem[] = form.links.filter((l) => l.url.trim()).map((l) => ({ url: l.url.trim(), label: l.label.trim() || null }));
  return {
    assignmentId: Number(form.assignmentId), title: form.title.trim(), note: form.note.trim() || null, audience: form.audience,
    studentIds: form.audience === 'STUDENTS' ? form.studentIds : [], links, fileIds: form.fileIds,
  };
}

export interface AssessmentForm {
  assignmentId: number | null;
  title: string;
  kind: AssessmentKind;
  maxScore: string;
  weight: string;
  comment: string;
  audience: Audience;
  /** Nota igual para a turma toda (só audience CLASS). */
  sameScore: string;
  /** Nota e comentário por aluno, por texto, tal como se escreve. */
  rows: Record<number, { score: string; comment: string }>;
}

export function assessmentProblem(form: AssessmentForm, studentIds: number[]): string | null {
  if (!form.assignmentId) return 'Escolha a turma e a disciplina.';
  if (!form.title.trim()) return 'Dê um título à avaliação.';
  const max = parseScore(form.maxScore);
  if (max === null || max <= 0 || max > 1000) return 'A cotação máxima tem de ser um número entre 0,01 e 1000.';
  if (form.weight.trim()) {
    const w = parseScore(form.weight);
    if (w === null || w <= 0 || w > 100) return 'O peso é uma percentagem entre 0,01 e 100.';
  }
  if (form.audience === 'CLASS' && form.sameScore.trim()) {
    const s = parseScore(form.sameScore);
    if (s === null || s > max) return `A nota da turma tem de estar entre 0 e ${formatNumber(max)}.`;
  }
  let graded = form.audience === 'CLASS' && form.sameScore.trim() ? studentIds.length : 0;
  for (const id of studentIds) {
    const row = form.rows[id];
    if (!row || !row.score.trim()) continue;
    const s = parseScore(row.score);
    if (s === null || s > max) return `Há uma nota fora do intervalo 0 a ${formatNumber(max)}.`;
    if (!(form.audience === 'CLASS' && form.sameScore.trim())) graded += 1;
  }
  if (graded === 0) return form.audience === 'CLASS' ? 'Indique a nota da turma ou a de pelo menos um aluno.' : 'Dê nota a pelo menos um aluno.';
  return null;
}

/** O pedido: as linhas escritas vão como notas individuais (excepções, na turma toda); apagar uma nota já lançada é `removeAccountIds`. */
export function assessmentPayload(form: AssessmentForm, studentIds: number[], previous: Assessment | null = null): AssessmentPayload {
  const grades: GradeEntry[] = [];
  const removed: number[] = [];
  const collective = form.audience === 'CLASS' && form.sameScore.trim() !== '';
  for (const id of studentIds) {
    const row = form.rows[id];
    const score = row && row.score.trim() ? parseScore(row.score) : null;
    if (score === null) {
      if (previous?.grades.some((g) => g.accountId === id)) removed.push(id);
      continue;
    }
    grades.push({ accountId: id, score, comment: row.comment.trim() || null });
  }
  return {
    assignmentId: Number(form.assignmentId), title: form.title.trim(), kind: form.kind, maxScore: parseScore(form.maxScore) as number,
    weight: form.weight.trim() ? parseScore(form.weight) : null, comment: form.comment.trim() || null, audience: form.audience,
    sameScore: collective && !previous ? parseScore(form.sameScore) : null, grades, removeAccountIds: removed,
  };
}

/** Preenche as linhas de uma avaliação já lançada, para a editar. */
export function rowsOf(assessment: Assessment): AssessmentForm['rows'] {
  return Object.fromEntries(assessment.grades.map((g) => [g.accountId, { score: String(g.score).replace('.', ','), comment: g.comment ?? '' }]));
}

/** Escreve a mesma nota em todas as linhas ainda vazias (o «lote» da turma). */
export function fillEmpty(rows: AssessmentForm['rows'], studentIds: number[], score: string): AssessmentForm['rows'] {
  const next = { ...rows };
  for (const id of studentIds) if (!next[id]?.score.trim()) next[id] = { score, comment: next[id]?.comment ?? '' };
  return next;
}
