import { notFound } from 'next/navigation';
import { RefreshError } from '@/components/refresh-error';
import { PostPage } from '@/components/post-page';
import { readConversation } from '@/lib/comments';
import { loadAuthors } from '@/lib/feed';
import { getProfile } from '@/lib/me';
import { findPost } from '@/lib/post-page';
import { COMMENTS_PAGE } from '@/lib/post-thread-rules';
import { fullName } from '@/lib/profile';

export const metadata = { title: 'Publicação · Kixi' };

/**
 * A publicação em destaque e a conversa completa, partilhável por link: `/post/ID` e, para um comentário, `/post/ID#comentario-ID`.
 * Substitui `/discussao/[id]`, que redireciona para aqui.
 */
export default async function PostRoute({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const profile = await getProfile();
  if (profile.kind !== 'ok') {
    return <RefreshError title="Não foi possível abrir a publicação" message="O servidor não respondeu a tempo. Tenta de novo." />;
  }
  const me = profile.me;
  const post = await findPost(id, me.currentClass?.id ?? null);
  if (!post) notFound();
  const [authors, conversation] = await Promise.all([loadAuthors([post], me.accountId), readConversation(id, 1, COMMENTS_PAGE)]);

  return (
    <PostPage
      post={post}
      author={authors[post.authorAccountId]}
      myAccountId={me.accountId}
      myName={fullName(me) || 'Tu'}
      myPhoto={me.photo ?? null}
      myClassId={me.currentClass?.id ?? null}
      initialComments={conversation.ok ? conversation.comments : []}
      // Um 404 na conversa de um post que existe é «da escola do autor»; outro erro é uma falha a repetir.
      commentsEnabled={conversation.ok || conversation.status === 404}
      commentsError={conversation.ok || conversation.status === 404 ? null : conversation.message}
    />
  );
}
