'use client';

import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { kindOf, questionStatuses } from '@/lib/exam/draft';
import type { ExamItem } from '@/lib/exam/schools';

const TIPOS = { open: 'Dissertativa', multiple_choice: 'Escolha múltipla', true_false: 'Verdadeiro/Falso', group: 'Com alíneas' } as const;

/** A lateral direita: o estado da questão em foco, o que falta nela e a resposta-modelo. */
export function PropriedadesQuestao({ item, indice, onChange }: { item: ExamItem | null; indice: number; onChange: (patch: Partial<ExamItem>) => void }) {
  if (!item) return <p className="text-sm text-muted-foreground">Clique numa questão da folha para ver aqui o que lhe falta.</p>;
  const [estado] = questionStatuses([item]);
  const tipo = kindOf(item);
  return (
    <div className="grid gap-3 text-sm">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Questão {indice + 1}</p>
        <p className="font-semibold">{TIPOS[tipo]}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {estado.state === 'ok' && <Badge variant="success">Pronta</Badge>}
        {estado.state === 'review' && <Badge variant="warning">A rever</Badge>}
        {estado.state === 'incomplete' && <Badge variant="warning">Incompleta</Badge>}
        {estado.state === 'empty' && <Badge variant="secondary">Por escrever</Badge>}
      </div>
      {estado.reasons.length > 0 && estado.state !== 'empty' && (
        <ul className="list-disc pl-5 text-[13px] text-muted-foreground">{estado.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
      )}
      {tipo === 'open' && (
        <label className="grid gap-1.5">
          <span className="text-[13px] font-medium">Resposta-modelo (opcional)</span>
          <Textarea rows={4} value={item.modelAnswer ?? ''} onChange={(e) => onChange({ modelAnswer: e.target.value })} placeholder="A resposta esperada, para a correção" />
        </label>
      )}
    </div>
  );
}
