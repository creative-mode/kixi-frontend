/** As regras da conversa da página do post (#/post/[id]), sem React nem servidor: ordem, junção de páginas, comentários
 *  novos e o deep link `#comentario-ID`. Vivem aqui para se provarem sem DOM. */

import type { PostComment } from './feed';

/** Quantos comentários vêm de cada vez; o servidor limita a 100 por página. */
export const COMMENTS_PAGE = 20;
/** Quantas páginas se vão buscar, no máximo, para chegar a um comentário num deep link (200 comentários). */
export const MAX_DEEP_LINK_PAGES = 10;

export type CommentOrder = 'antigos' | 'recentes';

/** O id do elemento de um comentário na página, o mesmo que o deep link usa. */
export const commentAnchor = (id: number) => `comentario-${id}`;

/** O id de comentário de um `#comentario-123`, ou null. */
export function commentIdOfHash(hash: string): number | null {
  const m = /^#?comentario-(\d{1,12})$/.exec(hash.trim());
  return m ? Number(m[1]) : null;
}

/** A resposta aceite sobe ao topo; o resto segue a ordem pedida (cronológica por omissão, para acompanhar a conversa). */
export function arrangeComments(comments: PostComment[], order: CommentOrder): { accepted: PostComment | null; rest: PostComment[] } {
  const sorted = [...comments].sort(order === 'antigos' ? byTime : (a, b) => byTime(b, a));
  const accepted = sorted.find((c) => c.isAccepted && !c.deleted) ?? null;
  return { accepted, rest: accepted ? sorted.filter((c) => c.id !== accepted.id) : sorted };
}

/** Junta uma página lida à lista que já está no ecrã: o que já lá estava fica (com o texto mais recente do servidor), sem repetir. */
export function mergeComments(current: PostComment[], incoming: PostComment[]): PostComment[] {
  const byId = new Map(current.map((c) => [c.id, c]));
  for (const c of incoming) byId.set(c.id, c);
  return [...byId.values()];
}

/** Os comentários que apareceram entre duas leituras e não são do próprio: são os que se destacam como «novos» (respostas incluídas). */
export function newcomers(before: PostComment[], after: PostComment[]): number[] {
  const known = new Set(flatThread(before).map((c) => c.id));
  return flatThread(after).filter((c) => !known.has(c.id) && !c.mine && !c.deleted).map((c) => c.id);
}

// ── Respostas (fio de dois níveis: comentário de topo → resposta) ─────────────────────────────────────────────────────────────

/** Quantas respostas se leem de cada vez ao abrir o fio de um comentário. */
export const REPLIES_PAGE = 10;
/** Quantas páginas de respostas se leem, no máximo, para chegar a uma resposta num deep link (100 respostas). */
export const MAX_DEEP_LINK_REPLY_PAGES = 10;

const byTime = (a: PostComment, b: PostComment) => a.createdAt.localeCompare(b.createdAt) || a.id - b.id;

/** As respostas já carregadas de um comentário de topo, da mais antiga para a mais nova. */
export const repliesOf = (c: PostComment): PostComment[] => c.replies ?? [];

/** Quantas respostas visíveis tem o comentário (o total do servidor; sem ele, as que se conhecem). */
export const replyTotal = (c: PostComment): number => Math.max(c.replyCount ?? 0, repliesOf(c).length);

/** Ainda há respostas por ler? */
export const hasMoreReplies = (c: PostComment): boolean => replyTotal(c) > repliesOf(c).length;

/** Todos os comentários à vista, de topo e respostas, numa só lista. */
export function flatThread(comments: PostComment[]): PostComment[] {
  return comments.flatMap((c) => [c, ...repliesOf(c)]);
}

/** O comentário ou resposta com este id, e o comentário de topo a que pertence. */
export function locate(comments: PostComment[], id: number): { comment: PostComment; root: PostComment } | null {
  for (const top of comments) {
    if (top.id === id) return { comment: top, root: top };
    const reply = repliesOf(top).find((r) => r.id === id);
    if (reply) return { comment: reply, root: top };
  }
  return null;
}

/** «Ver 3 respostas» / «Ver 1 resposta»; aberto, «Ocultar respostas». */
export function repliesToggleLabel(total: number, open: boolean): string {
  return open ? 'Ocultar respostas' : `Ver ${total} ${total === 1 ? 'resposta' : 'respostas'}`;
}

/** O texto do botão que lê mais respostas dentro de um fio já aberto. */
export function moreRepliesLabel(left: number): string {
  return left > 0 ? `Ver mais ${left} ${left === 1 ? 'resposta' : 'respostas'}` : 'Ver mais respostas';
}

/** O «@nome » com que a caixa de resposta abre; sem nome (conta sem perfil) fica vazio, e a resposta vai sem menção. */
export function mentionFor(displayName: string | null | undefined): string {
  const name = (displayName ?? '').trim();
  return name ? `@${name} ` : '';
}

/** A caixa de resposta que se abre ao tocar «Responder» num comentário: liga sempre à raiz do fio e menciona o autor respondido. */
export function replyTarget(comments: PostComment[], id: number): { rootId: number; mention: string; label: string } | null {
  const found = locate(comments, id);
  if (!found || found.comment.deleted) return null;
  const who = found.comment.mine ? null : found.comment.displayName;
  return { rootId: found.root.id, mention: found.comment.mine ? '' : mentionFor(who), label: found.comment.mine ? 'ti' : (who ?? 'Colega') };
}

/** Une respostas a um comentário de topo, sem repetir, da mais antiga para a mais nova; o `replyCount` nunca fica abaixo do que se vê. */
function withReplies(top: PostComment, incoming: PostComment[], replyCount?: number): PostComment {
  const byId = new Map(repliesOf(top).map((r) => [r.id, r]));
  for (const r of incoming) byId.set(r.id, r);
  const replies = [...byId.values()].sort(byTime);
  return { ...top, replies, replyCount: Math.max(replyCount ?? top.replyCount ?? 0, replies.length) };
}

/** Uma resposta lida (a seguir de «Ver mais respostas») entra no fio do comentário de topo; o total do servidor não se mexe. */
export function appendReplies(comments: PostComment[], rootId: number, incoming: PostComment[]): PostComment[] {
  return comments.map((c) => (c.id === rootId ? withReplies(c, incoming) : c));
}

/**
 * O comentário acabado de escrever entra no fio: um de topo vai para a lista; uma resposta vai para o fio da raiz e o total
 * sobe um (só quando é nova). Sem a raiz na lista não há onde a meter e fica de fora (a leitura seguinte trará o fio).
 */
export function addToThread(comments: PostComment[], row: PostComment): PostComment[] {
  if (row.parentCommentId == null) return mergeComments(comments, [{ ...row, replyCount: row.replyCount ?? 0 }]);
  return comments.map((c) => {
    if (c.id !== row.parentCommentId) return c;
    const isNew = !repliesOf(c).some((r) => r.id === row.id);
    return withReplies(c, [row], isNew ? replyTotal(c) + 1 : replyTotal(c));
  });
}

/** Aplica uma alteração a um comentário ou resposta, onde quer que esteja no fio. */
export function mapComment(comments: PostComment[], id: number, change: (c: PostComment) => PostComment): PostComment[] {
  return comments.map((top) => {
    if (top.id === id) return change(top);
    const replies = repliesOf(top);
    return replies.some((r) => r.id === id) ? { ...top, replies: replies.map((r) => (r.id === id ? change(r) : r)) } : top;
  });
}

/** O marcador de um comentário de topo eliminado que ainda tem respostas: sem texto, autor nem foto. */
export function asDeleted(c: PostComment): PostComment {
  return { ...c, deleted: true, content: '', isAccepted: false, mine: false, displayName: null, photo: null, authorPhoto: null };
}

/**
 * Tira um comentário do fio, como o servidor o mostraria depois de eliminado: uma resposta desaparece (e o total do fio desce);
 * um comentário de topo com respostas fica como marcador «Comentário eliminado»; sem respostas desaparece.
 */
export function removeFromThread(comments: PostComment[], id: number): PostComment[] {
  const found = locate(comments, id);
  if (!found) return comments;
  if (found.comment.id !== found.root.id) {
    return comments.map((c) => (c.id === found.root.id
      ? { ...c, replies: repliesOf(c).filter((r) => r.id !== id), replyCount: Math.max(0, replyTotal(c) - 1) }
      : c));
  }
  if (replyTotal(found.root) > 0) return comments.map((c) => (c.id === id ? asDeleted(c) : c));
  return comments.filter((c) => c.id !== id);
}

/**
 * Junta uma releitura (o início do fio) ao que já está no ecrã: o texto e os totais passam a ser os do servidor, mas as respostas
 * que o aluno já abriu continuam abertas (a releitura só traz as primeiras de cada fio).
 */
export function mergeThread(current: PostComment[], incoming: PostComment[]): PostComment[] {
  const before = new Map(current.map((c) => [c.id, c]));
  return incoming.map((top) => {
    const old = before.get(top.id);
    if (!old) return top;
    const kept = repliesOf(old);
    const fresh = repliesOf(top);
    // As respostas que o servidor já não traz entre as primeiras e que o aluno tinha abertas ficam; as que ele já não devolve dentro da janela comum saem.
    const window = new Set(fresh.map((r) => r.id));
    const lastFresh = fresh.length > 0 ? fresh[fresh.length - 1] : null;
    const beyond = kept.filter((r) => !window.has(r.id) && (lastFresh == null || byTime(r, lastFresh) > 0));
    return { ...top, replies: [...fresh, ...beyond].sort(byTime) };
  });
}

/** Uma assinatura barata do que se vê, para só repintar quando a releitura trouxe alguma diferença. */
export function threadSignature(comments: PostComment[]): string {
  return flatThread(comments).map((c) => `${c.id}:${c.content}:${c.isAccepted ? 1 : 0}:${c.deleted ? 1 : 0}:${c.replyCount ?? 0}:${c.edited ? 1 : 0}`).join('|');
}

/** O texto do botão de mais. O total do servidor conta o que o aluno pode não ver (um bloqueado fica de fora da lista), por isso
 *  só se diz quantos faltam quando o número faz sentido; uma página cheia sem total claro diz apenas «Ver mais comentários». */
export function moreLabel(total: number, loaded: number): string {
  const left = total - loaded;
  return left > 0 ? `Ver mais ${left} ${left === 1 ? 'comentário' : 'comentários'}` : 'Ver mais comentários';
}

/** Uma página cheia pode ter outra atrás; uma curta é a última. */
export const pageMayHaveMore = (pageSize: number) => pageSize >= COMMENTS_PAGE;
