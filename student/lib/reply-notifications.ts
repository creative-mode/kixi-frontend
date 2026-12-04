/** As notificações «respondeu ao teu comentário», sem servidor nem React: derivam-se das respostas que a conversa de uma publicação traz.
 *
 *  Uma notificação por publicação (agrega, sem spam): «Fulano respondeu ao teu comentário», «Fulano e mais 2 responderam ao teu
 *  comentário». A chave leva o número de respostas, por isso uma resposta nova volta a contar como por ler. */

import type { PostComment } from './feed';

export type ReplyNotice = { key: string; who: string; text: string; href: string; at: string };

/** As respostas a comentários do próprio, de outras pessoas, entre todas as que se leram da publicação. */
export function repliesToMe(comments: PostComment[], myAccountId: number): PostComment[] {
  const all = comments.flatMap((c) => c.replies ?? []);
  return all.filter((r) => r.replyToAccountId === myAccountId && !r.mine && r.authorAccountId !== myAccountId && !r.deleted);
}

/** Os comentários de topo onde o próprio participa (escreveu a raiz ou uma resposta) e há respostas por ler além das que vieram. */
export function threadsToExpand(comments: PostComment[]): PostComment[] {
  return comments.filter((c) => !c.deleted && (c.replyCount ?? 0) > (c.replies ?? []).length && (c.mine || (c.replies ?? []).some((r) => r.mine)));
}

export function replyNotice(postId: number, comments: PostComment[], myAccountId: number): ReplyNotice | null {
  const replies = repliesToMe(comments, myAccountId).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id - b.id);
  const last = replies.at(-1);
  if (!last) return null;
  const people = new Map<number, string>();
  for (const r of replies) people.set(r.authorAccountId, r.displayName ?? 'Um colega');
  const names = [...people.values()];
  const others = names.length - 1;
  const who = others <= 0 ? names[0] : `${names[0]} e mais ${others}`;
  return {
    key: `resposta-${postId}-${replies.length}`,
    who,
    text: others <= 0 ? 'respondeu ao teu comentário' : 'responderam ao teu comentário',
    href: `/post/${postId}#comentario-${last.id}`,
    at: last.createdAt,
  };
}
