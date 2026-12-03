'use client';

import { useMemo } from 'react';
import { Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { questionStatuses, type QuestionStatus } from '@/lib/exam/draft';
import type { ExamItem } from '@/lib/exam/schools';

const LABELS: Record<QuestionStatus['state'], string> = { ok: 'pronta', review: 'a rever', incomplete: 'incompleta', empty: 'por escrever' };
const TONES: Record<QuestionStatus['state'], string> = {
  ok: 'border-input bg-card text-foreground hover:bg-secondary',
  review: 'border-warning/50 bg-warning-soft text-warning hover:bg-warning-soft/70',
  incomplete: 'border-destructive/50 bg-danger-soft text-destructive hover:bg-danger-soft/70',
  empty: 'border-dashed border-input bg-card text-muted-foreground hover:bg-secondary',
};

/**
 * O índice das questões: um botão por questão, com a cor do que ainda falta, para ver de relance onde há trabalho
 * e saltar para lá. Fica colado ao topo enquanto se percorre uma prova comprida.
 */
export function IndiceQuestoes({ items, onIr }: { items: ExamItem[]; onIr: (question: number) => void }) {
  const statuses = useMemo(() => questionStatuses(items), [items]);
  const counts = useMemo(() => statuses.reduce<Record<QuestionStatus['state'], number>>(
    (acc, s) => ({ ...acc, [s.state]: acc[s.state] + 1 }),
    { ok: 0, review: 0, incomplete: 0, empty: 0 },
  ), [statuses]);
  const firstPending = statuses.findIndex((s) => s.state !== 'ok');
  const pending = counts.review + counts.incomplete + counts.empty;

  return (
    <nav aria-label="Índice das questões" data-testid="indice-questoes" className="sticky top-16 z-10 lg:top-3 -mx-1 grid gap-2 rounded-lg border bg-card/95 p-2 backdrop-blur">
      <ol className="flex flex-wrap gap-1.5">
        {statuses.map((status, i) => (
          <li key={items[i]?.uid ?? i}>
            <button
              type="button"
              onClick={() => onIr(i + 1)}
              data-state={status.state}
              aria-label={`Questão ${i + 1}: ${status.state === 'ok' ? LABELS.ok : status.reasons.join('; ')}`}
              title={status.state === 'ok' ? 'Pronta' : status.reasons.join('; ')}
              className={cn('grid size-9 place-items-center rounded-md border text-sm font-semibold tabular-nums outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50', TONES[status.state])}
            >
              {status.state === 'ok' ? <span className="flex items-center gap-0.5">{i + 1}<Check className="size-3 text-primary" aria-hidden /></span> : i + 1}
            </button>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground" role="status">
        <span>
          {pending === 0 ? 'Todas as questões estão prontas.' : [
            counts.incomplete > 0 && `${counts.incomplete} incompleta(s)`,
            counts.review > 0 && `${counts.review} a rever`,
            counts.empty > 0 && `${counts.empty} por escrever`,
          ].filter(Boolean).join(' · ')}
        </span>
        {firstPending >= 0 && (
          <Button type="button" variant="ghost" size="sm" className="h-7" onClick={() => onIr(firstPending + 1)}>
            Ir para a primeira por resolver
          </Button>
        )}
      </div>
    </nav>
  );
}
