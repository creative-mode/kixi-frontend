import assert from 'node:assert/strict';
import test from 'node:test';
import { fileKindLabel, groupBySubject, parseMaterials, safeHref, sizeLabel } from './classwork-rules.ts';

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

test('agrupa por disciplina, mais recente primeiro', () => {
  const groups = groupBySubject([
    { subjectId: 2, subjectName: 'Sistemas', at: '2026-01-01T00:00:00Z' },
    { subjectId: 1, subjectName: 'Redes', at: '2026-01-01T00:00:00Z' },
    { subjectId: 1, subjectName: 'Redes', at: '2026-02-01T00:00:00Z' },
  ], (i) => i.at);
  assert.deepEqual(groups.map((g) => g.subjectName), ['Redes', 'Sistemas']);
  assert.equal(groups[0].items[0].at, '2026-02-01T00:00:00Z');
});

test('rótulos de ficheiro e tamanho', () => {
  assert.equal(sizeLabel(500), '500 B');
  assert.equal(sizeLabel(2048), '2 KB');
  assert.equal(sizeLabel(3 * 1024 * 1024), '3 MB');
  assert.equal(fileKindLabel('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'), 'Folha de cálculo');
  assert.equal(fileKindLabel('video/mp4'), 'Vídeo');
});
