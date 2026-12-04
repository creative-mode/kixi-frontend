'use client';

import { useMemo, useRef, useState } from 'react';
import { Sigma } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { hasMathContent, splitMathText, type MathSegment } from '@/student/lib/shared/math-content';
import { MathText } from '@/student/lib/shared/math-text';
import { FormulaBuilderModal } from './formula-builder-modal';

function selectedFormula(value: string, start: number, end: number): { latex: string; display: boolean } {
  const selection = value.slice(start, end);
  const matches = [
    { pattern: /^\$\$([\s\S]+)\$\$$/, display: true },
    { pattern: /^\\\[([\s\S]+)\\\]$/, display: true },
    { pattern: /^\$([\s\S]+)\$$/, display: false },
    { pattern: /^\\\(([\s\S]+)\\\)$/, display: false },
  ];
  const match = matches.find(({ pattern }) => pattern.test(selection));
  if (!match) return { latex: '', display: false };
  return { latex: selection.replace(match.pattern, '$1'), display: match.display };
}

/** Editor deliberadamente pequeno: texto continua editável e a fórmula é KaTeX, sem novo runtime. */
export function FormulaInput({
  value,
  onChange,
  label,
  className,
  rows = 2,
  placeholder,
  compacto = false,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  className?: string;
  rows?: number;
  placeholder?: string;
  /** No editor sobre a folha: sem moldura, com o aspeto do texto impresso e os botões discretos. */
  compacto?: boolean;
}) {
  const input = useRef<HTMLTextAreaElement>(null);
  const selection = useRef({ start: 0, end: 0 });
  const [builderInitial, setBuilderInitial] = useState({ latex: '', display: false });
  const [builderOpen, setBuilderOpen] = useState(false);
  const [sourceMode, setSourceMode] = useState(false);
  const showRenderedMath = hasMathContent(value) && !sourceMode;
  const segments = useMemo(() => splitMathText(value), [value]);

  function enterSourceMode() {
    setSourceMode(true);
    requestAnimationFrame(() => {
      const element = input.current;
      if (!element) return;
      element.focus();
      element.setSelectionRange(value.length, value.length);
    });
  }

  function openBuilder() {
    const element = input.current;
    selection.current = {
      start: element?.selectionStart ?? value.length,
      end: element?.selectionEnd ?? value.length,
    };
    setBuilderInitial(selectedFormula(value, selection.current.start, selection.current.end));
    setBuilderOpen(true);
  }

  /** Com a fórmula desenhada não há textarea de onde ler a seleção: a posição vem da própria fórmula. */
  function editFormula(segment: MathSegment) {
    if (!segment.formula) return;
    selection.current = { start: segment.start, end: segment.end };
    setBuilderInitial(segment.formula);
    setBuilderOpen(true);
  }

  function insert(latex: string, display: boolean) {
    const { start, end } = selection.current;
    const token = display ? `$$\n${latex}\n$$` : `$${latex}$`;
    const next = `${value.slice(0, start)}${token}${value.slice(end)}`;
    onChange(next);
    setSourceMode(false);
    setBuilderOpen(false);
  }

  return (
    <div className={compacto ? 'flex min-w-0 flex-1 items-start gap-1' : 'min-w-0 flex-1 space-y-1.5'}>
      {showRenderedMath ? (
        <div
          role="group"
          aria-label={label}
          className={compacto ? 'min-w-0 flex-1 whitespace-pre-wrap break-words rounded-sm px-1 py-0.5 text-[13px] [font-family:Arial,Helvetica,sans-serif]' : `min-h-14 w-full whitespace-pre-wrap break-words rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs ${className ?? ''}`}
        >
          {segments.map((segment, index) => {
            if (!segment.formula) return <span key={index}>{segment.text}</span>;
            const number = segments.slice(0, index).filter((s) => s.formula).length + 1;
            return (
              <button
                key={index}
                type="button"
                aria-label={`Editar fórmula ${number}`}
                title="Editar fórmula"
                onClick={() => editFormula(segment)}
                className={`min-h-8 max-w-full cursor-pointer rounded-sm align-middle outline-none transition-colors hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 ${segment.formula.display ? 'block w-full text-left' : 'inline-flex items-center px-0.5'}`}
              >
                <MathText text={segment.text} className="whitespace-pre-wrap break-words" />
              </button>
            );
          })}
        </div>
      ) : (
        <Textarea
          ref={input}
          rows={rows}
          value={value}
          onChange={(event) => {
            setSourceMode(true);
            onChange(event.target.value);
          }}
          placeholder={placeholder}
          aria-label={label}
          className={compacto ? `min-w-0 flex-1 min-h-0 resize-none rounded-sm border-transparent bg-transparent px-1 py-0.5 shadow-none [field-sizing:content] [font-family:Arial,Helvetica,sans-serif] text-[13px] leading-relaxed hover:border-input focus-visible:bg-white` : className}
        />
      )}
      <div className={compacto ? 'flex shrink-0 items-center gap-1 opacity-40 transition-opacity focus-within:opacity-100 hover:opacity-100' : 'flex flex-wrap items-center gap-1'}>
        {hasMathContent(value) && (
          <Button type="button" variant="outline" size="sm" className="h-10 px-2 text-xs md:h-7" onClick={() => {
            if (showRenderedMath) enterSourceMode();
            else setSourceMode(false);
          }}>
            {showRenderedMath ? 'Ajustar enunciado' : 'Ver fórmula renderizada'}
          </Button>
        )}
        <Button type="button" variant={compacto ? 'ghost' : 'outline'} size="icon" className={compacto ? 'size-6' : 'size-10 md:size-7'} aria-label={`Inserir fórmula: ${label}`} title="Inserir fórmula" onClick={openBuilder}>
          <Sigma aria-hidden />
        </Button>
      </div>
      <FormulaBuilderModal
        key={`${builderOpen}-${builderInitial.latex}-${builderInitial.display}`}
        open={builderOpen}
        onOpenChange={setBuilderOpen}
        onInsert={insert}
        initialFormula={builderInitial.latex}
        initialDisplay={builderInitial.display}
      />
    </div>
  );
}
