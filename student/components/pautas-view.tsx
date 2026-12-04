import { TriangleAlert } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { DISPENSADA, formatGrade, groupByTerm, isDispensed, isNegative, mtRuleNote, notasRegionLabel, processNumberOf, schoolYearLabel, SEM_NOTA, STATUS_LABEL, subjectLabel, termLabel, type MyTermSheet, type RowStatus } from '@/lib/pautas-rules';

const VARIANT: Record<RowStatus, 'success' | 'destructive' | 'secondary'> = { POSITIVA: 'success', NEGATIVA: 'destructive', INCOMPLETA: 'secondary' };

function Grade({ value, strong = false, dispensed = false }: { value: number | null; strong?: boolean; dispensed?: boolean }) {
  if (dispensed) return <span className="text-muted-foreground">{DISPENSADA}</span>;
  if (value === null) return <span className="text-muted-foreground" aria-label="sem nota">{SEM_NOTA}</span>;
  return <span className={strong ? 'font-bold' : undefined}>{formatGrade(value)}</span>;
}

/**
 * As minhas pautas, por trimestre: só a linha do aluno, em pautas fechadas. A MT negativa não depende só da cor: o estado
 * leva o texto e um triângulo. Uma disciplina sem nota (faltou) mostra «Incompleta» e travessões, nunca zero.
 */
export function PautasView({ sheets }: { sheets: MyTermSheet[] }) {
  const groups = groupByTerm(sheets);
  // kixi#512: o número é do aluno na escola, igual em todas as pautas; sem número a linha não aparece, sem erro.
  const processNumber = processNumberOf(sheets);
  return (
    <div className="grid gap-4 py-4">
      {processNumber ? (
        <p className="text-sm text-muted-foreground" data-testid="pautas-processo">
          Nº de processo <strong className="tabular-nums text-foreground">{processNumber}</strong>
        </p>
      ) : null}
      {groups.map((g) => (
        <Card key={g.key} className="gap-0 overflow-hidden p-0">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b px-4 py-3">
            <h2 className="text-base font-bold">{termLabel(g.termNumber)} <span className="font-normal text-muted-foreground">· {schoolYearLabel(g.schoolYear)}</span></h2>
            <p className="text-sm text-muted-foreground tabular-nums">Média do trimestre <strong className="text-foreground">{formatGrade(g.average)}</strong></p>
          </div>
          {/* A tabela rola na horizontal em ecrãs estreitos: a região é focável (Tab + setas) e tem nome, senão quem não usa rato não a alcança. */}
          <div className="overflow-x-auto outline-none focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/40" role="region" tabIndex={0} aria-label={notasRegionLabel(g)}>
            <table className="w-full text-sm">
              <caption className="sr-only">As minhas notas do {termLabel(g.termNumber)}, {schoolYearLabel(g.schoolYear)}</caption>
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th scope="col" className="px-3 py-2 font-medium">Disciplina</th>
                  <th scope="col" className="px-1.5 py-2 text-right font-medium">MAC</th>
                  <th scope="col" className="px-1.5 py-2 text-right font-medium">P1</th>
                  <th scope="col" className="px-1.5 py-2 text-right font-medium">P2</th>
                  <th scope="col" className="px-1.5 py-2 text-right font-medium">MT</th>
                  <th scope="col" className="px-3 py-2 font-medium">Estado</th>
                </tr>
              </thead>
              <tbody>
                {g.sheets.map((s) => {
                  const negative = isNegative(s.row.mt);
                  return (
                    <tr key={s.sheetId} className="border-t">
                      <th scope="row" className="px-3 py-2.5 text-left font-medium">{subjectLabel(s)}</th>
                      <td className="px-1.5 py-2.5 text-right tabular-nums"><Grade value={s.row.mac} dispensed={isDispensed(s.row, 'MAC')} /></td>
                      <td className="px-1.5 py-2.5 text-right tabular-nums"><Grade value={s.row.p1} dispensed={isDispensed(s.row, 'P1')} /></td>
                      <td className="px-1.5 py-2.5 text-right tabular-nums"><Grade value={s.row.p2} dispensed={isDispensed(s.row, 'P2')} /></td>
                      <td className={`px-1.5 py-2.5 text-right tabular-nums ${negative ? 'underline decoration-destructive decoration-2 underline-offset-4' : ''}`}><Grade value={s.row.mt} strong />{mtRuleNote(s.row) ? <span className="block text-xs font-normal text-muted-foreground" data-testid="pautas-mt-regra">{mtRuleNote(s.row)}</span> : null}</td>
                      <td className="px-3 py-2.5">
                        <Badge variant={VARIANT[s.row.status]}>
                          {negative ? <TriangleAlert aria-hidden className="size-3" /> : null}
                          {STATUS_LABEL[s.row.status]}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      ))}
    </div>
  );
}
