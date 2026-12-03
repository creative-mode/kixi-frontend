'use client';

import { useRef, useState } from 'react';
import { FileText, Link2, Paperclip, Plus, X } from 'lucide-react';
import { toast } from 'sonner';
import { saveMaterial, uploadMaterialFile } from '@/app/actions/classwork';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { FILE_ACCEPT, MAX_FILES, MAX_FILE_MB, MAX_LINKS, fileProblem, materialPayload, materialProblem, type MaterialForm } from '@/lib/classwork';
import type { Assignment, ClassStudent, FileItem, Material } from '@/types/classwork';
import { AudienceToggle } from './audience-toggle';
import { StudentsPicker } from './students-picker';

const sizeText = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`);

/** Publicar ou editar um material: título, nota curta, ficheiros, links e a quem se destina. */
export function MaterialDialog({ assignment, students, material, onClose, onSaved }: { assignment: Assignment; students: ClassStudent[]; material: Material | null; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState<MaterialForm>(() => ({
    assignmentId: assignment.id, title: material?.title ?? '', note: material?.note ?? '', audience: material?.audience ?? 'CLASS',
    studentIds: material?.recipients.map((r) => r.accountId) ?? [], links: material?.links.map((l) => ({ url: l.url, label: l.label ?? '' })) ?? [],
    fileIds: material?.files.map((f) => f.id) ?? [],
  }));
  const [files, setFiles] = useState<FileItem[]>(material?.files ?? []);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const patch = (next: Partial<MaterialForm>) => setForm((f) => ({ ...f, ...next }));

  async function addFiles(list: FileList | null) {
    if (!list || list.length === 0) return;
    setError(null);
    setUploading(true);
    let count = files.length;
    for (const file of Array.from(list)) {
      if (count >= MAX_FILES) { setError(`No máximo ${MAX_FILES} ficheiros por material.`); break; }
      const problem = fileProblem(file.name, file.size);
      if (problem) { setError(problem); continue; }
      const body = new FormData();
      body.append('file', file);
      const res = await uploadMaterialFile(body);
      if (!res.ok) { setError(res.error); continue; }
      count += 1;
      setFiles((f) => [...f, res.data]);
      setForm((f) => ({ ...f, fileIds: [...f.fileIds, res.data.id] }));
    }
    setUploading(false);
    if (input.current) input.current.value = '';
  }

  const removeFile = (id: number) => {
    setFiles((f) => f.filter((x) => x.id !== id));
    patch({ fileIds: form.fileIds.filter((x) => x !== id) });
  };

  async function submit() {
    const problem = materialProblem(form);
    if (problem) return setError(problem);
    setSaving(true);
    setError(null);
    const res = await saveMaterial(material?.id ?? null, materialPayload(form));
    setSaving(false);
    if (!res.ok) return setError(res.error);
    toast.success(material ? 'Material atualizado.' : form.audience === 'CLASS' ? 'Material partilhado com a turma.' : 'Material enviado aos alunos escolhidos.');
    onSaved();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{material ? 'Editar material' : 'Novo material'}</DialogTitle>
          <DialogDescription>{assignment.className} · {assignment.subjectName}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor="material-title">Título</Label>
            <Input id="material-title" value={form.title} maxLength={160} onChange={(e) => patch({ title: e.target.value })} placeholder="Ex.: Resumo do capítulo 3" />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="material-note">Nota <span className="font-normal text-muted-foreground">(opcional)</span></Label>
            <Textarea id="material-note" value={form.note} maxLength={1000} rows={3} onChange={(e) => patch({ note: e.target.value })} placeholder="Uma frase para os alunos" />
          </div>

          <div className="grid gap-2">
            <Label>Destinatários</Label>
            <AudienceToggle value={form.audience} onChange={(audience) => patch({ audience })} classLabel={`Turma toda (${students.length})`} studentsLabel="Alunos escolhidos" />
            {form.audience === 'STUDENTS' && <StudentsPicker students={students} value={form.studentIds} onChange={(studentIds) => patch({ studentIds })} />}
          </div>

          <div className="grid gap-2">
            <Label>Ficheiros</Label>
            {files.length > 0 && (
              <ul className="grid gap-1.5">
                {files.map((f) => (
                  <li key={f.id} className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm">
                    <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    <span className="min-w-0 flex-1 truncate">{f.name}</span>
                    <span className="text-xs text-muted-foreground">{sizeText(f.size)}</span>
                    <Button type="button" variant="ghost" size="icon" className="size-7" aria-label={`Retirar ${f.name}`} onClick={() => removeFile(f.id)}><X className="size-4" /></Button>
                  </li>
                ))}
              </ul>
            )}
            <input ref={input} type="file" multiple accept={FILE_ACCEPT} className="hidden" onChange={(e) => void addFiles(e.target.files)} data-testid="material-file-input" />
            <Button type="button" variant="outline" className="w-fit" disabled={uploading || files.length >= MAX_FILES} onClick={() => input.current?.click()}>
              {uploading ? <Spinner className="size-4" /> : <Paperclip className="size-4" aria-hidden />}
              {uploading ? 'A enviar…' : 'Juntar ficheiro'}
            </Button>
            <p className="text-xs text-muted-foreground">PDF, Word, Excel, PowerPoint, imagens, texto, áudio e vídeo. Até {MAX_FILES} ficheiros de {MAX_FILE_MB} MB.</p>
          </div>

          <div className="grid gap-2">
            <Label>Links</Label>
            {form.links.map((link, i) => (
              <div key={i} className="grid grid-cols-[1fr_auto] gap-2 sm:grid-cols-[1.4fr_1fr_auto]">
                <Input aria-label={`Endereço do link ${i + 1}`} value={link.url} onChange={(e) => patch({ links: form.links.map((l, j) => (j === i ? { ...l, url: e.target.value } : l)) })} placeholder="https://…" inputMode="url" className="col-span-1" />
                <Input aria-label={`Nome do link ${i + 1}`} value={link.label} maxLength={80} onChange={(e) => patch({ links: form.links.map((l, j) => (j === i ? { ...l, label: e.target.value } : l)) })} placeholder="Nome (opcional)" className="order-3 col-span-2 sm:order-none sm:col-span-1" />
                <Button type="button" variant="ghost" size="icon" aria-label={`Retirar o link ${i + 1}`} onClick={() => patch({ links: form.links.filter((_, j) => j !== i) })}><X className="size-4" /></Button>
              </div>
            ))}
            {form.links.length < MAX_LINKS && (
              <Button type="button" variant="outline" className="w-fit" onClick={() => patch({ links: [...form.links, { url: '', label: '' }] })}>
                {form.links.length === 0 ? <Link2 className="size-4" aria-hidden /> : <Plus className="size-4" aria-hidden />}Juntar link
              </Button>
            )}
          </div>

          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        </div>
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancelar</Button>
          <Button type="button" onClick={() => void submit()} disabled={saving || uploading}>
            {saving && <Spinner className="size-4" />}{material ? 'Guardar' : 'Publicar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
