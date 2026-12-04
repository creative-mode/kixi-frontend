/** As regras de partilhar uma publicação (kixi#700, kixi-frontend#949), sem servidor e sem React.
 *
 *  Espelham o que o backend decide: só se partilha o que já se vê, nunca a própria publicação, uma partilha de
 *  partilha é a do original, uma partilha simples por pessoa. O servidor continua a decidir; aqui fica o que a
 *  interface precisa para não oferecer um botão que só daria erro, e para dizer as coisas em português. */
import type { Attachment } from './attachments.ts';

/** O cartão compacto do original, dentro de uma partilha. Sem `available`, nada do conteúdo veio do servidor. */
export interface SharedPostView {
  id: number;
  available: boolean;
  authorAccountId?: number | null;
  /** Nome já mascarado pelo servidor («Ana N.»). */
  authorName?: string | null;
  authorPhoto?: string | null;
  type?: string | null;
  title?: string | null;
  excerpt?: string | null;
  /** A primeira imagem do original, para a miniatura. */
  thumbnail?: Attachment | null;
  createdAt?: string | null;
}

/** O limite do comentário de uma citação: o mesmo das publicações normais. */
export const MAX_SHARE_COMMENT = 2000;

export const UNAVAILABLE_LABEL = 'Esta publicação já não está disponível';

export const isShareType = (type: string): boolean => type === 'share' || type === 'quote';

/** O que uma publicação mostra do lado da partilha, sem depender do resto do tipo `FeedPost`. */
export interface ShareState {
  id: number;
  authorAccountId: number;
  type: string;
  shareCount?: number | null;
  sharedByMe?: boolean | null;
  sharedPost?: SharedPostView | null;
}

/** O servidor só devolve o contador de partilhas num backend que já sabe partilhar: ausente vale zero. */
export const shareCountOf = (post: Pick<ShareState, 'shareCount'>): number => Math.max(0, post.shareCount ?? 0);

/**
 * Se o botão «Partilhar» se oferece neste cartão. Não se oferece nas próprias publicações (nem nas partilhas
 * de uma publicação própria), onde o original já não está disponível, sem turma (a partilha fica numa turma) nem
 * numa publicação que ainda se está a publicar.
 */
export function canShare(post: ShareState, myAccountId: number | null, hasClass: boolean): { allowed: true } | { allowed: false; reason: string } {
  if (post.id < 0) return { allowed: false, reason: 'A publicar…' };
  if (!hasClass) return { allowed: false, reason: 'Precisas de estar numa turma para partilhar.' };
  if (isShareType(post.type)) {
    const original = post.sharedPost;
    if (!original || !original.available) return { allowed: false, reason: UNAVAILABLE_LABEL + '.' };
    if (myAccountId != null && original.authorAccountId === myAccountId) return { allowed: false, reason: 'Não podes partilhar as tuas próprias publicações.' };
    return { allowed: true };
  }
  if (myAccountId != null && post.authorAccountId === myAccountId) return { allowed: false, reason: 'Não podes partilhar as tuas próprias publicações.' };
  return { allowed: true };
}

/** O texto do botão para leitores de ecrã, com a contagem por extenso. */
export function shareButtonLabel(count: number, sharedByMe: boolean): string {
  const total = count === 0 ? 'ainda sem partilhas' : count === 1 ? '1 partilha' : `${count} partilhas`;
  return `${sharedByMe ? 'Já partilhaste' : 'Partilhar'}, ${total}`;
}

/** O comentário de uma citação: vazio é uma partilha simples (não é erro), o resto tem de caber no limite. */
export function shareCommentProblem(text: string): string | null {
  if (text.trim().length > MAX_SHARE_COMMENT) return `O comentário tem no máximo ${MAX_SHARE_COMMENT} caracteres.`;
  return null;
}

/** Quantos caracteres faltam, para o contador do compositor. */
export const remainingChars = (text: string): number => MAX_SHARE_COMMENT - text.length;

/** A mensagem que o aluno lê quando o servidor recusa uma partilha. */
export function shareErrorMessage(status: number | undefined, fallback: string): string {
  if (status === 404) return 'Esta publicação já não está disponível para partilhar.';
  if (status === 403) return 'Precisas de estar numa turma para partilhar.';
  if (status === 429) return 'Estás a partilhar depressa demais. Espera um minuto e tenta de novo.';
  return fallback;
}

const EXCERPT = 280;

/** O excerto de uma publicação para o cartão incorporado: uma linha corrida, cortada com reticências. */
export function excerptOf(content: string | null | undefined): string | null {
  const flat = (content ?? '').trim().replace(/\s+/g, ' ');
  if (!flat) return null;
  return flat.length <= EXCERPT ? flat : `${flat.slice(0, EXCERPT - 1).trimEnd()}…`;
}

/** O cartão que o compositor mostra como pré-visualização, feito da publicação que se vai partilhar. */
export function embedFromPost(post: {
  id: number;
  authorAccountId: number;
  type: string;
  title: string | null;
  content: string;
  createdAt: string;
  attachments?: Attachment[] | null;
  simulation?: { statementTitle: string | null } | null;
  sharedPost?: SharedPostView | null;
}, author: { name: string; photo: string | null }): SharedPostView {
  // Partilhar uma partilha partilha o original: a pré-visualização mostra o original.
  if (isShareType(post.type) && post.sharedPost) return post.sharedPost;
  return {
    id: post.id,
    available: true,
    authorAccountId: post.authorAccountId,
    authorName: author.name,
    authorPhoto: author.photo,
    type: post.type,
    title: post.title?.trim() || post.simulation?.statementTitle || null,
    excerpt: excerptOf(post.content),
    thumbnail: post.attachments?.find((a) => a.kind === 'IMAGE') ?? null,
    createdAt: post.createdAt,
  };
}

/** O id da «história» de uma publicação: o do original, numa partilha ou citação; o próprio, nas outras. */
export function storyOf(post: { id: number; sharedPost?: { id: number } | null; type?: string }): number {
  return post.type && isShareType(post.type) && post.sharedPost ? post.sharedPost.id : post.id;
}

/** A história de um item do feed: o original e as partilhas que o levam são a mesma, e só aparece uma vez. */
export function storyKey(item: { kind: string; post?: { id: number; sharedPost?: { id: number } | null; type?: string } | null; statement?: { id: number } | null }): string {
  if (item.kind !== 'post') return `s${item.statement?.id}`;
  return item.post ? `p${storyOf(item.post)}` : 'p?';
}

/** Uma partilha recebida, tal como o servidor a agrega (`GET /feed/shares/received`). */
export interface ReceivedShare {
  postId: number;
  postTitle: string | null;
  postExcerpt: string | null;
  shareCount: number;
  lastSharerName: string | null;
  lastSharedAt: string;
}

/** O texto da notificação ao autor: uma linha por publicação, com os outros agregados («e mais 2»). */
export function receivedShareText(share: Pick<ReceivedShare, 'shareCount' | 'postTitle' | 'postExcerpt'>): string {
  const label = (share.postTitle || share.postExcerpt || '').trim().slice(0, 60);
  const target = label ? ` «${label}»` : '';
  const others = share.shareCount - 1;
  if (others <= 0) return `partilhou a tua publicação${target}`;
  return `e mais ${others === 1 ? 'uma pessoa' : `${others} pessoas`} partilharam a tua publicação${target}`;
}
