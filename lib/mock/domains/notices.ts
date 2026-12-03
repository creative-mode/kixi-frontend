/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
/* eslint-disable @typescript-eslint/no-explicit-any */
import { db, json, problem } from '../store';
import type { MockContext } from './auth';

/** Os avisos da escola no mock (kixi#NNN): as mesmas regras do backend, em memória. O coordenador do mock coordena a primeira escola. */
const notices: any[] = [];
const reads = new Map<number, Set<number>>();
let next = 1;
let seeded = false;
const hours = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();

function seed() {
  if (seeded) return;
  seeded = true;
  const inst = db.institutions[0]?.id ?? 1;
  const push = (n: any) => notices.push({ id: next++, institutionId: inst, priority: 'NORMAL', expiresAt: null, linkUrl: null, attachmentUrl: null, attachmentName: null, targets: [], updatedAt: null, ...n });
  push({ title: 'Reunião geral na sexta', body: 'A reunião geral de professores é na sexta, às 10h, na sala 3.\nTraga as pautas do 1.º trimestre.', audience: 'TEACHERS', priority: 'IMPORTANT', createdAt: hours(4), linkUrl: 'https://itel.example/reuniao', readers: 1, recipients: 2 });
  push({ title: 'Calendário das provas', body: 'Já está publicado o calendário das provas trimestrais da 12.ª classe.', audience: 'STUDENTS', targets: [{ kind: 'GRADE', refId: 12 }], createdAt: hours(28), readers: 9, recipients: 24 });
  push({ title: 'Biblioteca aberta ao sábado', body: 'A biblioteca passa a abrir aos sábados, das 9h às 13h.', audience: 'BOTH', createdAt: hours(80), readers: 14, recipients: 26 });
}

const sub = (auth: any) => Number(auth?.sub);
const roles = (auth: any): string[] => auth?.roles ?? [];
const manages = (auth: any, inst: number) => roles(auth).includes('ADMIN') || (roles(auth).includes('COORDINATOR') && inst === (db.institutions[0]?.id ?? 1));
const courseOf = (c: any) => c.courseId ?? c.course?.id ?? null;
const classesOf = (inst: number) => {
  const own = db.classes.filter((c: any) => !c.deletedAt && c.institutionId === inst);
  return own.length ? own : db.classes.filter((c: any) => !c.deletedAt);
};
const expired = (n: any) => !!n.expiresAt && Date.parse(n.expiresAt) <= Date.now();
const view = (n: any) => ({ ...n, expired: expired(n) });

/** Rotas do domínio «avisos» do mock; devolve `undefined` quando o pedido não é deste domínio. */
export async function noticeRoutes({ method, path, url, auth, readBody }: MockContext): Promise<Response | undefined> {
  const isManage = path === '/api/v1/notices' || path.startsWith('/api/v1/notices/');
  const isMine = path === '/api/v1/me/notices' || path.startsWith('/api/v1/me/notices/');
  if (!isManage && !isMine) return undefined;
  seed();
  const me = sub(auth);

  if (isMine) {
    const read = reads.get(me) ?? new Set<number>();
    const visible = () => notices.filter((n) => !n.withdrawnAt && !expired(n) && n.audience !== 'STUDENTS' && roles(auth).includes('TEACHER'));
    if (path === '/api/v1/me/notices' && method === 'GET') {
      const items = visible().map((n) => ({ id: n.id, institutionId: n.institutionId, institutionName: db.institutions.find((i: any) => i.id === n.institutionId)?.name ?? 'Escola', title: n.title, body: n.body, audience: n.audience, priority: n.priority, expiresAt: n.expiresAt, linkUrl: n.linkUrl, attachmentUrl: n.attachmentUrl, attachmentName: n.attachmentName, createdAt: n.createdAt, read: read.has(n.id) })).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return json(200, { items, unread: items.filter((n) => !n.read).length });
    }
    if (path === '/api/v1/me/notices/read' && method === 'POST') {
      reads.set(me, new Set(visible().map((n) => n.id)));
      return json(204);
    }
    const one = path.match(/^\/api\/v1\/me\/notices\/(\d+)\/read$/);
    if (one && method === 'POST') {
      const id = Number(one[1]);
      if (!visible().some((n) => n.id === id)) return problem(404, 'Aviso não encontrado');
      reads.set(me, new Set([...read, id]));
      return json(204);
    }
    return undefined;
  }

  if (path === '/api/v1/notices/institutions' && method === 'GET') {
    const all = db.institutions.filter((i: any) => !i.deletedAt);
    return json(200, (roles(auth).includes('ADMIN') ? all : all.slice(0, 1)).map((i: any) => ({ id: i.id, name: i.name })));
  }
  if (path === '/api/v1/notices/options' && method === 'GET') {
    const inst = Number(url.searchParams.get('institutionId'));
    if (!manages(auth, inst)) return problem(404, 'Escola não encontrada');
    const classes = classesOf(inst).map((c: any) => ({ id: c.id, code: c.code, grade: c.grade ?? null, courseId: courseOf(c), courseName: db.courses.find((x: any) => x.id === courseOf(c))?.name ?? null, schoolYear: null }));
    const courses = [...new Map(classes.filter((c) => c.courseId).map((c) => [c.courseId, { id: c.courseId, name: c.courseName }])).values()];
    return json(200, { classes, courses, grades: [...new Set(classes.map((c) => c.grade).filter((g) => g != null))].sort() });
  }
  if (path === '/api/v1/notices' && method === 'GET') {
    const inst = Number(url.searchParams.get('institutionId'));
    if (!manages(auth, inst)) return problem(404, 'Escola não encontrada');
    return json(200, notices.filter((n) => n.institutionId === inst && !n.withdrawnAt).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(view));
  }

  const check = (b: any) => {
    const html = /<\s*[/!?a-zA-Z]/;
    if (!String(b.title ?? '').trim() || String(b.title).length > 120) return 'O título é obrigatório (até 120 caracteres)';
    if (!String(b.body ?? '').trim() || String(b.body).length > 1000) return 'O texto é obrigatório (até 1000 caracteres)';
    if (html.test(b.title) || html.test(b.body)) return 'O texto é simples: não pode conter HTML';
    if (!['TEACHERS', 'STUDENTS', 'BOTH'].includes(b.audience)) return 'O público tem de ser TEACHERS, STUDENTS ou BOTH';
    if (b.linkUrl && !/^https?:\/\/[^\s/]+/i.test(b.linkUrl)) return 'A ligação tem de ser um endereço http ou https';
    if (b.expiresAt && Date.parse(b.expiresAt) <= Date.now()) return 'A validade tem de ser no futuro';
    return null;
  };
  const pick = (b: any) => ({ title: String(b.title).trim(), body: String(b.body).trim(), audience: b.audience, priority: b.priority === 'IMPORTANT' ? 'IMPORTANT' : 'NORMAL', expiresAt: b.expiresAt ?? null, linkUrl: b.linkUrl ?? null, attachmentUrl: b.attachmentUrl ?? null, attachmentName: b.attachmentName ?? null, targets: b.targets ?? [] });
  const counts = (n: any) => {
    const teachers = db.institutionTeachers.filter((t: any) => t.institutionId === n.institutionId).length;
    const students = db.institutionStudents.filter((t: any) => t.institutionId === n.institutionId).length;
    n.recipients = (n.audience !== 'STUDENTS' ? teachers : 0) + (n.audience !== 'TEACHERS' ? students : 0);
    n.readers = Math.min(n.readers ?? 0, n.recipients);
    return n;
  };

  if (path === '/api/v1/notices' && method === 'POST') {
    const b = readBody();
    if (!manages(auth, Number(b.institutionId))) return problem(404, 'Escola não encontrada');
    const bad = check(b);
    if (bad) return problem(400, bad);
    const n = counts({ id: next++, institutionId: Number(b.institutionId), createdAt: new Date().toISOString(), updatedAt: null, readers: 0, ...pick(b) });
    notices.push(n);
    return json(201, view(n));
  }
  const m = path.match(/^\/api\/v1\/notices\/(\d+)$/);
  if (m) {
    const n = notices.find((x) => x.id === Number(m[1]) && !x.withdrawnAt);
    if (!n || !manages(auth, n.institutionId)) return problem(404, 'Aviso não encontrado');
    if (method === 'PUT') {
      const b = readBody();
      const bad = check(b);
      if (bad) return problem(400, bad);
      Object.assign(n, pick(b), { updatedAt: new Date().toISOString() });
      return json(200, view(counts(n)));
    }
    if (method === 'DELETE') {
      n.withdrawnAt = new Date().toISOString();
      return json(204);
    }
  }
  return problem(405, 'Method Not Allowed');
}
