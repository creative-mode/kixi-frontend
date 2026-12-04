import assert from 'node:assert/strict';
import test from 'node:test';
import { etapaDaCorrecao, ETAPAS_DA_CORRECAO, progressoDaCorrecao } from './correcao-etapas.ts';

test('por tempo o anel avança, nunca recua e nunca chega ao fim sozinho', () => {
  const tempos = [0, 2_000, 10_000, 30_000, 120_000, 3_600_000];
  const valores = tempos.map((t) => progressoDaCorrecao({ decorridoMs: t }));
  assert.equal(valores[0], 0);
  for (let i = 1; i < valores.length; i++) assert.ok(valores[i] >= valores[i - 1], `recuou em ${tempos[i]}`);
  assert.ok(valores[valores.length - 1] < 1, 'só a correção terminada fecha o anel');
  assert.ok(valores[valores.length - 1] <= 0.92);
});

test('um tempo negativo conta como o início', () => {
  assert.equal(progressoDaCorrecao({ decorridoMs: -50 }), 0);
});

test('com o progresso do motor, mais abertas corrigidas é mais anel', () => {
  const a = progressoDaCorrecao({ decorridoMs: 0, progresso: { corrigidas: 0, total: 4 } });
  const b = progressoDaCorrecao({ decorridoMs: 0, progresso: { corrigidas: 2, total: 4 } });
  const c = progressoDaCorrecao({ decorridoMs: 0, progresso: { corrigidas: 4, total: 4 } });
  assert.ok(a < b && b < c);
  assert.ok(c < 1);
});

test('as etapas são ler, corrigir e calcular a nota, por esta ordem', () => {
  assert.deepEqual(ETAPAS_DA_CORRECAO.map((e) => e.id), ['ler', 'corrigir', 'calcular']);
  assert.equal(etapaDaCorrecao(0).id, 'ler');
  assert.equal(etapaDaCorrecao(0.3).id, 'corrigir');
  assert.equal(etapaDaCorrecao(0.8).id, 'calcular');
  assert.equal(etapaDaCorrecao(1).id, 'calcular');
  assert.equal(etapaDaCorrecao(Number.NaN).id, 'ler');
});

test('as frases dizem o que se está a fazer, sem falar do professor', () => {
  assert.deepEqual(ETAPAS_DA_CORRECAO.map((e) => e.frase), ['A ler as respostas…', 'A corrigir…', 'A calcular a nota…']);
});
