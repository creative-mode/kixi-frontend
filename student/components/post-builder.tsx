'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowDown, ArrowUp, Check, ChevronDown, Eye, Globe, Heading, ImageIcon, Lightbulb, List, ListChecks, PenLine, Sigma, Trash2, Type, Users, X } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { UserAvatar } from '@/components/user-avatar';
import { AttachmentsBar, useAttachments } from '@/components/attachments-editor';
import { attachmentPayload, isUploading } from '@/lib/attachments';
import { enviarImagemPostAction, publishBuiltPostAction, publishPostAction, updatePostAction } from '@/lib/feed-actions';
import { PostPreview } from '@/components/post-parts';
import { assetUrl } from '@/lib/assets';
import { useMe } from '@/lib/me-context';
import { useToast } from '@/components/ui/toast';
import { fullName, photoUrl } from '@/lib/profile';
import { canPublish } from '@/lib/feed-rules';
import {
  BLOCK_LABEL, LIMITS, TEMPLATES, TONE_LABEL, draftsFromBlocks, emptyBlock, imagesWithoutAlt, moved, payloadOf, problemOf, templateBlocks,
  type BlockDraft, type BlockType, type BuiltKind, type CalloutTone, type PostBlock, type Template,
} from '@/lib/post-blocks';
import { cn } from '@/lib/utils';
import { MathText } from '@/lib/shared/math-text';

const ICON: Record<BlockType, typeof Type> = {
  heading: Heading, text: Type, list: List, callout: Lightbulb, formula: Sigma, image: ImageIcon, choice: ListChecks,
};
/** A barra de ferramentas: o que se acrescenta a uma publicação, pela ordem em que mais se usa. */
const TOOLBAR: BlockType[] = ['image', 'formula', 'list', 'callout', 'choice', 'heading', 'text'];
const LETTER = (i: number) => String.fromCharCode(65 + i);

/** O que se escreve primeiro, por tipo de publicação: a pergunta certa em vez de «Escreve aqui». */
const PROMPT: Record<BuiltKind, string> = {
  doubt: 'Qual é a tua dúvida? Conta o que já tentaste.',
  topic: 'Que dica de estudo queres partilhar com a turma?',
  study_card: 'Resume o essencial: o que se tem de saber.',
  solution: 'Explica a resolução, passo a passo.',
  challenge: 'Escreve o desafio e as opções.',
};

const TYPE_ICON: Record<BuiltKind, typeof Type> = { doubt: PenLine, topic: Lightbulb, study_card: List, solution: Sigma, challenge: ListChecks };

/** O espaço que o teclado do telemóvel ocupa (iOS não encolhe a página): a barra de baixo sobe com ele e o «Publicar» nunca fica tapado. */
function useKeyboardInset(): number {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const read = () => setInset(Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)));
    read();
    vv.addEventListener('resize', read);
    vv.addEventListener('scroll', read);
    return () => { vv.removeEventListener('resize', read); vv.removeEventListener('scroll', read); };
  }, []);
  return inset;
}

async function uploadImage(file: File): Promise<{ url?: string; error?: string }> {
  const form = new FormData();
  form.append('file', file);
  return enviarImagemPostAction(form);
}

function ImageField({ block, label, onChange }: { block: BlockDraft; label: string; onChange: (patch: Partial<BlockDraft>) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const [previa, setPrevia] = useState<string | null>(null);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    const result = await uploadImage(file);
    setBusy(false);
    if (result.url) {
      onChange({ url: result.url });
      setPrevia((antes) => {
        if (antes) URL.revokeObjectURL(antes);
        return URL.createObjectURL(file);
      });
    }
    else setError(result.error ?? 'Não foi possível enviar a imagem.');
    if (input.current) input.current.value = '';
  };

  return (
    <div className="grid gap-3">
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" id={`${block.key}-file`} aria-label={`${label}: escolher imagem`} onChange={(e) => pick(e.target.files?.[0])} />
      {block.url ? (
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={previa ?? assetUrl(block.url, 96)} alt="" width={64} height={64} className="size-16 rounded-xl border border-border object-cover" />
          <div className="grid gap-1">
            <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-primary"><Check className="size-3.5" aria-hidden />Imagem pronta</span>
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => input.current?.click()}>{busy ? 'A enviar…' : 'Trocar a imagem'}</Button>
          </div>
        </div>
      ) : (
        <button type="button" disabled={busy} onClick={() => input.current?.click()} className="flex min-h-24 w-full flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-border bg-background text-muted-foreground disabled:opacity-60">
          <ImageIcon className="size-6 text-primary" aria-hidden />
          <span className="text-sm font-bold">{busy ? 'A enviar…' : 'Escolher imagem'}</span>
          <span className="text-[12px] text-muted-foreground">PNG, JPG ou WEBP, até 2 MB. Também podes colar.</span>
        </button>
      )}
      {error && <Alert variant="destructive">{error}</Alert>}
      {block.url && (
        <>
          <Input id={`${block.key}-alt`} aria-label={`${label}: descrição da imagem`} placeholder="Descrição para quem não vê a imagem" maxLength={150} value={block.alt ?? ''} onChange={(e) => onChange({ alt: e.target.value })} />
          <Input aria-label={`${label}: legenda`} placeholder="Legenda (opcional)" maxLength={LIMITS.caption} value={block.caption ?? ''} onChange={(e) => onChange({ caption: e.target.value })} />
        </>
      )}
    </div>
  );
}

function FormulaField({ block, label, onChange }: { block: BlockDraft; label: string; onChange: (patch: Partial<BlockDraft>) => void }) {
  const latex = block.text ?? '';
  const hint = `${block.key}-latex-hint`;
  return (
    <div className="grid gap-2">
      <textarea
        aria-label={label}
        aria-describedby={hint}
        className="min-h-20 w-full resize-y rounded-lg border border-border bg-background p-3 font-mono text-[14px] leading-snug text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-[3px] focus-visible:ring-ring/40"
        placeholder={'\\frac{u \\cdot i}{2\\pi d}'}
        maxLength={LIMITS.formula}
        value={latex}
        spellCheck={false}
        onChange={(e) => onChange({ text: e.target.value })}
      />
      <p id={hint} className="text-[12px] text-muted-foreground">
        Escreve a fórmula em LaTeX, por exemplo <code>{'B = \\frac{u \\cdot i}{2\\pi d}'}</code>. Em publicações antigas, o texto que não compile fica como foi escrito.
      </p>
      <div className="rounded-xl border border-border bg-background px-3 py-2 text-center" aria-live="polite">
        {latex.trim()
          ? <MathText mode="formula" display text={latex} className="text-[17px]" />
          : <span className="text-[13px] text-muted-foreground">A pré-visualização aparece aqui.</span>}
      </div>
    </div>
  );
}

function BlockFields({ block, label, placeholder, autoFocus, onChange }: { block: BlockDraft; label: string; placeholder?: string; autoFocus?: boolean; onChange: (patch: Partial<BlockDraft>) => void }) {
  switch (block.type) {
    case 'heading':
      return <input aria-label={label} placeholder="Um título curto" maxLength={LIMITS.heading} value={block.text ?? ''} onChange={(e) => onChange({ text: e.target.value })} className="w-full border-0 bg-transparent p-0 text-[21px] leading-tight font-extrabold tracking-[-0.02em] text-foreground outline-none placeholder:text-muted-foreground" />;
    case 'formula':
      return <FormulaField block={block} label={label} onChange={onChange} />;
    case 'text':
      return <textarea aria-label={label} autoFocus={autoFocus} placeholder={placeholder ?? 'Escreve aqui'} maxLength={LIMITS.text} rows={placeholder ? 4 : 2} value={block.text ?? ''} onChange={(e) => onChange({ text: e.target.value })} className="field-sizing-content min-h-12 w-full resize-none border-0 bg-transparent p-0 text-[17px] leading-relaxed text-foreground outline-none placeholder:text-muted-foreground" />;
    case 'callout':
      return (
        <div className="grid gap-2">
          <NativeSelect aria-label={`${label}: tipo`} className="w-fit" value={block.tone ?? 'tip'} onChange={(e) => onChange({ tone: e.target.value as CalloutTone })}>
            {(Object.keys(TONE_LABEL) as CalloutTone[]).map((t) => <option key={t} value={t}>{TONE_LABEL[t]}</option>)}
          </NativeSelect>
          <Textarea aria-label={label} placeholder="O que não se pode esquecer" maxLength={LIMITS.callout} rows={2} value={block.text ?? ''} onChange={(e) => onChange({ text: e.target.value })} />
        </div>
      );
    case 'list': {
      const items = block.items ?? [''];
      const set = (next: string[]) => onChange({ items: next });
      return (
        <div className="grid gap-2">
          <label className="flex w-fit items-center gap-2 text-sm"><input type="checkbox" className="size-4" checked={!!block.ordered} onChange={(e) => onChange({ ordered: e.target.checked })} />Numerada</label>
          {items.map((item, i) => (
            <div key={i} className="flex gap-2">
              <Input aria-label={`${label}: linha ${i + 1}`} placeholder={`Linha ${i + 1}`} maxLength={LIMITS.item} value={item} onChange={(e) => set(items.map((x, j) => (j === i ? e.target.value : x)))} />
              {items.length > 1 && <Button type="button" variant="ghost" size="icon" aria-label={`${label}: tirar a linha ${i + 1}`} onClick={() => set(items.filter((_, j) => j !== i))}><Trash2 /></Button>}
            </div>
          ))}
          {items.length < 10 && <Button type="button" variant="outline" size="sm" className="w-fit" onClick={() => set([...items, ''])}>Mais uma linha</Button>}
        </div>
      );
    }
    case 'image':
      return <ImageField block={block} label={label} onChange={onChange} />;
    case 'choice': {
      const items = block.items ?? ['', ''];
      const set = (next: string[], correct = block.correct ?? 0) => onChange({ items: next, correct });
      return (
        <div className="grid gap-2">
          <Textarea aria-label={`${label}: pergunta`} placeholder="A pergunta do desafio" maxLength={LIMITS.question} rows={2} value={block.text ?? ''} onChange={(e) => onChange({ text: e.target.value })} />
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-[13px] text-muted-foreground">Opções (marca a certa)</legend>
            {items.map((item, i) => (
              <div key={i} className="flex items-center gap-2">
                <input type="radio" className="size-5 shrink-0" name={`${block.key}-certa`} checked={(block.correct ?? 0) === i} onChange={() => onChange({ correct: i })} aria-label={`Opção ${LETTER(i)} é a certa`} />
                <Input aria-label={`${label}: opção ${LETTER(i)}`} placeholder={`Opção ${LETTER(i)}`} maxLength={LIMITS.option} value={item} onChange={(e) => set(items.map((x, j) => (j === i ? e.target.value : x)))} />
                {items.length > 2 && (
                  <Button type="button" variant="ghost" size="icon" aria-label={`Tirar a opção ${LETTER(i)}`} onClick={() => set(items.filter((_, j) => j !== i), i < (block.correct ?? 0) ? (block.correct ?? 0) - 1 : Math.min(block.correct ?? 0, items.length - 2))}><Trash2 /></Button>
                )}
              </div>
            ))}
          </fieldset>
          {items.length < 5 && <Button type="button" variant="outline" size="sm" className="w-fit" onClick={() => set([...items, ''])}>Mais uma opção</Button>}
          <Textarea aria-label={`${label}: explicação`} placeholder="Porque é que esta é a certa (aparece depois de responderem)" maxLength={LIMITS.explanation} rows={2} value={block.explanation ?? ''} onChange={(e) => onChange({ explanation: e.target.value })} />
        </div>
      );
    }
  }
}

/** Uma publicação que já existe, reaberta no construtor para ser editada (#753). */
export type EditingPost = {
  id: number;
  kind: BuiltKind;
  title: string | null;
  blocks: PostBlock[] | null;
  content: string;
};

/**
 * O construtor de publicações (#388), no desenho dos compositores que já conhecemos (X, LinkedIn): escreve-se logo, num só
 * campo; o tipo de publicação é uma escolha discreta; o que se acrescenta (imagem, fórmula, lista, destaque, desafio) está
 * numa barra de ferramentas em baixo; a pré-visualização é um botão, não um bloco permanente.
 *
 * Com `editing`, o mesmo construtor reabre a publicação com o conteúdo dela (#753): o tipo fica
 * fixo (não se transforma uma pergunta num desafio) e o botão passa a «Guardar».
 */
export function PostBuilder({ classId, editing }: { classId: number; editing?: EditingPost }) {
  const router = useRouter();
  const toast = useToast();
  const me = useMe();
  const firstTemplate = editing ? TEMPLATES.find((t) => t.kind === editing.kind) ?? TEMPLATES[0] : TEMPLATES[0];
  const [template, setTemplate] = useState<Template>(firstTemplate);
  const [typeOpen, setTypeOpen] = useState(false);
  // Por omissão a publicação fica na escola; marcar isto deixa o Kixi recomendá-la a quem não é da turma (kixi#674).
  const [sharePublicly, setSharePublicly] = useState(false);
  const attach = useAttachments();
  const [title, setTitle] = useState(editing?.title ?? '');
  const [showTitle, setShowTitle] = useState(Boolean(editing?.title));
  const [blocks, setBlocks] = useState<BlockDraft[]>(() => (editing
    ? draftsFromBlocks(editing.blocks, editing.content)
    : templateBlocks(TEMPLATES[0])));
  const [preview, setPreview] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  /** O aviso das imagens sem descrição foi mostrado nesta tentativa de publicar. */
  const [altWarning, setAltWarning] = useState(false);
  const keyboard = useKeyboardInset();
  const altBox = useRef<HTMLDivElement>(null);
  const typeButton = useRef<HTMLButtonElement>(null);
  const typeMenu = useRef<HTMLFieldSetElement>(null);

  const filled = payloadOf(blocks);
  const kind: BuiltKind = template.kind;
  const name = fullName(me) || 'Tu';
  // Uma pergunta ou dica só de texto, sem título, publica-se como sempre (um texto simples): o feed mostra-a igual.
  const plainText = (kind === 'doubt' || kind === 'topic') && !title.trim() && filled.length === 1 && filled[0].type === 'text' ? (filled[0].text ?? '') : null;
  const problem = plainText !== null ? (canPublish(plainText) ? null : 'Escreve pelo menos 5 caracteres.') : problemOf(kind, title, filled);
  const total = blocks.reduce((n, b) => n + (b.text?.length ?? 0) + (b.items ?? []).reduce((m, i) => m + i.length, 0), 0);

  const choose = (next: Template) => {
    setTemplate(next);
    setTypeOpen(false);
    typeButton.current?.focus();
    // Trocar de tipo só refaz os blocos quando o aluno ainda não escreveu nada.
    if (filled.length === 0) setBlocks(templateBlocks(next));
  };
  const update = (key: string, patch: Partial<BlockDraft>) => setBlocks((list) => list.map((b) => (b.key === key ? { ...b, ...patch } : b)));
  const add = (type: BlockType) => {
    setPreview(false);
    setBlocks((list) => (list.length >= LIMITS.blocks ? list : [...list, emptyBlock(type)]));
  };

  // Colar uma imagem (captura de ecrã, foto) acrescenta-a logo à publicação, como no X ou no LinkedIn.
  const paste = async (e: React.ClipboardEvent) => {
    const file = [...e.clipboardData.files].find((f) => f.type.startsWith('image/'));
    if (!file) return;
    e.preventDefault();
    const block = emptyBlock('image');
    setBlocks((list) => (list.length >= LIMITS.blocks ? list : [...list, block]));
    const result = await uploadImage(file);
    if (result.url) update(block.key, { url: result.url });
    else { setBlocks((list) => list.filter((b) => b.key !== block.key)); setError(result.error ?? 'Não foi possível enviar a imagem.'); }
  };

  // As posições contam na lista do construtor (a mesma numeração dos rótulos «Imagem 5»).
  const withoutAlt = imagesWithoutAlt(blocks);
  const showAltWarning = altWarning && withoutAlt.length > 0;

  const send = () => {
    setError(null);
    setAltWarning(false);
    startTransition(async () => {
      const result = editing
        ? await updatePostAction(editing.id, kind, title, blocks)
        : plainText !== null
          ? await publishPostAction(classId, kind as 'doubt' | 'topic', plainText.trim(), sharePublicly, attachmentPayload(attach.drafts))
          : await publishBuiltPostAction(classId, kind, title, blocks, sharePublicly, attachmentPayload(attach.drafts));
      if (result.ok) {
        if (editing) toast('Publicação editada.');
        router.push('/inicio');
      } else setError(result.message);
    });
  };

  /**
   * Uma imagem sem descrição não impede de publicar, mas só se publica assim por «Publicar mesmo assim»: enquanto
   * faltar uma descrição, «Publicar» (de novo, ou com Enter) volta sempre ao aviso, em vez de o contornar.
   */
  const publish = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (problem) { setError(problem); return; }
    if (isUploading(attach.drafts)) { setError('Espera que os anexos acabem de enviar.'); return; }
    if (withoutAlt.length > 0) { setError(null); setAltWarning(true); window.setTimeout(() => altBox.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 0); return; }
    send();
  };

  const writeAlt = () => {
    setAltWarning(false);
    setPreview(false);
    window.setTimeout(() => document.getElementById(`${blocks[withoutAlt[0]!]!.key}-alt`)?.focus(), 0);
  };

  // Ctrl/Cmd + Enter publica, como nos outros compositores.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !pending) publish();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  // Um clique fora do menu do tipo fecha-o.
  useEffect(() => {
    if (!typeOpen) return;
    const away = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!typeMenu.current?.contains(t) && !typeButton.current?.contains(t)) setTypeOpen(false);
    };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [typeOpen]);

  const TypeIcon = TYPE_ICON[kind];
  const firstTextKey = blocks.find((b) => b.type === 'text')?.key;

  return (
    <form
      className="mx-auto flex w-full max-w-[640px] flex-col px-4 pt-1 pb-56 md:px-0 md:pt-7 md:pb-12"
      style={{ '--kb': `${keyboard}px` } as React.CSSProperties}
      onSubmit={publish}
      onPaste={paste}
      noValidate
    >
      <header className="sticky top-0 z-10 -mx-4 flex items-center justify-between gap-2 border-b border-border bg-background/95 px-2 py-1.5 backdrop-blur md:mx-0 md:border-0 md:px-0 md:py-2">
        <button type="button" aria-label="Cancelar" onClick={() => router.push('/inicio')} className="grid size-11 place-items-center rounded-full text-foreground hover:bg-secondary focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none md:inline-flex md:w-auto md:px-3 md:text-[15px] md:font-semibold md:text-muted-foreground">
          <X className="size-6 md:hidden" aria-hidden />
          <span className="max-md:hidden">Cancelar</span>
        </button>
        <div className="flex items-center gap-2">
          <button type="button" aria-pressed={preview} aria-label="Pré-visualizar" disabled={filled.length === 0} onClick={() => setPreview((v) => !v)} className={cn('flex h-11 items-center gap-1.5 rounded-full border px-3.5 text-sm font-bold disabled:opacity-40 md:px-4', preview ? 'border-primary bg-accent text-primary' : 'border-border bg-background text-muted-foreground')}>
            <Eye className="size-[18px]" aria-hidden /><span className="max-md:sr-only">Pré-visualizar</span>
          </button>
          <button type="submit" disabled={pending || !!problem || isUploading(attach.drafts)} className="h-11 min-w-24 rounded-full bg-primary px-5 text-sm font-bold text-primary-foreground disabled:opacity-50">{pending ? (editing ? 'A guardar…' : 'A publicar…') : (editing ? 'Guardar' : 'Publicar')}</button>
        </div>
      </header>

      {preview && filled.length > 0 && (
        <section className="mt-4 rounded-2xl border border-border p-4" aria-label="Pré-visualização">
          <h2 className="m-0 mb-3 text-[13px] font-bold tracking-[.04em] text-muted-foreground uppercase">Pré-visualização <span className="font-semibold normal-case tracking-normal">como vai aparecer na turma</span></h2>
          <PostPreview
            author={{ name, photo: photoUrl(me) }}
            typeLabel={template.label}
            post={{ title: title.trim() || null, content: plainText ?? '', simulation: null, blocks: plainText !== null ? null : filled }}
          />
          <Button type="button" variant="outline" className="mt-4" onClick={() => setPreview(false)}>Voltar a escrever</Button>
        </section>
      )}

      <div hidden={preview && filled.length > 0} className="mt-3 flex gap-3">
        <UserAvatar name={name} src={photoUrl(me)} size={44} className="mt-1" />
        <div className="min-w-0 flex-1">
          <div className="relative flex flex-wrap items-center gap-2">
            <strong className="mr-1 text-[15px]">{name}</strong>
            {editing ? (
              <span className="flex h-11 items-center gap-1.5 rounded-full border md:h-8 border-border bg-accent px-3 text-[13px] font-bold text-primary">
                <TypeIcon className="size-3.5" aria-hidden />{template.label}
              </span>
            ) : (
              <button ref={typeButton} type="button" aria-haspopup="true" aria-expanded={typeOpen} aria-label={`Tipo de publicação: ${template.label}`} onClick={() => setTypeOpen((v) => !v)} className="flex h-11 items-center gap-1.5 rounded-full border md:h-8 border-border bg-accent pr-2.5 pl-3 text-[13px] font-bold text-primary">
                <TypeIcon className="size-3.5" aria-hidden />{template.label}<ChevronDown className="size-3.5" aria-hidden />
              </button>
            )}
            {editing ? (
              <span className="flex h-11 items-center gap-1.5 rounded-full border md:h-8 border-border px-3 text-[13px] font-semibold text-muted-foreground"><Users className="size-3.5" aria-hidden />Para a turma</span>
            ) : (
              <button type="button" aria-pressed={sharePublicly} aria-label={sharePublicly ? 'Visibilidade: todo o Kixi' : 'Visibilidade: só a minha escola'} onClick={() => setSharePublicly((v) => !v)} className={cn('flex h-11 items-center gap-1.5 rounded-full border md:h-8 px-3 text-[13px] font-semibold', sharePublicly ? 'border-primary bg-accent text-primary' : 'border-border text-muted-foreground')}>
                {sharePublicly ? <Globe className="size-3.5" aria-hidden /> : <Users className="size-3.5" aria-hidden />}{sharePublicly ? 'Todo o Kixi' : 'Só a minha escola'}
              </button>
            )}
            {!editing && typeOpen && <div aria-hidden className="fixed inset-0 z-30 bg-foreground/30 md:hidden" />}
            {!editing && typeOpen && (
              <fieldset ref={typeMenu} className="z-40 m-0 grid gap-0.5 border border-border bg-background p-2 shadow-[0_12px_32px_rgba(18,28,21,0.14)] max-md:fixed max-md:inset-x-0 max-md:bottom-[max(var(--kb,0px),var(--ck-banner-h,0px))] max-md:rounded-t-3xl max-md:px-3 max-md:pt-4 max-md:pb-[max(16px,env(safe-area-inset-bottom))] md:absolute md:top-10 md:left-0 md:w-[min(340px,100%)] md:rounded-2xl" onKeyDown={(e) => { if (e.key === 'Escape') { setTypeOpen(false); typeButton.current?.focus(); } }}>
                <legend className="sr-only">Que publicação queres criar?</legend>
                <p aria-hidden className="m-0 mb-1 text-center text-sm font-bold md:hidden">Que publicação queres criar?</p>
                {TEMPLATES.map((t) => {
                  const Icon = TYPE_ICON[t.kind];
                  return (
                    <label key={t.kind} className={cn('flex min-h-12 cursor-pointer items-start gap-3 rounded-xl px-3 py-2.5 has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/40', template.kind === t.kind ? 'bg-accent' : 'hover:bg-secondary')}>
                      <input type="radio" name="modelo" className="sr-only" checked={template.kind === t.kind} onChange={() => choose(t)} />
                      <Icon className="mt-0.5 size-[18px] shrink-0 text-primary" aria-hidden />
                      <span className="grid"><span className="text-[14px] font-bold">{t.label}</span><span className="text-[12.5px] leading-snug text-muted-foreground">{t.hint}</span></span>
                    </label>
                  );
                })}
              </fieldset>
            )}
          </div>

          {showTitle && (
            <>
              <label className="sr-only" htmlFor="pb-titulo">Título (opcional)</label>
              <input id="pb-titulo" autoFocus maxLength={LIMITS.title} placeholder="Título (opcional)" value={title} onChange={(e) => setTitle(e.target.value)} className="mt-3 w-full border-0 bg-transparent text-[22px] leading-tight font-extrabold tracking-[-0.02em] outline-none placeholder:text-muted-foreground" />
            </>
          )}

          <ol className="m-0 mt-3 flex list-none flex-col gap-3 p-0" aria-label="Blocos da publicação">
            {blocks.map((b, i) => {
              const Icon = ICON[b.type];
              const label = `${BLOCK_LABEL[b.type]} ${i + 1}`;
              const plain = b.type === 'text' || b.type === 'heading';
              return (
                <li key={b.key} className={cn('group relative', !plain && 'rounded-2xl border border-border bg-muted p-4')}>
                  {!plain && (
                    <div className="mb-2 flex items-center gap-1.5 text-muted-foreground">
                      <Icon className="size-4" aria-hidden />
                      <h2 className="m-0 text-[12px] font-bold tracking-[.05em] uppercase">{BLOCK_LABEL[b.type]}</h2>
                    </div>
                  )}
                  <BlockFields block={b} label={label} placeholder={plain && b.key === firstTextKey && i === 0 ? PROMPT[kind] : undefined} autoFocus={!editing && i === 0} onChange={(patch) => update(b.key, patch)} />
                  {blocks.length > 1 && (
                    <div className={cn('absolute flex items-center rounded-full bg-background/90 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100', plain ? '-top-1 right-0' : 'top-2 right-2')}>
                      <Button type="button" variant="ghost" size="icon" className="size-8" aria-label={`Subir: ${label}`} disabled={i === 0} onClick={() => setBlocks((l) => moved(l, i, i - 1))}><ArrowUp /></Button>
                      <Button type="button" variant="ghost" size="icon" className="size-8" aria-label={`Descer: ${label}`} disabled={i === blocks.length - 1} onClick={() => setBlocks((l) => moved(l, i, i + 1))}><ArrowDown /></Button>
                      <Button type="button" variant="ghost" size="icon" className="size-8" aria-label={`Tirar: ${label}`} onClick={() => setBlocks((l) => l.filter((x) => x.key !== b.key))}><Trash2 /></Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>

          {showAltWarning && (
            <div ref={altBox} role="alert" className="mt-4 grid gap-3 rounded-2xl bg-warning-soft p-4 text-sm text-warning">
              <p className="m-0">
                {withoutAlt.length === 1 ? 'Há 1 imagem sem descrição' : `Há ${withoutAlt.length} imagens sem descrição`}{' '}
                ({withoutAlt.map((i) => `${BLOCK_LABEL.image} ${i + 1}`).join(', ')}). Quem usa um leitor de ecrã não vai saber o que mostra{withoutAlt.length === 1 ? '' : 'm'}.
              </p>
              <div className="flex flex-wrap justify-end gap-2">
                <Button type="button" variant="outline" className="h-11" onClick={writeAlt}>Escrever a descrição</Button>
                <Button type="button" className="h-11" onClick={send} disabled={pending}>Publicar mesmo assim</Button>
              </div>
            </div>
          )}
          {!editing && <AttachmentsBar state={attach} part="list" className="mt-4" />}
        </div>
      </div>

      {/* A barra de baixo fica sempre à mão do polegar: sobe com o teclado, leva o que se acrescenta, os anexos e o motivo de não se poder publicar. */}
      <div className="fixed inset-x-0 bottom-[max(var(--kb,0px),var(--ck-banner-h,0px))] z-20 border-t border-border bg-background/95 pb-[max(8px,env(safe-area-inset-bottom))] backdrop-blur md:sticky md:inset-x-auto md:bottom-4 md:mt-6 md:rounded-3xl md:border md:pb-2 md:shadow-[0_8px_30px_rgba(18,28,21,0.08)]">
        <div className="mx-auto grid max-w-[640px] gap-1 px-3 pt-2">
          <div aria-live="polite" className="empty:hidden">
            {error ? <Alert variant="destructive">{error}</Alert>
              : problem && filled.length > 0 ? <p className="m-0 px-1 text-[13px] text-muted-foreground">{problem}</p> : null}
          </div>
          <div role="toolbar" aria-label="Acrescentar à publicação" className="flex items-center gap-1 overflow-x-auto [scrollbar-width:none]">
            {TOOLBAR.map((type) => {
              const Icon = ICON[type];
              return (
                <button key={type} type="button" aria-label={BLOCK_LABEL[type]} title={BLOCK_LABEL[type]} disabled={blocks.length >= LIMITS.blocks} onClick={() => add(type)} className="grid size-11 shrink-0 place-items-center rounded-full text-primary transition-colors hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/40 disabled:opacity-40">
                  <Icon className="size-[22px]" aria-hidden />
                </button>
              );
            })}
            <button type="button" aria-pressed={showTitle} aria-label="Título da publicação" title="Título da publicação" onClick={() => setShowTitle((v) => !v)} className={cn('ml-1 flex h-11 shrink-0 items-center rounded-full px-3 text-[13px] font-bold', showTitle ? 'bg-accent text-primary' : 'text-muted-foreground hover:bg-secondary')}>Título</button>
            <span className={cn('ml-auto shrink-0 pl-2 text-[12px] tabular-nums', total > LIMITS.totalText * 0.9 ? 'font-bold text-destructive' : 'text-muted-foreground')} aria-live="polite">{total > LIMITS.totalText * 0.6 ? `${LIMITS.totalText - total}` : ''}</span>
          </div>
          {!editing && <AttachmentsBar state={attach} part="controls" />}
        </div>
      </div>
    </form>
  );
}
