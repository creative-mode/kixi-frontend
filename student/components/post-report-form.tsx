'use client';

import { useState, useTransition } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { reportPostAction } from '@/lib/feed-actions';

const REASONS: Array<[string, string]> = [['spam', 'Spam ou publicidade'], ['offensive', 'Conteúdo ofensivo'], ['other', 'Outro motivo']];

/** A denúncia de uma publicação na página dela: o motivo e, em «Outro», um contexto opcional. */
export function PostReportForm({ postId, onDone, onCancel }: { postId: number; onDone: () => void; onCancel: () => void }) {
  const [reason, setReason] = useState('');
  const [context, setContext] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const send = (e: React.FormEvent) => {
    e.preventDefault();
    const label = REASONS.find(([v]) => v === reason)?.[1];
    if (!label) return;
    const text = reason === 'other' && context.trim() ? `${label}: ${context.trim()}` : label;
    setError(null);
    start(async () => {
      const r = await reportPostAction(postId, text);
      if (r.ok) onDone(); else setError(r.message);
    });
  };

  return (
    <form className="mt-4 grid gap-3" onSubmit={send}>
      <fieldset className="grid gap-2" disabled={pending}>
        <legend className="text-sm font-semibold">Porque queres denunciar esta publicação?</legend>
        {REASONS.map(([value, label]) => (
          <label key={value} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-3 text-sm hover:bg-secondary">
            <input type="radio" name={`report-reason-${postId}`} value={value} checked={reason === value} onChange={() => { setReason(value); setError(null); }} />
            {label}
          </label>
        ))}
      </fieldset>
      {reason === 'other' && (
        <Input value={context} onChange={(e) => setContext(e.target.value)} placeholder="Acrescenta um contexto (opcional)" aria-label="Contexto da denúncia (opcional)" maxLength={500} disabled={pending} />
      )}
      {error && <Alert variant="destructive">{error}</Alert>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onCancel} disabled={pending}>Cancelar</Button>
        <Button type="submit" size="sm" variant="destructive" disabled={!reason || pending}>{pending ? 'A enviar…' : error ? 'Tentar de novo' : 'Denunciar'}</Button>
      </div>
    </form>
  );
}
