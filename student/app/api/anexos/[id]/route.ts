import { cookies } from 'next/headers';
import { BACKEND, COOKIE, getSession } from '@/lib/session';
import { MOCK } from '@/lib/mock/backend';
import { discardMock, readMock } from '@/lib/mock/attachments';

/** Ler e retirar um anexo (kixi#678). A leitura leva o pedido ao backend com a sessão: é ele que decide quem pode ver o ficheiro
 *  (a escola da publicação, ou a publicação partilhada com todo o Kixi). `Range` passa, para o vídeo poder andar para a frente. */
const ID = /^\d{1,18}$/;
/** Cabeçalhos do backend que o browser pode receber. O resto (cookies, servidor…) não passa. */
const PASS = ['content-type', 'content-length', 'content-range', 'accept-ranges', 'content-disposition', 'content-security-policy', 'x-content-type-options'];

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!ID.test(id)) return new Response('Not found', { status: 404 });
  const session = await getSession();
  if (!session) return new Response('Unauthorized', { status: 401 });

  if (MOCK) {
    const it = readMock(Number(id), session.accountId ?? null);
    if (!it) return new Response('Not found', { status: 404 });
    const inline = it.attachment.kind === 'IMAGE' || it.attachment.kind === 'VIDEO';
    return new Response(it.bytes as unknown as BodyInit, { headers: {
      'content-type': it.mime, 'x-content-type-options': 'nosniff', 'cache-control': 'private, max-age=600',
      'content-disposition': `${inline ? 'inline' : 'attachment'}; filename="${it.attachment.name}"`,
    } });
  }

  const token = (await cookies()).get(COOKIE)?.value;
  const range = req.headers.get('range');
  const res = await fetch(`${BACKEND}/feed/attachments/${id}/file`, {
    headers: { Authorization: `Bearer ${token}`, ...(range ? { Range: range } : {}) },
    cache: 'no-store',
  }).catch(() => null);
  if (!res || !(res.ok || res.status === 206) || !res.body) return new Response('Not found', { status: res?.status === 401 ? 401 : 404 });
  const headers = new Headers();
  for (const name of PASS) { const v = res.headers.get(name); if (v) headers.set(name, v); }
  headers.set('x-content-type-options', 'nosniff');
  headers.set('cache-control', 'private, max-age=600');
  return new Response(res.body, { status: res.status, headers });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!ID.test(id)) return new Response('Not found', { status: 404 });
  const session = await getSession();
  if (!session) return new Response('Unauthorized', { status: 401 });
  if (MOCK) return new Response(null, { status: discardMock(Number(id), session.accountId ?? null) ? 204 : 404 });
  const token = (await cookies()).get(COOKIE)?.value;
  const res = await fetch(`${BACKEND}/feed/attachments/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' }).catch(() => null);
  return new Response(null, { status: res?.status === 204 ? 204 : res?.status ?? 502 });
}
