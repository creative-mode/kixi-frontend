'use client';

import { useCallback, useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Ico } from '@/components/ui/ico';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { PostActionsMenu } from '@/components/post-actions-menu';
import { UserAvatar } from '@/components/user-avatar';
import { sinceLabel } from '@/lib/attempt-history';
import { useNow } from '@/lib/use-now';
import { commentAuthorLabel } from '@/lib/feed-rules';
import { MathText } from '@/lib/shared/math-text';
import { acceptCommentAction, addCommentAction, deleteCommentAction, getCommentsAction, refreshConversationAction, updateCommentAction } from '@/lib/feed-actions';
import type { PostComment } from '@/lib/feed';
import { COMMENTS_PAGE, MAX_DEEP_LINK_PAGES, arrangeComments, commentAnchor, commentIdOfHash, mergeComments, moreLabel, newcomers, pageMayHaveMore, type CommentOrder } from '@/lib/post-thread-rules';

/** Quanto tempo o realce de um comentário (novo ou do deep link) fica à vista. */
const FLASH_MS = 4000;
/** De quanto em quanto tempo a conversa se relê enquanto o separador está à vista. */
const POLL_MS = 20000;

const scrollToComment = (id: number) => {
  const el = document.getElementById(commentAnchor(id));
  if (!el) return false;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
  el.focus({ preventScroll: true });
  return true;
};

/**
 * A conversa completa de uma publicação: a resposta aceite no topo, os comentários por ordem, «ver mais» por páginas,
 * a caixa de comentar (fixa ao fundo no telemóvel, no topo no computador), o realce do que chegou de novo e o deep link
 * `#comentario-ID`. O servidor não tem respostas aninhadas (um comentário não aponta a outro), por isso o fio é plano.
 */
export function PostConversation({ postId, isPostAuthor, myName, myPhoto, initialComments, initialCount, enabled, initialError, onCount }: {
  postId: number;
  isPostAuthor: boolean;
  myName: string;
  myPhoto: string | null;
  initialComments: PostComment[];
  initialCount: number;
  /** Falso numa publicação de outra escola: a conversa é da escola do autor. */
  enabled: boolean;
  initialError: string | null;
  onCount: (n: number) => void;
}) {
  const toast = useToast();
  const now = useNow();
  const [comments, setComments] = useState(initialComments);
  const [order, setOrder] = useState<CommentOrder>('antigos');
  const [pages, setPages] = useState(1);
  const [more, setMore] = useState(pageMayHaveMore(initialComments.length));
  const [count, setCount] = useState(initialCount);
  const [error, setError] = useState<string | null>(initialError);
  const [loadingMore, setLoadingMore] = useState(false);
  const [flash, setFlash] = useState<number[]>([]);
  const [fresh, setFresh] = useState<number[]>([]);
  const [announce, setAnnounce] = useState('');
  const [draft, setDraft] = useState('');
  const [sendError, setSendError] = useState<string | null>(null);
  const [sending, startSending] = useTransition();
  const [editing, setEditing] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [hashMissing, setHashMissing] = useState(false);
  /** O comentário a levar ao ecrã assim que estiver desenhado: escolher o alvo e deixar o efeito mexer evita correr com o React. */
  const [target, setTarget] = useState<number | null>(null);
  const live = useRef({ comments, pages, writing: false, version: 0 });
  live.current.comments = comments;
  live.current.pages = pages;
  const field = useRef<HTMLTextAreaElement>(null);
  const bar = useRef<HTMLFormElement>(null);

  const setTotal = useCallback((n: number) => { setCount(n); onCount(n); }, [onCount]);

  const highlight = useCallback((ids: number[]) => {
    if (ids.length === 0) return;
    setFlash((f) => [...new Set([...f, ...ids])]);
    window.setTimeout(() => setFlash((f) => f.filter((x) => !ids.includes(x))), FLASH_MS);
  }, []);

  useEffect(() => {
    if (target == null || !comments.some((c) => c.id === target)) return;
    if (scrollToComment(target)) {
      highlight([target]);
      setTarget(null);
    }
  }, [target, comments, highlight]);

  // A caixa fixa sobe com o teclado virtual: no Android o teclado encolhe só a janela visível e a barra ficaria por baixo dele.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const place = () => {
      const lift = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      bar.current?.style.setProperty('--teclado', `${lift}px`);
    };
    place();
    vv.addEventListener('resize', place);
    vv.addEventListener('scroll', place);
    return () => { vv.removeEventListener('resize', place); vv.removeEventListener('scroll', place); };
  }, []);

  // Deep link: abre as páginas que forem precisas até aparecer o comentário, leva-o ao ecrã e realça-o.
  useEffect(() => {
    let cancelled = false;
    const go = async () => {
      const wanted = commentIdOfHash(window.location.hash);
      if (wanted == null) return;
      setHashMissing(false);
      let list = live.current.comments;
      let page = live.current.pages;
      let keep = more;
      while (!list.some((c) => c.id === wanted) && keep && page < MAX_DEEP_LINK_PAGES && !cancelled) {
        const r = await getCommentsAction(postId, page + 1, COMMENTS_PAGE);
        if (!r.ok) break;
        page += 1;
        list = mergeComments(list, r.comments);
        keep = pageMayHaveMore(r.comments.length);
        if (cancelled) return;
        setComments(list);
        setPages(page);
        setMore(keep);
      }
      if (cancelled) return;
      if (!list.some((c) => c.id === wanted)) { setHashMissing(true); return; }
      setTarget(wanted);
    };
    void go();
    const onHash = () => { void go(); };
    window.addEventListener('hashchange', onHash);
    return () => { cancelled = true; window.removeEventListener('hashchange', onHash); };
    // Só no arranque e quando o hash muda: o resto lê-se de `live`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [postId]);

  // Acompanhar a conversa: uma releitura leve enquanto o separador está à vista. Uma releitura que começou antes de uma escrita
  // do próprio é descartada, para não tirar da lista o comentário que ele acabou de enviar.
  useEffect(() => {
    if (!enabled) return;
    const tick = async () => {
      if (document.visibilityState !== 'visible' || live.current.writing) return;
      const started = live.current.version;
      const r = await refreshConversationAction(postId, live.current.pages);
      if (!r.ok || live.current.writing || live.current.version !== started) return;
      const added = newcomers(live.current.comments, r.comments);
      const same = r.comments.length === live.current.comments.length
        && r.comments.every((c, i) => { const o = live.current.comments[i]; return o && o.id === c.id && o.content === c.content && o.isAccepted === c.isAccepted; });
      if (!same) setComments(r.comments);
      if (r.commentCount != null) setTotal(r.commentCount);
      if (added.length > 0) {
        setFresh((f) => [...new Set([...f, ...added])]);
        setAnnounce(`${added.length} ${added.length === 1 ? 'comentário novo' : 'comentários novos'}.`);
      }
    };
    const timer = window.setInterval(() => { void tick(); }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [enabled, postId, setTotal]);

  const loadMore = async () => {
    setLoadingMore(true);
    setError(null);
    const r = await getCommentsAction(postId, pages + 1, COMMENTS_PAGE);
    setLoadingMore(false);
    if (!r.ok) { setError(r.message); return; }
    setComments((c) => mergeComments(c, r.comments));
    setPages((p) => p + 1);
    setMore(pageMayHaveMore(r.comments.length));
  };

  const send = (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setSendError(null);
    live.current.writing = true;
    startSending(async () => {
      const r = await addCommentAction(postId, text);
      live.current.writing = false;
      live.current.version += 1;
      if (!r.ok) { setSendError(r.message); return; }
      setDraft('');
      if (field.current) field.current.style.height = '';
      setComments((c) => mergeComments(c, [r.comment]));
      setTotal(count + 1);
      setAnnounce('Comentário publicado.');
      // O comentário novo vem para o ecrã e realça-se, como quando chega o de outra pessoa; a ordem «recentes» põe-no no topo.
      setTarget(r.comment.id);
    });
  };

  const accept = async (c: PostComment) => {
    const r = await acceptCommentAction(postId, c.id);
    if (!r.ok) { toast(r.message); return; }
    setComments((list) => list.map((x) => ({ ...x, isAccepted: x.id === c.id ? !c.isAccepted : false })));
    toast(c.isAccepted ? 'Aceitação retirada.' : 'Resposta aceite.');
  };

  const save = async (c: PostComment) => {
    const text = editDraft.trim();
    if (!text) return;
    if (text === c.content) { setEditing(null); return; }
    setSaving(true);
    const r = await updateCommentAction(postId, c.id, text);
    setSaving(false);
    if (!r.ok) { toast(r.message); return; }
    setComments((list) => list.map((x) => (x.id === c.id ? { ...x, content: r.comment.content, edited: r.comment.edited ?? true } : x)));
    setEditing(null);
    toast('Comentário editado.');
  };

  const remove = async (c: PostComment) => {
    const r = await deleteCommentAction(postId, c.id);
    if (r.ok) {
      setComments((list) => list.filter((x) => x.id !== c.id));
      setTotal(Math.max(0, count - 1));
    }
    return r;
  };

  const showFresh = () => {
    const first = arrangeComments(comments.filter((c) => fresh.includes(c.id)), order).rest[0];
    if (first) setTarget(first.id);
    highlight(fresh);
    setFresh([]);
  };

  const { accepted, rest } = arrangeComments(comments, order);
  const row = (c: PostComment, boxed = false) => {
    const who = commentAuthorLabel(c.displayName, c.mine);
    const lit = flash.includes(c.id);
    return (
      <li
        key={c.id}
        id={commentAnchor(c.id)}
        tabIndex={-1}
        className={`flex scroll-mt-20 flex-col gap-2.5 px-3 py-4 outline-none ${boxed ? 'rounded-2xl' : '-mx-3 relative after:absolute after:inset-x-3 after:bottom-0 after:h-px after:bg-border last:after:hidden'} transition-colors duration-700 focus-visible:ring-[3px] focus-visible:ring-ring/40 ${lit ? 'bg-accent' : ''}`}
      >
        <div className="flex items-start gap-3">
          <UserAvatar name={who} src={c.mine ? myPhoto : c.photo} size={38} />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            {c.mine
              ? <strong className="text-sm">{who}</strong>
              : <Link prefetch={false} href={`/u/${c.authorAccountId}`} className="inline-flex min-h-6 items-center self-start text-sm font-bold hover:underline">{who}<span className="sr-only">, ver perfil</span></Link>}
            <span className="lbl">{sinceLabel(c.createdAt, now) ?? ''}{c.edited ? ' · editado' : ''}{fresh.includes(c.id) ? ' · novo' : ''}</span>
          </span>
          {c.mine && editing !== c.id && (
            <PostActionsMenu what="comentário" disabled={saving} onEdit={() => { setEditing(c.id); setEditDraft(c.content); }} onDelete={() => remove(c)} deletedMessage="Comentário eliminado." />
          )}
        </div>
        {c.isAccepted && (
          <span className="chk -mt-0.5 font-bold text-success">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
            Resposta aceite
          </span>
        )}
        {editing === c.id ? (
          <form className="grid gap-2" onSubmit={(e) => { e.preventDefault(); void save(c); }}>
            <Input value={editDraft} onChange={(e) => setEditDraft(e.target.value)} aria-label="Editar comentário" maxLength={500} autoFocus disabled={saving} />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" size="sm" disabled={saving} onClick={() => setEditing(null)}>Cancelar</Button>
              <Button type="submit" size="sm" disabled={saving || !editDraft.trim()}>{saving ? 'A guardar…' : 'Guardar'}</Button>
            </div>
          </form>
        ) : (
          <p className="m-0 text-[15px] leading-normal break-words whitespace-pre-line"><MathText text={c.content} normalize /></p>
        )}
        {isPostAuthor && !c.mine && editing !== c.id && (
          <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => { void accept(c); }}>
            {c.isAccepted ? 'Retirar como resposta' : 'Aceitar como resposta'}
          </Button>
        )}
      </li>
    );
  };

  return (
    <section id="conversa" aria-labelledby="conversa-titulo" className="mt-8 scroll-mt-16 border-t border-border pt-6">
      <div className="flex items-center justify-between gap-3">
        <h2 id="conversa-titulo" className="m-0 text-base font-extrabold">Conversa <span className="font-semibold text-muted-foreground">· {count}</span></h2>
        {comments.length > 1 && (
          <div role="group" aria-label="Ordenar os comentários" className="flex gap-1">
            {([['antigos', 'Mais antigos'], ['recentes', 'Mais recentes']] as const).map(([v, label]) => (
              <button key={v} type="button" aria-pressed={order === v} onClick={() => setOrder(v)} className="h-10 rounded-full px-3 text-[13px] font-bold text-muted-foreground aria-pressed:bg-accent aria-pressed:text-accent-foreground">{label}</button>
            ))}
          </div>
        )}
      </div>

      {enabled ? (
        <form
          ref={bar}
          id="responder"
          onSubmit={send}
          style={{ bottom: 'calc(var(--ck-banner-h, 0px) + var(--teclado, 0px))' }}
          className="fixed inset-x-0 z-30 flex items-end gap-2 border-t border-border bg-white px-4 pt-2 pb-[calc(8px+env(safe-area-inset-bottom))] md:static md:z-auto md:mt-4 md:border-0 md:p-0"
        >
          <span className="hidden pb-0.5 md:block"><UserAvatar name={myName} src={myPhoto} size={38} /></span>
          <label htmlFor="comentario-novo" className="sr-only">Escrever um comentário</label>
          <textarea
            id="comentario-novo"
            ref={field}
            rows={1}
            value={draft}
            maxLength={500}
            placeholder="Escreve uma resposta"
            onChange={(e) => { setDraft(e.target.value); e.target.style.height = 'auto'; e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px`; }}
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) e.currentTarget.form?.requestSubmit(); }}
            className="min-h-11 min-w-0 flex-1 resize-none rounded-3xl border border-input bg-secondary px-4 py-[11px] text-base leading-[22px] outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30 md:text-sm"
          />
          <Button type="submit" size="icon" variant="ghost" aria-label="Enviar comentário" disabled={sending || !draft.trim()}><Ico name="send" size={22} /></Button>
        </form>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">Os comentários desta publicação são da escola do autor.</p>
      )}
      {sendError && <Alert variant="destructive" className="mt-3">{sendError}</Alert>}
      <p className="sr-only" role="status" aria-live="polite">{announce}</p>

      {fresh.length > 0 && (
        <Button type="button" variant="outline" size="sm" className="mt-4" onClick={showFresh}>
          Ver {fresh.length} {fresh.length === 1 ? 'comentário novo' : 'comentários novos'}
        </Button>
      )}
      {hashMissing && <Alert className="mt-4">Esse comentário já não está disponível.</Alert>}

      {accepted && (
        <div className="mt-4 rounded-2xl border border-success/40 bg-success-soft/40">
          <ol className="m-0 flex list-none flex-col p-0">{row(accepted, true)}</ol>
        </div>
      )}
      {rest.length > 0 && <ol className="m-0 mt-4 flex list-none flex-col p-0">{rest.map((c) => row(c))}</ol>}

      {enabled && comments.length === 0 && !error && (
        <p className="mt-6 text-center text-sm text-muted-foreground">Ainda ninguém comentou. Começa tu a conversa.</p>
      )}
      {error && (
        <Alert variant="destructive" className="mt-4 flex items-center justify-between gap-3">
          <span className="min-w-0 flex-1">{error}</span>
          <Button type="button" variant="outline" size="sm" onClick={comments.length === 0 ? () => { void refreshConversationAction(postId, 1).then((r) => { if (r.ok) { setComments(r.comments); setError(null); setMore(pageMayHaveMore(r.comments.length)); } else setError(r.message); }); } : () => { void loadMore(); }}>Tentar de novo</Button>
        </Alert>
      )}
      {loadingMore && <div className="mt-4 grid gap-3" aria-hidden><Skeleton className="h-16 w-full" /><Skeleton className="h-16 w-full" /></div>}
      {more && !loadingMore && !error && (
        <Button type="button" variant="outline" className="mt-4 w-full md:w-auto" onClick={() => { void loadMore(); }}>{moreLabel(count, comments.length)}</Button>
      )}
    </section>
  );
}
