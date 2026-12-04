import { BACKEND, getSession } from '@/lib/session';
import { COOKIE } from '@/lib/session';
import { cookies } from 'next/headers';
import { MOCK } from '@/lib/mock/backend';
import { ATTACH_LIMITS } from '@/lib/attachments';
import { saveMock, sniffMock } from '@/lib/mock/attachments';
import { friendlyMessage } from '@/lib/error-messages';

/** Envio de um anexo de publicação (kixi#678). O browser fala com esta rota para ter progresso (XHR); ela passa o corpo, tal como
 *  vem, ao backend com a sessão (o token nunca chega ao browser). Não lê o ficheiro nem decide o tipo: quem decide é o backend. */
const MAX_BODY = 21 * 1024 * 1024;

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return Response.json({ message: 'A sessão terminou. Entra de novo.' }, { status: 401 });
  const length = Number(req.headers.get('content-length') ?? 0);
  if (length > MAX_BODY) return Response.json({ message: 'O ficheiro é grande demais.' }, { status: 413 });
  const type = req.headers.get('content-type') ?? '';
  if (!type.startsWith('multipart/form-data')) return Response.json({ message: 'Pedido inválido.' }, { status: 400 });

  if (MOCK) {
    const form = await req.formData().catch(() => null);
    const file = form?.get('file');
    if (!(file instanceof File) || file.size === 0) return Response.json({ message: 'O ficheiro está vazio.' }, { status: 400 });
    if (file.size > ATTACH_LIMITS.videoBytes) return Response.json({ message: friendlyMessage(413, '') }, { status: 413 });
    const bytes = new Uint8Array(await file.arrayBuffer());
    const found = sniffMock(bytes);
    if (!found) return Response.json({ message: 'Este tipo de ficheiro não é aceite. Envia uma imagem, um vídeo, um PDF ou um zip.' }, { status: 415 });
    return Response.json(saveMock(session.accountId ?? null, file.name, bytes, found.kind, found.mime, found.ext), { status: 201 });
  }

  const token = (await cookies()).get(COOKIE)?.value;
  const res = await fetch(`${BACKEND}/feed/attachments`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': type, Accept: 'application/json' },
    body: req.body,
    // @ts-expect-error `duplex` é exigido pelo Node para corpos em stream e falta nos tipos de `RequestInit`.
    duplex: 'half',
    cache: 'no-store',
    signal: AbortSignal.timeout(120_000),
  }).catch(() => null);
  if (!res) return Response.json({ message: 'Não foi possível contactar o servidor.' }, { status: 502 });
  const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!res.ok) {
    const detail = [body?.detail, body?.title].find((v): v is string => typeof v === 'string') ?? '';
    return Response.json({ message: friendlyMessage(res.status, detail) }, { status: res.status });
  }
  return Response.json(body, { status: 201 });
}
