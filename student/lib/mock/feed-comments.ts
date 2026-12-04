/** A conversa de uma publicação em modo de demonstração (#179), sem servidor e sem
 *  React - o mesmo corte que `exam-rooms.ts` faz com as salas de prova, para o mock
 *  saber o que responder sem carregar o `backend.ts` inteiro num teste. */

export type MockPostComment = {
  id: number;
  postId: number;
  authorAccountId: number;
  content: string;
  isHidden: boolean;
  isAccepted?: boolean;
  createdAt: string;
  updatedAt: string;
  /** O autor já editou o comentário (#753). */
  edited?: boolean;
  /** Numa resposta, o comentário de topo do fio (dois níveis, como o servidor). */
  parentCommentId?: number | null;
  /** Numa resposta, o autor do comentário a que se respondeu. */
  replyToAccountId?: number | null;
  /** Eliminado mas mantido porque ainda tem respostas visíveis: sai como marcador. */
  deleted?: boolean;
};
/** O que o painel recebe de cada linha: o `displayName` já mascarado e `mine`, como o
 *  backend resolve antes de responder. */
export type CommentRow = MockPostComment & {
  mine: boolean;
  displayName: string | null;
  replyCount: number;
  replies: CommentRow[];
};

/** Quantas respostas vêm dentro de cada comentário de topo na listagem (o servidor traz 2). */
export const PREVIEW_REPLIES = 2;

/** Um comentário de topo escondido leva o fio consigo: as respostas só valem enquanto a raiz não estiver escondida. */
const visibleReplies = (comments: MockPostComment[], rootId: number) =>
  comments
    .filter((c) => c.parentCommentId === rootId && !c.isHidden && !c.deleted)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id - b.id);

function row(c: MockPostComment, accountId: number, maskedNameOf: (id: number) => string | null, comments: MockPostComment[], preview: boolean): CommentRow {
  if (c.deleted) {
    // O marcador não diz nada do comentário que foi: nem texto, nem autor, nem foto.
    const replies = visibleReplies(comments, c.id);
    return {
      ...c, authorAccountId: 0, content: '', isAccepted: false, edited: false, mine: false, displayName: null,
      replyCount: replies.length, replies: preview ? replies.slice(0, PREVIEW_REPLIES).map((r) => row(r, accountId, maskedNameOf, comments, false)) : [],
    };
  }
  const replies = c.parentCommentId == null ? visibleReplies(comments, c.id) : [];
  return {
    ...c, mine: c.authorAccountId === accountId, displayName: maskedNameOf(c.authorAccountId),
    replyCount: replies.length, replies: preview ? replies.slice(0, PREVIEW_REPLIES).map((r) => row(r, accountId, maskedNameOf, comments, false)) : [],
  };
}

export type CommentError = { ok: false; status: number; message: string };

/**
 * Uma página da conversa, do mais antigo para o mais novo.
 *
 * <p>O âmbito vem das turmas do aluno e não de um id no URL: um post de outra turma é
 * 404 e não uma lista vazia, porque um vazio diria que não há nada escrito ali.</p>
 */
export function conversation(
  comments: MockPostComment[],
  postVisible: boolean,
  accountId: number,
  maskedNameOf: (id: number) => string | null,
  page = 1,
  limit = 20,
): CommentRow[] | CommentError {
  if (page < 1) return { ok: false, status: 400, message: 'page must be at least 1' };
  if (limit < 1 || limit > 100) return { ok: false, status: 400, message: 'limit must be between 1 and 100' };
  if (!postVisible) return { ok: false, status: 404, message: 'Post not found' };

  const tops = comments
    .filter((c) => c.parentCommentId == null && !c.isHidden && (!c.deleted || visibleReplies(comments, c.id).length > 0))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id - b.id)
    .slice((page - 1) * limit, page * limit);

  return tops.map((c) => row(c, accountId, maskedNameOf, comments, true));
}

/** Uma página das respostas de um comentário de topo (GET .../comments/{id}/replies), da mais antiga para a mais nova. */
export function replies(
  comments: MockPostComment[],
  postVisible: boolean,
  accountId: number,
  maskedNameOf: (id: number) => string | null,
  rootId: number,
  page = 1,
  limit = 20,
): CommentRow[] | CommentError {
  if (page < 1) return { ok: false, status: 400, message: 'page must be at least 1' };
  if (limit < 1 || limit > 50) return { ok: false, status: 400, message: 'limit must be between 1 and 50' };
  if (!postVisible) return { ok: false, status: 404, message: 'Post not found' };
  const root = comments.find((c) => c.id === rootId);
  if (!root || root.parentCommentId != null || root.isHidden) return { ok: false, status: 404, message: 'Comment not found' };
  return visibleReplies(comments, rootId)
    .slice((page - 1) * limit, page * limit)
    .map((c) => row(c, accountId, maskedNameOf, comments, false));
}

/** Um comentário ou resposta visível (GET .../comments/{id}), para os deep links. */
export function oneComment(
  comments: MockPostComment[],
  postVisible: boolean,
  accountId: number,
  maskedNameOf: (id: number) => string | null,
  commentId: number,
): CommentRow | CommentError {
  if (!postVisible) return { ok: false, status: 404, message: 'Post not found' };
  const found = comments.find((c) => c.id === commentId);
  const root = found?.parentCommentId == null ? found : comments.find((c) => c.id === found.parentCommentId);
  if (!found || found.isHidden || found.deleted || !root || root.isHidden) return { ok: false, status: 404, message: 'Comment not found' };
  return row(found, accountId, maskedNameOf, comments, false);
}

/**
 * Onde um comentário novo se pendura, como o servidor: sem pai fica de topo; com pai tem de ser um comentário visível deste post
 * (escondido, eliminado ou de outro post dá 404); responder a uma resposta liga à raiz e guarda a quem se respondeu.
 */
export function resolveParent(
  comments: MockPostComment[],
  postId: number,
  parentCommentId: number | null | undefined,
): { parentCommentId: number | null; replyToAccountId: number | null } | CommentError {
  if (parentCommentId == null) return { parentCommentId: null, replyToAccountId: null };
  const target = comments.find((c) => c.id === parentCommentId && c.postId === postId);
  if (!target || target.isHidden || target.deleted) return { ok: false, status: 404, message: 'Comment not found' };
  if (target.parentCommentId == null) return { parentCommentId: target.id, replyToAccountId: target.authorAccountId };
  const root = comments.find((c) => c.id === target.parentCommentId);
  if (!root || root.isHidden) return { ok: false, status: 404, message: 'Comment not found' };
  return { parentCommentId: root.id, replyToAccountId: target.authorAccountId };
}

/** O que o contador da publicação mostra: comentários e respostas visíveis (um fio escondido não conta, um marcador também não). */
export function visibleCount(comments: MockPostComment[], postId: number): number {
  return comments.filter((c) => {
    if (c.postId !== postId || c.isHidden || c.deleted) return false;
    if (c.parentCommentId == null) return true;
    const root = comments.find((x) => x.id === c.parentCommentId);
    return !!root && !root.isHidden;
  }).length;
}

/**
 * Aceitar uma resposta (kixi#729), como o backend: só o autor da pergunta aceita, no máximo uma por
 * publicação, e voltar a aceitar a mesma retira-a. Devolve o comentário como ficou.
 */
export function acceptAnswer(
  comments: MockPostComment[],
  post: { id: number; authorAccountId: number },
  accountId: number,
  commentId: number,
): MockPostComment | CommentError {
  const target = comments.find((c) => c.id === commentId && c.postId === post.id && !c.deleted);
  if (!target) return { ok: false, status: 404, message: 'Comment not found' };
  if (post.authorAccountId !== accountId) return { ok: false, status: 403, message: 'Only the author can accept an answer' };
  if (target.parentCommentId != null) return { ok: false, status: 400, message: 'Only a top-level comment can be accepted as the answer' };
  const accept = !target.isAccepted;
  for (const c of comments) if (c.postId === post.id) c.isAccepted = false;
  target.isAccepted = accept;
  return target;
}
