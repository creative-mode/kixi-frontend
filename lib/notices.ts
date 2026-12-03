import type { ClassOption, ManagedNotice, NoticeAudience, NoticeDraft, NoticeOptions, NoticeTarget, TargetKind } from '@/types/notices';

/** Regras do ecrã de avisos, sem React: ficam testáveis com `node --test`. Espelham os limites do servidor (o servidor decide). */

export const TITLE_MAX = 120;
export const BODY_MAX = 1000;
export const LINK_MAX = 500;
export const MAX_TARGETS = 20;

export const AUDIENCE_LABEL: Record<NoticeAudience, string> = {
  TEACHERS: 'Professores',
  STUDENTS: 'Alunos',
  BOTH: 'Professores e alunos',
};

export const EMPTY_DRAFT = (institutionId = 0): NoticeDraft => ({
  institutionId, title: '', body: '', audience: 'STUDENTS', priority: 'NORMAL', expiresOn: '', linkUrl: '', attachmentUrl: '', attachmentName: '', targets: [],
});

const MARKUP = /<\s*[/!?a-zA-Z]/;

/** Só http e https: o mesmo critério do servidor, antes de enviar. */
export function isHttpUrl(value: string): boolean {
  if (/\s/.test(value)) return false;
  try {
    const u = new URL(value);
    return (u.protocol === 'http:' || u.protocol === 'https:') && u.hostname !== '' && u.username === '' && u.password === '';
  } catch {
    return false;
  }
}

/** O fim do dia local escolhido, em ISO: um aviso «até 12/12» vale durante todo o dia 12. */
export function endOfDayIso(day: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 23, 59, 0);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** O que impede de enviar o aviso (a mensagem é para quem o escreve), ou `null` se está bem. */
export function draftProblem(d: NoticeDraft, now: Date = new Date()): string | null {
  if (!d.institutionId) return 'Escolha a escola.';
  const title = d.title.trim();
  const body = d.body.trim();
  if (!title) return 'Escreva o título.';
  if (title.length > TITLE_MAX) return `O título não pode passar de ${TITLE_MAX} caracteres.`;
  if (!body) return 'Escreva o texto do aviso.';
  if (body.length > BODY_MAX) return `O texto não pode passar de ${BODY_MAX} caracteres.`;
  if (MARKUP.test(title) || MARKUP.test(body)) return 'O texto é simples: não pode conter HTML.';
  if (d.expiresOn) {
    const end = endOfDayIso(d.expiresOn);
    if (!end || new Date(end).getTime() <= now.getTime()) return 'A validade tem de ser uma data futura.';
  }
  const link = d.linkUrl.trim();
  if (link && (link.length > LINK_MAX || !isHttpUrl(link))) return 'A ligação tem de começar por http:// ou https://.';
  if (d.targets.length > MAX_TARGETS) return `No máximo ${MAX_TARGETS} restrições.`;
  return null;
}

/** O corpo do pedido ao servidor. */
export function toRequest(d: NoticeDraft) {
  return {
    institutionId: d.institutionId,
    title: d.title.trim(),
    body: d.body.trim(),
    audience: d.audience,
    priority: d.priority,
    expiresAt: d.expiresOn ? endOfDayIso(d.expiresOn) : null,
    linkUrl: d.linkUrl.trim() || null,
    attachmentUrl: d.attachmentUrl || null,
    attachmentName: d.attachmentUrl ? d.attachmentName.trim() || null : null,
    targets: d.targets,
  };
}

/** O formulário de edição, a partir do aviso gravado. */
export function draftOf(n: ManagedNotice): NoticeDraft {
  return {
    institutionId: n.institutionId, title: n.title, body: n.body, audience: n.audience, priority: n.priority,
    expiresOn: n.expiresAt ? n.expiresAt.slice(0, 10) : '', linkUrl: n.linkUrl ?? '', attachmentUrl: n.attachmentUrl ?? '',
    attachmentName: n.attachmentName ?? '', targets: n.targets,
  };
}

export const sameTarget = (a: NoticeTarget, b: NoticeTarget) => a.kind === b.kind && a.refId === b.refId;

export function toggleTarget(targets: readonly NoticeTarget[], t: NoticeTarget): NoticeTarget[] {
  return targets.some((x) => sameTarget(x, t)) ? targets.filter((x) => !sameTarget(x, t)) : [...targets, t];
}

const KIND_ORDER: Record<TargetKind, number> = { GRADE: 0, COURSE: 1, CLASS: 2 };

/** «12.ª classe», «Informática», «Turma 12A»: o nome de cada restrição, na ordem classe, curso, turma. */
export function targetLabel(t: NoticeTarget, options: NoticeOptions | null): string {
  if (t.kind === 'GRADE') return `${t.refId}.ª classe`;
  if (t.kind === 'COURSE') return options?.courses.find((c) => c.id === t.refId)?.name ?? 'Curso';
  const klass: ClassOption | undefined = options?.classes.find((c) => c.id === t.refId);
  return klass ? `Turma ${klass.code}` : 'Turma';
}

export function targetsText(targets: readonly NoticeTarget[], options: NoticeOptions | null): string {
  if (targets.length === 0) return 'Toda a escola';
  return [...targets].sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.refId - b.refId).map((t) => targetLabel(t, options)).join(', ');
}

/** «12 de 40 leram»; sem destinatários diz que ninguém o recebe, em vez de 0 de 0. */
export function readText(n: Pick<ManagedNotice, 'recipients' | 'readers'>): string {
  if (n.recipients === 0) return 'Sem destinatários';
  return `${n.readers} de ${n.recipients} ${n.recipients === 1 ? 'leu' : 'leram'}`;
}

export function readPercent(n: Pick<ManagedNotice, 'recipients' | 'readers'>): number {
  return n.recipients === 0 ? 0 : Math.min(100, Math.round((n.readers / n.recipients) * 100));
}

/** O estado do aviso para quem o gere. */
export function stateLabel(n: Pick<ManagedNotice, 'expired'>): 'Ativo' | 'Expirado' {
  return n.expired ? 'Expirado' : 'Ativo';
}

/** A data civil «12/12/2026», no fuso do leitor. */
export function dateText(iso: string | null): string {
  if (!iso) return '';
  const t = Date.parse(iso);
  return Number.isNaN(t) ? '' : new Date(t).toLocaleDateString('pt-PT', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function safeHref(url: string | null | undefined): string | null {
  return url && isHttpUrl(url.trim()) ? url.trim() : null;
}

export function bodyLines(body: string): string[] {
  return body.replace(/\r\n?/g, '\n').split('\n');
}
