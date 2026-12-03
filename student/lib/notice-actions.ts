'use server';

import { revalidatePath } from 'next/cache';
import { apiPost } from './api';

function refresh() {
  revalidatePath('/avisos');
  revalidatePath('/inicio');
  revalidatePath('/notificacoes');
}

export async function marcarAvisoLidoAction(id: number): Promise<{ ok: boolean }> {
  if (!Number.isInteger(id) || id < 1) return { ok: false };
  const result = await apiPost(`/me/notices/${id}/read`, {});
  refresh();
  return { ok: result.ok };
}

export async function marcarAvisosLidosAction(): Promise<{ ok: boolean }> {
  const result = await apiPost('/me/notices/read', {});
  refresh();
  return { ok: result.ok };
}
