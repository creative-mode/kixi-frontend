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
  const byTime = (a: PostComment, b: PostComment) => a.createdAt.localeCompare(b.createdAt) || a.id - b.id;
  const sorted = [...comments].sort(order === 'antigos' ? byTime : (a, b) => byTime(b, a));
  const accepted = sorted.find((c) => c.isAccepted) ?? null;
  return { accepted, rest: accepted ? sorted.filter((c) => c.id !== accepted.id) : sorted };
}

/** Junta uma página lida à lista que já está no ecrã: o que já lá estava fica (com o texto mais recente do servidor), sem repetir. */
export function mergeComments(current: PostComment[], incoming: PostComment[]): PostComment[] {
  const byId = new Map(current.map((c) => [c.id, c]));
  for (const c of incoming) byId.set(c.id, c);
  return [...byId.values()];
}

/** Os comentários que apareceram entre duas leituras e não são do próprio: são os que se destacam como «novos». */
export function newcomers(before: PostComment[], after: PostComment[]): number[] {
  const known = new Set(before.map((c) => c.id));
  return after.filter((c) => !known.has(c.id) && !c.mine).map((c) => c.id);
}

/** O texto do botão de mais. O total do servidor conta o que o aluno pode não ver (um bloqueado fica de fora da lista), por isso
 *  só se diz quantos faltam quando o número faz sentido; uma página cheia sem total claro diz apenas «Ver mais comentários». */
export function moreLabel(total: number, loaded: number): string {
  const left = total - loaded;
  return left > 0 ? `Ver mais ${left} ${left === 1 ? 'comentário' : 'comentários'}` : 'Ver mais comentários';
}

/** Uma página cheia pode ter outra atrás; uma curta é a última. */
export const pageMayHaveMore = (pageSize: number) => pageSize >= COMMENTS_PAGE;
