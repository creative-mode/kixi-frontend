import assert from 'node:assert/strict';
import test from 'node:test';

import { alternarPainel, painelInicial } from './novo-layout.ts';

test('alternarPainel: clicar no aberto fecha, clicar noutro troca, sem nenhum abre', () => {
  assert.equal(alternarPainel('indice', 'indice'), null);
  assert.equal(alternarPainel('indice', 'definicoes'), 'definicoes');
  assert.equal(alternarPainel(null, 'notas'), 'notas');
});

test('painelInicial: notas, depois originais, depois índice', () => {
  assert.equal(painelInicial(false, false), 'indice');
  assert.equal(painelInicial(true, true), 'notas');
  assert.equal(painelInicial(true, false), 'originais');
});
