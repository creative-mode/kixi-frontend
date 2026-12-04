// node --test lib/precos.test.ts
import test from 'node:test';
import assert from 'node:assert/strict';
import { PRECOS, textoDoPreco } from './precos.ts';

test('sem preços oficiais, todos os planos ficam «Sob proposta»', () => {
  assert.equal(PRECOS.moeda, null);
  for (const id of ['escola', 'rede'] as const) {
    assert.equal(PRECOS.planos[id].valor, null);
    assert.deepEqual(textoDoPreco(id), { principal: 'Sob proposta', detalhe: null });
  }
});
