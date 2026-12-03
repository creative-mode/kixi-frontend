'use client';

import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import type { Audience } from '@/types/classwork';

/** «Turma toda» ou «Alunos escolhidos» (material) / «Individual» (notas): quem recebe. */
export function AudienceToggle({ value, onChange, classLabel, studentsLabel }: { value: Audience; onChange: (a: Audience) => void; classLabel: string; studentsLabel: string }) {
  return (
    <ToggleGroup type="single" variant="outline" value={value} onValueChange={(v) => v && onChange(v as Audience)} className="w-full" aria-label="Quem recebe">
      <ToggleGroupItem value="CLASS" className="flex-1">{classLabel}</ToggleGroupItem>
      <ToggleGroupItem value="STUDENTS" className="flex-1">{studentsLabel}</ToggleGroupItem>
    </ToggleGroup>
  );
}
