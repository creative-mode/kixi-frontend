'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, FileText, Film, ImageIcon, Link2, Paperclip, X } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { BASE_PATH } from '@/lib/base-path';
import {
  ACCEPT, ATTACH_LIMITS, fileProblem, formatSize, fullReason, normalizeLink, type AttachmentDraft, type AttachmentKind,
} from '@/lib/attachments';
import { cn } from '@/lib/utils';

type FileKind = Exclude<AttachmentKind, 'LINK'>;
const URL_ANEXOS = `${BASE_PATH}/api/anexos`;

/** Envia um ficheiro por XHR (o `fetch` não dá o progresso do envio). A rota do aluno leva-o ao backend com a sessão. */
function upload(file: File, onProgress: (percent: number) => void): { done: Promise<{ id?: number; name?: string; error?: string }>; abort: () => void } {
  const xhr = new XMLHttpRequest();
  const done = new Promise<{ id?: number; name?: string; error?: string }>((resolve) => {
    xhr.open('POST', URL_ANEXOS);
    xhr.responseType = 'json';
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(Math.min(99, Math.round((e.loaded / e.total) * 100))); };
    xhr.onload = () => {
      const body = xhr.response as { id?: number; name?: string; message?: string } | null;
      if (xhr.status >= 200 && xhr.status < 300 && body?.id != null) resolve({ id: body.id, name: body.name });
      else resolve({ error: body?.message ?? (xhr.status === 413 ? 'O ficheiro é grande demais.' : 'Não foi possível enviar o ficheiro. Tenta outra vez.') });
    };
    xhr.onerror = () => resolve({ error: 'Sem ligação. Verifica a internet e tenta outra vez.' });
    xhr.onabort = () => resolve({ error: 'Envio cancelado.' });
    const form = new FormData();
    form.append('file', file, file.name);
    xhr.send(form);
  });
  return { done, abort: () => xhr.abort() };
}

export interface AttachmentsState {
  drafts: AttachmentDraft[];
  error: string | null;
  addFiles: (kind: FileKind, files: FileList | File[]) => void;
  addLink: (raw: string) => string | null;
  remove: (key: string) => void;
  clearError: () => void;
  /** Esvazia a lista sem apagar nada no servidor: depois de publicar, os ficheiros já são da publicação. */
  reset: () => void;
}

/** O estado dos anexos de um compositor: envios em curso, os prontos, e o que se retira antes de publicar. */
export function useAttachments(): AttachmentsState {
  const [drafts, setDrafts] = useState<AttachmentDraft[]>([]);
  const [error, setError] = useState<string | null>(null);
  const live = useRef<AttachmentDraft[]>([]);
  const aborts = useRef(new Map<string, () => void>());
  live.current = drafts;

  const patch = useCallback((key: string, change: Partial<AttachmentDraft>) => {
    setDrafts((list) => list.map((d) => (d.key === key ? { ...d, ...change } : d)));
  }, []);

  const addFiles = useCallback((kind: FileKind, files: FileList | File[]) => {
    setError(null);
    let working = live.current;
    for (const file of Array.from(files)) {
      const full = fullReason(working, kind);
      if (full) { setError(full); break; }
      const problem = fileProblem(file, kind);
      if (problem) { setError(problem); continue; }
      const key = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const draft: AttachmentDraft = {
        key, kind, name: file.name, size: file.size, progress: 0, status: 'uploading',
        preview: kind === 'IMAGE' ? URL.createObjectURL(file) : undefined,
      };
      working = [...working, draft];
      setDrafts(working);
      const job = upload(file, (progress) => patch(key, { progress }));
      aborts.current.set(key, job.abort);
      void job.done.then((result) => {
        aborts.current.delete(key);
        if (result.id != null) patch(key, { status: 'done', progress: 100, id: result.id, ...(result.name ? { name: result.name } : {}) });
        else if (result.error !== 'Envio cancelado.') patch(key, { status: 'error', error: result.error });
      });
    }
  }, [patch]);

  const addLink = useCallback((raw: string): string | null => {
    const parsed = normalizeLink(raw);
    if ('error' in parsed) return parsed.error;
    const full = fullReason(live.current, 'LINK');
    if (full) return full;
    if (live.current.some((d) => d.kind === 'LINK' && d.url === parsed.url)) return 'Esse link já está na publicação.';
    setError(null);
    setDrafts((list) => [...list, { key: `l-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, kind: 'LINK', name: parsed.domain, size: 0, progress: 100, status: 'done', url: parsed.url }]);
    return null;
  }, []);

  const remove = useCallback((key: string) => {
    const target = live.current.find((d) => d.key === key);
    if (!target) return;
    aborts.current.get(key)?.();
    aborts.current.delete(key);
    if (target.preview) URL.revokeObjectURL(target.preview);
    // Um ficheiro já enviado é retirado do servidor; se o pedido falhar, a limpeza diária apaga-o.
    if (target.status === 'done' && target.id != null) void fetch(`${URL_ANEXOS}/${target.id}`, { method: 'DELETE' }).catch(() => undefined);
    setDrafts((list) => list.filter((d) => d.key !== key));
  }, []);

  useEffect(() => () => { for (const d of live.current) if (d.preview) URL.revokeObjectURL(d.preview); }, []);

  const reset = useCallback(() => {
    for (const d of live.current) if (d.preview) URL.revokeObjectURL(d.preview);
    setDrafts([]);
    setError(null);
  }, []);

  return { drafts, error, addFiles, addLink, remove, clearError: () => setError(null), reset };
}

const KIND_ICON = { IMAGE: ImageIcon, VIDEO: Film, FILE: FileText, LINK: Link2 } as const;

function Row({ draft, onRemove }: { draft: AttachmentDraft; onRemove: () => void }) {
  const Icon = KIND_ICON[draft.kind];
  const failed = draft.status === 'error';
  return (
    <li className={cn('flex items-center gap-3 rounded-xl border bg-card px-2.5 py-2', failed && 'border-destructive/50')}>
      {draft.preview ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={draft.preview} alt="" className="size-10 shrink-0 rounded-lg object-cover" />
      ) : (
        <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-lg bg-secondary text-primary"><Icon className="size-5" /></span>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{draft.name}</p>
        {draft.status === 'uploading' ? (
          <div className="mt-1 flex items-center gap-2">
            <Progress value={draft.progress} aria-label={`A enviar ${draft.name}`} className="flex-1" />
            <span className="w-9 text-right text-xs text-muted-foreground tabular-nums">{draft.progress}%</span>
          </div>
        ) : failed ? (
          <p role="alert" className="flex items-start gap-1 text-xs text-destructive"><AlertCircle className="mt-px size-3.5 shrink-0" aria-hidden="true" />{draft.error}</p>
        ) : (
          <p className="truncate text-xs text-muted-foreground">{draft.kind === 'LINK' ? draft.url?.replace(/^https?:\/\//, '') : formatSize(draft.size)}</p>
        )}
      </div>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`${draft.status === 'uploading' ? 'Cancelar o envio de' : 'Retirar'} ${draft.name}`}
        className="grid size-10 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </li>
  );
}

const BUTTONS: { kind: AttachmentKind; label: string; Icon: typeof ImageIcon }[] = [
  { kind: 'IMAGE', label: 'Imagem', Icon: ImageIcon },
  { kind: 'VIDEO', label: 'Vídeo', Icon: Film },
  { kind: 'FILE', label: 'Ficheiro', Icon: FileText },
  { kind: 'LINK', label: 'Link', Icon: Link2 },
];

/** Os botões de anexar (imagem, vídeo, ficheiro, link) e a lista do que já foi escolhido, com progresso e remoção. */
export function AttachmentsBar({ state, className, part = 'all' }: { state: AttachmentsState; className?: string; part?: 'all' | 'controls' | 'list' }) {
  const { drafts, error, addFiles, addLink, remove } = state;
  const inputs = useRef<Partial<Record<FileKind, HTMLInputElement | null>>>({});
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkText, setLinkText] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);

  const submitLink = () => {
    const problem = addLink(linkText);
    setLinkError(problem);
    if (!problem) { setLinkText(''); setLinkOpen(false); }
  };

  const list = drafts.length > 0 && (
    <ul className="m-0 grid list-none grid-cols-[minmax(0,1fr)] gap-1.5 p-0" aria-label="Anexos da publicação">
      {drafts.map((d) => <Row key={d.key} draft={d} onRemove={() => remove(d.key)} />)}
    </ul>
  );
  if (part === 'list') return list ? <div className={className}>{list}</div> : null;

  return (
    <div className={cn('grid grid-cols-[minmax(0,1fr)] gap-2', className)} data-attachments-bar>
      <div className={cn('flex items-center gap-2', part === 'all' && 'flex-wrap')} role="group" aria-label="Anexar à publicação">
        {BUTTONS.map(({ kind, label, Icon }) => (
          <Button
            key={kind}
            type="button"
            variant="outline"
            size="sm"
            className={part === 'controls' ? 'h-11 min-w-11 flex-1 px-2 md:flex-none md:px-3' : undefined}
            aria-label={`Anexar ${label.toLowerCase()}`}
            aria-expanded={kind === 'LINK' ? linkOpen : undefined}
            onClick={() => (kind === 'LINK' ? setLinkOpen((v) => !v) : inputs.current[kind]?.click())}
          >
            <Icon className="size-4" aria-hidden="true" /><span className={part === 'controls' ? 'max-md:sr-only' : undefined}>{label}</span>
          </Button>
        ))}
        {(['IMAGE', 'VIDEO', 'FILE'] as const).map((kind) => (
          <input
            key={kind}
            ref={(el) => { inputs.current[kind] = el; }}
            type="file"
            className="sr-only"
            tabIndex={-1}
            accept={ACCEPT[kind]}
            multiple={kind !== 'VIDEO'}
            aria-label={`Escolher ${kind === 'IMAGE' ? 'imagens' : kind === 'VIDEO' ? 'um vídeo' : 'ficheiros'}`}
            onChange={(e) => { if (e.target.files) addFiles(kind, e.target.files); e.target.value = ''; }}
          />
        ))}
      </div>
      <p className={cn('text-xs text-muted-foreground', part === 'controls' && 'max-md:hidden')}>
        Até {ATTACH_LIMITS.perPost} anexos: imagens até {formatSize(ATTACH_LIMITS.imageBytes)}, vídeos até {formatSize(ATTACH_LIMITS.videoBytes)}, ficheiros até {formatSize(ATTACH_LIMITS.fileBytes)}.
      </p>

      {linkOpen && (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-1.5">
          <div className="flex items-center gap-2">
            <Input
              value={linkText}
              onChange={(e) => { setLinkText(e.target.value); setLinkError(null); }}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); submitLink(); } }}
              placeholder="https://…"
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
              maxLength={ATTACH_LIMITS.link}
              aria-label="Endereço do link"
              aria-invalid={linkError ? true : undefined}
              className="h-11 min-w-0 flex-1"
            />
            <Button type="button" size="sm" className="h-11" onClick={submitLink}>Juntar</Button>
          </div>
          {linkError && <p role="alert" className="text-xs text-destructive">{linkError}</p>}
        </div>
      )}

      {error && <Alert variant="destructive">{error}</Alert>}

      {part === 'all' && list}
    </div>
  );
}

/** O botão do clipe do compositor curto: abre e fecha a barra, e mostra quantos anexos já leva. */
export function AttachToggle({ open, count, onToggle }: { open: boolean; count: number; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={open}
      aria-label={count > 0 ? `Anexos, ${count}` : 'Anexar imagem, vídeo, ficheiro ou link'}
      title="Anexar"
      className="relative grid size-10 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <Paperclip className="size-[18px]" aria-hidden="true" />
      {count > 0 && <span aria-hidden="true" className="absolute top-0.5 right-0.5 grid min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] leading-4 font-bold text-primary-foreground">{count}</span>}
    </button>
  );
}
