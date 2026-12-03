import assert from 'node:assert/strict';
import test from 'node:test';
import { ownClasswork } from './classwork.ts';

const subjects = [{ id: 1, name: 'Redes' }, { id: 2, name: 'Sistemas' }];

test('o aluno matriculado vê materiais e notas, cada nota com a sua cotação', () => {
  const out = ownClasswork({ accountId: 3, subjects, enrolled: true });
  assert.ok(out.materials.length > 0);
  assert.deepEqual(out.grades.map((g) => g.maxScore), [20, 10, 10]);
});

test('sem matrícula não há nada', () => {
  assert.deepEqual(ownClasswork({ accountId: 3, subjects, enrolled: false }), { materials: [], grades: [] });
});
