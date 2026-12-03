'use client';

import { useState } from 'react';
import { ArrowDown, ArrowUp, Redo2, Sigma, Trash2, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/native-select';
import { Confirm, type ConfirmState } from '@/components/crud/confirm';
import { convertKind, kindOf, type QuestionKind } from '@/lib/exam/draft';
import type { ExamItem } from '@/lib/exam/schools';
import { CotaçãoInput } from '../cotacao-input';

const TIPOS: { valor: QuestionKind; rotulo: string }[] = [
  { valor: 'open', rotulo: 'Dissertativa' },
  { valor: 'multiple_choice', rotulo: 'Escolha múltipla' },
  { valor: 'true_false', rotulo: 'Verdadeiro/Falso' },
  { valor: 'group', rotulo: 'Com alíneas' },
];

/** As ferramentas da barra: desfazer e refazer valem sempre; as da questão só com uma questão em foco. */
export function FerramentasQuestao({ item, indice, total, onChange, onRemove, onMove, desfazer, refazer, podeDesfazer, podeRefazer, onFormula }: {
  item: ExamItem | null;
  indice: number;
  total: number;
  onChange: (patch: Partial<ExamItem>) => void;
  onRemove: () => void;
  onMove: (direction: -1 | 1) => void;
  desfazer: () => void;
  refazer: () => void;
  podeDesfazer: boolean;
  podeRefazer: boolean;
  onFormula: () => void;
}) {
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const semFoco = item === null;
  const tipo = item ? kindOf(item) : 'open';

  function mudarTipo(proximo: QuestionKind) {
    if (!item) return;
    if (tipo === 'group' && (item.items ?? []).some((i) => i.text.trim())) {
      setConfirm({ title: 'Apagar alíneas?', description: 'Passar para outro tipo apaga as alíneas desta questão.', action: 'Continuar', destructive: true, run: () => onChange(convertKind(item, proximo)) });
      return;
    }
    onChange(convertKind(item, proximo));
  }

  return (
    <>
      <Confirm state={confirm} onClose={() => setConfirm(null)} />
      <Button type="button" variant="ghost" size="icon" className="size-8" aria-label="Desfazer" title="Desfazer" onClick={desfazer} disabled={!podeDesfazer}><Undo2 size={16} aria-hidden /></Button>
      <Button type="button" variant="ghost" size="icon" className="size-8" aria-label="Refazer" title="Refazer" onClick={refazer} disabled={!podeRefazer}><Redo2 size={16} aria-hidden /></Button>
      <span className="mx-1 h-5 w-px bg-border" aria-hidden />
      <NativeSelect value={tipo} onChange={(e) => mudarTipo(e.target.value as QuestionKind)} disabled={semFoco} aria-label="Tipo da questão em foco" className="h-8 w-auto min-w-40 text-xs">
        {TIPOS.map((t) => <option key={t.valor} value={t.valor}>{t.rotulo}</option>)}
      </NativeSelect>
      {item && tipo !== 'group' ? (
        <CotaçãoInput value={item.points} onChange={(points) => onChange({ points })} placeholder="Val." aria-label="Cotação da questão em foco" className="h-8 w-16 text-xs" />
      ) : null}
      <Button type="button" variant="ghost" size="sm" className="h-8" onClick={onFormula} disabled={semFoco} title="Inserir fórmula no enunciado"><Sigma size={16} aria-hidden /> Fórmula</Button>
      <span className="mx-1 h-5 w-px bg-border" aria-hidden />
      <Button type="button" variant="ghost" size="icon" className="size-8" aria-label="Mover a questão para cima" title="Mover para cima" onClick={() => onMove(-1)} disabled={semFoco || indice === 0}><ArrowUp size={16} aria-hidden /></Button>
      <Button type="button" variant="ghost" size="icon" className="size-8" aria-label="Mover a questão para baixo" title="Mover para baixo" onClick={() => onMove(1)} disabled={semFoco || indice === total - 1}><ArrowDown size={16} aria-hidden /></Button>
      <Button type="button" variant="ghost" size="icon" className="size-8 hover:bg-danger-soft hover:text-destructive" aria-label="Apagar a questão" title="Apagar a questão" onClick={onRemove} disabled={semFoco || total === 1}><Trash2 size={16} aria-hidden /></Button>
      {semFoco && <span className="text-xs text-muted-foreground">Clique numa questão da folha para a editar.</span>}
    </>
  );
}
