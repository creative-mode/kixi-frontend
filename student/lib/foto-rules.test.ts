import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deveReduzir, ladosReduzidos, LIMITE_DIRETO, nomeJpeg } from './foto-rules.ts';

// Regressão: uma foto de telemóvel (5 MB) ia inteira para a server action, que recusa corpos acima de 3 MB
// com um 500, e o aluno ficava sem foto nova e sem mensagem.
test('uma foto de telemóvel tem de ser reduzida antes de ir', () => {
  assert.equal(deveReduzir({ size: 5 * 1024 * 1024, type: 'image/jpeg' }), true);
  assert.equal(deveReduzir({ size: LIMITE_DIRETO + 1, type: 'image/png' }), true);
});

test('uma foto pequena de um tipo aceite vai tal e qual', () => {
  assert.equal(deveReduzir({ size: 300 * 1024, type: 'image/jpeg' }), false);
  assert.equal(deveReduzir({ size: LIMITE_DIRETO, type: 'image/webp' }), false);
});

test('um tipo que o servidor não aceita (HEIC, GIF) é convertido, por pequeno que seja', () => {
  assert.equal(deveReduzir({ size: 100 * 1024, type: 'image/heic' }), true);
  assert.equal(deveReduzir({ size: 100 * 1024, type: 'image/gif' }), true);
});

test('o maior lado fica em 1024 e a proporção mantém-se', () => {
  assert.deepEqual(ladosReduzidos(4032, 3024), { largura: 1024, altura: 768 });
  assert.deepEqual(ladosReduzidos(3024, 4032), { largura: 768, altura: 1024 });
});

test('nunca amplia uma imagem pequena', () => {
  assert.deepEqual(ladosReduzidos(300, 200), { largura: 300, altura: 200 });
});

test('o nome reduzido troca a extensão por .jpg', () => {
  assert.equal(nomeJpeg('IMG_2041.HEIC'), 'IMG_2041.jpg');
  assert.equal(nomeJpeg('.png'), 'foto.jpg');
});
