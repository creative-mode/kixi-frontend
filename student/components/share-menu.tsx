'use client';

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, useTransition } from 'react';
import { createPortal } from 'react-dom';
import { Check, MessageSquareQuote, Repeat2, Undo2 } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/toast';
import { SharedPostCard } from '@/components/shared-post-card';
import { sharePostAction, unsharePostAction } from '@/lib/feed-actions';
import type { FeedPost } from '@/lib/feed';
import { embedFromPost, MAX_SHARE_COMMENT, remainingChars, shareButtonLabel, shareCountOf } from '@/lib/share-rules';
import { cn } from '@/lib/utils';

const DESKTOP = '(min-width: 768px)';
const subscribeDesktop = (notify: () => void) => {
  const query = window.matchMedia(DESKTOP);
  query.addEventListener('change', notify);
  return () => query.removeEventListener('change', notify);
};
const useIsDesktop = () => useSyncExternalStore(subscribeDesktop, () => window.matchMedia(DESKTOP).matches, () => false);

const POPOVER_WIDTH = 340;

/**
 * O botão «Partilhar» de uma publicação (kixi#700): mostra quantas vezes foi partilhada e abre uma folha com duas
 * opções, «Partilhar» e «Partilhar com comentário». Em telemóvel é uma folha que sobe do fundo; em ecrã largo, um
 * balão junto ao botão. Quem já partilhou vê o estado e pode desfazer. O foco entra na folha, o Tab não sai dela e o
 * Escape fecha-a devolvendo o foco ao botão.
 *
 * O servidor decide tudo (só se partilha o que já se vê; partilhar uma partilha partilha o original): aqui só se
 * mostram as respostas, em português, e se atualiza o contador e o estado.
 */
export function ShareMenu({
  post,
  author,
  onShared,
  onUnshared,
}: {
  post: FeedPost;
  /** Quem escreveu a publicação, para a pré-visualização do cartão no compositor. */
  author: { name: string; photo: string | null };
  /** A partilha acabou de ser criada: o feed do próprio mostra-a no topo. */
  onShared?: (share: FeedPost) => void;
  /** A partilha simples foi desfeita (o id é o da publicação que se partilhou). */
  onUnshared?: (postId: number) => void;
}) {
  const toast = useToast();
  const desktop = useIsDesktop();
  const [count, setCount] = useState(shareCountOf(post));
  const [mine, setMine] = useState(!!post.sharedByMe);
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<'menu' | 'compose'>('menu');
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const titleId = useId();

  // O servidor volta a dizer o estado quando a página recarrega: o que ele diz vale mais do que o que se tinha.
  useEffect(() => { setCount(shareCountOf(post)); }, [post.shareCount]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setMine(!!post.sharedByMe); }, [post.sharedByMe]);

  const close = useCallback((returnFocus = true) => {
    setOpen(false);
    setStep('menu');
    setError(null);
    if (returnFocus) window.requestAnimationFrame(() => trigger.current?.focus());
  }, []);

  // Balão em ecrã largo: alinhado com o botão, dentro da página (rola com ela), por baixo ou, sem espaço, por cima.
  useLayoutEffect(() => {
    if (!open || !desktop) return;
    const button = trigger.current?.getBoundingClientRect();
    const height = panel.current?.offsetHeight ?? 0;
    if (!button) return;
    const left = Math.max(8, Math.min(window.innerWidth - POPOVER_WIDTH - 8, button.left - 8)) + window.scrollX;
    const below = button.bottom + 8 + height <= window.innerHeight;
    const top = (below ? button.bottom + 8 : Math.max(8, button.top - 8 - height)) + window.scrollY;
    setPos({ left, top });
  }, [open, desktop, step, error, mine]);

  // O foco entra na folha: no primeiro botão, ou no texto do comentário.
  useEffect(() => {
    if (!open) return;
    const frame = window.requestAnimationFrame(() => {
      const target = panel.current?.querySelector<HTMLElement>(step === 'compose' ? 'textarea' : 'button');
      target?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open, step]);

  useEffect(() => {
    if (!open) return;
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); close(); return; }
      if (event.key !== 'Tab') return;
      // Só o que se vê: o «Cancelar» da folha de telemóvel está escondido no balão, e o Tab nunca lá chega.
      const items = Array.from(panel.current?.querySelectorAll<HTMLElement>('button:not([disabled]), textarea, a[href]') ?? [])
        .filter((el) => el.getClientRects().length > 0);
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [open, close]);

  const doShare = (text?: string) => {
    setError(null);
    startTransition(async () => {
      const result = await sharePostAction(post.id, text);
      if (!result.ok) { setError(result.message); return; }
      const quote = !!text?.trim();
      // O servidor devolve os números do original: valem mais do que somar um à mão.
      setCount(result.post.shareCount ?? count + 1);
      if (!quote) setMine(true);
      setComment('');
      onShared?.(result.post);
      close();
      toast(quote ? 'Partilhaste com o teu comentário.' : 'Partilhaste a publicação.');
    });
  };

  const undo = () => {
    setError(null);
    startTransition(async () => {
      const result = await unsharePostAction(post.id);
      if (!result.ok) { setError(result.message); return; }
      setMine(false);
      setCount((c) => Math.max(0, c - 1));
      onUnshared?.(post.id);
      close();
      toast('Partilha removida.');
    });
  };

  const left = remainingChars(comment);
  const row = 'flex min-h-14 w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors hover:bg-secondary focus-visible:bg-secondary focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none disabled:opacity-50';

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={cn('acao', mine && 'bg-accent text-accent-foreground')}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={shareButtonLabel(count, mine)}
        title="Partilhar"
        data-share-trigger
        onClick={() => (open ? close(false) : setOpen(true))}
      >
        <Repeat2 size={17} strokeWidth={2.2} aria-hidden="true" />
        {count > 0 ? count : ''}
      </button>

      {open && typeof document !== 'undefined' && createPortal(
        <>
          <div className="fixed inset-0 z-[60] bg-black/40 md:bg-transparent" onClick={() => close(false)} aria-hidden="true" data-share-backdrop />
          <div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            data-share-panel={step}
            style={desktop && pos ? { left: pos.left, top: pos.top, width: POPOVER_WIDTH } : undefined}
            className={cn(
              'z-[61] border border-border bg-popover text-popover-foreground',
              // Telemóvel: folha do fundo, com a margem segura do ecrã. Ecrã largo: balão sob o botão.
              'fixed inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-2xl p-4 pb-[calc(16px+env(safe-area-inset-bottom))]',
              'md:absolute md:inset-x-auto md:bottom-auto md:max-h-none md:rounded-2xl md:p-3',
            )}
          >
            <span aria-hidden="true" className="mx-auto mb-3 block h-1 w-10 rounded-full bg-border md:hidden" />
            {step === 'menu' ? (
              <div className="grid gap-1">
                <h2 id={titleId} className="m-0 px-3 pb-1 text-[15px] font-extrabold">Partilhar publicação</h2>
                {mine ? (
                  <>
                    <p className="m-0 flex min-h-14 items-center gap-3 rounded-xl bg-accent px-3 py-2 text-accent-foreground" data-share-state="shared">
                      <Check size={20} aria-hidden="true" className="shrink-0" />
                      <span className="grid text-sm"><strong>Já partilhaste</strong><span>Os teus colegas veem-na no teu nome.</span></span>
                    </p>
                    <button type="button" className={row} disabled={pending} aria-busy={pending} onClick={undo} data-share-action="undo">
                      <Undo2 size={20} aria-hidden="true" className="shrink-0 text-muted-foreground" />
                      <span className="grid text-sm"><strong>{pending ? 'A desfazer…' : 'Desfazer partilha'}</strong><span className="text-muted-foreground">Retira a tua partilha.</span></span>
                    </button>
                  </>
                ) : (
                  <button type="button" className={row} disabled={pending} aria-busy={pending} onClick={() => doShare()} data-share-action="share">
                    <Repeat2 size={20} aria-hidden="true" className="shrink-0 text-primary" />
                    <span className="grid text-sm"><strong>{pending ? 'A partilhar…' : 'Partilhar'}</strong><span className="text-muted-foreground">Mostra-a aos teus colegas, sem texto teu.</span></span>
                  </button>
                )}
                <button type="button" className={row} disabled={pending} onClick={() => { setError(null); setStep('compose'); }} data-share-action="quote">
                  <MessageSquareQuote size={20} aria-hidden="true" className="shrink-0 text-primary" />
                  <span className="grid text-sm"><strong>Partilhar com comentário</strong><span className="text-muted-foreground">Escreve o que pensas; a publicação vai por baixo.</span></span>
                </button>
                {error && <Alert variant="destructive" className="mt-1" role="alert">{error}</Alert>}
                <Button type="button" variant="ghost" className="mt-1 md:hidden" onClick={() => close()}>Cancelar</Button>
              </div>
            ) : (
              <form
                className="grid gap-3"
                onSubmit={(event) => { event.preventDefault(); if (comment.trim()) doShare(comment); }}
              >
                <h2 id={titleId} className="m-0 text-[15px] font-extrabold">Partilhar com comentário</h2>
                <label className="grid gap-1.5 text-sm font-semibold">
                  O teu comentário
                  <Textarea
                    value={comment}
                    onChange={(event) => { setComment(event.target.value); setError(null); }}
                    maxLength={MAX_SHARE_COMMENT}
                    rows={3}
                    placeholder="O que achas desta publicação?"
                    disabled={pending}
                    aria-describedby={`${titleId}-count`}
                    data-share-comment
                  />
                  <span id={`${titleId}-count`} className={cn('text-xs font-normal', left < 100 ? 'text-warning' : 'text-muted-foreground')} aria-live="polite">
                    {left < 100 ? `Faltam ${left} caracteres` : `Até ${MAX_SHARE_COMMENT} caracteres`}
                  </span>
                </label>
                <SharedPostCard shared={embedFromPost(post, author)} preview />
                {error && <Alert variant="destructive" role="alert">{error}</Alert>}
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" size="sm" disabled={pending} onClick={() => { setError(null); setStep('menu'); }}>Voltar</Button>
                  <Button type="submit" size="sm" disabled={pending || !comment.trim()} aria-busy={pending} data-share-submit>{pending ? 'A partilhar…' : 'Partilhar'}</Button>
                </div>
              </form>
            )}
          </div>
        </>,
        document.body,
      )}
    </>
  );
}
