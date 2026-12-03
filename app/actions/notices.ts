'use server';

// Avisos da escola (kixi#NNN): `/api/v1/notices` para quem gere (coordenador, ADMIN) e `/api/v1/me/notices` para quem recebe
// (o professor). As regras de apresentação estão em `lib/notices.ts`; o servidor decide quem pode o quê.

import { revalidatePath } from 'next/cache';
import { call, fail, guard, message, ok, type Result } from '@/lib/crud/http';
import { draftProblem, toRequest } from '@/lib/notices';
import type { InstitutionRef, ManagedNotice, MyNotice, NoticeDraft, NoticeOptions } from '@/types/notices';

const BASE = '/api/v1/notices';

const safeId = (id: number) => {
  if (!Number.isInteger(id) || id <= 0) throw new Error('Identificador inválido.');
  return id;
};

async function json<T>(path: string, init: RequestInit = {}): Promise<Result<T>> {
  const res = await call(path, init);
  if (!res.ok) return fail(await message(res));
  return ok((await res.json()) as T);
}

const send = (method: string, body?: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: body === undefined ? undefined : JSON.stringify(body),
});

/** As escolas onde a conta emite avisos (todas para o ADMIN, as que coordena para o coordenador). */
export async function noticeInstitutions(): Promise<Result<InstitutionRef[]>> {
  return guard(() => json<InstitutionRef[]>(`${BASE}/institutions`));
}

/** Os avisos em vigor de uma escola, com quantos destinatários e quantos já leram. */
export async function listManagedNotices(institutionId: number): Promise<Result<ManagedNotice[]>> {
  return guard(async () => json<ManagedNotice[]>(`${BASE}?institutionId=${safeId(institutionId)}`));
}

/** As turmas, cursos e classes da escola, para restringir o público. */
export async function noticeOptions(institutionId: number): Promise<Result<NoticeOptions>> {
  return guard(async () => json<NoticeOptions>(`${BASE}/options?institutionId=${safeId(institutionId)}`));
}

export async function saveNotice(id: number | null, draft: NoticeDraft): Promise<Result<ManagedNotice>> {
  return guard(async () => {
    const problem = draftProblem(draft);
    if (problem) return fail(problem);
    const r = id === null ? await json<ManagedNotice>(BASE, send('POST', toRequest(draft))) : await json<ManagedNotice>(`${BASE}/${safeId(id)}`, send('PUT', toRequest(draft)));
    if (r.ok) revalidatePath('/avisos');
    return r;
  });
}

export async function withdrawNotice(id: number): Promise<Result> {
  return guard(async () => {
    const res = await call(`${BASE}/${safeId(id)}`, { method: 'DELETE' });
    if (!res.ok) return fail(await message(res));
    revalidatePath('/avisos');
    return ok(undefined);
  });
}

/** Os avisos que esta conta recebe como professor (o servidor filtra por escola, público e validade). */
export async function myNotices(): Promise<Result<{ items: MyNotice[]; unread: number }>> {
  return guard(() => json<{ items: MyNotice[]; unread: number }>('/api/v1/me/notices'));
}

export async function markNoticeRead(id: number): Promise<Result> {
  return guard(async () => {
    const res = await call(`/api/v1/me/notices/${safeId(id)}/read`, { method: 'POST' });
    if (!res.ok) return fail(await message(res));
    return ok(undefined);
  });
}

export async function markAllNoticesRead(): Promise<Result> {
  return guard(async () => {
    const res = await call('/api/v1/me/notices/read', { method: 'POST' });
    if (!res.ok) return fail(await message(res));
    return ok(undefined);
  });
}

/** O anexo é uma imagem enviada pelo serviço de uploads, que decide o que o ficheiro é pelos seus bytes. */
export async function uploadNoticeImage(form: FormData): Promise<Result<{ url: string }>> {
  return guard(async () => {
    const file = form.get('file');
    if (!(file instanceof File) || file.size === 0) return fail('Escolha uma imagem.');
    if (!file.type.startsWith('image/')) return fail('O ficheiro tem de ser uma imagem (PNG, JPG ou WEBP).');
    if (file.size > 2 * 1024 * 1024) return fail('A imagem deve ter no máximo 2 MB.');
    const out = new FormData();
    out.append('file', file, file.name);
    const res = await call('/api/v1/images?kind=post', { method: 'POST', body: out });
    if (!res.ok) return fail(await message(res));
    return ok((await res.json()) as { url: string });
  });
}
