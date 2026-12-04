'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { marcarAvisosLidosAction } from '@/lib/notice-actions';

/** Mesmo aspeto de «Marcar tudo como lido» da atividade: é a ação do cabeçalho, não um botão a competir com os cartões. */
export function MarcarAvisos({ disabled }: { disabled: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button type="button" disabled={disabled || pending} onClick={() => start(async () => { await marcarAvisosLidosAction(); router.refresh(); })} className="min-h-10 border-0 bg-transparent px-1 text-sm font-bold text-[#1f5a2c] disabled:opacity-40">
      Marcar tudo como lido
    </button>
  );
}
