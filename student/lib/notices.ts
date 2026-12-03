import 'server-only';

import { apiGet } from './api';
import type { MyNotices } from './notice-rules';

/** Os avisos da escola que este aluno recebe (já filtrados pelo servidor por escola, público e validade). Uma falha não leva a página: vira lista vazia. */
export async function getMyNotices(): Promise<{ ok: true; data: MyNotices } | { ok: false; message: string }> {
  const result = await apiGet<MyNotices>('/me/notices');
  return result.ok ? { ok: true, data: { items: result.data?.items ?? [], unread: result.data?.unread ?? 0 } } : { ok: false, message: result.message };
}
