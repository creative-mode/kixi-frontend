/**
 * Materiais e notas que o professor dá à turma (kixi#classwork). Puro e sem React: o que o servidor devolve é lido
 * aqui, e os textos (cotação, tamanho, tipo de ficheiro) saem daqui para o ecrã e para os testes.
 */

export interface MaterialLink { url: string; label: string | null }
export interface MaterialFile { id: number; name: string; mimeType: string; size: number }
export interface MyMaterial {
  id: number;
  subjectId: number;
  subjectName: string;
  title: string;
  note: string | null;
  links: MaterialLink[];
  files: MaterialFile[];
  authorName: string;
  createdAt: string;
}

export type GradeKind = 'TESTE' | 'TRABALHO' | 'PARTICIPACAO' | 'OUTRO';
export interface MyGrade {
  id: number;
  subjectId: number;
  subjectName: string;
  title: string;
  kind: GradeKind;
  score: number;
  maxScore: number;
  weight: number | null;
  percent: number;
  comment: string | null;
  teacherName: string;
  gradedAt: string;
}

const KIND_LABEL: Record<GradeKind, string> = { TESTE: 'Teste', TRABALHO: 'Trabalho', PARTICIPACAO: 'Participação', OUTRO: 'Outro' };
export const kindLabel = (kind: string): string => KIND_LABEL[kind as GradeKind] ?? 'Outro';

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null);
const rec = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

/** Só `http` e `https`: o endereço é do professor, e `javascript:` ou `data:` nunca chegam a um `href`. */
export function safeHref(url: string): string | null {
  try {
    const u = new URL(url);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString() : null;
  } catch {
    return null;
  }
}

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export function parseMaterials(body: unknown): MyMaterial[] {
  if (!Array.isArray(body)) throw new Error('materiais inválidos');
  const out: MyMaterial[] = [];
  for (const raw of body) {
    const r = rec(raw);
    const id = num(r?.id);
    const title = text(r?.title);
    if (!r || id === null || !title) continue;
    const links = (Array.isArray(r.links) ? r.links : []).flatMap((l): MaterialLink[] => {
      const x = rec(l);
      const url = text(x?.url);
      return x && url && safeHref(url) ? [{ url: safeHref(url) as string, label: text(x.label) }] : [];
    });
    const files = (Array.isArray(r.files) ? r.files : []).flatMap((f): MaterialFile[] => {
      const x = rec(f);
      const fid = num(x?.id);
      const name = text(x?.name);
      return x && fid !== null && name ? [{ id: fid, name, mimeType: text(x.mimeType) ?? 'application/octet-stream', size: num(x.size) ?? 0 }] : [];
    });
    out.push({ id, subjectId: num(r.subjectId) ?? 0, subjectName: text(r.subjectName) ?? 'Disciplina', title, note: text(r.note), links, files, authorName: text(r.authorName) ?? 'Professor', createdAt: text(r.createdAt) ?? '' });
  }
  return out;
}

export function parseGrades(body: unknown): MyGrade[] {
  if (!Array.isArray(body)) throw new Error('notas inválidas');
  const out: MyGrade[] = [];
  for (const raw of body) {
    const r = rec(raw);
    const id = num(r?.id);
    const score = num(r?.score);
    const max = num(r?.maxScore);
    const title = text(r?.title);
    if (!r || id === null || score === null || max === null || max <= 0 || !title) continue;
    out.push({
      id, subjectId: num(r.subjectId) ?? 0, subjectName: text(r.subjectName) ?? 'Disciplina', title, kind: (text(r.kind) ?? 'OUTRO') as GradeKind,
      score, maxScore: max, weight: num(r.weight), percent: num(r.percent) ?? Math.round((score / max) * 1000) / 10,
      comment: text(r.gradeComment) ?? text(r.comment), teacherName: text(r.teacherName) ?? 'Professor', gradedAt: text(r.gradedAt) ?? '',
    });
  }
  return out;
}

const pt = new Intl.NumberFormat('pt-PT', { maximumFractionDigits: 2 });
export const formatNumber = (n: number): string => pt.format(n);

/** «7,5 / 10»: a nota na cotação em que foi dada, nunca assumindo /20. */
export const scoreLabel = (score: number, max: number): string => `${formatNumber(score)} / ${formatNumber(max)}`;

/** Acima de 50 % é positiva; é só uma cor, a nota é a que o professor deu. */
export const isPositive = (grade: Pick<MyGrade, 'score' | 'maxScore'>): boolean => grade.score * 2 >= grade.maxScore;

export function sizeLabel(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${formatNumber(Math.round((bytes / (1024 * 1024)) * 10) / 10)} MB`;
}

export type FileKind = 'pdf' | 'doc' | 'folha' | 'apresentacao' | 'imagem' | 'video' | 'audio' | 'texto';
export function fileKind(mime: string): FileKind {
  if (mime === 'application/pdf') return 'pdf';
  if (mime.startsWith('image/')) return 'imagem';
  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('audio/')) return 'audio';
  if (mime.includes('spreadsheet')) return 'folha';
  if (mime.includes('presentation')) return 'apresentacao';
  if (mime.includes('word') || mime.includes('opendocument.text')) return 'doc';
  return 'texto';
}
const FILE_LABEL: Record<FileKind, string> = { pdf: 'PDF', doc: 'Documento', folha: 'Folha de cálculo', apresentacao: 'Apresentação', imagem: 'Imagem', video: 'Vídeo', audio: 'Áudio', texto: 'Texto' };
export const fileKindLabel = (mime: string): string => FILE_LABEL[fileKind(mime)];

export interface SubjectGroup<T> { subjectId: number; subjectName: string; items: T[] }

/** Por disciplina (ordem alfabética), com o mais recente primeiro dentro de cada uma. */
export function groupBySubject<T extends { subjectId: number; subjectName: string }>(items: T[], at: (item: T) => string): SubjectGroup<T>[] {
  const by = new Map<number, SubjectGroup<T>>();
  for (const item of items) {
    const group = by.get(item.subjectId) ?? { subjectId: item.subjectId, subjectName: item.subjectName, items: [] };
    group.items.push(item);
    by.set(item.subjectId, group);
  }
  return [...by.values()]
    .map((g) => ({ ...g, items: [...g.items].sort((a, b) => Date.parse(at(b)) - Date.parse(at(a))) }))
    .sort((a, b) => a.subjectName.localeCompare(b.subjectName, 'pt'));
}

/** A média das notas de uma disciplina, em percentagem das cotações (cada nota pesa o seu peso, ou 1 se não tiver). */
export function averagePercent(grades: Pick<MyGrade, 'percent' | 'weight'>[]): number | null {
  if (grades.length === 0) return null;
  const weighted = grades.reduce((sum, g) => sum + g.percent * (g.weight ?? 1), 0);
  const total = grades.reduce((sum, g) => sum + (g.weight ?? 1), 0);
  return Math.round((weighted / total) * 10) / 10;
}
