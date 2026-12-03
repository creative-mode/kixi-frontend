import type { Audience, LinkItem, MaterialPayload } from '@/types/classwork';

/** Regras do formulário de materiais, sem React: o servidor volta a validar tudo, isto só poupa a viagem. */

export const MAX_FILES = 5;
export const MAX_LINKS = 5;
export const MAX_FILE_MB = 15;
export const MAX_FILE_BYTES = MAX_FILE_MB * 1024 * 1024;
/** O que o seletor de ficheiros oferece; quem decide é o servidor, pelo conteúdo. */
export const FILE_ACCEPT = '.pdf,.docx,.xlsx,.pptx,.odt,.ods,.odp,.jpg,.jpeg,.png,.webp,.gif,.txt,.csv,.md,.mp4,.m4v,.mov,.webm,.mp3';
const FILE_EXT = new Set(FILE_ACCEPT.split(',').map((e) => e.slice(1)));

export const audienceLabel = (audience: Audience, recipients: number): string =>
  audience === 'CLASS' ? 'Turma toda' : recipients === 1 ? '1 aluno' : `${recipients} alunos`;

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
