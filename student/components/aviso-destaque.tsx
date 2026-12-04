import Link from 'next/link';
import { highlightedNotice, moreUnreadImportant, type Notice } from '@/lib/notice-rules';

const megafone = (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="m3 11 14-6v14L3 13z" /><path d="M7 13.5V18a2 2 0 0 0 4 0v-2.5" />
  </svg>
);

/**
 * O aviso importante da escola, no topo do Início: uma linha, o título e quem o emitiu, sem corpo nem botões.
 * Só aparece um (o mais recente por ler); os outros ficam nas Notificações. Sem aviso importante por ler não ocupa espaço.
 */
export function AvisoDestaque({ items }: { items: readonly Notice[] }) {
  const notice = highlightedNotice(items);
  if (!notice) return null;
  const more = moreUnreadImportant(items, notice);
  return (
    <Link
      href="/notificacoes?aba=avisos"
      data-testid="aviso-destaque"
      className="flex items-center gap-3 rounded-xl border border-border bg-warning-soft px-3.5 py-3 text-foreground no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-card text-warning">{megafone}</span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-[15px] font-bold leading-snug">{notice.title}</span>
        <span className="truncate text-sm text-muted-foreground">Aviso de {notice.institutionName}{more > 0 ? ` · mais ${more}` : ''}</span>
      </span>
      <span className="shrink-0 text-sm font-bold text-primary">Ver</span>
    </Link>
  );
}
