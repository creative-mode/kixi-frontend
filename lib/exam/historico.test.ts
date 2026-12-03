import assert from 'node:assert/strict';
import test from 'node:test';

import { criarHistorico, desfazer, podeDesfazer, podeRefazer, refazer, registar } from './historico.ts';

test('alterações seguidas fundem-se num passo; com pausa criam dois', () => {
  let h = criarHistorico('a');
  h = registar(h, 'b', 1000);
  h = registar(h, 'bc', 1200);
  h = registar(h, 'bcd', 1300);
  assert.deepEqual(h.passado, ['a']);
  h = registar(h, 'bcde', 5000);
  assert.deepEqual(h.passado, ['a', 'bcd']);
});

test('desfazer e refazer repõem o valor', () => {
  let h = registar(registar(criarHistorico(1), 2, 0), 3, 10_000);
  assert.equal(podeDesfazer(h), true);
  h = desfazer(h);
  assert.equal(h.presente, 2);
  h = desfazer(h);
  assert.equal(h.presente, 1);
  assert.equal(podeDesfazer(h), false);
  h = refazer(h);
  assert.equal(h.presente, 2);
  assert.equal(podeRefazer(h), true);
});

test('registar depois de desfazer apaga o futuro', () => {
  let h = registar(registar(criarHistorico(1), 2, 0), 3, 10_000);
  h = desfazer(h);
  h = registar(h, 9, 20_000);
  assert.equal(podeRefazer(h), false);
  assert.deepEqual(h.passado, [1, 2]);
});

test('o limite descarta os passos mais antigos e o mesmo valor não conta', () => {
  let h = criarHistorico(0);
  for (let i = 1; i <= 5; i += 1) h = registar(h, i, i * 10_000, 800, 3);
  assert.deepEqual(h.passado, [2, 3, 4]);
  assert.equal(registar(h, 5, 999_999), h);
});
