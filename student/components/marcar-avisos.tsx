'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { marcarAvisosLidosAction } from '@/lib/notice-actions';

export function MarcarAvisos({ disabled }: { disabled: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button type="button" variant="ghost" size="sm" disabled={disabled || pending} onClick={() => start(async () => { await marcarAvisosLidosAction(); router.refresh(); })}>
      Marcar todos como lidos
    </Button>
  );
}
