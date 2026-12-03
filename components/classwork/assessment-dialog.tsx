'use client';

import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { saveAssessment } from '@/app/actions/classwork';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { KIND_OPTIONS, assessmentPayload, assessmentProblem, fillEmpty, parseScore, rowsOf, type AssessmentForm } from '@/lib/classwork';
import type { Assessment, AssessmentKind, Assignment, ClassStudent } from '@/types/classwork';
import { AudienceToggle } from './audience-toggle';

/**
 * Lançar notas. «Turma toda»: uma nota para todos (e excepções por aluno). «Individual»: só os alunos com nota entram.
 * A cotação é a da avaliação, por isso o aluno vê «7,5 / 10» e não sempre /20.
 */
export function AssessmentDialog({ assignment, students, assessment, onClose, onSaved }: { assignment: Assignment; students: ClassStudent[]; assessment: Assessment | null; onClose: () => void; onSaved: () => void }) {
  const ids = useMemo(() => students.map((s) => s.accountId), [students]);
  const [form, setForm] = useState<AssessmentForm>(() => ({
    assignmentId: assignment.id, title: assessment?.title ?? '', kind: assessment?.kind ?? 'TESTE', maxScore: assessment ? String(assessment.maxScore).replace('.', ',') : '20',
    weight: assessment?.weight ? String(assessment.weight).replace('.', ',') : '', comment: assessment?.comment ?? '', audience: assessment?.audience ?? 'CLASS',
    sameScore: '', rows: assessment ? rowsOf(assessment) : {},
  }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const patch = (next: Partial<AssessmentForm>) => setForm((f) => ({ ...f, ...next }));
  const setRow = (id: number, next: Partial<{ score: string; comment: string }>) =>
    setForm((f) => ({ ...f, rows: { ...f.rows, [id]: { score: f.rows[id]?.score ?? '', comment: f.rows[id]?.comment ?? '', ...next } } }));
  const max = parseScore(form.maxScore);
  const collective = form.audience === 'CLASS' && !assessment;
  const graded = ids.filter((id) => form.rows[id]?.score.trim()).length;

  async function submit() {
    const problem = assessmentProblem(form, ids);
    if (problem) return setError(problem);
    setSaving(true);
    setError(null);
    const res = await saveAssessment(assessment?.id ?? null, assessmentPayload(form, ids, assessment));
    setSaving(false);
    if (!res.ok) return setError(res.error);
    toast.success(assessment ? 'Notas atualizadas.' : `Notas lançadas a ${res.data.gradedCount} ${res.data.gradedCount === 1 ? 'aluno' : 'alunos'}. Os alunos são avisados.`);
    onSaved();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{assessment ? 'Editar avaliação' : 'Lançar notas'}</DialogTitle>
          <DialogDescription>{assignment.className} · {assignment.subjectName}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor="assessment-title">Título</Label>
            <Input id="assessment-title" value={form.title} maxLength={160} onChange={(e) => patch({ title: e.target.value })} placeholder="Ex.: Teste do 1.º trimestre" />
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="grid gap-1.5">
              <Label htmlFor="assessment-kind">Tipo</Label>
              <NativeSelect id="assessment-kind" value={form.kind} onChange={(e) => patch({ kind: e.target.value as AssessmentKind })}>
                {KIND_OPTIONS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
              </NativeSelect>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="assessment-max">Cotação máxima</Label>
              <Input id="assessment-max" inputMode="decimal" value={form.maxScore} onChange={(e) => patch({ maxScore: e.target.value })} />
            </div>
            <div className="col-span-2 grid gap-1.5 sm:col-span-1">
              <Label htmlFor="assessment-weight">Peso % <span className="font-normal text-muted-foreground">(opcional)</span></Label>
              <Input id="assessment-weight" inputMode="decimal" value={form.weight} onChange={(e) => patch({ weight: e.target.value })} placeholder="Ex.: 30" />
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="assessment-comment">Comentário <span className="font-normal text-muted-foreground">(opcional, para todos)</span></Label>
            <Textarea id="assessment-comment" rows={2} maxLength={500} value={form.comment} onChange={(e) => patch({ comment: e.target.value })} />
          </div>

          {!assessment && (
            <div className="grid gap-2">
              <Label>Como lançar</Label>
              <AudienceToggle value={form.audience} onChange={(audience) => patch({ audience })} classLabel="Turma toda" studentsLabel="Individualmente" />
            </div>
          )}

          {collective && (
            <div className="flex flex-wrap items-end gap-3 rounded-lg border bg-muted/40 p-3">
              <div className="grid gap-1.5">
                <Label htmlFor="assessment-same">Mesma nota para todos{max ? ` (de ${max})` : ''}</Label>
                <Input id="assessment-same" className="w-32" inputMode="decimal" value={form.sameScore} onChange={(e) => patch({ sameScore: e.target.value })} placeholder="Ex.: 15" />
              </div>
              <p className="w-full text-xs text-muted-foreground sm:w-auto sm:flex-1">Vale para os alunos sem nota própria na lista de baixo. Altere a nota de quem for diferente.</p>
              {form.sameScore.trim() && <Button type="button" variant="outline" size="sm" onClick={() => setForm((f) => ({ ...f, rows: fillEmpty(f.rows, ids, f.sameScore) }))}>Preencher a lista</Button>}
            </div>
          )}

          <div className="grid gap-2">
            <div className="flex items-baseline justify-between">
              <Label>Alunos</Label>
              <span className="text-xs text-muted-foreground">{graded} com nota de {students.length}</span>
            </div>
            <ul className="grid max-h-72 gap-1 overflow-y-auto rounded-lg border p-1" data-testid="grade-rows">
              {students.map((s) => (
                <li key={s.accountId} className="grid grid-cols-[1fr_5.5rem] items-center gap-2 rounded-md px-2 py-1.5 sm:grid-cols-[1fr_5.5rem_1.2fr]">
                  <span className="min-w-0 truncate text-sm">{s.name}</span>
                  <Input aria-label={`Nota de ${s.name}`} inputMode="decimal" value={form.rows[s.accountId]?.score ?? ''} onChange={(e) => setRow(s.accountId, { score: e.target.value })} placeholder={collective && form.sameScore ? form.sameScore : '—'} className="h-9 text-center" />
                  <Input aria-label={`Comentário para ${s.name}`} value={form.rows[s.accountId]?.comment ?? ''} maxLength={500} onChange={(e) => setRow(s.accountId, { comment: e.target.value })} placeholder="Comentário" className="col-span-2 h-9 sm:col-span-1" />
                </li>
              ))}
            </ul>
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        </div>
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancelar</Button>
          <Button type="button" onClick={() => void submit()} disabled={saving}>{saving && <Spinner className="size-4" />}{assessment ? 'Guardar' : 'Lançar notas'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
