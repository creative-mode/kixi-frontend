import 'server-only';

import { getComment, getComments, getReplies, type PostComment } from './feed';
import { loadPhotos } from './photos';
import { safePhoto } from './profile';

/**
 * A conversa de uma publicação, com a foto de cada autor.
 *
 * O backend já traz a foto com o comentário (chave `authorPhoto`, mesmo a null): não há pedidos de perfil. Só um backend
 * antigo, que não traz a chave, obriga a ir buscar uma foto por pessoa ao perfil. Partilhada entre a ação que o painel chama
 * ao abrir e o início, que lê já as primeiras conversas no servidor para o painel abrir sem esperar pela rede.
 */
export async function readConversation(postId: number, page = 1, limit = 20): Promise<{ ok: true; comments: PostComment[] } | { ok: false; message: string; status: number }> {
  const result = await getComments(postId, page, limit);
  if (!result.ok) return { ok: false, message: result.message, status: result.status };
  return { ok: true, comments: await withPhotos(result.data) };
}

/** Mais respostas de um comentário de topo, já com as fotos. */
export async function readReplies(postId: number, commentId: number, page = 1, limit = 10): Promise<{ ok: true; comments: PostComment[] } | { ok: false; message: string; status: number }> {
  const result = await getReplies(postId, commentId, page, limit);
  if (!result.ok) return { ok: false, message: result.message, status: result.status };
  return { ok: true, comments: await withPhotos(result.data) };
}

/** Um comentário ou resposta, para o deep link. */
export async function readComment(postId: number, commentId: number): Promise<{ ok: true; comment: PostComment } | { ok: false; message: string; status: number }> {
  const result = await getComment(postId, commentId);
  if (!result.ok) return { ok: false, message: result.message, status: result.status };
  const [comment] = await withPhotos([result.data]);
  return { ok: true, comment };
}

/** Põe a foto a mostrar em cada comentário e nas respostas que vêm dentro; um comentário eliminado (marcador) fica sem autor nem foto. */
async function withPhotos(rows: PostComment[]): Promise<PostComment[]> {
  const flat = rows.flatMap((c) => [c, ...(c.replies ?? [])]).filter((c) => !c.deleted);
  const withPhoto = flat.every((c) => 'authorPhoto' in c);
  const photos = withPhoto ? {} : await loadPhotos(flat.filter((c) => !c.mine).map((c) => c.authorAccountId)).catch(() => ({}) as Record<number, string>);
  const one = (c: PostComment): PostComment => ({
    ...c,
    content: c.content ?? '',
    photo: c.deleted || c.mine ? null : withPhoto ? (safePhoto(c.authorPhoto) ?? null) : (photos[c.authorAccountId] ?? null),
    ...(c.replies ? { replies: c.replies.map(one) } : {}),
  });
  return rows.map(one);
}

/** Quantas publicações do início já chegam com a conversa dentro: as que se vêem sem rolar. */
export const FIRST_CONVERSATIONS = 4;

/** As conversas das primeiras publicações com comentários, lidas em paralelo; uma que falhe fica de fora (abre-se ao tocar). */
export async function loadFirstConversations(posts: Array<{ id: number; commentCount: number }>): Promise<Record<number, PostComment[]>> {
  const wanted = posts.filter((p) => p.commentCount > 0).slice(0, FIRST_CONVERSATIONS);
  const read = await Promise.all(wanted.map(async (p) => [p.id, await readConversation(p.id).catch(() => null)] as const));
  return Object.fromEntries(read.filter((r): r is readonly [number, { ok: true; comments: PostComment[] }] => !!r[1]?.ok).map(([id, r]) => [id, r.comments]));
}
