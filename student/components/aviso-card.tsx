'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { marcarAvisoLidoAction } from '@/lib/notice-actions';
import { bodyLines, linkLabel, safeHref, validityLabel, type Notice } from '@/lib/notice-rules';
import { sinceLabel } from '@/lib/attempt-history';
import { useNow } from '@/lib/use-now';
import { cn } from '@/lib/utils';

/** Um aviso: o texto é sempre texto (nunca HTML), com as quebras do autor. Por ler tem um ponto e o botão «Marcar como lido». */
export function AvisoCard({ notice }: { notice: Notice }) {
  const router = useRouter();
  const now = useNow();
  const [pending, start] = useTransition();
  const link = safeHref(notice.linkUrl);
  const anexo = safeHref(notice.attachmentUrl);
  const important = notice.priority === 'IMPORTANT';
  const validade = validityLabel(notice.expiresAt);

  const marcar = () => start(async () => { await marcarAvisoLidoAction(notice.id); router.refresh(); });

  return (
    <article
      data-testid="aviso"
      aria-label={notice.title}
      className={cn('flex flex-col gap-2.5 rounded-xl border border-border bg-card p-4', important && !notice.read && 'border-warning/40 bg-warning-soft')}
    >
      <header className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {!notice.read && <span className="size-[7px] shrink-0 rounded-full bg-destructive" aria-label="Novo" />}
        {important && <Badge variant="warning">Importante</Badge>}
        <span className="min-w-0 text-sm text-muted-foreground">{notice.institutionName} · {sinceLabel(notice.createdAt, now) ?? ''}{validade ? ` · ${validade}` : ''}</span>
      </header>
      <h2 className="m-0 text-[17px] font-extrabold leading-snug tracking-[-0.01em]">{notice.title}</h2>
      <div className="flex flex-col gap-1 text-[15px] leading-[1.5]">
        {bodyLines(notice.body).map((line, i) => (line === '' ? <span key={i} className="h-2" /> : <p key={i} className="m-0 whitespace-pre-wrap break-words">{line}</p>))}
      </div>
      {anexo && (
        <a href={anexo} target="_blank" rel="noopener noreferrer"><img src={anexo} alt={notice.attachmentName ?? 'Anexo do aviso'} loading="lazy" className="max-h-64 w-full rounded-lg border border-border object-cover" /></a>
      )}
      {(link || !notice.read) && (
        <footer className="flex flex-wrap items-center justify-between gap-2">
          {link ? <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 min-w-0 items-center truncate text-sm font-bold text-primary">{linkLabel(link)}</a> : <span />}
          {!notice.read && <Button type="button" size="sm" variant="outline" disabled={pending} onClick={marcar}>Marcar como lido</Button>}
        </footer>
      )}
    </article>
  );
}
