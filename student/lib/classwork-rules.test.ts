import assert from 'node:assert/strict';
import test from 'node:test';
import { averagePercent, fileKindLabel, groupBySubject, isPositive, kindLabel, parseGrades, parseMaterials, safeHref, scoreLabel, sizeLabel } from './classwork-rules.ts';

test('a nota diz a cotação em que foi dada, não /20', () => {
  assert.equal(scoreLabel(7.5, 10), '7,5 / 10');
  assert.equal(scoreLabel(15, 20), '15 / 20');
  assert.equal(scoreLabel(42, 50), '42 / 50');
});

test('positiva a partir de metade da cotação', () => {
  assert.equal(isPositive({ score: 5, maxScore: 10 }), true);
  assert.equal(isPositive({ score: 4.9, maxScore: 10 }), false);
  assert.equal(isPositive({ score: 10, maxScore: 20 }), true);
});

test('só http e https viram ligação', () => {
  assert.equal(safeHref('https://exemplo.ao/a'), 'https://exemplo.ao/a');
  assert.equal(safeHref('javascript:alert(1)'), null);
  assert.equal(safeHref('data:text/html,hi'), null);
  assert.equal(safeHref('não é um endereço'), null);
});

test('os materiais descartam o que não é seguro ou está incompleto', () => {
  const out = parseMaterials([
    { id: 1, subjectId: 2, subjectName: 'Redes', title: 'Resumo', note: 'Lê', createdAt: '2026-03-01T10:00:00Z', authorName: 'Helena',
      links: [{ url: 'https://a.ao/x', label: 'Vídeo' }, { url: 'javascript:alert(1)' }], files: [{ id: 9, name: 'ficha.pdf', mimeType: 'application/pdf', size: 2048 }, { id: 'x' }] },
    { id: 2, title: '' },
    'lixo',
  ]);
  assert.equal(out.length, 1);
  assert.deepEqual(out[0].links, [{ url: 'https://a.ao/x', label: 'Vídeo' }]);
  assert.equal(out[0].files.length, 1);
  assert.throws(() => parseMaterials({}));
});

test('as notas lidas trazem o máximo e ignoram linhas sem cotação válida', () => {
  const out = parseGrades([
    { id: 1, subjectId: 1, subjectName: 'Redes', title: 'Teste', kind: 'TESTE', score: 8.5, maxScore: 10, weight: null, percent: 85, gradeComment: 'Bom', teacherName: 'Helena', gradedAt: 'x' },
    { id: 2, title: 'sem máximo', score: 3 },
    { id: 3, title: 'máximo zero', score: 0, maxScore: 0 },
  ]);
  assert.equal(out.length, 1);
  assert.equal(out[0].comment, 'Bom');
  assert.equal(scoreLabel(out[0].score, out[0].maxScore), '8,5 / 10');
});

test('agrupa por disciplina, mais recente primeiro', () => {
  const groups = groupBySubject([
    { subjectId: 2, subjectName: 'Sistemas', at: '2026-01-01T00:00:00Z' },
    { subjectId: 1, subjectName: 'Redes', at: '2026-01-01T00:00:00Z' },
    { subjectId: 1, subjectName: 'Redes', at: '2026-02-01T00:00:00Z' },
  ], (i) => i.at);
  assert.deepEqual(groups.map((g) => g.subjectName), ['Redes', 'Sistemas']);
  assert.equal(groups[0].items[0].at, '2026-02-01T00:00:00Z');
});

test('a média pesa pelo peso e trata a falta de peso como 1', () => {
  assert.equal(averagePercent([]), null);
  assert.equal(averagePercent([{ percent: 50, weight: null }, { percent: 100, weight: null }]), 75);
  assert.equal(averagePercent([{ percent: 50, weight: 30 }, { percent: 100, weight: 70 }]), 85);
});

test('rótulos de ficheiro e tamanho', () => {
  assert.equal(sizeLabel(500), '500 B');
  assert.equal(sizeLabel(2048), '2 KB');
  assert.equal(sizeLabel(3 * 1024 * 1024), '3 MB');
  assert.equal(fileKindLabel('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'), 'Folha de cálculo');
  assert.equal(fileKindLabel('video/mp4'), 'Vídeo');
  assert.equal(kindLabel('PARTICIPACAO'), 'Participação');
  assert.equal(kindLabel('???'), 'Outro');
});
