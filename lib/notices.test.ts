import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EMPTY_DRAFT, bodyLines, dateText, draftOf, draftProblem, endOfDayIso, isHttpUrl, readPercent, readText, safeHref, targetsText, toRequest, toggleTarget } from './notices.ts';
import type { ManagedNotice, NoticeDraft } from '../types/notices.ts';

const ok = (over: Partial<NoticeDraft> = {}): NoticeDraft => ({ ...EMPTY_DRAFT(1), title: 'Reunião', body: 'Sexta às 10h', ...over });
const options = { classes: [{ id: 5, code: '12A', grade: 12, courseId: 2, courseName: 'Informática', schoolYear: '2026/2027' }], courses: [{ id: 2, name: 'Informática' }], grades: [12] };

test('um aviso válido não tem problema', () => assert.equal(draftProblem(ok()), null));

test('título, texto e escola são obrigatórios e têm limite', () => {
  assert.match(draftProblem(ok({ institutionId: 0 })) ?? '', /escola/);
  assert.match(draftProblem(ok({ title: '  ' })) ?? '', /título/);
  assert.match(draftProblem(ok({ body: '' })) ?? '', /texto/);
  assert.match(draftProblem(ok({ title: 'x'.repeat(121) })) ?? '', /120/);
  assert.match(draftProblem(ok({ body: 'x'.repeat(1001) })) ?? '', /1000/);
});

test('HTML é recusado, um sinal de menor numa conta não', () => {
  assert.match(draftProblem(ok({ body: 'olá <script>x</script>' })) ?? '', /HTML/);
  assert.equal(draftProblem(ok({ body: 'nota < 10 e > 5' })), null);
});

test('só ligações http e https', () => {
  for (const good of ['https://escola.ao', 'http://escola.ao/a?b=1']) assert.ok(isHttpUrl(good), good);
  for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'ftp://x.ao', 'escola.ao', 'https://a b.ao', 'https://u:p@x.ao']) assert.ok(!isHttpUrl(bad), bad);
  assert.match(draftProblem(ok({ linkUrl: 'javascript:alert(1)' })) ?? '', /http/);
  assert.equal(safeHref('javascript:x'), null);
});

test('a validade é uma data futura; vale até ao fim do dia', () => {
  const agora = new Date(2026, 11, 3, 12, 0);
  assert.equal(draftProblem(ok({ expiresOn: '2026-12-03' }), agora), null);
  assert.match(draftProblem(ok({ expiresOn: '2026-12-02' }), agora) ?? '', /futura/);
  assert.equal(endOfDayIso('lixo'), null);
  assert.ok(endOfDayIso('2026-12-03'));
});

test('o pedido leva o texto aparado, o anexo só com ficheiro e a validade em ISO', () => {
  const r = toRequest(ok({ title: ' T ', body: ' B ', linkUrl: ' ', attachmentName: 'x', expiresOn: '2099-01-01' }));
  assert.equal(r.title, 'T');
  assert.equal(r.linkUrl, null);
  assert.equal(r.attachmentUrl, null);
  assert.equal(r.attachmentName, null);
  assert.match(r.expiresAt ?? '', /^2099-01-0[12]T/);
});

test('as restrições alternam e leem-se em português', () => {
  let t = toggleTarget([], { kind: 'GRADE', refId: 12 });
  t = toggleTarget(t, { kind: 'CLASS', refId: 5 });
  assert.equal(targetsText(t, options), '12.ª classe, Turma 12A');
  assert.deepEqual(toggleTarget(t, { kind: 'GRADE', refId: 12 }), [{ kind: 'CLASS', refId: 5 }]);
  assert.equal(targetsText([], options), 'Toda a escola');
  assert.equal(targetsText([{ kind: 'COURSE', refId: 2 }], options), 'Informática');
});

test('quantos leram', () => {
  assert.equal(readText({ recipients: 40, readers: 12 }), '12 de 40 leram');
  assert.equal(readText({ recipients: 1, readers: 1 }), '1 de 1 leu');
  assert.equal(readText({ recipients: 0, readers: 0 }), 'Sem destinatários');
  assert.equal(readPercent({ recipients: 40, readers: 10 }), 25);
  assert.equal(readPercent({ recipients: 0, readers: 0 }), 0);
});

test('editar parte do aviso gravado', () => {
  const n: ManagedNotice = { id: 1, institutionId: 3, title: 'T', body: 'B', audience: 'BOTH', priority: 'IMPORTANT', expiresAt: '2026-12-12T22:59:00Z', linkUrl: null, attachmentUrl: null, attachmentName: null, targets: [], createdAt: '', updatedAt: null, expired: false, recipients: 0, readers: 0 };
  const d = draftOf(n);
  assert.equal(d.expiresOn, '2026-12-12');
  assert.equal(d.priority, 'IMPORTANT');
});

test('datas e quebras de linha', () => {
  assert.equal(dateText(null), '');
  assert.match(dateText('2026-12-12T12:00:00Z'), /^12\/12\/2026$/);
  assert.deepEqual(bodyLines('a\r\nb'), ['a', 'b']);
});
