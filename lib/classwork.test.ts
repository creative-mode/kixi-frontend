import assert from 'node:assert/strict';
import test from 'node:test';
import { audienceLabel, fileProblem, isHttpUrl, materialPayload, materialProblem, type MaterialForm } from './classwork.ts';

test('a audiência diz a quem chega', () => {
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
