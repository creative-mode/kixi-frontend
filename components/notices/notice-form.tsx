'use client';

import { useRef, useState } from 'react';
import { Paperclip, X } from 'lucide-react';
import { uploadNoticeImage } from '@/app/actions/notices';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { AUDIENCE_LABEL, BODY_MAX, TITLE_MAX, draftProblem, sameTarget, toggleTarget } from '@/lib/notices';
import { cn } from '@/lib/utils';
import type { InstitutionRef, NoticeAudience, NoticeDraft, NoticeOptions, NoticeTarget } from '@/types/notices';

const AUDIENCES: NoticeAudience[] = ['STUDENTS', 'TEACHERS', 'BOTH'];

function Chip({ checked, onChange, children }: { checked: boolean; onChange: () => void; children: React.ReactNode }) {
  return (
    <label className={cn('flex min-h-9 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm', checked ? 'border-primary bg-accent' : 'border-input bg-card')}>
      <Checkbox checked={checked} onCheckedChange={onChange} />
      {children}
    </label>
  );
}

/** Emitir ou editar um aviso: o texto é simples (sem HTML), a ligação é http/https e o anexo é uma imagem enviada. */
export function NoticeForm({ open, editing, draft, institutions, options, busy, error, onChange, onClose, onSubmit }: {
  open: boolean;
  editing: boolean;
  draft: NoticeDraft;
  institutions: InstitutionRef[];
  options: NoticeOptions | null;
  busy: boolean;
  error: string | null;
  onChange: (next: NoticeDraft) => void;
  onClose: () => void;
  onSubmit: () => void;
}) {
  const [upload, setUpload] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const set = <K extends keyof NoticeDraft>(key: K, value: NoticeDraft[K]) => onChange({ ...draft, [key]: value });
  const has = (t: NoticeTarget) => draft.targets.some((x) => sameTarget(x, t));
  const toggle = (t: NoticeTarget) => set('targets', toggleTarget(draft.targets, t));
  const problem = draftProblem(draft);

  const pick = async (f: File | undefined) => {
    if (!f) return;
    setUpload(null);
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', f);
      const r = await uploadNoticeImage(form);
      if (r.ok) onChange({ ...draft, attachmentUrl: r.data.url, attachmentName: f.name.slice(0, 120) });
      else setUpload(r.error);
    } finally {
      setUploading(false);
      if (file.current) file.current.value = '';
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o && !busy) onClose(); }}>
      <DialogContent className="max-h-[92dvh] gap-4 overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{editing ? 'Editar aviso' : 'Novo aviso'}</DialogTitle>
          <DialogDescription>Os destinatários recebem-no no sino e na secção Avisos.</DialogDescription>
        </DialogHeader>
        <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); if (!problem) onSubmit(); }}>
          {institutions.length > 1 && !editing && (
            <div className="grid gap-1.5">
              <Label htmlFor="aviso-escola">Escola</Label>
              <NativeSelect id="aviso-escola" value={draft.institutionId || ''} onChange={(e) => onChange({ ...draft, institutionId: Number(e.target.value), targets: [] })}>
                <option value="" disabled>Escolha a escola</option>
                {institutions.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
              </NativeSelect>
            </div>
          )}
          <div className="grid gap-1.5">
            <Label htmlFor="aviso-titulo">Título</Label>
            <Input id="aviso-titulo" maxLength={TITLE_MAX} value={draft.title} onChange={(e) => set('title', e.target.value)} placeholder="Ex.: Reunião geral na sexta" />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="aviso-texto">Texto</Label>
            <Textarea id="aviso-texto" rows={4} maxLength={BODY_MAX} value={draft.body} onChange={(e) => set('body', e.target.value)} placeholder="Curto e direto. As quebras de linha ficam." />
            <span className="text-right text-xs text-muted-foreground">{draft.body.length}/{BODY_MAX}</span>
          </div>
          <fieldset className="grid gap-1.5">
            <legend className="mb-1.5 text-sm font-medium">Para quem</legend>
            <div className="grid grid-cols-3 gap-2" role="group" aria-label="Público do aviso">
              {AUDIENCES.map((a) => (
                <Button key={a} type="button" size="sm" variant={draft.audience === a ? 'default' : 'outline'} aria-pressed={draft.audience === a} onClick={() => set('audience', a)} className="h-auto min-h-9 whitespace-normal px-2 py-1.5 text-xs sm:text-sm">
                  {AUDIENCE_LABEL[a]}
                </Button>
              ))}
            </div>
          </fieldset>
          {options && (options.grades.length > 0 || options.courses.length > 0 || options.classes.length > 0) && (
            <fieldset className="grid gap-2">
              <legend className="text-sm font-medium">Restringir <span className="font-normal text-muted-foreground">(opcional; sem escolha vai a toda a escola)</span></legend>
              {options.grades.length > 0 && (
                <div className="flex flex-wrap gap-2">{options.grades.map((g) => <Chip key={g} checked={has({ kind: 'GRADE', refId: g })} onChange={() => toggle({ kind: 'GRADE', refId: g })}>{g}.ª classe</Chip>)}</div>
              )}
              {options.courses.length > 0 && (
                <div className="flex flex-wrap gap-2">{options.courses.map((c) => <Chip key={c.id} checked={has({ kind: 'COURSE', refId: c.id })} onChange={() => toggle({ kind: 'COURSE', refId: c.id })}>{c.name}</Chip>)}</div>
              )}
              {options.classes.length > 0 && (
                <div className="flex flex-wrap gap-2">{options.classes.map((c) => <Chip key={c.id} checked={has({ kind: 'CLASS', refId: c.id })} onChange={() => toggle({ kind: 'CLASS', refId: c.id })}>Turma {c.code}</Chip>)}</div>
              )}
            </fieldset>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="aviso-validade">Válido até <span className="font-normal text-muted-foreground">(opcional)</span></Label>
              <Input id="aviso-validade" type="date" value={draft.expiresOn} onChange={(e) => set('expiresOn', e.target.value)} />
            </div>
            <div className="flex items-end">
              <Chip checked={draft.priority === 'IMPORTANT'} onChange={() => set('priority', draft.priority === 'IMPORTANT' ? 'NORMAL' : 'IMPORTANT')}>Importante (destacado no Início)</Chip>
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="aviso-ligacao">Ligação <span className="font-normal text-muted-foreground">(opcional)</span></Label>
            <Input id="aviso-ligacao" type="url" inputMode="url" value={draft.linkUrl} onChange={(e) => set('linkUrl', e.target.value)} placeholder="https://" />
          </div>
          <div className="grid gap-1.5">
            <Label>Imagem <span className="font-normal text-muted-foreground">(opcional, até 2 MB)</span></Label>
            <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => void pick(e.target.files?.[0])} />
            {draft.attachmentUrl ? (
              <div className="flex items-center justify-between gap-2 rounded-lg border bg-muted px-3 py-2 text-sm">
                <span className="flex min-w-0 items-center gap-2"><Paperclip aria-hidden className="size-4 shrink-0" /><span className="truncate">{draft.attachmentName || 'Imagem'}</span></span>
                <Button type="button" size="icon" variant="ghost" aria-label="Remover imagem" onClick={() => onChange({ ...draft, attachmentUrl: '', attachmentName: '' })}><X aria-hidden className="size-4" /></Button>
              </div>
            ) : (
              <Button type="button" variant="outline" disabled={uploading} onClick={() => file.current?.click()} className="w-fit"><Paperclip aria-hidden className="size-4" />{uploading ? 'A enviar…' : 'Anexar imagem'}</Button>
            )}
            {upload && <p role="alert" className="text-sm text-destructive">{upload}</p>}
          </div>
          {(error || (problem && (draft.title || draft.body))) && <p role="alert" className="text-sm text-destructive">{error ?? problem}</p>}
          <DialogFooter className="gap-2 sm:gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancelar</Button>
            <Button type="submit" disabled={busy || uploading || problem !== null}>{busy ? 'A guardar…' : editing ? 'Guardar' : 'Emitir aviso'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
