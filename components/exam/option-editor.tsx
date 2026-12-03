'use client';

import { ArrowDown, ArrowUp, Check, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { labelAt, move, nextLabel, type DraftOption } from '@/lib/exam/draft';
import { FormulaInput } from './formula-input';

/**
 * As opções de uma questão de escolha múltipla (ou de uma alínea).
 *
 * Os rótulos (A, B, C) são gerados e não se editam: `optionLabel` é a identidade da
 * opção dentro da pergunta e o backend recusa-o alterado. Pior, um rótulo libertado
 * continua tomado para sempre — o índice único não conhece as linhas removidas —,
 * por isso reciclar etiquetas aqui seria criar uma armadilha em que o professor
 * remove a opção B, tenta recriá-la e leva com um 409 que não explica nada.
 *
 * `where` é como se chama a questão nos rótulos de acessibilidade («questão 3a»).
 */
export function OptionEditor({
  options,
  where,
  onChange,
  papel = false,
}: {
  options: DraftOption[];
  where: string;
  onChange: (options: DraftOption[]) => void;
  /** No editor sobre a folha: cada opção numa linha, como impressa, com a correcta marcada por um círculo. */
  papel?: boolean;
}) {
  const setOption = (i: number, patch: Partial<DraftOption>) => onChange(options.map((o, j) => (j === i ? { ...o, ...patch } : o)));
  /** Só pode haver uma resposta correcta: marcar uma desmarca as outras. */
  const markCorrect = (i: number) => onChange(options.map((o, j) => ({ ...o, correct: j === i })));

  if (papel) {
    return (
      <div className="grid gap-0.5">
        {options.map((option, i) => (
          <div key={option.label || i} className="group grid gap-0.5">
            <div className="flex items-start gap-1.5">
              <button
                type="button"
                aria-pressed={option.correct}
                aria-label={option.correct ? `Opção ${option.label} é a resposta correcta` : `Marcar a opção ${option.label} como resposta correcta`}
                title={option.correct ? 'Resposta correcta' : 'Marcar como resposta correcta'}
                onClick={() => markCorrect(i)}
                className={`mt-1 grid size-5 shrink-0 place-items-center rounded-full border-2 outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 ${option.correct ? 'border-primary bg-primary text-primary-foreground' : 'border-input bg-white hover:border-primary'}`}
              >
                {option.correct ? <Check size={12} aria-hidden /> : null}
              </button>
              <span className="mt-0.5 w-5 shrink-0 text-[13px] font-semibold [font-family:Arial,Helvetica,sans-serif]">{option.label || labelAt(i)})</span>
              <FormulaInput
                value={option.text}
                onChange={(value) => setOption(i, { text: value })}
                label={`Opção ${option.label || labelAt(i)} da questão ${where}`}
                rows={1}
                compacto
                placeholder={option.image ? 'Escreva a fórmula' : `Opção ${option.label || labelAt(i)}`}
                className="min-w-0 flex-1"
              />
              <span className="mt-0.5 flex shrink-0 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
                <Button type="button" variant="ghost" size="icon" className="size-6" aria-label={`Mover a opção ${option.label} para cima`} disabled={i === 0} onClick={() => onChange(move(options, i, -1))}><ArrowUp size={13} /></Button>
                <Button type="button" variant="ghost" size="icon" className="size-6" aria-label={`Mover a opção ${option.label} para baixo`} disabled={i === options.length - 1} onClick={() => onChange(move(options, i, 1))}><ArrowDown size={13} /></Button>
                <Button type="button" variant="ghost" size="icon" className="size-6 hover:bg-danger-soft hover:text-destructive" aria-label={`Remover a opção ${option.label}`} disabled={options.length === 1} onClick={() => onChange(options.filter((_, j) => j !== i))}><Trash2 size={13} /></Button>
              </span>
            </div>
            {option.image ? (
              <div className="ml-12 flex items-center gap-2" data-testid="recorte-opcao">
                <img src={option.image.dataUrl} alt={`Recorte do original da opção ${option.label}`} className="max-h-8 w-auto max-w-[10rem] rounded bg-white object-contain" />
                <button type="button" aria-label={`Descartar o recorte da opção ${option.label}`} className="text-xs text-muted-foreground hover:underline" onClick={() => setOption(i, { image: undefined })}>Descartar recorte</button>
              </div>
            ) : null}
          </div>
        ))}
        <button type="button" className="ml-12 w-fit text-xs font-medium text-primary hover:underline" onClick={() => onChange([...options, { label: nextLabel(options), text: '', correct: false }])}>+ Opção</button>
        {options.length > 0 && !options.some((o) => o.correct) && <p className="ml-12 text-xs text-warning">Falta marcar a resposta correcta (o círculo à esquerda).</p>}
      </div>
    );
  }

  return (
    <div className="grid gap-2">
      {options.map((option, i) => (
        // O rótulo é único dentro da pergunta e atribuído uma vez — `normalizeItem`
        // garante que nenhum vem vazio — por isso serve de key.
        <div key={option.label || i} className="grid min-w-0 gap-1.5 rounded-md border bg-card p-2">
          {/* O texto da opção ocupa a largura toda; as acções ficam em linha própria,
              com o mesmo alinhamento à direita em todas as linhas. */}
          <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-2">
            <span className="grid size-7 shrink-0 place-items-center rounded-md border text-[12px] font-bold text-muted-foreground">{option.label || labelAt(i)}</span>
            <FormulaInput
              value={option.text}
              onChange={(value) => setOption(i, { text: value })}
              label={`Opção ${option.label || labelAt(i)} da questão ${where}`}
              rows={1}
              placeholder={option.image ? 'Escreva a fórmula' : `Opção ${option.label || labelAt(i)}`}
              className="min-w-0 flex-1"
            />
          </div>
          {option.image ? (
            // O OCR só viu uma fórmula nesta opção: o recorte do papel fica à vista para a escrever sem ir ao PDF.
            <div className="flex flex-wrap items-center gap-2 rounded-md border border-dashed bg-secondary/50 p-1.5" data-testid="recorte-opcao">
              <img src={option.image.dataUrl} alt={`Recorte do original da opção ${option.label}`} className="max-h-8 w-auto max-w-[10rem] rounded bg-white object-contain" />
              <span className="text-xs text-muted-foreground">Recorte do original{option.text.trim() ? '' : ': escreva a fórmula'}</span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="ml-auto"
                aria-label={`Descartar o recorte da opção ${option.label}`}
                onClick={() => setOption(i, { image: undefined })}
              >
                Descartar
              </Button>
            </div>
          ) : null}
          <div className="flex items-center justify-end gap-1 border-t pt-1.5">
            <Button
              type="button"
              variant={option.correct ? 'default' : 'outline'}
              size="icon"
              className="size-8 shrink-0"
              aria-pressed={option.correct}
              aria-label={option.correct ? `Opção ${option.label} é a resposta correcta` : `Marcar a opção ${option.label} como resposta correcta`}
              title={option.correct ? 'É a resposta correcta' : 'Marcar como resposta correcta'}
              onClick={() => markCorrect(i)}
            >
              <Check size={17} aria-hidden />
            </Button>
            <Button type="button" variant="ghost" size="icon" className="size-8 shrink-0" aria-label={`Mover a opção ${option.label} para cima`} disabled={i === 0} onClick={() => onChange(move(options, i, -1))}>
              <ArrowUp size={17} aria-hidden />
            </Button>
            <Button type="button" variant="ghost" size="icon" className="size-8 shrink-0" aria-label={`Mover a opção ${option.label} para baixo`} disabled={i === options.length - 1} onClick={() => onChange(move(options, i, 1))}>
              <ArrowDown size={17} aria-hidden />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8 shrink-0 hover:bg-danger-soft hover:text-destructive"
              aria-label={`Remover a opção ${option.label}`}
              disabled={options.length === 1}
              onClick={() => onChange(options.filter((_, j) => j !== i))}
            >
              <Trash2 size={17} aria-hidden />
            </Button>
          </div>
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={() => onChange([...options, { label: nextLabel(options), text: '', correct: false }])}>
        <Plus />Opção
      </Button>
      {options.length > 0 && !options.some((o) => o.correct) && (
        // O `/approve` devolve 422 a uma pergunta com opções e nenhuma marcada, e
        // só depois de o professor ter guardado a prova toda. Avisa-se aqui.
        <p className="text-[13px] text-muted-foreground">Falta marcar a resposta correcta.</p>
      )}
    </div>
  );
}
