import { cookies } from 'next/headers';
import { BACKEND, COOKIE } from '@/lib/session';
import { MOCK } from '@/lib/mock/backend';

/**
 * Descarga de um ficheiro de material. O navegador não fala com o backend: esta rota lê com a sessão do aluno e o
 * backend decide se o ficheiro lhe cabe (404 senão). O ficheiro sai sempre como anexo, sem deixar o navegador adivinhar o tipo.
 */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!/^\d{1,12}$/.test(id)) return new Response('Not found', { status: 404 });
  if (MOCK) {
    return new Response('%PDF-1.4\n% ficheiro de demonstração\n', { headers: { 'content-type': 'application/pdf', 'content-disposition': 'attachment; filename="material.pdf"', 'x-content-type-options': 'nosniff' } });
  }
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return new Response('Unauthorized', { status: 401 });
  const res = await fetch(`${BACKEND}/me/classwork/files/${id}`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', signal: AbortSignal.timeout(30000) }).catch(() => null);
  if (!res || !res.ok || !res.body) return new Response('Not found', { status: res?.status === 401 ? 401 : 404 });
  return new Response(res.body, {
    headers: {
      'content-type': res.headers.get('content-type') ?? 'application/octet-stream',
      'content-disposition': res.headers.get('content-disposition') ?? 'attachment',
      'x-content-type-options': 'nosniff',
      'content-security-policy': "sandbox; default-src 'none'",
      'cache-control': 'private, no-store',
    },
  });
}
