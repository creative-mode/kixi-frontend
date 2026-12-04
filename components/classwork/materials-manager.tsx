'use client';

import { useCallback, useEffect, useState } from 'react';
import { ExternalLink, FileText, Pencil, Plus, Trash2, Users } from 'lucide-react';
import { toast } from 'sonner';
import { deleteMaterial, listClassStudents, listMaterials } from '@/app/actions/classwork';
import { LoadEmpty, LoadError } from '@/components/crud/load-state';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { audienceLabel } from '@/lib/classwork';
import type { Assignment, ClassStudent, Material } from '@/types/classwork';
import { AssignmentBar } from './assignment-bar';
import { MaterialDialog } from './material-dialog';

const date = (iso: string) => new Intl.DateTimeFormat('pt-PT', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso));

function MaterialsOf({ assignment }: { assignment: Assignment }) {
  const [items, setItems] = useState<Material[] | null>(null);
  const [students, setStudents] = useState<ClassStudent[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Material | 'new' | null>(null);
  const [removing, setRemoving] = useState<Material | null>(null);

  const load = useCallback(async () => {
    setItems(null);
    setError(null);
    const [list, roster] = await Promise.all([listMaterials(assignment.id), listClassStudents(assignment.id)]);
    if (!list.ok) return setError(list.error);
    setItems(list.data);
    if (roster.ok) setStudents(roster.data);
  }, [assignment.id]);

  useEffect(() => {
    const task = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(task);
  }, [load]);

  async function confirmRemove() {
    if (!removing) return;
    const res = await deleteMaterial(removing.id);
    setRemoving(null);
    if (!res.ok) return void toast.error(res.error);
    toast.success('Material retirado. Os alunos deixam de o ver.');
    void load();
  }

  return (
    <div className="grid gap-4">
      {assignment.canWrite && (
        <div className="flex justify-end">
          <Button onClick={() => setEditing('new')}><Plus className="size-4" aria-hidden />Novo material</Button>
        </div>
      )}
      {error ? <LoadError message={error} onRetry={() => void load()} />
        : !items ? <div className="grid gap-3" role="status" aria-label="A carregar os materiais"><Skeleton className="h-28 w-full" /><Skeleton className="h-28 w-full" /></div>
        : items.length === 0 ? <LoadEmpty><p>Ainda não partilhou nada com esta turma.</p>{assignment.canWrite && <p>Publique uma ficha, um link ou um apontamento.</p>}</LoadEmpty>
        : (
          <ul className="grid gap-3" data-testid="materials-list">
            {items.map((m) => (
              <li key={m.id}>
                <Card>
                  <CardContent className="grid gap-3 p-4">
                    <div className="flex flex-wrap items-start gap-3">
                      <div className="min-w-0 flex-1">
                        <h3 className="m-0 text-base font-semibold">{m.title}</h3>
                        <p className="m-0 text-sm text-muted-foreground">{date(m.createdAt)} · {m.authorName}</p>
                      </div>
                      <Badge variant={m.audience === 'CLASS' ? 'info' : 'warning'}><Users aria-hidden />{audienceLabel(m.audience, m.recipients.length)}</Badge>
                    </div>
                    {m.note && <p className="m-0 line-clamp-2 text-sm">{m.note}</p>}
                    {m.audience === 'STUDENTS' && m.recipients.length > 0 && <p className="m-0 text-sm text-muted-foreground">{m.recipients.map((r) => r.name).join(', ')}</p>}
                    {(m.files.length > 0 || m.links.length > 0) && (
                      <p className="m-0 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                        {m.files.length > 0 && <span className="inline-flex items-center gap-1.5"><FileText className="size-4" aria-hidden />{m.files.length} {m.files.length === 1 ? 'ficheiro' : 'ficheiros'}</span>}
                        {m.links.length > 0 && <span className="inline-flex items-center gap-1.5"><ExternalLink className="size-4" aria-hidden />{m.links.length} {m.links.length === 1 ? 'link' : 'links'}</span>}
                      </p>
                    )}
                    {assignment.canWrite && (
                      <div className="flex gap-2">
                        <Button variant="outline" size="sm" onClick={() => setEditing(m)}><Pencil className="size-3.5" aria-hidden />Editar</Button>
                        <Button variant="ghost" size="sm" className="text-destructive" onClick={() => setRemoving(m)}><Trash2 className="size-3.5" aria-hidden />Retirar</Button>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
        )}
      {editing && <MaterialDialog assignment={assignment} students={students} material={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void load(); }} />}
      <AlertDialog open={removing !== null} onOpenChange={(open) => !open && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Retirar este material?</AlertDialogTitle>
            <AlertDialogDescription>«{removing?.title}» deixa de aparecer aos alunos e os ficheiros são apagados.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => void confirmRemove()}>Retirar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/** «Materiais»: o que o professor partilha com as suas turmas (ou com alunos escolhidos). */
export function MaterialsManager() {
  return <AssignmentBar>{(assignment) => <MaterialsOf assignment={assignment} />}</AssignmentBar>;
}
