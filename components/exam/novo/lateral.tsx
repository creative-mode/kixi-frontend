'use client';

import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { alternarPainel, type PainelId } from '@/lib/exam/novo-layout';

export interface PainelDaLateral {
  id: PainelId;
  rotulo: string;
  icone: ReactNode;
  conteudo: ReactNode;
  /** Mostra uma contagem junto ao ícone (avisos por ler, questões por resolver). */
  distintivo?: number;
}

/**
 * Uma lateral do novo construtor: um trilho de ícones com rótulo e, ao lado, o painel aberto.
 * Em ecrãs muito largos (`2xl`) o painel ocupa uma coluna ao lado da folha; abaixo disso abre como gaveta sobre ela, para a folha não ficar espremida.
 */
export function Lateral({ lado, paineis, aberto, onAlterar }: {
  lado: 'esquerda' | 'direita';
  paineis: PainelDaLateral[];
  aberto: PainelId | null;
  onAlterar: (id: PainelId | null) => void;
}) {
  const painel = paineis.find((p) => p.id === aberto) ?? null;

  useEffect(() => {
    if (!painel) return;
    const fechar = (event: KeyboardEvent) => { if (event.key === 'Escape') onAlterar(null); };
    window.addEventListener('keydown', fechar);
    return () => window.removeEventListener('keydown', fechar);
  }, [painel, onAlterar]);

  if (paineis.length === 0) return null;
  const esquerda = lado === 'esquerda';
  return (
    <>
      {painel && <button type="button" aria-label="Fechar o painel" className="fixed inset-0 z-30 bg-black/30 2xl:hidden print:hidden" onClick={() => onAlterar(null)} />}
      <div className={cn('flex shrink-0 print:hidden', esquerda ? 'flex-row' : 'flex-row-reverse')}>
        <nav aria-label={esquerda ? 'Painéis da esquerda' : 'Painéis da direita'} className="flex w-12 flex-col md:w-[4.5rem] items-stretch gap-1 border-border bg-card p-1.5 [&:not(:last-child)]:border-r">
          {paineis.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={aberto === p.id}
              aria-label={p.rotulo}
              title={p.rotulo}
              onClick={() => onAlterar(alternarPainel(aberto, p.id))}
              className={cn(
                'relative grid min-h-11 place-items-center gap-0.5 rounded-lg px-1 py-1.5 text-[10px] font-semibold outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50',
                aberto === p.id ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
              )}
            >
              {p.icone}
              <span className="leading-none max-md:sr-only">{p.rotulo}</span>
              {p.distintivo ? <span className="absolute right-0.5 top-0.5 grid min-w-4 place-items-center rounded-full bg-warning px-1 text-[10px] text-white">{p.distintivo}</span> : null}
            </button>
          ))}
        </nav>
        {painel && (
          <section
            aria-label={painel.rotulo}
            className={cn(
              'z-40 flex w-[min(22rem,90vw)] flex-col gap-3 overflow-y-auto border-border bg-card p-3',
              'max-2xl:fixed max-2xl:inset-y-0 max-2xl:shadow-xl', esquerda ? 'max-2xl:left-12 md:max-2xl:left-[4.5rem] border-r' : 'max-2xl:right-12 md:max-2xl:right-[4.5rem] border-l',
              '2xl:max-h-[calc(100dvh-7rem)] 2xl:sticky 2xl:top-24',
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold">{painel.rotulo}</h2>
              <button type="button" aria-label={`Fechar ${painel.rotulo}`} onClick={() => onAlterar(null)} className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-secondary"><X size={16} aria-hidden /></button>
            </div>
            {painel.conteudo}
          </section>
        )}
      </div>
    </>
  );
}
