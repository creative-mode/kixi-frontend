'use client';

import type { ReactNode } from 'react';
import { Check, Printer, Save, ScanText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';

/**
 * A barra de cima do novo construtor, numa faixa: o nome e o estado da prova, as ferramentas da questão em foco
 * e as acções da prova. Em ecrã largo (xl) tudo cabe numa faixa; abaixo disso as ferramentas descem para uma segunda linha.
 */
export function BarraSuperior({ titulo, estado, ferramentas, onImportar, onGuardar, onPublicar, onImprimir, guardarDesativado, publicarDesativado, imprimirDesativado, aGuardar, motivo }: {
  titulo: string;
  estado: string | null;
  ferramentas: ReactNode;
  onImportar: () => void;
  onGuardar: () => void;
  onPublicar: () => void;
  onImprimir: () => void;
  guardarDesativado: boolean;
  publicarDesativado: boolean;
  imprimirDesativado: boolean;
  aGuardar: boolean;
  /** O que explica os botões desactivados, em texto: um `title` não chega a quem usa toque ou teclado. */
  motivo: string | null;
}) {
  return (
    <header className="sticky top-0 z-20 border-b bg-card/95 backdrop-blur print:hidden">
      {/* Uma faixa só em ecrã largo (xl): nome, ferramentas e acções; abaixo disso as ferramentas descem para uma segunda linha. */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-1.5">
        <div className="min-w-0 flex-1 xl:max-w-[15rem] xl:flex-none">
          <p className="truncate text-sm font-bold" title={titulo}>{titulo}</p>
          {estado && <p className="text-xs text-muted-foreground" role="status">{estado}</p>}
        </div>
        <div role="toolbar" aria-label="Ferramentas da questão" className="order-last flex w-full flex-wrap items-center gap-1 border-t pt-1.5 xl:order-none xl:w-auto xl:flex-1 xl:flex-nowrap xl:border-0 xl:pt-0">{ferramentas}</div>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={onImportar} aria-label="Importar" title="Importar de imagem ou PDF"><ScanText aria-hidden /> <span className="max-2xl:sr-only">Importar</span></Button>
          <Button type="button" variant="outline" size="sm" onClick={onImprimir} disabled={imprimirDesativado} aria-label="Imprimir" title="Imprimir ou guardar em PDF"><Printer aria-hidden /> <span className="max-2xl:sr-only">Imprimir</span></Button>
          <Button type="button" variant="outline" size="sm" onClick={onGuardar} disabled={guardarDesativado} aria-label="Guardar" title="Guardar" aria-describedby={motivo ? 'novo-motivo' : undefined}><Save aria-hidden /> <span className="max-2xl:sr-only">Guardar</span></Button>
          <Button type="button" size="sm" onClick={onPublicar} disabled={publicarDesativado} aria-describedby={motivo ? 'novo-motivo' : undefined}>
            {aGuardar ? <Spinner className="size-4" /> : <Check aria-hidden />} <span className="max-md:sr-only">Publicar</span>
          </Button>
        </div>
      </div>
      {motivo && <p id="novo-motivo" className="border-t bg-warning-soft px-3 py-1 text-xs text-warning">{motivo}</p>}
    </header>
  );
}
