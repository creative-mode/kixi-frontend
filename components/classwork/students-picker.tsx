'use client';

import { Checkbox } from '@/components/ui/checkbox';
import type { ClassStudent } from '@/types/classwork';

/** Os alunos da turma com caixa de seleção: o material «só para alguns». */
export function StudentsPicker({ students, value, onChange }: { students: ClassStudent[]; value: number[]; onChange: (ids: number[]) => void }) {
  const all = students.length > 0 && value.length === students.length;
  const toggle = (id: number) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  return (
    <fieldset className="grid gap-1 rounded-lg border p-2">
      <legend className="sr-only">Alunos</legend>
      <label className="flex min-h-10 items-center gap-3 rounded-md px-2 text-sm font-medium hover:bg-muted">
        <Checkbox checked={all} onCheckedChange={(on) => onChange(on === true ? students.map((s) => s.accountId) : [])} aria-label="Escolher todos" />
        Todos os alunos ({students.length})
      </label>
      <div className="grid max-h-52 gap-0.5 overflow-y-auto">
        {students.map((s) => (
          <label key={s.accountId} className="flex min-h-10 items-center gap-3 rounded-md px-2 text-sm hover:bg-muted">
            <Checkbox checked={value.includes(s.accountId)} onCheckedChange={() => toggle(s.accountId)} />
            {s.name}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
