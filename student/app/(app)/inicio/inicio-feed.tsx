'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { Alert } from '@/components/ui/alert';
import { PostComposer } from '@/components/post-composer';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { RefreshError } from '@/components/refresh-error';
import { PostCard } from '@/components/post-card';
import { UserAvatar } from '@/components/user-avatar';
import { EmptyState } from '@/components/states';
import { LinkSchoolCard } from '@/components/link-school-card';
import Link from 'next/link';
import { useMe } from '@/lib/me-context';
import { fullName, photoUrl } from '@/lib/profile';
import { loadFeedPageAction } from '@/lib/feed-actions';
import { isLastFeedPage, mergeFeedPages } from '@/lib/feed-pagination';
import type { FeedPost, PostComment } from '@/lib/feed';
import type { FeedAuthor } from '@/lib/feed-rules';

/** O centro do início: as salas de prova, o compositor e o feed da turma. Os dados vêm por props:
 *  este ficheiro é cliente e tudo se lê no servidor, com o cookie da sessão (ver ./page.tsx). */
export function InicioFeed({
  myAccountId,
  classId,
  posts,
  authors = {},
  conversations = {},
  feedError,
  salas,
}: {
  myAccountId: number | null;
  classId: number | null;
  posts: FeedPost[];
  authors?: Record<number, FeedAuthor>;
  /** As conversas das primeiras publicações, já lidas no servidor: o painel abre sem ir à rede. */
  conversations?: Record<number, PostComment[]>;
  feedError?: string | null;
  /** As salas de prova, lidas no servidor (#795): ficam no topo, antes do compositor. */
  salas?: React.ReactNode;
}) {
  const me = useMe();
  // As páginas seguintes ficam ao lado da primeira: a lista do servidor continua a ser a
  // página 1, e o «Ver mais» só acrescenta o que ainda não está no ecrã.
  const [extra, setExtra] = useState<FeedPost[]>([]);
  const [moreAuthors, setMoreAuthors] = useState<Record<number, FeedAuthor>>({});
  // Otimistas do compositor do telemóvel: entram no topo na mesma sessão (#796).
  const [optimistic, setOptimistic] = useState<FeedPost[]>([]);
  const [page, setPage] = useState(1);
  const [end, setEnd] = useState(() => isLastFeedPage(posts.length));
  const [moreError, setMoreError] = useState<string | null>(null);
  const [loading, startLoading] = useTransition();
  // O foco depois de eliminar: o cartão sai com o refresh, por isso o vizinho (ou o compositor,
  // quando era o último) recebe o foco. Só se foca quando o cartão eliminado já saiu da lista:
  // antes disso o nó do vizinho ainda vai ser trocado pelo refresh e o foco perder-se-ia.
  const focusAfterDelete = useRef<{ deletedId: number; nextId: number | null } | null>(null);

  const loaded = mergeFeedPages(posts, extra);
  const shown = [...optimistic, ...loaded];

  // O botão flutuante só existe quando o compositor do topo sai da viewport (#796, revisão):
  // na parte de cima da página o campo já está vendo e tapar publicações é a queixa original.
  const composerRef = useRef<HTMLDivElement>(null);
  const [composerVisible, setComposerVisible] = useState(true);
  useEffect(() => {
    const el = composerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) setComposerVisible(entry.isIntersecting);
    }, { threshold: 0 });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const pending = focusAfterDelete.current;
    if (!pending || shown.some((p) => p.id === pending.deletedId)) return;
    focusAfterDelete.current = null;
    const card = pending.nextId != null ? document.querySelector<HTMLElement>(`[data-post-id="${pending.nextId}"]`) : null;
    const cardTarget = card?.querySelector<HTMLElement>('button[aria-label^="Comentar"]') ?? card;
    if (cardTarget) { cardTarget.focus(); return; }
    const composers = Array.from(document.querySelectorAll<HTMLElement>('[data-feed-composer]'));
    const visible = composers.find((el) => el.getClientRects().length > 0);
    (visible ?? document.getElementById('conteudo'))?.focus();
  }, [shown]);

  // Depois de publicar, o servidor devolve uma página 1 nova. As páginas seguintes já não
  // encaixam nela (a mais recente empurrou as outras), por isso voltam a ser pedidas.
  const firstPageIds = posts.map((p) => p.id).join(',');
  const seenFirstPage = useRef(firstPageIds);
  useEffect(() => {
    if (seenFirstPage.current === firstPageIds) return;
    seenFirstPage.current = firstPageIds;
    setExtra([]);
    setOptimistic([]);
    setPage(1);
    setEnd(isLastFeedPage(posts.length));
    setMoreError(null);
  }, [firstPageIds, posts.length]);

  /** Pede a página seguinte. Um erro deixa as publicações que já estão no ecrã e oferece
   *  «Tentar de novo»; o fim só se sabe quando o servidor devolve menos do que uma página. */
  const loadMore = () => {
    if (!classId || loading || end) return;
    setMoreError(null);
    startLoading(async () => {
      const result = await loadFeedPageAction(classId, page + 1, myAccountId).catch(() => ({
        ok: false as const,
        message: 'Não foi possível carregar mais publicações. Verifica a ligação e tenta de novo.',
      }));
      if (!result.ok) {
        setMoreError(result.message);
        return;
      }
      setExtra((current) => mergeFeedPages(current, result.posts));
      setMoreAuthors((current) => ({ ...current, ...result.authors }));
      setPage((current) => current + 1);
      if (isLastFeedPage(result.posts.length)) setEnd(true);
    });
  };
  return (
    <div className="flex min-w-0 flex-col gap-3.5 px-4 pt-3 pb-24 md:gap-5 md:px-0 md:pt-7 md:pb-10">
      <h1 className="sr-only">Início</h1>
      {salas}
      {/* O atalho ao tutor existe para todos — com ou sem turma. */}
      <Link href="/tutor" className="flex items-center gap-3 rounded-2xl border border-[#e9ebe7] bg-white px-4 py-3 no-underline transition-colors hover:border-[#1f5a2c]/30">
        <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-[#1f5a2c] text-white">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M12 4a8 8 0 1 0 0 16c.6 0 1.2-.1 1.8-.3 1 .3 2.7.7 2.7.7l.5-2.2c1.5-1.4 2.4-3.2 2.4-5.2 0-5.2-3.9-9.4-8.8-9.4"/></svg>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold text-[#121c15]">Perguntar ao tutor</span>
          <span className="block truncate text-[13px] text-[#617066]">Escolhe uma prova e o tutor explica-a contigo</span>
        </span>
      </Link>
      {classId && (
        <>
          <Link href="/publicar" data-feed-composer className="hidden items-center gap-3 rounded-full md:flex border border-[#e9ebe7] bg-white px-3.5 py-3 text-[#121c15] no-underline">
            <UserAvatar name={fullName(me) || 'Aluno'} src={photoUrl(me)} size={44} />
            <span className="min-w-0 flex-1 truncate text-[15px] text-[#617066]">Partilha uma dúvida ou uma dica…</span>
            <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#1f5a2c] text-white"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M12 5v14M5 12h14" /></svg></span>
          </Link>
          {/* #796 no telemóvel: o campo «Partilha…» existe no topo, como no md+. */}
          <div ref={composerRef} className="md:hidden" data-feed-composer tabIndex={-1} aria-label="Compositor de publicações">
            <PostComposer classId={classId} onOptimistic={(post) => setOptimistic((current) => [post, ...current])} onOptimisticFailed={(post) => setOptimistic((current) => current.filter((p) => p.id !== post.id))} />
          </div>
        </>
      )}

      {feedError ? (
        <div><RefreshError title="Não foi possível carregar as publicações" message={feedError} /></div>
      ) : !classId ? (
        <LinkSchoolCard
          title="O feed é da tua turma"
          message="Liga-te à tua escola com o código de matrícula para veres e partilhares publicações com a turma. Entretanto, as simulações estão abertas."
        />
      ) : shown.length === 0 ? (
        <EmptyState title="Ainda não há nada por aqui" message="Sê o primeiro a partilhar uma dúvida ou um tema com a turma." />
      ) : (
        <>
          <section className="flex flex-col md:rounded-[20px] md:border md:border-[#e9ebe7] md:bg-white md:px-6 md:py-1">
          {shown.map((p) => (
            <PostCard
              key={p.id}
              post={p}
              author={moreAuthors[p.authorAccountId] ?? authors[p.authorAccountId]}
              initialComments={conversations[p.id]}
              myClassId={classId}
              myAccountId={myAccountId}
              myName={fullName(me)}
              myPhoto={photoUrl(me)}
              onDeleted={(nextId, deletedId) => {
                focusAfterDelete.current = { deletedId, nextId };
                // Quando o cartão veio de «Ver mais», a página 1 não muda e o refresh não o tira:
                // sai já da lista local, que é o que faz o efeito de foco correr.
                setExtra((list) => list.filter((p) => p.id !== deletedId));
              }}
            />
          ))}
          </section>
          <div className="pb-2">
            {moreError ? (
              <Alert variant="destructive" className="flex flex-wrap items-center justify-between gap-3">
                <span className="min-w-0 flex-1">{moreError}</span>
                <Button type="button" variant="outline" size="sm" onClick={loadMore} disabled={loading}>
                  Tentar de novo
                </Button>
              </Alert>
            ) : end ? (
              <p role="status" className="text-center text-sm text-muted-foreground">Não há mais publicações.</p>
            ) : (
              <Button type="button" variant="outline" className="w-full" onClick={loadMore} disabled={loading} aria-busy={loading}>
                {loading ? <><Spinner />A carregar…</> : 'Ver mais'}
              </Button>
            )}
          </div>
        </>
      )}
      {/* No telemóvel a porta para publicar do fundo existe quando o compositor sai do ecrã;
          com rótulo visível para não ser mais um «+» mudo por cima das publicações. */}
      {classId && !composerVisible && (
        <Link href="/publicar" aria-label="Criar publicação" data-press className="fixed right-4 bottom-[calc(84px+var(--ck-banner-h,0px))] z-20 flex h-12 items-center gap-2 rounded-full bg-[#1f5a2c] px-4 text-[14px] font-semibold text-white shadow-[0_6px_18px_rgba(18,28,21,.25)] md:hidden">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
          <span>Criar publicação</span>
        </Link>
      )}
    </div>
  );
}
