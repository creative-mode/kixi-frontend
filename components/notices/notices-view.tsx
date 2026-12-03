'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Megaphone, Pencil, Plus, Trash2 } from 'lucide-react';
import { listManagedNotices, markAllNoticesRead, markNoticeRead, myNotices, noticeInstitutions, noticeOptions, saveNotice, withdrawNotice } from '@/app/actions/notices';
import { SectionState } from '@/components/dashboard/section-state';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { NativeSelect } from '@/components/ui/native-select';
import { AUDIENCE_LABEL, EMPTY_DRAFT, bodyLines, dateText, draftOf, readPercent, readText, safeHref, stateLabel, targetsText } from '@/lib/notices';
import { ACTION_TIMEOUT_MS, withDeadline } from '@/lib/timeout';
import { cn } from '@/lib/utils';
import type { Section } from '@/types/analytics';
import type { InstitutionRef, ManagedNotice, MyNotice, NoticeDraft, NoticeOptions } from '@/types/notices';
import { NoticeForm } from './notice-form';

type Tab = 'emitidos' | 'recebidos';

/**
 * Os avisos da escola. Quem gere (coordenador, ADMIN) emite, edita e retira, e vê quantos leram; o professor lê os que
 * a escola lhe dirige. O texto é sempre texto simples: nunca se interpreta como HTML.
 */
export function NoticesView({ manage, receive }: { manage: boolean; receive: boolean }) {
  const [tab, setTab] = useState<Tab>(manage ? 'emitidos' : 'recebidos');
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 p-4 md:p-7">
      <header>
        <h1 className="text-[26px] font-extrabold tracking-tight">Avisos</h1>
        <p className="text-sm text-muted-foreground">{manage ? 'Emita avisos aos professores e aos alunos da escola.' : 'O que a escola tem para lhe dizer.'}</p>
      </header>
      {manage && receive && (
        <div role="tablist" aria-label="Avisos" className="flex w-fit gap-1 rounded-lg bg-muted p-1">
          {(['emitidos', 'recebidos'] as const).map((t) => (
            <Button key={t} role="tab" aria-selected={tab === t} size="sm" variant={tab === t ? 'default' : 'ghost'} onClick={() => setTab(t)}>{t === 'emitidos' ? 'Emitidos' : 'Recebidos'}</Button>
          ))}
        </div>
      )}
      {manage && tab === 'emitidos' ? <Managed /> : <Received />}
    </div>
  );
}

function Managed() {
  const [institutions, setInstitutions] = useState<Section<InstitutionRef[]> | null>(null);
  const [institutionId, setInstitutionId] = useState(0);
  const [list, setList] = useState<Section<ManagedNotice[]> | null>(null);
  const [options, setOptions] = useState<NoticeOptions | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [form, setForm] = useState<{ id: number | null; draft: NoticeDraft } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<ManagedNotice | null>(null);

  useEffect(() => {
    const task = window.setTimeout(async () => {
      try {
        const r = await withDeadline(noticeInstitutions(), ACTION_TIMEOUT_MS);
        setInstitutions(r.ok ? { ok: true, data: r.data } : { ok: false, error: r.error });
        if (r.ok && r.data[0]) setInstitutionId((current) => current || r.data[0].id);
      } catch {
        setInstitutions({ ok: false, error: 'Não foi possível contactar o servidor. Tente novamente.' });
      }
    }, 0);
    return () => window.clearTimeout(task);
  }, []);

  const load = useCallback(async (id: number) => {
    if (!id) return;
    try {
      const [r, o] = await Promise.all([withDeadline(listManagedNotices(id), ACTION_TIMEOUT_MS), withDeadline(noticeOptions(id), ACTION_TIMEOUT_MS)]);
      setList(r.ok ? { ok: true, data: r.data } : { ok: false, error: r.error });
      setOptions(o.ok ? o.data : null);
    } catch {
      setList({ ok: false, error: 'Não foi possível contactar o servidor. Tente novamente.' });
    }
  }, []);

  useEffect(() => {
    const task = window.setTimeout(() => void load(institutionId), 0);
    return () => window.clearTimeout(task);
  }, [institutionId, load]);

  const submit = async () => {
    if (!form) return;
    setBusy(true);
    setError(null);
    const r = await saveNotice(form.id, form.draft);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setForm(null);
    setNotice(form.id === null ? 'Aviso emitido.' : 'Aviso guardado.');
    await load(institutionId);
  };

  const withdraw = async () => {
    if (!removing) return;
    const r = await withdrawNotice(removing.id);
    setRemoving(null);
    setNotice(r.ok ? 'Aviso retirado.' : r.error);
    if (r.ok) await load(institutionId);
  };

  const refs = institutions?.ok ? institutions.data : [];
  const empty = useMemo(() => (data: ManagedNotice[]) => data.length === 0, []);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        {refs.length > 1 ? (
          <div className="w-full sm:w-72">
            <NativeSelect aria-label="Escola" value={institutionId} onChange={(e) => { setList(null); setInstitutionId(Number(e.target.value)); }}>
              {refs.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
            </NativeSelect>
          </div>
        ) : <span className="text-sm font-medium text-muted-foreground">{refs[0]?.name ?? ''}</span>}
        <Button disabled={!institutionId} onClick={() => { setError(null); setForm({ id: null, draft: EMPTY_DRAFT(institutionId) }); }}><Plus aria-hidden className="size-4" />Novo aviso</Button>
      </div>
      {notice && <p role="status" className="rounded-md border bg-muted px-3 py-2 text-sm">{notice}</p>}
      <SectionState section={institutions?.ok && refs.length === 0 ? { ok: false, error: 'Não coordena nenhuma escola.' } : institutions?.ok ? list : institutions} onRetry={() => void load(institutionId)} isEmpty={empty}
        empty={<div className="flex flex-col items-center gap-2 rounded-xl border border-dashed p-10 text-center"><Megaphone aria-hidden className="size-6 text-muted-foreground" /><p className="text-sm text-muted-foreground">Ainda não há avisos. Emita o primeiro.</p></div>}>
        {(items) => (
          <ul className="flex flex-col gap-3">
            {items.map((n) => (
              <li key={n.id}>
                <Card data-testid="aviso-emitido" className={cn(n.expired && 'opacity-70')}>
                  <CardContent className="flex flex-col gap-3 p-4">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {n.priority === 'IMPORTANT' && <Badge variant="warning">Importante</Badge>}
                      <Badge variant="info">{AUDIENCE_LABEL[n.audience]}</Badge>
                      <Badge variant={n.expired ? 'secondary' : 'success'}>{stateLabel(n)}</Badge>
                    </div>
                    <div className="grid gap-1">
                      <h2 className="text-base font-bold leading-snug">{n.title}</h2>
                      <div className="text-sm text-muted-foreground">{bodyLines(n.body).map((l, i) => <p key={i} className="whitespace-pre-wrap break-words">{l}</p>)}</div>
                    </div>
                    <p className="text-xs text-muted-foreground">{targetsText(n.targets, options)} · emitido a {dateText(n.createdAt)}{n.expiresAt ? ` · até ${dateText(n.expiresAt)}` : ''}{safeHref(n.linkUrl) ? ' · com ligação' : ''}{n.attachmentUrl ? ' · com imagem' : ''}</p>
                    <div className="grid gap-1.5">
                      <div className="flex items-center justify-between text-sm"><span className="font-medium">{readText(n)}</span><span className="text-muted-foreground">{readPercent(n)}%</span></div>
                      <div role="progressbar" aria-label="Leitura do aviso" aria-valuemin={0} aria-valuemax={100} aria-valuenow={readPercent(n)} className="h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${readPercent(n)}%` }} /></div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" variant="outline" onClick={() => { setError(null); setForm({ id: n.id, draft: draftOf(n) }); }}><Pencil aria-hidden className="size-4" />Editar</Button>
                      <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setRemoving(n)}><Trash2 aria-hidden className="size-4" />Retirar</Button>
                    </div>
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </SectionState>
      {form && (
        <NoticeForm open editing={form.id !== null} draft={form.draft} institutions={refs} options={options} busy={busy} error={error}
          onChange={(draft) => setForm({ ...form, draft })} onClose={() => setForm(null)} onSubmit={() => void submit()} />
      )}
      <AlertDialog open={removing !== null} onOpenChange={(o) => { if (!o) setRemoving(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Retirar este aviso?</AlertDialogTitle>
            <AlertDialogDescription>Deixa de aparecer a quem o recebe. «{removing?.title}»</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => void withdraw()}>Retirar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function Received() {
  const [state, setState] = useState<Section<{ items: MyNotice[]; unread: number }> | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await withDeadline(myNotices(), ACTION_TIMEOUT_MS);
      setState(r.ok ? { ok: true, data: r.data } : { ok: false, error: r.error });
    } catch {
      setState({ ok: false, error: 'Não foi possível contactar o servidor. Tente novamente.' });
    }
  }, []);

  useEffect(() => {
    const task = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(task);
  }, [load]);

  const unread = state?.ok ? state.data.unread : 0;
  return (
    <>
      <div className="flex justify-end">
        <Button size="sm" variant="ghost" disabled={unread === 0} onClick={async () => { await markAllNoticesRead(); await load(); }}>Marcar todos como lidos</Button>
      </div>
      <SectionState section={state} onRetry={() => void load()} isEmpty={(d) => d.items.length === 0}
        empty={<p className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">A escola não tem avisos para si por agora.</p>}>
        {(d) => (
          <ul className="flex flex-col gap-3">
            {d.items.map((n) => (
              <li key={n.id}>
                <Card data-testid="aviso-recebido" className={cn(n.priority === 'IMPORTANT' && !n.read && 'border-warning/40 bg-warning-soft')}>
                  <CardContent className="flex flex-col gap-2.5 p-4">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
                      {!n.read && <span className="size-2 rounded-full bg-destructive" aria-label="Novo" />}
                      {n.priority === 'IMPORTANT' && <Badge variant="warning">Importante</Badge>}
                      <span>{n.institutionName} · {dateText(n.createdAt)}{n.expiresAt ? ` · até ${dateText(n.expiresAt)}` : ''}</span>
                    </div>
                    <h2 className="text-base font-bold leading-snug">{n.title}</h2>
                    <div className="text-sm">{bodyLines(n.body).map((l, i) => <p key={i} className="whitespace-pre-wrap break-words">{l}</p>)}</div>
                    {n.attachmentUrl && safeHref(n.attachmentUrl) && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <a href={n.attachmentUrl} target="_blank" rel="noopener noreferrer"><img src={n.attachmentUrl} alt={n.attachmentName ?? 'Imagem do aviso'} loading="lazy" className="max-h-56 w-full rounded-lg border object-cover" /></a>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {safeHref(n.linkUrl) ? <a href={safeHref(n.linkUrl)!} target="_blank" rel="noopener noreferrer" className="truncate text-sm font-medium text-primary underline-offset-4 hover:underline">Abrir ligação ↗</a> : <span />}
                      {!n.read && <Button size="sm" variant="outline" onClick={async () => { await markNoticeRead(n.id); await load(); }}>Marcar como lido</Button>}
                    </div>
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </SectionState>
    </>
  );
}
