'use client';

import { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, Trash2, Users } from 'lucide-react';
import { toast } from 'sonner';
import { deleteAssessment, getAssessment, listAssessments, listClassStudents } from '@/app/actions/classwork';
import { LoadEmpty, LoadError } from '@/components/crud/load-state';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { formatNumber, kindLabel } from '@/lib/classwork';
import type { Assessment, Assignment, ClassStudent } from '@/types/classwork';
import { AssessmentDialog } from './assessment-dialog';
import { AssignmentBar } from './assignment-bar';

const date = (iso: string) => new Intl.DateTimeFormat('pt-PT', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso));

function AssessmentsOf({ assignment }: { assignment: Assignment }) {
  const [items, setItems] = useState<Assessment[] | null>(null);
  const [students, setStudents] = useState<ClassStudent[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Assessment | 'new' | null>(null);
  const [removing, setRemoving] = useState<Assessment | null>(null);

  const load = useCallback(async () => {
    setItems(null);
    setError(null);
    const [list, roster] = await Promise.all([listAssessments(assignment.id), listClassStudents(assignment.id)]);
    if (!list.ok) return setError(list.error);
    setItems(list.data);
    if (roster.ok) setStudents(roster.data);
  }, [assignment.id]);

  useEffect(() => {
    const task = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(task);
  }, [load]);

  /** A lista não traz as notas por aluno: abre-se a avaliação completa para editar. */
  async function edit(a: Assessment) {
    const full = await getAssessment(a.id);
    if (!full.ok) return void toast.error(full.error);
    setEditing(full.data);
  }

  async function confirmRemove() {
    if (!removing) return;
    const res = await deleteAssessment(removing.id);
    setRemoving(null);
    if (!res.ok) return void toast.error(res.error);
    toast.success('Avaliação apagada. Os alunos deixam de ver a nota.');
    void load();
  }

  return (
    <div className="grid gap-4">
      {assignment.canWrite && (
        <div className="flex justify-end">
          <Button onClick={() => setEditing('new')} disabled={students.length === 0 && items !== null}><Plus className="size-4" aria-hidden />Lançar notas</Button>
        </div>
      )}
      {error ? <LoadError message={error} onRetry={() => void load()} />
        : !items ? <div className="grid gap-3" role="status" aria-label="A carregar as avaliações"><Skeleton className="h-24 w-full" /><Skeleton className="h-24 w-full" /></div>
        : items.length === 0 ? <LoadEmpty><p>Ainda não lançou notas a esta turma.</p>{students.length === 0 && <p>A turma não tem alunos matriculados.</p>}</LoadEmpty>
        : (
          <ul className="grid gap-3" data-testid="assessments-list">
            {items.map((a) => (
              <li key={a.id}>
                <Card>
                  <CardContent className="grid gap-3 p-4">
                    <div className="flex flex-wrap items-start gap-3">
                      <div className="min-w-0 flex-1">
                        <h3 className="m-0 text-base font-semibold">{a.title}</h3>
                        <p className="m-0 text-sm text-muted-foreground">{kindLabel(a.kind)} · {date(a.createdAt)} · {a.createdByName}</p>
                      </div>
                      <Badge variant="secondary">Cotação {formatNumber(a.maxScore)}</Badge>
                      {a.weight ? <Badge variant="outline">Peso {formatNumber(a.weight)} %</Badge> : null}
                    </div>
                    <p className="m-0 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                      <span className="inline-flex items-center gap-1.5"><Users className="size-4" aria-hidden />{a.gradedCount} de {a.studentCount} com nota</span>
                      {a.averagePercent !== null && <span>Média {formatNumber(a.averagePercent)} %</span>}
                    </p>
                    {assignment.canWrite && (
                      <div className="flex gap-2">
                        <Button variant="outline" size="sm" onClick={() => void edit(a)}><Pencil className="size-3.5" aria-hidden />Ver e editar</Button>
                        <Button variant="ghost" size="sm" className="text-destructive" onClick={() => setRemoving(a)}><Trash2 className="size-3.5" aria-hidden />Apagar</Button>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
        )}
      {editing && <AssessmentDialog assignment={assignment} students={students} assessment={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void load(); }} />}
      <AlertDialog open={removing !== null} onOpenChange={(open) => !open && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Apagar esta avaliação?</AlertDialogTitle>
            <AlertDialogDescription>«{removing?.title}» e as notas lançadas deixam de aparecer aos alunos.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => void confirmRemove()}>Apagar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/** «Notas das turmas»: as avaliações que o professor lançou, à turma toda ou a alunos. */
export function GradesManager() {
  return <AssignmentBar>{(assignment) => <AssessmentsOf assignment={assignment} />}</AssignmentBar>;
}
