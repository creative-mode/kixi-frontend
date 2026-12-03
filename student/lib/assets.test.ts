import test from 'node:test';
import assert from 'node:assert/strict';
import { assetUrl, isStorageRef, pickWidth, storedImageRef } from './assets.ts';

test('as imagens enviadas passam pelo prefixo do aluno', () => {
  assert.equal(assetUrl('/uploads/images/post/a.png'), '/aluno/uploads/images/post/a.png');
});

test('endereços completos e vazios ficam como estão', () => {
  assert.equal(assetUrl('https://exemplo.ao/a.png'), 'https://exemplo.ao/a.png');
  assert.equal(assetUrl(null), undefined);
  assert.equal(assetUrl(''), undefined);
});

test('pede a largura certa para o tamanho em que a imagem aparece', () => {
  assert.equal(assetUrl('/uploads/images/avatar/a.png', 44), '/aluno/uploads/images/avatar/a.png?w=96');
  assert.equal(assetUrl('/uploads/images/avatar/a.png', 36), '/aluno/uploads/images/avatar/a.png?w=96');
  assert.equal(assetUrl('/uploads/questions/3/f.png', 300), '/aluno/uploads/questions/3/f.png?w=768');
  assert.equal(assetUrl('https://exemplo.ao/a.png', 44), 'https://exemplo.ao/a.png');
});

test('a largura escolhida cobre o ecrã de densidade 2 e nunca passa do máximo', () => {
  assert.equal(pickWidth(24), 48);
  assert.equal(pickWidth(25), 96);
  assert.equal(pickWidth(96), 192);
  assert.equal(pickWidth(5000), 1280);
});

test('uma referência de armazenamento (S3) guarda-se mas não se mostra', () => {
  assert.equal(isStorageRef('storage://images/avatar/abc-123.png'), true);
  assert.equal(isStorageRef('storage://images/post/abc.webp'), true);
  assert.equal(isStorageRef('storage://questions/1/a.png'), false);
  assert.equal(isStorageRef('storage://images/avatar/../x.png'), false);
  assert.equal(assetUrl('storage://images/avatar/abc-123.png', 96), undefined);
});

test('o endereço assinado do S3 volta à referência estável que se guarda', () => {
  const longo = 'https://kixi.s3.eu-west-1.amazonaws.com/images/avatar/0b1c2d3e-1a2b-3c4d-5e6f-1234567890ab.png?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Signature=' + 'a'.repeat(600);
  assert.equal(storedImageRef(longo), 'storage://images/avatar/0b1c2d3e-1a2b-3c4d-5e6f-1234567890ab.png');
  assert.equal(storedImageRef('http://minio:9000/kixi/images/post/x1.webp?X-Amz-Signature=z'), 'storage://images/post/x1.webp');
  assert.equal(storedImageRef('storage://images/post/x1.webp'), 'storage://images/post/x1.webp');
  assert.equal(storedImageRef('/uploads/images/avatar/x.png'), '/uploads/images/avatar/x.png');
  assert.equal(storedImageRef('https://exemplo.pt/foto.png'), 'https://exemplo.pt/foto.png');
});
