import { ownClasswork } from '../classwork';
import { json } from '../store';
import type { MockCtx } from '../store';

/** Rotas do domínio «classwork» do mock do aluno: só leitura, só o que é da própria conta. */
export async function classworkRoutes({ method, pathname, account, staff, db }: MockCtx): Promise<Response | undefined> {
  if (method !== 'GET' || (pathname !== '/me/classwork/materials' && pathname !== '/me/classwork/grades')) return undefined;
  const enrolled = !staff && db.enrollments.some((e) => e.accountId === account.id && e.status === 'ACTIVE');
  const data = ownClasswork({ accountId: account.id, subjects: db.subjects.slice(0, 3).map((s) => ({ id: s.id, name: s.name })), enrolled });
  return json(pathname.endsWith('materials') ? data.materials : data.grades);
}
