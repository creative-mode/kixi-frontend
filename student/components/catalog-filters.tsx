'use client';

import { useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Os filtros do catálogo, recolhidos atrás de um botão redondo (com o número de filtros ativos no canto): a lista
 * aparece logo e os filtros só ocupam espaço quando se pedem. Com `lead` (o campo de pesquisa) o botão fica na mesma
 * linha, à direita dele. Mudar um filtro aplica-o: não é preciso carregar em «Filtrar».
 */
export function CatalogFilters({ active, children, lead }: { active: number; children: React.ReactNode; lead?: React.ReactNode }) {
  const [open, setOpen] = useState(active > 0);
  return (
    <div className="grid gap-3">
      <div className="flex items-center gap-2.5">
        {lead && <div className="min-w-0 flex-1">{lead}</div>}
        <button
          type="button"
          aria-expanded={open}
          aria-controls="filtros-catalogo"
          aria-label={active > 0 ? `Filtros, ${active} ativos` : 'Filtros'}
          onClick={() => setOpen((v) => !v)}
          className={cn(
            'relative inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-full border text-sm font-semibold outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/40',
            lead ? 'w-12' : 'px-4',
            open || active > 0 ? 'border-primary/30 bg-accent text-accent-foreground' : 'border-border bg-card text-foreground hover:bg-secondary',
          )}
        >
          <SlidersHorizontal className="size-[18px]" aria-hidden />
          {!lead && <span>Filtros</span>}
          {active > 0 && <span aria-hidden className="absolute -top-1 -right-1 grid size-5 place-items-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground">{active}</span>}
        </button>
      </div>
      <div
        id="filtros-catalogo"
        className={cn('flex-wrap gap-3 rounded-2xl bg-secondary p-3', open ? 'flex' : 'hidden')}
        onChange={(e) => (e.target as HTMLElement).closest('form')?.requestSubmit()}
      >
        {children}
      </div>
    </div>
  );
}
