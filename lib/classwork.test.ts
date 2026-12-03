import assert from 'node:assert/strict';
import test from 'node:test';
import { assessmentPayload, assessmentProblem, audienceLabel, fileProblem, fillEmpty, isHttpUrl, materialPayload, materialProblem, parseScore, scoreText, type AssessmentForm, type MaterialForm } from './classwork.ts';

const form = (over: Partial<AssessmentForm> = {}): AssessmentForm => ({ assignmentId: 1, title: 'Teste 1', kind: 'TESTE', maxScore: '20', weight: '', comment: '', audience: 'CLASS', sameScore: '', rows: {}, ...over });

test('as notas aceitam vírgula ou ponto e no máximo duas casas', () => {
  assert.equal(parseScore('7,5'), 7.5);
  assert.equal(parseScore(' 12.25 '), 12.25);
  assert.equal(parseScore('12.255'), null);
  assert.equal(parseScore(''), null);
  assert.equal(parseScore('-1'), null);
  assert.equal(parseScore('abc'), null);
});

test('a nota mostra a cotação, não /20', () => {
  assert.equal(scoreText(7.5, 10), '7,5 / 10');
  assert.equal(audienceLabel('CLASS', 0), 'Turma toda');
  assert.equal(audienceLabel('STUDENTS', 1), '1 aluno');
  assert.equal(audienceLabel('STUDENTS', 3), '3 alunos');
});

test('só http e https, sem credenciais', () => {
  assert.equal(isHttpUrl('https://a.ao/x'), true);
  assert.equal(isHttpUrl('javascript:alert(1)'), false);
  assert.equal(isHttpUrl('https://u:p@a.ao'), false);
  assert.equal(isHttpUrl('a.ao'), false);
});

test('ficheiros: tipo, vazio e tamanho', () => {
  assert.equal(fileProblem('ficha.pdf', 1000), null);
  assert.match(fileProblem('setup.exe', 1000) ?? '', /não é aceite/);
  assert.match(fileProblem('ficha.pdf', 0) ?? '', /vazio/);
  assert.match(fileProblem('video.mp4', 16 * 1024 * 1024) ?? '', /15 MB/);
});

test('material: precisa de conteúdo e de alunos quando é individual', () => {
  const base: MaterialForm = { assignmentId: 1, title: 'Resumo', note: '', audience: 'CLASS', studentIds: [], links: [], fileIds: [] };
  assert.match(materialProblem(base) ?? '', /ficheiro, um link ou uma nota/);
  assert.equal(materialProblem({ ...base, note: 'Lê' }), null);
  assert.match(materialProblem({ ...base, note: 'Lê', audience: 'STUDENTS' }) ?? '', /pelo menos um aluno/);
  assert.match(materialProblem({ ...base, note: 'x', links: [{ url: 'ftp://a', label: '' }] }) ?? '', /http/);
  const payload = materialPayload({ ...base, note: ' Lê ', audience: 'CLASS', studentIds: [5], links: [{ url: ' https://a.ao ', label: ' ' }, { url: '', label: '' }] });
  assert.deepEqual(payload.studentIds, []);
  assert.deepEqual(payload.links, [{ url: 'https://a.ao', label: null }]);
  assert.equal(payload.note, 'Lê');
});

test('nota coletiva: a mesma nota a toda a turma, com excepções', () => {
  const ids = [1, 2, 3];
  assert.match(assessmentProblem(form(), ids) ?? '', /nota da turma/);
  assert.equal(assessmentProblem(form({ sameScore: '15' }), ids), null);
  assert.match(assessmentProblem(form({ sameScore: '25' }), ids) ?? '', /entre 0 e 20/);
  const payload = assessmentPayload(form({ sameScore: '15', rows: { 2: { score: '8,5', comment: 'Reforçar' } } }), ids);
  assert.equal(payload.sameScore, 15);
  assert.deepEqual(payload.grades, [{ accountId: 2, score: 8.5, comment: 'Reforçar' }]);
});

test('nota individual: só os alunos com nota entram, e a cotação própria vale', () => {
  const ids = [1, 2];
  const f = form({ audience: 'STUDENTS', maxScore: '10', rows: { 1: { score: '7,5', comment: '' }, 2: { score: '', comment: '' } } });
  assert.equal(assessmentProblem(f, ids), null);
  assert.deepEqual(assessmentPayload(f, ids).grades, [{ accountId: 1, score: 7.5, comment: null }]);
  assert.match(assessmentProblem({ ...f, rows: { 1: { score: '11', comment: '' } } }, ids) ?? '', /fora do intervalo/);
  assert.match(assessmentProblem({ ...f, rows: {} }, ids) ?? '', /pelo menos um aluno/);
});

test('ao editar, apagar uma nota lançada pede a remoção', () => {
  const previous = { grades: [{ accountId: 1, name: 'A', score: 5, comment: null, gradedBy: 'H', updatedAt: '' }] } as never;
  const f = form({ audience: 'STUDENTS', rows: { 1: { score: '', comment: '' }, 2: { score: '9', comment: '' } } });
  const payload = assessmentPayload(f, [1, 2], previous);
  assert.deepEqual(payload.removeAccountIds, [1]);
  assert.equal(payload.sameScore, null);
});

test('preencher só as linhas vazias', () => {
  const rows = fillEmpty({ 2: { score: '8', comment: '' } }, [1, 2, 3], '15');
  assert.equal(rows[1].score, '15');
  assert.equal(rows[2].score, '8');
  assert.equal(rows[3].score, '15');
});
