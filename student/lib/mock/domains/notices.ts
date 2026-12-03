import { json, problem } from '../store';
import type { MockCtx } from '../store';

/** Avisos da escola no mock: o aluno vê os do seu público (alunos ou ambos), por ler até os abrir. */
const AGORA = Date.now();
const seed = (id: number, title: string, body: string, audience: 'TEACHERS' | 'STUDENTS' | 'BOTH', priority: 'NORMAL' | 'IMPORTANT', horasAtras: number, extra: Record<string, unknown> = {}) => ({
  id, institutionId: 1, institutionName: 'Instituto de Telecomunicações', title, body, audience, priority, expiresAt: null,
  linkUrl: null, attachmentUrl: null, attachmentName: null, createdAt: new Date(AGORA - horasAtras * 3600_000).toISOString(), ...extra,
});

const NOTICES = [
  seed(1, 'Reunião de pais na sexta', 'A reunião de pais e encarregados de educação é na sexta, às 10h, no pavilhão.\nTraz o caderno de ocorrências.', 'STUDENTS', 'IMPORTANT', 3, { linkUrl: 'https://itel.example/reuniao' }),
  seed(2, 'Calendário das provas do 1.º trimestre', 'Já está publicado o calendário das provas trimestrais da 12.ª classe.', 'STUDENTS', 'NORMAL', 30),
  seed(3, 'Pauta de professores', 'Entrega das mini-pautas até dia 15.', 'TEACHERS', 'IMPORTANT', 5),
  seed(4, 'Biblioteca aberta ao sábado', 'A biblioteca passa a abrir aos sábados, das 9h às 13h.', 'BOTH', 'NORMAL', 80),
];
const lidos = new Map<number, Set<number>>();

/** O «Marcar tudo como lido» do sino conta para os avisos já emitidos, como no backend. */
export function markNoticesReadByBell(accountId: number) {
  lidos.set(accountId, new Set(NOTICES.filter((n) => n.audience !== 'TEACHERS').map((n) => n.id)));
}

export async function noticesRoutes({ method, pathname, account }: MockCtx): Promise<Response | undefined> {
  const mine = () => NOTICES.filter((n) => n.audience !== 'TEACHERS');
  const read = () => lidos.get(account.id) ?? new Set<number>();
  if (pathname === '/me/notices' && method === 'GET') {
    const items = mine().map((n) => ({ ...n, read: read().has(n.id) })).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return json({ items, unread: items.filter((n) => !n.read).length });
  }
  if (pathname === '/me/notices/read' && method === 'POST') {
    lidos.set(account.id, new Set(mine().map((n) => n.id)));
    return new Response(null, { status: 204 });
  }
  const one = pathname.match(/^\/me\/notices\/(\d+)\/read$/);
  if (one && method === 'POST') {
    const id = Number(one[1]);
    if (!mine().some((n) => n.id === id)) return problem(404, 'Aviso não encontrado');
    lidos.set(account.id, new Set([...read(), id]));
    return new Response(null, { status: 204 });
  }
  return undefined;
}
