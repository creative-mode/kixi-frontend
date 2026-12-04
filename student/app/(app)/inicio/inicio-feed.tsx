'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { PostComposer } from '@/components/post-composer';
import { RecommendedFeed } from '@/components/recommended-feed';
import { UserAvatar } from '@/components/user-avatar';
import { LinkSchoolCard } from '@/components/link-school-card';
import { useMe } from '@/lib/me-context';
import { fullName, photoUrl } from '@/lib/profile';
import type { FeedPost, PostComment } from '@/lib/feed';
import type { FeedAuthor } from '@/lib/feed-rules';
import type { RecommendedItem } from '@/lib/recommended';

/** O centro do início: o compositor e um só feed, o «Para ti», onde o algoritmo mistura as publicações dos colegas
 *  e de outros alunos com enunciados sugeridos. A turma tem a sua secção própria (Turma). Os dados vêm por props:
 *  este ficheiro é cliente e tudo se lê no servidor, com o cookie da sessão (ver ./page.tsx). */
export function InicioFeed({
  myAccountId,
  classId,
  items,
  authors = {},
  hasMore,
  error,
  notice,
  ownPosts = [],
  conversations = {},
}: {
  myAccountId: number | null;
  classId: number | null;
  items: RecommendedItem[];
  authors?: Record<number, FeedAuthor>;
  hasMore: boolean;
  error?: string | null;
  /** O aviso importante da escola, quando há (discreto, no topo). */
  notice?: React.ReactNode;
  /** As publicações recentes do próprio aluno (o servidor não as recomenda): vão no topo. */
  ownPosts?: FeedPost[];
  conversations?: Record<number, PostComment[]>;
}) {
  const me = useMe();
  // Otimistas do compositor do telemóvel: entram no topo na mesma sessão (#796).
  const [optimistic, setOptimistic] = useState<FeedPost[]>([]);

  // O botão flutuante só existe quando o compositor do topo sai da viewport (#796, revisão):
  // na parte de cima da página o campo já está à vista e tapar publicações é a queixa original.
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

  return (
    <div className="flex min-w-0 flex-col gap-3.5 px-4 pt-3 pb-24 md:gap-5 md:px-0 md:pt-7 md:pb-10">
      <h1 className="sr-only">Início</h1>
      {notice}
      {classId ? (
        <>
          <Link href="/publicar" data-feed-composer className="hidden items-center gap-3 rounded-full md:flex border border-border bg-white px-3.5 py-3 text-foreground no-underline">
            <UserAvatar name={fullName(me) || 'Aluno'} src={photoUrl(me)} size={44} />
            <span className="min-w-0 flex-1 truncate text-[15px] text-muted-foreground">Partilha uma dúvida ou uma dica…</span>
            <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-white"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M12 5v14M5 12h14" /></svg></span>
          </Link>
          {/* #796 no telemóvel: o campo «Partilha…» existe no topo, como no md+. */}
          <div ref={composerRef} className="md:hidden" data-feed-composer tabIndex={-1} aria-label="Compositor de publicações">
            <PostComposer classId={classId} onOptimistic={(post) => setOptimistic((current) => [post, ...current])} onOptimisticFailed={(post) => setOptimistic((current) => current.filter((p) => p.id !== post.id))} />
          </div>
        </>
      ) : (
        <LinkSchoolCard
          compact
          title="Liga-te à tua escola"
          message="Com o código de matrícula entras na tua turma e vês o ranking e as salas de prova. Entretanto, o Kixi sugere-te o que pode interessar."
        />
      )}

      <RecommendedFeed myAccountId={myAccountId} items={items} authors={authors} hasMore={hasMore} error={error} own={[...optimistic, ...ownPosts.filter((p) => !optimistic.some((o) => o.id === p.id))]} conversations={conversations} />

      {/* No telemóvel a porta para publicar do fundo existe quando o compositor sai do ecrã;
          com rótulo visível para não ser mais um «+» mudo por cima das publicações. */}
      {classId && !composerVisible && (
        <Link href="/publicar" aria-label="Criar publicação" data-press className="fixed right-4 bottom-[calc(84px+var(--ck-banner-h,0px))] z-20 flex h-12 items-center gap-2 rounded-full bg-primary px-4 text-[14px] font-semibold text-white shadow-[0_6px_18px_rgba(18,28,21,.25)] md:hidden">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
          <span>Criar publicação</span>
        </Link>
      )}
    </div>
  );
}
