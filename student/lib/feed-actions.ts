'use server';

import { revalidatePath } from 'next/cache';
import { forgetVisitedPages } from './refresh';
import { readComment, readConversation, readReplies } from './comments';
import { BACKEND } from './session';
import { storedImageRef } from './assets';
import { apiPost, authHeaders, problem } from './api';
import { MOCK } from './mock/backend';
import { payloadOf, problemOf, type BlockDraft, type BuiltKind } from './post-blocks';
import { createBuiltPost, createPost, getPost, createSimulationPost, acceptComment, addComment, getFeed, loadAuthors, reportPost, setReaction, sharePost, unsharePost, updatePost, deletePost, updateComment, deleteComment, type FeedPost, type PostComment, type PostType, type AttachmentsPayload } from './feed';
import { canPublish, canPublishReflection, type FeedAuthor } from './feed-rules';
import { shareCommentProblem, shareErrorMessage } from './share-rules';
import { FEED_PAGE_SIZE } from './feed-pagination';
import { getRecommended, RECOMMENDED_PAGE_SIZE, type RecommendedItem } from './recommended';

export type FeedActionState = { error?: string } | undefined;

/** Lê a página seguinte do feed para o «Ver mais» do início. O servidor confirma a turma
 *  da sessão (um `classId` de outra turma dá 403), por isso o cliente pode pedir a página
 *  sem ser ele a decidir o que vê. Não faz `revalidatePath`: é uma leitura, e a página
 *  anterior fica no ecrã enquanto esta chega. */
export async function loadFeedPageAction(
  classId: number,
  page: number,
  myAccountId: number | null,
): Promise<
  | { ok: true; posts: FeedPost[]; authors: Record<number, FeedAuthor> }
  | { ok: false; message: string }
> {
  if (!Number.isInteger(classId) || !Number.isInteger(page) || page < 2) {
    return { ok: false, message: 'Não foi possível carregar mais publicações.' };
  }
  const result = await getFeed(classId, page, FEED_PAGE_SIZE);
  if (!result.ok) return { ok: false, message: result.message };
  const authors = await loadAuthors(result.data, myAccountId);
  return { ok: true, posts: result.data, authors };
}

/** Lê a página seguinte do «Para ti». Os autores resolvem-se como no feed da turma: uma leitura por conta. */
export async function loadRecommendedPageAction(
  page: number,
  myAccountId: number | null,
): Promise<
  | { ok: true; items: RecommendedItem[]; authors: Record<number, FeedAuthor>; hasMore: boolean }
  | { ok: false; message: string }
> {
  if (!Number.isInteger(page) || page < 2) return { ok: false, message: 'Não foi possível carregar mais sugestões.' };
  const result = await getRecommended(page, RECOMMENDED_PAGE_SIZE);
  if (!result.ok) return { ok: false, message: result.message };
  const posts = result.data.items.flatMap((i) => (i.post ? [i.post] : []));
  const authors = await loadAuthors(posts, myAccountId);
  return { ok: true, items: result.data.items, authors, hasMore: result.data.hasMore };
}

/** Publica uma dúvida ou tema na turma do aluno. Chamado diretamente do formulário
 *  do compositor (components/inicio/*), sem useActionState: o próprio componente
 *  mantém o texto em estado local e só o limpa depois de um `{ ok: true }`. */
export async function publishPostAction(
  classId: number,
  type: PostType,
  content: string,
  sharePublicly = false,
  attachments?: AttachmentsPayload,
): Promise<{ ok: true } | { ok: false; message: string }> {
  if (!canPublish(content)) {
    return { ok: false, message: 'Escreve pelo menos 5 caracteres.' };
  }
  const result = await createPost(classId, type, content.trim(), undefined, sharePublicly, attachments);
  if (!result.ok) return { ok: false, message: result.message };
  forgetVisitedPages();
  return { ok: true };
}

/** Publica o resultado de uma simulação como cartão da escola, com uma reflexão opcional.
 *  Os números vêm do servidor: o cliente só diz que tentativa e o que pensa dela.
 *  `showScore=false` esconde a nota e as respostas certas de quem não é o autor (kixi#612). */
export async function publishSimulationAction(
  classId: number,
  simulationId: number,
  reflection: string,
  showScore: boolean,
): Promise<{ ok: true } | { ok: false; message: string }> {
  if (!canPublishReflection(reflection)) {
    return { ok: false, message: 'A reflexão tem no máximo 2000 caracteres.' };
  }
  const result = await createSimulationPost(classId, simulationId, reflection.trim(), showScore);
  if (!result.ok) {
    return {
      ok: false,
      message: result.status === 409
        ? 'Este resultado já foi publicado no feed.'
        : result.message,
    };
  }
  forgetVisitedPages();
  return { ok: true };
}

export async function setReactionAction(postId: number, reacted: boolean): Promise<
  | { ok: true; reacted: boolean }
  | { ok: false; message: string }
> {
  try {
    const result = await setReaction(postId, reacted);
    if (!result.ok) return { ok: false, message: result.message };
    // Sem `revalidatePath`: o cartão já mostra o resultado, e recarregar o início custava as 15 leituras da página (#393).
    return { ok: true, reacted: result.data.reacted };
  } catch {
    return { ok: false, message: 'Não foi possível guardar o aplauso. Verifica a ligação e tenta de novo.' };
  }
}

export async function addCommentAction(
  postId: number,
  content: string,
  parentCommentId?: number,
): Promise<{ ok: true; comment: PostComment } | { ok: false; message: string }> {
  if (!content.trim()) return { ok: false, message: 'Escreve o comentário.' };
  if (content.trim().length > 500) return { ok: false, message: 'O comentário tem no máximo 500 caracteres.' };
  const result = await addComment(postId, content.trim(), parentCommentId);
  if (!result.ok) {
    return { ok: false, message: result.status === 429 ? 'Estás a comentar depressa demais. Espera um minuto e tenta de novo.' : result.message };
  }
  // Idem: a linha nova entra na lista do cartão e a contagem sobe lá; o início não precisa de se recarregar (#393).
  return { ok: true, comment: result.data };
}

/** Lê a conversa de uma publicação. Não faz `revalidatePath`: um GET não muda nada do
 *  servidor, e revalidar aqui só custaria uma segunda leitura da página. */
export async function getCommentsAction(
  postId: number,
  page = 1,
  limit = 20,
): Promise<{ ok: true; comments: PostComment[] } | { ok: false; message: string }> {
  return readConversation(postId, page, limit);
}

/** Mais respostas de um comentário de topo (leitura: sem `revalidatePath`). */
export async function getRepliesAction(
  postId: number,
  commentId: number,
  page = 1,
  limit = 10,
): Promise<{ ok: true; comments: PostComment[] } | { ok: false; message: string }> {
  return readReplies(postId, commentId, page, limit);
}

/** Um comentário ou resposta, para abrir um deep link até uma resposta. */
export async function getCommentAction(
  postId: number,
  commentId: number,
): Promise<{ ok: true; comment: PostComment } | { ok: false; message: string }> {
  return readComment(postId, commentId);
}

export async function reportPostAction(postId: number, reason: string): Promise<{ ok: true } | { ok: false; message: string }> {
  if (!reason.trim()) return { ok: false, message: 'Escolhe um motivo para a denúncia.' };
  const result = await reportPost(postId, reason.trim());
  if (!result.ok) {
    return {
      ok: false,
      message: result.status === 429
        ? 'Estás a enviar denúncias depressa demais. Espera um minuto e tenta de novo.'
        : result.message,
    };
  }
  return { ok: true };
}

/** Publica uma publicação construída. As regras repetem-se aqui para o servidor não depender do cliente. */
export async function publishBuiltPostAction(
  classId: number,
  kind: BuiltKind,
  title: string,
  drafts: BlockDraft[],
  sharePublicly = false,
  attachments?: AttachmentsPayload,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const blocks = payloadOf(drafts);
  const invalid = problemOf(kind, title, blocks);
  if (invalid) return { ok: false, message: invalid };
  const result = await createBuiltPost(classId, kind, blocks, title.trim(), sharePublicly, attachments);
  if (!result.ok) {
    return { ok: false, message: result.status === 429 ? 'Estás a publicar depressa demais. Espera um minuto e tenta de novo.' : result.message };
  }
  forgetVisitedPages();
  return { ok: true };
}

/** Envia uma imagem para uma publicação e devolve o endereço a guardar no bloco. */
export async function enviarImagemPostAction(form: FormData): Promise<{ url?: string; error?: string }> {
  const file = form.get('file');
  if (!(file instanceof File) || file.size === 0) return { error: 'Escolhe uma imagem.' };
  if (!file.type.startsWith('image/')) return { error: 'O ficheiro tem de ser uma imagem (PNG, JPG ou WEBP).' };
  if (file.size > 2 * 1024 * 1024) return { error: 'A imagem deve ter no máximo 2 MB.' };
  // Sem backend (modo de demonstração) não há onde guardar o ficheiro: devolve um endereço do mesmo formato.
  if (MOCK) return { url: `/uploads/images/post/demo-${Date.now()}.png` };
  const out = new FormData();
  out.append('file', file, file.name);
  try {
    const res = await fetch(`${BACKEND}/images?kind=post`, { method: 'POST', headers: await authHeaders(), body: out, cache: 'no-store' });
    if (!res.ok) return { error: (await problem(res)).message };
    const body = (await res.json()) as { url?: string };
    return body.url ? { url: storedImageRef(body.url) } : { error: 'O servidor não devolveu a imagem.' };
  } catch {
    return { error: 'Não foi possível enviar a imagem agora. Tenta outra vez.' };
  }
}

/**
 * O autor edita uma publicação (#753): o texto, o título ou os blocos, com as mesmas regras do
 * compositor. O tipo não muda — uma pergunta não se transforma num desafio ao editar. As leituras
 * em cache da página e do feed são invalidadas para o cartão voltar já com o texto novo.
 */
export async function updatePostAction(
  postId: number,
  kind: BuiltKind,
  title: string,
  drafts: BlockDraft[],
): Promise<{ ok: true } | { ok: false; message: string }> {
  const blocks = payloadOf(drafts);
  const plainText = (kind === 'doubt' || kind === 'topic') && !title.trim() && blocks.length === 1 && blocks[0].type === 'text'
    ? (blocks[0].text ?? '')
    : null;
  if (plainText !== null && !canPublish(plainText)) {
    return { ok: false, message: 'Escreve pelo menos 5 caracteres.' };
  }
  if (plainText === null) {
    const invalid = problemOf(kind, title, blocks);
    if (invalid) return { ok: false, message: invalid };
  }
  const result = await updatePost(postId, plainText !== null
    ? { content: plainText.trim() }
    : { title: title.trim(), blocks });
  if (!result.ok) return { ok: false, message: result.message };
  revalidatePath('/inicio');
  revalidatePath('/perfil');
  revalidatePath('/turma');
  revalidatePath('/ranking');
  revalidatePath(`/post/${postId}`);
  return { ok: true };
}

/** Elimina uma publicação. O servidor decide se quem pede é o autor ou um moderador (#753). */
export async function deletePostAction(postId: number): Promise<{ ok: true } | { ok: false; message: string }> {
  const result = await deletePost(postId);
  if (!result.ok) return { ok: false, message: result.message };
  revalidatePath('/inicio');
  revalidatePath('/perfil');
  revalidatePath('/turma');
  revalidatePath('/ranking');
  
  revalidatePath(`/post/${postId}`);
  return { ok: true };
}

/** O autor corrige o texto de um comentário (#753). */
export async function updateCommentAction(
  postId: number,
  commentId: number,
  content: string,
): Promise<{ ok: true; comment: PostComment } | { ok: false; message: string }> {
  const text = content.trim();
  if (!text) return { ok: false, message: 'Escreve o comentário.' };
  if (text.length > 500) return { ok: false, message: 'O comentário tem no máximo 500 caracteres.' };
  const result = await updateComment(postId, commentId, text);
  if (!result.ok) return { ok: false, message: result.message };
  revalidatePath('/inicio');
  revalidatePath('/perfil');
  revalidatePath('/turma');
  revalidatePath(`/post/${postId}`);
  return { ok: true, comment: result.data };
}

/** Elimina um comentário. Uma resposta aceite recusa-se com 409: retira-se a aceitação primeiro (#753). */
export async function deleteCommentAction(
  postId: number,
  commentId: number,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const result = await deleteComment(postId, commentId);
  if (!result.ok) {
    return {
      ok: false,
      message: result.status === 409
        ? 'Esta resposta foi aceite: retira a aceitação antes de a eliminar.'
        : result.message,
    };
  }
  revalidatePath('/inicio');
  revalidatePath('/perfil');
  revalidatePath('/turma');
  revalidatePath(`/post/${postId}`);
  return { ok: true };
}

/** O autor da pergunta aceita (ou retira) uma resposta. */export async function acceptCommentAction(postId: number, commentId: number): Promise<{ ok: true } | { ok: false; message: string }> {
  const result = await acceptComment(postId, commentId);
  if (!result.ok) return { ok: false, message: result.status === 403 ? 'Só quem fez a pergunta pode aceitar uma resposta.' : result.message };
  revalidatePath(`/post/${postId}`);
  revalidatePath('/ranking');
  return { ok: true };
}

/** «Marcar tudo como lido» nas notificações. */
export async function marcarNotificacoesLidasAction(): Promise<{ ok: boolean }> {
  // «Tudo» inclui os avisos da escola, que vivem no outro separador mas contam para o mesmo ponto do sino.
  const [result] = await Promise.all([apiPost<{ readAt: string }>('/me/notifications/read', {}), apiPost('/me/notices/read', {})]);
  revalidatePath('/notificacoes');
  revalidatePath('/inicio');
  return { ok: result.ok };
}

/**
/**
 * A releitura leve da conversa da página do post: as `pages` primeiras páginas e o contador, para acompanhar quem responde sem
 * recarregar a página. Não faz `revalidatePath`: é uma leitura.
 */
export async function refreshConversationAction(
  postId: number,
  pages: number,
): Promise<{ ok: true; comments: PostComment[]; commentCount: number | null } | { ok: false; message: string }> {
  const total = Math.min(Math.max(1, Math.trunc(pages) || 1), 10);
  const all: PostComment[] = [];
  for (let page = 1; page <= total; page += 1) {
    const r = await readConversation(postId, page, 20);
    if (!r.ok) return { ok: false, message: r.message };
    all.push(...r.comments);
    if (r.comments.length < 20) break;
  }
  const post = await getPost(postId);
  return { ok: true, comments: all, commentCount: post.ok ? post.data.commentCount : null };
}

/**
 * Partilha uma publicação, com ou sem comentário (kixi#700). Devolve a partilha criada para o cartão a pôr no topo do
 * feed do próprio e o estado novo (`created` é falso quando a partilha simples já existia). O servidor decide tudo o
 * que importa (só se partilha o que já se vê, nunca a própria, partilhar uma partilha é partilhar o original);
 * aqui só se evita enviar o que já se sabe que falha.
 */
export async function sharePostAction(
  postId: number,
  comment?: string,
): Promise<{ ok: true; post: FeedPost } | { ok: false; message: string }> {
  const problem = shareCommentProblem(comment ?? '');
  if (problem) return { ok: false, message: problem };
  try {
    const result = await sharePost(postId, comment);
    if (!result.ok) return { ok: false, message: shareErrorMessage(result.status, result.message) };
    forgetVisitedPages();
    return { ok: true, post: result.data };
  } catch {
    return { ok: false, message: 'Não foi possível partilhar agora. Verifica a ligação e tenta de novo.' };
  }
}

/** Desfaz a partilha simples. Repetir é seguro: o servidor responde 204 nos dois casos. */
export async function unsharePostAction(postId: number): Promise<{ ok: true } | { ok: false; message: string }> {
  try {
    const result = await unsharePost(postId);
    if (!result.ok) return { ok: false, message: shareErrorMessage(result.status, result.message) };
    forgetVisitedPages();
    return { ok: true };
  } catch {
    return { ok: false, message: 'Não foi possível desfazer a partilha agora. Verifica a ligação e tenta de novo.' };
  }
}
