'use client';

import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Ico } from '@/components/ui/ico';
import { BackLink } from '@/components/back-link';
import { PostActionsMenu } from '@/components/post-actions-menu';
import { PostBody, PostHeader } from '@/components/post-parts';
import { PostConversation } from '@/components/post-conversation';
import { ShareMenu } from '@/components/share-menu';
import { SharedPostCard } from '@/components/shared-post-card';
import { PostReportForm } from '@/components/post-report-form';
import { sinceLabel } from '@/lib/attempt-history';
import { useNow } from '@/lib/use-now';
import { authorView, postTypeLabel, type FeedAuthor } from '@/lib/feed-rules';
import { deletePostAction, setReactionAction } from '@/lib/feed-actions';
import type { FeedPost, PostComment } from '@/lib/feed';
import { canShare, isShareType } from '@/lib/share-rules';
import { FeedReaction, type ReactionSnapshot } from '@/lib/feed-reaction';

/**
 * A publicação em destaque e a conversa completa. O post vem inteiro (todos os blocos, imagens, anexos, desafio, cartão de
 * prova), sem truncar; os contadores e as ações são os do cartão do feed, e por baixo a conversa em fio.
 */
export function PostPage({ post, author: authorProfile, myAccountId, myName, myPhoto, myClassId, initialComments, commentsEnabled, commentsError }: {
  post: FeedPost;
  author?: FeedAuthor;
  myAccountId: number;
  myName: string;
  myPhoto: string | null;
  myClassId: number | null;
  initialComments: PostComment[];
  commentsEnabled: boolean;
  commentsError: string | null;
}) {
  const router = useRouter();
  const now = useNow();
  const [reactionController] = useState(() => new FeedReaction(post.hasReacted, (target) => setReactionAction(post.id, target)));
  const [reaction, setReaction] = useState<ReactionSnapshot>(reactionController.snapshot);
  const [count, setCount] = useState(post.commentCount);
  const [reporting, setReporting] = useState(false);
  const [reported, setReported] = useState(false);
  const [pending, start] = useTransition();
  useEffect(() => reactionController.subscribe(setReaction), [reactionController]);
  useEffect(() => reactionController.syncConfirmed(post.hasReacted), [post.hasReacted, reactionController]);

  const author = authorView(post, myAccountId, authorProfile, myClassId, { name: myName, photo: myPhoto });
  const mine = post.authorAccountId === myAccountId;
  const sharing = isShareType(post.type);
  const shareAllowed = canShare(post, myAccountId, myClassId != null).allowed;
  const studyTip = post.type === 'topic';
  const typeLabel = studyTip ? 'Dica de estudo' : postTypeLabel(post.type);
  const noun = count === 1 ? 'comentário' : 'comentários';

  const removePost = async () => {
    const r = await deletePostAction(post.id);
    if (r.ok) router.replace('/inicio');
    return r;
  };

  return (
    <div className="mx-auto flex w-full max-w-[680px] min-w-0 flex-col px-4 pt-1 pb-28 md:px-0 md:pt-4 md:pb-12">
      <div className="sticky top-0 z-20 -mx-2 flex items-center gap-1 bg-white py-1 md:static md:mx-0 md:-ml-3 md:pb-2">
        <BackLink href="/inicio" />
        <h1 className="m-0 text-base font-extrabold">Publicação</h1>
      </div>

      <article data-post-id={post.id} className="mt-2 min-w-0">
        <PostHeader
          author={{ name: author.name, photo: author.photo, verified: author.verified, classmate: author.classmate, href: author.mine ? undefined : `/u/${post.authorAccountId}` }}
          typeLabel={typeLabel}
          when={sinceLabel(post.createdAt, now) ?? ''}
          edited={post.edited}
        />
        {post.title && <h2 className="m-0 mt-4 text-[22px] leading-tight font-extrabold break-words">{post.title}</h2>}
        <PostBody
          post={{ ...post, title: null }}
          correctionHref={mine && post.simulation?.simulationId != null ? `/resultado?prova=${post.simulation.simulationId}` : null}
        />

        {sharing && post.sharedPost && <SharedPostCard shared={post.sharedPost} className="mt-2.5" />}

        <span className="acoes">
          <a href="#responder" className="acao no-underline" aria-label={`Comentar, ${count} ${noun}`} title="Comentar" onClick={(e) => { const f = document.getElementById('comentario-novo'); if (f) { e.preventDefault(); f.focus(); } }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 1 4 7.5L3 21l1.6-4.3A8.96 8.96 0 0 1 3 12Z" /></svg>{count}
          </a>
          <button type="button" className="acao" aria-pressed={reaction.reacted} aria-label={reaction.reacted ? 'Aplaudido, tocar para retirar' : 'Aplaudir'} title="Aplaudir" disabled={pending || reaction.pending} aria-busy={reaction.pending} onClick={() => start(() => reactionController.toggle())}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 11v9H4v-9zm0 0 4-7a2 2 0 0 1 3.6 1.7L13 10h5a2 2 0 0 1 2 2.3l-1.2 6A2 2 0 0 1 16.8 20H9a2 2 0 0 1-2-2" /></svg>{reaction.reacted ? 1 : ''}
          </button>
          {shareAllowed && <ShareMenu post={post} author={{ name: author.name, photo: author.photo }} />}
          {!mine && (
            <button type="button" className="acao ml-auto" aria-pressed={reporting || reported} aria-label="Denunciar publicação" title="Denunciar" disabled={reported} onClick={() => setReporting((v) => !v)}>
              <Ico name="flag" filled={reporting || reported} size={15} />
            </button>
          )}
          {mine && (
            <PostActionsMenu
              what="publicação"
              className="ml-auto"
              canEdit={!post.isAutoGenerated && post.type !== 'simulation' && !sharing}
              onEdit={() => router.push(`/publicar?editar=${post.id}`)}
              onDelete={removePost}
              deletedMessage="Publicação eliminada."
            />
          )}
        </span>
        {reaction.pending && <p className="sr-only" role="status" aria-live="polite">A guardar o aplauso…</p>}
        {reaction.error && (
          <Alert variant="destructive" className="mt-3 flex items-center justify-between gap-3">
            <span>{reaction.error}</span>
            <Button type="button" variant="outline" size="sm" disabled={reaction.pending || pending} onClick={() => start(() => reactionController.retry())}>Tentar de novo</Button>
          </Alert>
        )}
        {reported && <Alert variant="success" className="mt-3">Denúncia enviada. A equipa da escola vai rever.</Alert>}
        {reporting && !reported && <PostReportForm postId={post.id} onDone={() => { setReported(true); setReporting(false); }} onCancel={() => setReporting(false)} />}
      </article>

      <PostConversation
        postId={post.id}
        isPostAuthor={mine}
        myName={myName}
        myPhoto={myPhoto}
        initialComments={initialComments}
        initialCount={post.commentCount}
        enabled={commentsEnabled}
        initialError={commentsError}
        onCount={setCount}
      />
    </div>
  );
}
