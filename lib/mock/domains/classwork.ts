/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
/* eslint-disable @typescript-eslint/no-explicit-any */
import { add, db, G, json, now, problem, seedAccount } from '../store';
import type { MockContext } from './auth';

/**
 * Materiais e notas de turma no mock do gestor, com as mesmas regras do backend: o professor só mexe nas suas
 * atribuições (o ADMIN em todas, o coordenador só lê), os destinatários têm de estar matriculados, a nota cabe na cotação.
 */
G.__kixiMock.classwork ??= { materials: [], assessments: [], files: [], seq: 0, rosterSeeded: false };
const cw = G.__kixiMock.classwork;
const nextId = () => ++cw.seq;

/** Alguns colegas na 12B (o seed só tem um aluno), para as listas e o lote da turma terem o que mostrar. */
function seedRoster() {
  if (cw.rosterSeeded) return;
  cw.rosterSeeded = true;
  const klass = db.classes.find((c) => c.code === '12B');
  if (!klass) return;
  for (const [username, first, last] of [['aluno2', 'Beatriz', 'Santos'], ['aluno3', 'Carlos', 'Neto'], ['aluno4', 'Diana', 'Pinto'], ['aluno5', 'Edson', 'Lopes'], ['aluno6', 'Fátima', 'Gomes']]) {
    const acc = seedAccount(username, `${username}@kixi.ao`, 'STUDENT', first, last);
    add('enrollments', { accountId: acc.id, classId: klass.id, schoolYearId: db['school-years'][0].id, status: 'ACTIVE' });
  }
}

function actor(auth: any) {
  const accountId = Number(auth?.sub);
  const roles = auth?.roles ?? [];
  const teacher = db.teachers.find((t) => t.accountId === accountId && !t.deletedAt);
  return { accountId, admin: roles.includes('ADMIN'), teacher: roles.includes('TEACHER') && !!teacher, teacherId: teacher?.id ?? null, coordinator: roles.includes('COORDINATOR') };
}

function nameOf(accountId: number) {
  const u = db.users.find((x) => x.accountId === accountId);
  return u ? `${u.firstName} ${u.lastName}` : 'Professor';
}

const classLabel = (klass: any) => klass?.code ?? '';
const students = (a: any) => db.enrollments.filter((e) => e.classId === a.classId && e.schoolYearId === a.schoolYearId && e.status === 'ACTIVE' && !e.deletedAt).map((e) => ({ accountId: e.accountId, name: nameOf(e.accountId) })).sort((x, y) => x.name.localeCompare(y.name));

function assignmentView(a: any, who: any) {
  const klass = db.classes.find((c) => c.id === a.classId);
  const course = db.courses.find((c) => c.id === (klass?.course?.id ?? klass?.courseId));
  const subject = db.subjects.find((s) => s.id === a.subjectId);
  return { id: a.id, classId: a.classId, className: classLabel(klass), courseName: course?.name ?? klass?.course?.name ?? '', subjectId: a.subjectId, subjectName: subject?.name ?? '', schoolYearId: a.schoolYearId, studentCount: students(a).length, canWrite: who.admin || a.teacherId === who.teacherId };
}

/** 404 se não existe, 403 se não é do autor do pedido (ou se escreve sem poder). */
function scopeOf(who: any, assignmentId: number, write: boolean) {
  const a = db['teaching-assignments'].find((x) => x.id === assignmentId && !x.deletedAt);
  if (!a) return { error: problem(404, 'Teaching assignment not found') };
  const writes = who.admin || (who.teacher && a.teacherId === who.teacherId);
  const reads = writes || who.coordinator;
  if (write ? !writes : !reads) return { error: problem(403, 'This assignment is not yours') };
  return { a };
}

function materialView(m: any) {
  const a = db['teaching-assignments'].find((x) => x.id === m.assignmentId);
  const klass = db.classes.find((c) => c.id === m.classId);
  const roster = a ? students(a) : [];
  return {
    id: m.id, assignmentId: m.assignmentId, classId: m.classId, className: classLabel(klass), subjectId: m.subjectId, subjectName: db.subjects.find((s) => s.id === m.subjectId)?.name ?? '',
    audience: m.audience, title: m.title, note: m.note, links: m.links, files: cw.files.filter((f) => f.materialId === m.id).map(({ id, name, mimeType, size }) => ({ id, name, mimeType, size })),
    recipients: m.audience === 'STUDENTS' ? roster.filter((s) => m.recipients.includes(s.accountId)) : [], authorName: nameOf(m.createdBy), createdAt: m.createdAt, updatedAt: m.updatedAt,
  };
}

function badLink(raw: any) {
  try { const u = new URL(String(raw?.url ?? '').trim()); return !(['http:', 'https:'].includes(u.protocol) && !u.username); } catch { return true; }
}

function materialDraft(b: any, roster: any[]) {
  const title = String(b.title ?? '').trim();
  if (!title || title.length > 160) return { error: 'The title is required and can have at most 160 characters' };
  const note = String(b.note ?? '').trim() || null;
  if (note && note.length > 1000) return { error: 'The note can have at most 1000 characters' };
  if (!['CLASS', 'STUDENTS'].includes(b.audience)) return { error: 'audience must be CLASS or STUDENTS' };
  const links = (b.links ?? []).map((l) => ({ url: String(l.url ?? '').trim(), label: String(l.label ?? '').trim() || null }));
  if (links.length > 5 || links.some(badLink)) return { error: 'Links must be http or https addresses' };
  const fileIds = [...new Set(b.fileIds ?? [])];
  if (fileIds.length > 5) return { error: 'At most 5 files' };
  const recipients = b.audience === 'STUDENTS' ? [...new Set(b.studentIds ?? [])] : [];
  if (b.audience === 'STUDENTS' && recipients.length === 0) return { error: 'Choose between 1 and 300 students' };
  if (recipients.some((r) => !roster.some((s) => s.accountId === r))) return { error: 'Some students do not belong to this class' };
  if (!note && links.length === 0 && fileIds.length === 0) return { error: 'Add a file, a link or a note' };
  return { title, note, audience: b.audience, links, fileIds, recipients };
}

function assessmentView(a: any, withGrades: boolean) {
  const as = db['teaching-assignments'].find((x) => x.id === a.assignmentId);
  const roster = as ? students(as) : [];
  const grades = a.grades.map((g) => ({ accountId: g.accountId, name: nameOf(g.accountId), score: g.score, comment: g.comment, gradedBy: nameOf(g.updatedBy), updatedAt: g.updatedAt })).sort((x, y) => x.name.localeCompare(y.name));
  const avg = a.grades.length ? Math.round((a.grades.reduce((s, g) => s + (g.score / a.maxScore) * 100, 0) / a.grades.length) * 10) / 10 : null;
  return {
    id: a.id, assignmentId: a.assignmentId, classId: a.classId, className: classLabel(db.classes.find((c) => c.id === a.classId)), subjectId: a.subjectId, subjectName: db.subjects.find((s) => s.id === a.subjectId)?.name ?? '',
    audience: a.audience, title: a.title, kind: a.kind, maxScore: a.maxScore, weight: a.weight, comment: a.comment, gradedCount: a.grades.length, studentCount: roster.length, averagePercent: avg,
    grades: withGrades ? grades : [], createdByName: nameOf(a.createdBy), createdAt: a.createdAt, updatedAt: a.updatedAt,
  };
}

const score2 = (v: any, max: number) => typeof v === 'number' && v >= 0 && v <= max && Math.round(v * 100) / 100 === v;

/** Rotas do domínio «classwork» do mock; devolve `undefined` quando o pedido não é deste domínio. */
export async function classworkRoutes({ method, path, url, auth, readBody }: MockContext): Promise<Response | undefined> {
  if (!path.startsWith('/api/v1/classwork')) return undefined;
  seedRoster();
  const who = actor(auth);
  if (!who.admin && !who.teacher && !who.coordinator) return problem(403, 'Forbidden');
  if (method !== 'GET' && !who.admin && !who.teacher) return problem(403, 'Forbidden');
  const sub = path.slice('/api/v1/classwork'.length);
  const queryAssignment = Number(url.searchParams.get('assignmentId'));
  let m: RegExpMatchArray | null;

  if (sub === '/assignments' && method === 'GET') {
    const all = db['teaching-assignments'].filter((a) => !a.deletedAt);
    const mine = who.admin || who.coordinator ? all : all.filter((a) => a.teacherId === who.teacherId);
    return json(200, mine.map((a) => assignmentView(a, who)));
  }
  if ((m = sub.match(/^\/assignments\/(\d+)\/students$/)) && method === 'GET') {
    const s = scopeOf(who, Number(m[1]), false);
    return s.error ?? json(200, students(s.a));
  }

  // ---- ficheiros ----
  if (sub === '/files' && method === 'POST') {
    if (!who.admin && !who.teacher) return problem(403, 'Only teachers can upload class materials');
    // O mock não lê o multipart: devolve um registo de demonstração, como o upload devolveria.
    const id = nextId();
    const file = { id, materialId: null, uploadedBy: who.accountId, name: `ficha-${id}.pdf`, mimeType: 'application/pdf', size: 184_320 };
    cw.files.push(file);
    return json(201, { id, name: file.name, mimeType: file.mimeType, size: file.size });
  }
  if (sub.match(/^\/files\/(\d+)$/) && method === 'GET') return new Response('%PDF-1.4\n', { status: 200, headers: { 'content-type': 'application/pdf' } });

  // ---- materiais ----
  if (sub === '/materials' && method === 'GET') {
    const s = scopeOf(who, queryAssignment, false);
    if (s.error) return s.error;
    return json(200, cw.materials.filter((x) => x.assignmentId === queryAssignment && !x.deletedAt).sort((x, y) => y.createdAt.localeCompare(x.createdAt)).map(materialView));
  }
  if (sub === '/materials' && method === 'POST') return saveMaterial(null, who, readBody());
  if ((m = sub.match(/^\/materials\/(\d+)$/))) {
    const material = cw.materials.find((x) => x.id === Number(m[1]) && !x.deletedAt);
    if (!material) return problem(404, 'Material not found');
    if (method === 'GET') return scopeOf(who, material.assignmentId, false).error ?? json(200, materialView(material));
    if (method === 'PUT') return saveMaterial(material, who, readBody());
    if (method === 'DELETE') {
      const s = scopeOf(who, material.assignmentId, true);
      if (s.error) return s.error;
      material.deletedAt = now();
      cw.files = cw.files.filter((f) => f.materialId !== material.id);
      return json(204);
    }
  }

  // ---- avaliações ----
  if (sub === '/assessments' && method === 'GET') {
    const s = scopeOf(who, queryAssignment, false);
    if (s.error) return s.error;
    return json(200, cw.assessments.filter((x) => x.assignmentId === queryAssignment && !x.deletedAt).sort((x, y) => y.createdAt.localeCompare(x.createdAt)).map((x) => assessmentView(x, false)));
  }
  if (sub === '/assessments' && method === 'POST') return saveAssessment(null, who, readBody());
  if ((m = sub.match(/^\/assessments\/(\d+)$/))) {
    const a = cw.assessments.find((x) => x.id === Number(m[1]) && !x.deletedAt);
    if (!a) return problem(404, 'Assessment not found');
    if (method === 'GET') return scopeOf(who, a.assignmentId, false).error ?? json(200, assessmentView(a, true));
    if (method === 'PUT') return saveAssessment(a, who, readBody());
    if (method === 'DELETE') {
      const s = scopeOf(who, a.assignmentId, true);
      if (s.error) return s.error;
      a.deletedAt = now();
      return json(204);
    }
  }
  return problem(404, `No route for ${method} ${path}`);
}

function saveMaterial(existing: any, who: any, b: any): Response {
  const s = scopeOf(who, existing ? existing.assignmentId : Number(b.assignmentId), true);
  if (s.error) return s.error;
  const draft = materialDraft(b, students(s.a));
  if (draft.error) return problem(400, draft.error);
  const claimed = cw.files.filter((f) => draft.fileIds.includes(f.id) && (f.materialId === existing?.id || (f.materialId === null && f.uploadedBy === who.accountId)));
  if (claimed.length !== draft.fileIds.length) return problem(400, 'Some files are unknown or not yours');
  const material = existing ?? { id: nextId(), assignmentId: s.a.id, classId: s.a.classId, subjectId: s.a.subjectId, createdBy: who.accountId, createdAt: now() };
  if (!existing) cw.materials.push(material);
  cw.files = cw.files.filter((f) => f.materialId !== material.id || draft.fileIds.includes(f.id));
  for (const f of claimed) f.materialId = material.id;
  Object.assign(material, { title: draft.title, note: draft.note, audience: draft.audience, links: draft.links, recipients: draft.recipients, updatedAt: now() });
  return json(existing ? 200 : 201, materialView(material));
}

function saveAssessment(existing: any, who: any, b: any): Response {
  const s = scopeOf(who, existing ? existing.assignmentId : Number(b.assignmentId), true);
  if (s.error) return s.error;
  const title = String(b.title ?? '').trim();
  if (!title || title.length > 160) return problem(400, 'The title is required and can have at most 160 characters');
  if (!['TESTE', 'TRABALHO', 'PARTICIPACAO', 'OUTRO'].includes(b.kind)) return problem(400, 'kind must be one of [TESTE, TRABALHO, PARTICIPACAO, OUTRO]');
  if (!['CLASS', 'STUDENTS'].includes(b.audience)) return problem(400, 'audience must be CLASS or STUDENTS');
  const max = b.maxScore;
  if (typeof max !== 'number' || max <= 0 || max > 1000) return problem(400, 'The maximum score must be between 0.01 and 1000, with at most 2 decimals');
  if (b.weight != null && !(typeof b.weight === 'number' && b.weight > 0 && b.weight <= 100)) return problem(400, 'The weight must be a percentage between 0.01 and 100');
  const roster = students(s.a);
  const entries = new Map();
  for (const g of b.grades ?? []) {
    if (!roster.some((r) => r.accountId === g.accountId)) return problem(400, 'Some students do not belong to this class');
    if (!score2(g.score, max)) return problem(400, `A grade must be between 0 and the maximum score (${max}) with at most 2 decimals`);
    entries.set(g.accountId, { accountId: g.accountId, score: g.score, comment: String(g.comment ?? '').trim() || null });
  }
  if (b.sameScore != null) {
    if (b.audience !== 'CLASS') return problem(400, 'sameScore only applies to a whole class');
    if (!score2(b.sameScore, max)) return problem(400, `A grade must be between 0 and the maximum score (${max}) with at most 2 decimals`);
    for (const r of roster) if (!entries.has(r.accountId)) entries.set(r.accountId, { accountId: r.accountId, score: b.sameScore, comment: null });
  }
  if (!existing && entries.size === 0) return problem(400, 'Grade at least one student');
  const a = existing ?? { id: nextId(), assignmentId: s.a.id, classId: s.a.classId, subjectId: s.a.subjectId, createdBy: who.accountId, createdAt: now(), grades: [] };
  if (existing && a.grades.some((g) => g.score > max && !entries.has(g.accountId))) return problem(400, 'Some saved grades are above the new maximum score');
  if (!existing) cw.assessments.push(a);
  a.grades = a.grades.filter((g) => !(b.removeAccountIds ?? []).includes(g.accountId));
  for (const e of entries.values()) {
    const old = a.grades.find((g) => g.accountId === e.accountId);
    if (old) Object.assign(old, { score: e.score, comment: e.comment, updatedBy: who.accountId, updatedAt: now() });
    else a.grades.push({ ...e, gradedBy: who.accountId, updatedBy: who.accountId, updatedAt: now() });
  }
  Object.assign(a, { title, kind: b.kind, maxScore: max, weight: b.weight ?? null, comment: String(b.comment ?? '').trim() || null, audience: existing ? a.audience : b.audience, updatedAt: now() });
  return json(existing ? 200 : 201, assessmentView(a, true));
}
