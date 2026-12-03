/** Regras de apresentação dos avisos da escola, sem React nem rede: ficam testáveis com `node --test`. */

export type NoticePriority = 'NORMAL' | 'IMPORTANT';
export type NoticeAudience = 'TEACHERS' | 'STUDENTS' | 'BOTH';

export interface Notice {
  id: number;
  institutionId: number;
  institutionName: string;
  title: string;
  body: string;
  audience: NoticeAudience;
  priority: NoticePriority;
  expiresAt: string | null;
  linkUrl: string | null;
  attachmentUrl: string | null;
  attachmentName: string | null;
  createdAt: string;
  read: boolean;
}

export interface MyNotices {
  items: Notice[];
  unread: number;
}

/** Só se abre o que é http ou https: um aviso nunca leva a `javascript:`, `data:` ou outro esquema, mesmo que o servidor falhe. */
export function safeHref(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

/** O domínio da ligação, para a mostrar curta («escola.ao») em vez do endereço inteiro. */
export function linkLabel(url: string | null | undefined): string | null {
  const href = safeHref(url);
  if (!href) return null;
  return new URL(href).hostname.replace(/^www\./, '');
}

/** O texto simples em linhas: as quebras do autor ficam, e nada é interpretado como HTML. */
export function bodyLines(body: string): string[] {
  return body.replace(/\r\n?/g, '\n').split('\n');
}

const ts = (iso: string) => {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? 0 : t;
};

/** Por ler primeiro, os importantes à frente, e o mais recente primeiro dentro de cada grupo. */
export function sortNotices(items: readonly Notice[]): Notice[] {
  const rank = (n: Notice) => (n.read ? 2 : 0) + (n.priority === 'IMPORTANT' ? 0 : 1);
  return [...items].sort((a, b) => rank(a) - rank(b) || ts(b.createdAt) - ts(a.createdAt));
}

/** O aviso que o Início destaca: o importante, por ler e ainda em vigor mais recente. Um só, para não poluir o feed. */
export function highlightedNotice(items: readonly Notice[], now: number = Date.now()): Notice | null {
  const live = items.filter((n) => n.priority === 'IMPORTANT' && !n.read && (!n.expiresAt || ts(n.expiresAt) > now));
  return live.sort((a, b) => ts(b.createdAt) - ts(a.createdAt))[0] ?? null;
}

/** Quantos importantes por ler além do destacado: «+2 avisos». */
export function moreUnreadImportant(items: readonly Notice[], shown: Notice | null): number {
  return items.filter((n) => n.priority === 'IMPORTANT' && !n.read && n.id !== shown?.id).length;
}

export const AUDIENCE_LABEL: Record<NoticeAudience, string> = {
  TEACHERS: 'Professores',
  STUDENTS: 'Alunos',
  BOTH: 'Professores e alunos',
};

/** A validade para o leitor: «até 12/12», ou nada quando não expira. */
export function validityLabel(expiresAt: string | null): string | null {
  if (!expiresAt) return null;
  const t = Date.parse(expiresAt);
  if (Number.isNaN(t)) return null;
  return `Até ${new Date(t).toLocaleDateString('pt-PT', { day: 'numeric', month: 'short' })}`;
}
