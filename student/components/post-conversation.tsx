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
import { acceptCommentAction, addCommentAction, deleteCommentAction, getCommentAction, getCommentsAction, getRepliesAction, refreshConversationAction, updateCommentAction } from '@/lib/feed-actions';
import type { PostComment } from '@/lib/feed';
import { COMMENTS_PAGE, MAX_DEEP_LINK_PAGES, MAX_DEEP_LINK_REPLY_PAGES, REPLIES_PAGE, addToThread, appendReplies, arrangeComments, commentAnchor, commentIdOfHash, hasMoreReplies, locate, mapComment, mergeComments, mergeThread, moreLabel, moreRepliesLabel, newcomers, pageMayHaveMore, removeFromThread, repliesOf, repliesToggleLabel, replyTarget, replyTotal, threadSignature, type CommentOrder } from '@/lib/post-thread-rules';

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
 * `#comentario-ID`. O fio tem dois níveis (comentário → resposta): «Responder» abre a caixa por baixo do comentário e liga a
 * resposta à raiz do fio com «@nome» do autor respondido; as respostas ficam recolhidas atrás de «Ver N respostas» e leem-se
 * por páginas.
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
  /** Os fios (comentários de topo) com as respostas à vista. */
  const [open, setOpen] = useState<number[]>([]);
  /** O comentário a que se está a responder: a caixa abre por baixo dele. */
  const [replyBox, setReplyBox] = useState<{ id: number; label: string } | null>(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [replyError, setReplyError] = useState<string | null>(null);
  const [replySending, setReplySending] = useState(false);
  const [loadingReplies, setLoadingReplies] = useState<number | null>(null);
  const [repliesError, setRepliesError] = useState<Record<number, string>>({});
  /** Fios cujas respostas já se leram até ao fim (o servidor devolveu uma página curta). */
  const [exhausted, setExhausted] = useState<number[]>([]);
  const replyPages = useRef<Record<number, number>>({});
  const replyField = useRef<HTMLTextAreaElement>(null);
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
    if (target == null || !locate(comments, target)) return;
    if (scrollToComment(target)) {
      highlight([target]);
      setTarget(null);
    }
  }, [target, comments, open, highlight]);

  // A caixa de resposta abre com o foco no campo e o cursor depois do «@nome ».
  useEffect(() => {
    if (!replyBox) return;
    const field = replyField.current;
    if (!field) return;
    field.focus({ preventScroll: false });
    field.setSelectionRange(field.value.length, field.value.length);
    field.style.height = 'auto';
    field.style.height = `${Math.min(field.scrollHeight, 120)}px`;
    // Só quando a caixa muda de comentário: escrever não pode voltar a pôr o cursor no fim.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [replyBox?.id]);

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

  // Deep link: abre as páginas que forem precisas até aparecer o comentário (ou, numa resposta, o fio dela), abre o fio, leva-o ao ecrã e realça-o.
  useEffect(() => {
    let cancelled = false;
    const go = async () => {
      const wanted = commentIdOfHash(window.location.hash);
      if (wanted == null) return;
      setHashMissing(false);
      let list = live.current.comments;
      let page = live.current.pages;
      let keep = more;
      const known = locate(list, wanted);
      if (known) {
        setOpen((o) => [...new Set([...o, known.root.id])]);
        setTarget(wanted);
        return;
      }
      // Uma só leitura diz se é uma resposta e de que fio; um servidor sem este endpoint obriga a procurar entre os comentários de topo.
      const one = await getCommentAction(postId, wanted);
      if (cancelled) return;
      const rootId = one.ok ? (one.comment.parentCommentId ?? one.comment.id) : wanted;
      while (!list.some((c) => c.id === rootId) && keep && page < MAX_DEEP_LINK_PAGES && !cancelled) {
        const r = await getCommentsAction(postId, page + 1, COMMENTS_PAGE);
        if (!r.ok) break;
        page += 1;
        list = mergeThread(list, mergeComments(list, r.comments));
        keep = pageMayHaveMore(r.comments.length);
        if (cancelled) return;
        setComments(list);
        setPages(page);
        setMore(keep);
      }
      if (cancelled) return;
      const root = list.find((c) => c.id === rootId);
      if (!root) { setHashMissing(true); return; }
      if (rootId !== wanted) {
        let replyPage = replyPages.current[rootId] ?? 0;
        while (!locate(list, wanted) && replyPage < MAX_DEEP_LINK_REPLY_PAGES && !cancelled) {
          const r = await getRepliesAction(postId, rootId, replyPage + 1, REPLIES_PAGE);
          if (!r.ok) break;
          replyPage += 1;
          replyPages.current[rootId] = replyPage;
          list = appendReplies(list, rootId, r.comments);
          if (cancelled) return;
          setComments(list);
          if (r.comments.length < REPLIES_PAGE) { setExhausted((x) => [...new Set([...x, rootId])]); break; }
        }
      }
      if (cancelled) return;
      if (!locate(list, wanted)) { setHashMissing(true); return; }
      setOpen((o) => [...new Set([...o, rootId])]);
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
      // A releitura só traz o início de cada fio: junta-se ao que já está aberto em vez de o fechar.
      const merged = mergeThread(live.current.comments, r.comments);
      if (threadSignature(merged) !== threadSignature(live.current.comments)) setComments(merged);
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
      setComments((c) => addToThread(c, r.comment));
      setTotal(count + 1);
      setAnnounce('Comentário publicado.');
      // O comentário novo vem para o ecrã e realça-se, como quando chega o de outra pessoa; a ordem «recentes» põe-no no topo.
      setTarget(r.comment.id);
    });
  };

  const startReply = (c: PostComment) => {
    const t = replyTarget(live.current.comments, c.id);
    if (!t) return;
    setReplyBox({ id: c.id, label: t.label });
    setReplyDraft(t.mention);
    setReplyError(null);
  };

  const cancelReply = () => {
    const id = replyBox?.id;
    setReplyBox(null);
    setReplyDraft('');
    setReplyError(null);
    // O foco volta ao «Responder» que abriu a caixa, para quem navega com o teclado não se perder.
    if (id != null) window.requestAnimationFrame(() => document.getElementById(`responder-a-${id}`)?.focus());
  };

  const sendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyBox || replySending) return;
    const text = replyDraft.trim();
    // Só a menção, sem mais nada, não é uma resposta.
    if (!text || text === replyTarget(live.current.comments, replyBox.id)?.mention.trim()) return;
    const answered = replyBox.id;
    setReplyError(null);
    setReplySending(true);
    live.current.writing = true;
    const r = await addCommentAction(postId, text, answered);
    live.current.writing = false;
    live.current.version += 1;
    setReplySending(false);
    if (!r.ok) { setReplyError(r.message); return; }
    setReplyBox(null);
    setReplyDraft('');
    setComments((c) => addToThread(c, r.comment));
    setOpen((o) => [...new Set([...o, r.comment.parentCommentId ?? r.comment.id])]);
    setTotal(count + 1);
    setAnnounce('Resposta publicada.');
    setTarget(r.comment.id);
  };

  const loadReplies = async (rootId: number) => {
    setLoadingReplies(rootId);
    setRepliesError((e) => { const { [rootId]: _drop, ...rest } = e; return rest; });
    const page = (replyPages.current[rootId] ?? 0) + 1;
    const r = await getRepliesAction(postId, rootId, page, REPLIES_PAGE);
    setLoadingReplies(null);
    if (!r.ok) { setRepliesError((e) => ({ ...e, [rootId]: r.message })); return; }
    replyPages.current[rootId] = page;
    setComments((c) => appendReplies(c, rootId, r.comments));
    if (r.comments.length < REPLIES_PAGE) setExhausted((x) => [...new Set([...x, rootId])]);
  };

  const toggleThread = (top: PostComment) => {
    const isOpen = open.includes(top.id);
    setOpen((o) => (isOpen ? o.filter((x) => x !== top.id) : [...o, top.id]));
    // Ao abrir, lê-se a primeira página se faltarem respostas além das 2 que já vieram com o comentário.
    if (!isOpen && hasMoreReplies(top) && !exhausted.includes(top.id) && !replyPages.current[top.id] && loadingReplies !== top.id) void loadReplies(top.id);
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
    setComments((list) => mapComment(list, c.id, (x) => ({ ...x, content: r.comment.content, edited: r.comment.edited ?? true })));
    setEditing(null);
    toast('Comentário editado.');
  };

  const remove = async (c: PostComment) => {
    const r = await deleteCommentAction(postId, c.id);
    if (r.ok) {
      setComments((list) => removeFromThread(list, c.id));
      if (replyBox?.id === c.id) { setReplyBox(null); setReplyDraft(''); }
      setTotal(Math.max(0, count - 1));
    }
    return r;
  };

  const showFresh = () => {
    const first = arrangeComments(comments.filter((c) => fresh.includes(c.id)), order).rest[0];
    const reply = comments.flatMap(repliesOf).find((r) => fresh.includes(r.id));
    const wanted = first ?? reply;
    if (wanted) {
      const root = locate(comments, wanted.id)?.root.id;
      if (root != null) setOpen((o) => [...new Set([...o, root])]);
      setTarget(wanted.id);
    }
    highlight(fresh);
    setFresh([]);
  };

  const { accepted, rest } = arrangeComments(comments, order);

  /** A caixa de resposta, por baixo do comentário a que se responde. */
  const replyComposer = (c: PostComment) => {
    if (replyBox?.id !== c.id) return null;
    return (
      <form onSubmit={(e) => { void sendReply(e); }} className="mt-1 flex min-w-0 flex-col gap-2" aria-label={`Responder a ${replyBox.label}`}>
        <label htmlFor="resposta-nova" className="sr-only">Responder a {replyBox.label}</label>
        <textarea
          id="resposta-nova"
          ref={replyField}
          rows={1}
          value={replyDraft}
          maxLength={500}
          disabled={replySending}
          placeholder="Escreve a tua resposta"
          onChange={(e) => { setReplyDraft(e.target.value); e.target.style.height = 'auto'; e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px`; }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') { e.preventDefault(); cancelReply(); }
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) e.currentTarget.form?.requestSubmit();
          }}
          className="min-h-11 w-full min-w-0 resize-none rounded-2xl border border-input bg-secondary px-4 py-[11px] text-base leading-[22px] outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30 md:text-sm"
        />
        {replyError && <Alert variant="destructive" role="alert">{replyError}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" size="sm" className="min-h-10" disabled={replySending} onClick={cancelReply}>Cancelar</Button>
          <Button type="submit" size="sm" className="min-h-10" disabled={replySending || !replyDraft.trim()}>{replySending ? 'A enviar…' : 'Responder'}</Button>
        </div>
      </form>
    );
  };

  /** O corpo de um comentário ou resposta: autor, tempo, texto (ou formulário de edição) e as ações. */
  const commentBody = (c: PostComment, isReply: boolean) => {
    const who = commentAuthorLabel(c.displayName, c.mine);
    return (
      <>
        <div className="flex min-w-0 items-start gap-3">
          <UserAvatar name={who} src={c.mine ? myPhoto : c.photo} size={isReply ? 30 : 38} />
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
          <p className="m-0 min-w-0 text-[15px] leading-normal break-words whitespace-pre-line"><MathText text={c.content} normalize /></p>
        )}
        {editing !== c.id && (
          <div className="-mt-1 flex flex-wrap items-center gap-x-1">
            {enabled && (
              <button
                type="button"
                id={`responder-a-${c.id}`}
                aria-label={c.mine ? 'Responder ao teu comentário' : `Responder a ${who}`}
                aria-expanded={replyBox?.id === c.id}
                onClick={() => (replyBox?.id === c.id ? cancelReply() : startReply(c))}
                className="-ml-2 inline-flex min-h-10 min-w-10 items-center rounded-full px-3 text-[13px] font-bold text-muted-foreground hover:bg-accent hover:text-accent-foreground focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none"
              >
                Responder
              </button>
            )}
            {!isReply && isPostAuthor && !c.mine && (
              <Button type="button" variant="outline" size="sm" className="min-h-10" onClick={() => { void accept(c); }}>
                {c.isAccepted ? 'Retirar como resposta' : 'Aceitar como resposta'}
              </Button>
            )}
          </div>
        )}
        {replyComposer(c)}
      </>
    );
  };

  /** Uma resposta: dentro do fio, com o seu próprio âncora para o deep link e o realce. */
  const replyRow = (r: PostComment) => (
    <li
      key={r.id}
      id={commentAnchor(r.id)}
      tabIndex={-1}
      className={`flex min-w-0 scroll-mt-20 flex-col gap-2 rounded-xl px-2 py-3 outline-none transition-colors duration-700 focus-visible:ring-[3px] focus-visible:ring-ring/40 ${flash.includes(r.id) ? 'bg-accent' : ''}`}
    >
      {commentBody(r, true)}
    </li>
  );

  /** Um comentário de topo com o seu fio de respostas, recolhido por omissão. */
  const row = (c: PostComment, boxed = false) => {
    const lit = flash.includes(c.id);
    const replies = repliesOf(c);
    const total = replyTotal(c);
    const isOpen = open.includes(c.id);
    const listId = `respostas-${c.id}`;
    const who = commentAuthorLabel(c.displayName, c.mine);
    const more = hasMoreReplies(c) && !exhausted.includes(c.id);
    return (
      <li key={c.id} className={boxed ? 'min-w-0' : '-mx-3 relative min-w-0 after:absolute after:inset-x-3 after:bottom-0 after:h-px after:bg-border last:after:hidden'}>
        <div
          id={c.deleted ? undefined : commentAnchor(c.id)}
          tabIndex={c.deleted ? undefined : -1}
          className={`flex min-w-0 scroll-mt-20 flex-col gap-2.5 px-3 py-4 outline-none ${boxed ? 'rounded-2xl' : ''} transition-colors duration-700 focus-visible:ring-[3px] focus-visible:ring-ring/40 ${lit ? 'bg-accent' : ''}`}
        >
          {c.deleted ? <p className="m-0 text-sm text-muted-foreground italic">Comentário eliminado</p> : commentBody(c, false)}
          {total > 0 && (
            <button
              type="button"
              aria-expanded={isOpen}
              aria-controls={listId}
              aria-label={`${repliesToggleLabel(total, isOpen)}${c.deleted || c.mine ? '' : ` de ${who}`}`}
              onClick={() => toggleThread(c)}
              className="-ml-2 inline-flex min-h-10 items-center gap-1.5 self-start rounded-full px-3 text-[13px] font-bold text-primary hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none"
            >
              <Ico name="chevron" size={14} className={isOpen ? '-rotate-90' : 'rotate-90'} aria-hidden />
              {repliesToggleLabel(total, isOpen)}
            </button>
          )}
        </div>
        {isOpen && (
          <div id={listId} className="mr-3 mb-3 ml-6 min-w-0 border-l border-border pl-3">
            {replies.length > 0 && <ol className="m-0 flex min-w-0 list-none flex-col p-0">{replies.map(replyRow)}</ol>}
            {loadingReplies === c.id && <div className="mt-2 grid gap-2" aria-hidden><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /></div>}
            {loadingReplies === c.id && <p className="sr-only" role="status">A carregar as respostas…</p>}
            {repliesError[c.id] && (
              <Alert variant="destructive" className="mt-2 flex items-center justify-between gap-3">
                <span className="min-w-0 flex-1">{repliesError[c.id]}</span>
                <Button type="button" variant="outline" size="sm" className="min-h-10" onClick={() => { void loadReplies(c.id); }}>Tentar de novo</Button>
              </Alert>
            )}
            {more && loadingReplies !== c.id && !repliesError[c.id] && (
              <button type="button" onClick={() => { void loadReplies(c.id); }} className="-ml-2 inline-flex min-h-10 items-center rounded-full px-3 text-[13px] font-bold text-primary hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none">
                {moreRepliesLabel(total - replies.length)}
              </button>
            )}
            {replies.length === 0 && loadingReplies !== c.id && !repliesError[c.id] && <p className="m-0 py-2 text-sm text-muted-foreground">Ainda não há respostas visíveis.</p>}
          </div>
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
          className={`${replyBox ? 'max-md:hidden ' : ''}fixed inset-x-0 z-30 flex items-end gap-2 border-t border-border bg-white px-4 pt-2 pb-[calc(8px+env(safe-area-inset-bottom))] md:static md:z-auto md:mt-4 md:border-0 md:p-0`}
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
