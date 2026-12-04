'use client';

import { useState } from 'react';
import Link from 'next/link';
import { EyeOff } from 'lucide-react';
import { UserAvatar } from '@/components/user-avatar';
import { attachmentUrl } from '@/lib/attachments';
import { UNAVAILABLE_LABEL, type SharedPostView } from '@/lib/share-rules';
import { MathText } from '@/lib/shared/math-text';
import { postTypeLabel } from '@/lib/feed-rules';
import { sinceLabel } from '@/lib/attempt-history';
import { cn } from '@/lib/utils';

/**
 * O cartão compacto do original, dentro de uma partilha ou citação (kixi#700): autor, título ou primeiro texto,
 * miniatura se houver, e uma ligação para abrir o original. Sem botões de aplaudir, comentar ou partilhar: esses são
 * da publicação de quem partilhou. Quando o original já não está disponível (apagado, escondido, denunciado ou de
 * alguém que bloqueou quem vê) mostra só o aviso, sem nada do conteúdo.
 *
 * `preview` desliga a ligação: no compositor de uma citação o cartão é só uma pré-visualização.
 */
export function SharedPostCard({ shared, preview = false, className }: { shared: SharedPostView; preview?: boolean; className?: string }) {
  const [thumbFailed, setThumbFailed] = useState(false);

  if (!shared.available) {
    return (
      <div data-shared-post="unavailable" className={cn('flex items-center gap-3 rounded-xl border border-dashed border-border bg-secondary px-3.5 py-3 text-sm text-muted-foreground', className)}>
        <EyeOff size={18} aria-hidden="true" className="shrink-0" />
        <span>{UNAVAILABLE_LABEL}</span>
      </div>
    );
  }

  const name = shared.authorName?.trim() || 'Colega';
  const heading = shared.title?.trim();
  const when = shared.createdAt ? sinceLabel(shared.createdAt) : null;
  const thumb = shared.thumbnail && !thumbFailed ? shared.thumbnail : null;

  const body = (
    <>
      <span className="flex items-center gap-2">
        <UserAvatar name={name} src={shared.authorPhoto ?? null} size={24} />
        <span className="min-w-0 truncate text-[13px] font-bold">{name}</span>
        <span className="shrink-0 text-xs text-muted-foreground">
          {shared.type ? postTypeLabel(shared.type) : ''}{when ? `${shared.type ? ', ' : ''}${when}` : ''}
        </span>
      </span>
      <span className="flex min-w-0 items-start gap-3">
        <span className="grid min-w-0 flex-1 gap-1">
          {heading && <strong className="line-clamp-2 text-sm leading-snug">{heading}</strong>}
          {shared.excerpt && <span className="line-clamp-3 text-sm leading-snug text-foreground/90 break-words"><MathText text={shared.excerpt} normalize /></span>}
          {!heading && !shared.excerpt && <span className="text-sm text-muted-foreground">Publicação sem texto</span>}
        </span>
        {thumb && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={attachmentUrl(thumb.id)}
            alt=""
            loading="lazy"
            decoding="async"
            onError={() => setThumbFailed(true)}
            className="size-16 shrink-0 rounded-lg bg-secondary object-cover"
          />
        )}
      </span>
    </>
  );

  const shell = 'grid gap-2 rounded-xl border border-border bg-white px-3.5 py-3 text-foreground no-underline';
  if (preview) {
    return <div data-shared-post="preview" className={cn(shell, className)}>{body}</div>;
  }
  return (
    <Link
      prefetch={false}
      href={`/discussao/${shared.id}`}
      data-shared-post={shared.id}
      aria-label={`Abrir a publicação original de ${name}`}
      className={cn(shell, 'min-h-11 transition-colors hover:bg-secondary focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none', className)}
    >
      {body}
    </Link>
  );
}
