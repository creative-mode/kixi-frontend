'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { EmptyState } from '@/components/states';
import { PostCard } from '@/components/post-card';
import { Ico } from '@/components/ui/ico';
import { useMe } from '@/lib/me-context';
import { fullName, photoUrl } from '@/lib/profile';
import { loadRecommendedPageAction } from '@/lib/feed-actions';
import { attemptsLabel, itemKey, mergeRecommended, statementAction, statementMeta } from '@/lib/recommended-rules';
import type { RecommendedItem } from '@/lib/recommended';
import type { FeedAuthor } from '@/lib/feed-rules';
import type { FeedPost, PostComment } from '@/lib/feed';
import { isShareType, storyOf } from '@/lib/share-rules';

/** O cartão de um enunciado sugerido: o que é e um botão para o abrir. Abre o detalhe (#19), onde se escolhe o modo. */
function StatementCard({ item }: { item: Extract<RecommendedItem, { kind: 'statement_suggestion' }> }) {
  const s = item.statement;
  const meta = statementMeta(s);
  const attempts = attemptsLabel(s.recentAttempts);
  return (
    <article data-statement-suggestion={s.id} className="post rise">
      <Link
        prefetch={false}
        href={`/prova/${s.id}/detalhe`}
        className="flex items-center gap-3.5 rounded-[18px] border border-[#e9ebe7] bg-[#f7faf6] px-4 py-3.5 text-[#121c15] no-underline transition-colors hover:bg-[#eef5ec] focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none"
      >
        <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full bg-[#e8f3ea] text-[#1f5a2c]">
          <Ico name="file" size={22} />
        </span>
        <span className="grid min-w-0 flex-1 gap-0.5">
          <span className="text-[13px] font-semibold text-[#617066]">Enunciado sugerido</span>
          <strong className="leading-snug">{s.title?.trim() || 'Sem título'}</strong>
          {meta && <span className="truncate text-[13px] text-[#617066]">{meta}</span>}
          {attempts && <span className="text-[13px] text-[#617066]">{attempts}</span>}
        </span>
        <span className="shrink-0 rounded-full bg-[#1f5a2c] px-4 py-2 text-sm font-semibold text-white">{statementAction(s)}</span>
      </Link>
    </article>
  );
}

/**
 * O feed «Para ti»: publicações de outros alunos e enunciados sugeridos, ordenados pelo servidor
 * pelo que o aluno faz (aplausos, comentários, tentativas) e pelo que está em alta. Cada item diz porquê.
 *
 * Funciona sem escola. Numa publicação de outra escola só se pode aplaudir e denunciar: o servidor
 * não abre a conversa (`canComment`).
 */
export function RecommendedFeed({
  myAccountId,
  items,
  authors = {},
  hasMore,
  error,
  own = [],
  conversations = {},
}: {
  myAccountId: number | null;
  items: RecommendedItem[];
  authors?: Record<number, FeedAuthor>;
  hasMore: boolean;
  error?: string | null;
  /** As publicações que o aluno acabou de fazer: o servidor nunca recomenda as do próprio, por isso entram no topo daqui. */
  own?: FeedPost[];
  conversations?: Record<number, PostComment[]>;
}) {
  const me = useMe();
  const [extra, setExtra] = useState<RecommendedItem[]>([]);
  const [moreAuthors, setMoreAuthors] = useState<Record<number, FeedAuthor>>({});
  const [page, setPage] = useState(1);
  const [more, setMore] = useState(hasMore);
  const [moreError, setMoreError] = useState<string | null>(null);
  const [loading, startLoading] = useTransition();
  // O foco depois de eliminar: o cartão sai com o refresh, por isso o vizinho (ou o compositor, quando era o último)
  // recebe o foco — só depois de o cartão eliminado já ter saído da lista.
  const focusAfterDelete = useRef<{ deletedId: number; nextId: number | null } | null>(null);
  const [removed, setRemoved] = useState<number[]>([]);
  // As partilhas que o aluno acabou de fazer: entram no topo do seu feed já, como as publicações dele (kixi#700).
  const [made, setMade] = useState<FeedPost[]>([]);

  const mergedOwn = [...made, ...own].filter((p, i, all) => all.findIndex((q) => q.id === p.id) === i);
  const ownStories = new Set(mergedOwn.filter((p) => isShareType(p.type)).map((p) => storyOf(p)));
  // O original e a minha partilha dele são a mesma história: fica a partilha, no topo, e o original não se repete mais abaixo.
  const shown = mergeRecommended(items, extra).filter((i) => !(i.post && (removed.includes(i.post.id) || ownStories.has(storyOf(i.post)))));
  const ownShown = mergedOwn.filter((p) => !removed.includes(p.id) && !shown.some((i) => i.post?.id === p.id));

  useEffect(() => {
    const pending = focusAfterDelete.current;
    if (!pending) return;
    const stillThere = document.querySelector(`[data-post-id="${pending.deletedId}"]`);
    if (stillThere) return;
    focusAfterDelete.current = null;
    const card = pending.nextId != null ? document.querySelector<HTMLElement>(`[data-post-id="${pending.nextId}"]`) : null;
    const target = card?.querySelector<HTMLElement>('button[aria-label^="Comentar"]') ?? card;
    if (target) { target.focus(); return; }
    const composers = Array.from(document.querySelectorAll<HTMLElement>('[data-feed-composer]'));
    (composers.find((el) => el.getClientRects().length > 0) ?? document.getElementById('conteudo'))?.focus();
  });
  const onDeleted = (nextId: number | null, deletedId: number) => {
    focusAfterDelete.current = { deletedId, nextId };
    setRemoved((list) => [...list, deletedId]);
  };

  // O foco depois de partilhar: o cartão original sai da lista (a partilha ocupa o seu lugar, no topo), por isso o foco
  // vai para o botão da partilha nova, que diz «Já partilhaste».
  const focusShare = useRef<number | null>(null);
  useEffect(() => {
    const id = focusShare.current;
    if (id == null) return;
    const target = document.querySelector<HTMLElement>(`[data-post-id="${id}"] [data-share-trigger]`);
    if (!target) return;
    focusShare.current = null;
    window.requestAnimationFrame(() => target.focus());
  });
  const onShared = (share: FeedPost) => {
    focusShare.current = share.id;
    setMade((list) => [share, ...list.filter((p) => p.id !== share.id)]);
  };
  // Desfazer a partilha: o cartão da partilha sai do feed (e o foco vai para o vizinho, como ao eliminar).
  const onUnshared = (postId: number) => {
    const all = [...made, ...own, ...shown.flatMap((i) => (i.post ? [i.post] : []))];
    const story = storyOf(all.find((p) => p.id === postId) ?? { id: postId });
    const mine = all.filter((p) => p.type === 'share' && p.authorAccountId === myAccountId && storyOf(p) === story).map((p) => p.id);
    if (mine.length === 0) return;
    const card = document.querySelector(`[data-post-id="${mine[0]}"]`);
    const neighbour = card?.nextElementSibling ?? card?.previousElementSibling;
    const next = neighbour instanceof HTMLElement ? Number(neighbour.dataset.postId) : NaN;
    focusAfterDelete.current = { deletedId: mine[0], nextId: Number.isInteger(next) ? next : null };
    setRemoved((list) => [...list, ...mine]);
    setMade((list) => list.filter((p) => !mine.includes(p.id)));
  };

  const loadMore = () => {
    if (loading || !more) return;
    setMoreError(null);
    startLoading(async () => {
      const result = await loadRecommendedPageAction(page + 1, myAccountId).catch(() => ({
        ok: false as const,
        message: 'Não foi possível carregar mais sugestões. Verifica a ligação e tenta de novo.',
      }));
      if (!result.ok) {
        setMoreError(result.message);
        return;
      }
      setExtra((current) => mergeRecommended(current, result.items));
      setMoreAuthors((current) => ({ ...current, ...result.authors }));
      setPage((current) => current + 1);
      setMore(result.hasMore);
    });
  };

  if (error) {
    return <Alert variant="destructive">{error}</Alert>;
  }
  if (shown.length === 0 && ownShown.length === 0) {
    return (
      <EmptyState
        title="Ainda não há sugestões para ti"
        message="Faz uma simulação ou aplaude publicações: o Kixi aprende o que te interessa e enche este feed."
        action={<Button asChild variant="outline" size="sm"><Link href="/provas/montar">Montar um treino</Link></Button>}
      />
    );
  }
  return (
    <>
      <section aria-label="Para ti" className="flex flex-col md:rounded-[20px] md:border md:border-[#e9ebe7] md:bg-white md:px-6 md:py-1">
        {ownShown.map((post) => (
          <PostCard key={`own-${post.id}`} post={post} onDeleted={onDeleted} onShared={onShared} onUnshared={onUnshared} initialComments={conversations[post.id]} myClassId={me?.currentClass?.id ?? null} myAccountId={myAccountId} myName={fullName(me)} myPhoto={photoUrl(me)} />
        ))}
        {shown.map((item) =>
          item.kind === 'post' ? (
            <PostCard
              key={itemKey(item)}
              post={item.post}
              initialComments={conversations[item.post.id]}
              onDeleted={onDeleted}
              onShared={onShared}
              onUnshared={onUnshared}
              author={moreAuthors[item.post.authorAccountId] ?? authors[item.post.authorAccountId]}
              myClassId={me?.currentClass?.id ?? null}
              myAccountId={myAccountId}
              myName={fullName(me)}
              myPhoto={photoUrl(me)}
              commentsEnabled={item.canComment}
            />
          ) : (
            <StatementCard key={itemKey(item)} item={item} />
          ),
        )}
      </section>
      <div className="pb-2">
        {moreError ? (
          <Alert variant="destructive" className="flex flex-wrap items-center justify-between gap-3">
            <span className="min-w-0 flex-1">{moreError}</span>
            <Button type="button" variant="outline" size="sm" onClick={loadMore} disabled={loading}>Tentar de novo</Button>
          </Alert>
        ) : !more ? (
          <p role="status" className="text-center text-sm text-muted-foreground">Por hoje é tudo. Volta mais tarde para veres novidades.</p>
        ) : (
          <Button type="button" variant="outline" className="w-full" onClick={loadMore} disabled={loading} aria-busy={loading}>
            {loading ? <><Spinner />A carregar…</> : 'Ver mais'}
          </Button>
        )}
      </div>
    </>
  );
}
