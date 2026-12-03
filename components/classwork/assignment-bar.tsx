'use client';

import { useCallback, useEffect, useState } from 'react';
import { listAssignments } from '@/app/actions/classwork';
import { LoadError, LoadEmpty } from '@/components/crud/load-state';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import type { Assignment } from '@/types/classwork';

export const assignmentLabel = (a: Assignment) => `${a.className} · ${a.subjectName}`;

/**
 * A turma e a disciplina com que se trabalha. A lista vem do backend, que só dá ao professor as suas atribuições:
 * o que se escolhe aqui é o que o servidor volta a conferir em cada pedido.
 */
export function AssignmentBar({ children }: { children: (assignment: Assignment) => React.ReactNode }) {
  const [list, setList] = useState<Assignment[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<number | null>(null);

  const load = useCallback(async () => {
    setList(null);
    setError(null);
    const res = await listAssignments();
    if (!res.ok) return setError(res.error);
    setList(res.data);
    setSelected((current) => current ?? res.data[0]?.id ?? null);
  }, []);

  useEffect(() => {
    const task = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(task);
  }, [load]);

  if (error) return <LoadError message={error} onRetry={() => void load()} />;
  if (!list) return <div className="grid gap-3" role="status" aria-label="A carregar as turmas"><Skeleton className="h-10 w-full max-w-sm" /><Skeleton className="h-40 w-full" /></div>;
  if (list.length === 0) return <LoadEmpty><p>Ainda não tem turmas atribuídas.</p><p>Peça ao administrador da escola que lhe atribua uma turma e uma disciplina.</p></LoadEmpty>;
  const current = list.find((a) => a.id === selected) ?? list[0];

  return (
    <div className="grid gap-5">
      <div className="grid max-w-sm gap-1.5">
        <Label htmlFor="classwork-assignment">Turma e disciplina</Label>
        <NativeSelect id="classwork-assignment" value={current.id} onChange={(e) => setSelected(Number(e.target.value))}>
          {list.map((a) => <option key={a.id} value={a.id}>{assignmentLabel(a)}</option>)}
        </NativeSelect>
        <p className="text-xs text-muted-foreground">{current.courseName} · {current.studentCount} {current.studentCount === 1 ? 'aluno' : 'alunos'}</p>
      </div>
      <div key={current.id}>{children(current)}</div>
    </div>
  );
}
