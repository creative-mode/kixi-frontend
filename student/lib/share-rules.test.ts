import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_SHARE_COMMENT, UNAVAILABLE_LABEL, canShare, embedFromPost, excerptOf, isShareType, receivedShareText,
  remainingChars, shareButtonLabel, shareCommentProblem, shareCountOf, shareErrorMessage, storyKey, storyOf,
} from './share-rules.ts';

const post = (extra: Record<string, unknown> = {}) => ({ id: 10, authorAccountId: 4, type: 'doubt', ...extra });

test('canShare: nas publicações dos outros, com turma, oferece-se', () => {
  assert.deepEqual(canShare(post(), 3, true), { allowed: true });
});

test('canShare: nunca na própria publicação, sem turma ou a meio de publicar', () => {
  assert.equal(canShare(post({ authorAccountId: 3 }), 3, true).allowed, false);
  assert.equal(canShare(post(), 3, false).allowed, false);
  assert.equal(canShare(post({ id: -1 }), 3, true).allowed, false);
});

test('canShare: numa partilha vale o original (indisponível ou meu, não)', () => {
  const ok = { id: 11, available: true, authorAccountId: 4 };
  assert.equal(canShare(post({ type: 'share', sharedPost: ok }), 3, true).allowed, true);
  assert.equal(canShare(post({ type: 'quote', sharedPost: { id: 11, available: false } }), 3, true).allowed, false);
  assert.equal(canShare(post({ type: 'share', sharedPost: { ...ok, authorAccountId: 3 } }), 3, true).allowed, false);
  assert.equal(canShare(post({ type: 'share' }), 3, true).allowed, false);
  const refused = canShare(post({ type: 'share', sharedPost: { id: 11, available: false } }), 3, true);
  assert.equal(!refused.allowed && refused.reason.startsWith(UNAVAILABLE_LABEL), true);
});

test('shareButtonLabel: diz o estado e a contagem por extenso', () => {
  assert.equal(shareButtonLabel(0, false), 'Partilhar, ainda sem partilhas');
  assert.equal(shareButtonLabel(1, false), 'Partilhar, 1 partilha');
  assert.equal(shareButtonLabel(3, true), 'Já partilhaste, 3 partilhas');
});

test('shareCountOf: um backend antigo não traz o contador', () => {
  assert.equal(shareCountOf({}), 0);
  assert.equal(shareCountOf({ shareCount: -2 }), 0);
  assert.equal(shareCountOf({ shareCount: 4 }), 4);
});

test('comentário: vazio é partilha simples, o limite é o dos posts normais', () => {
  assert.equal(shareCommentProblem(''), null);
  assert.equal(shareCommentProblem('x'.repeat(MAX_SHARE_COMMENT)), null);
  assert.match(shareCommentProblem('x'.repeat(MAX_SHARE_COMMENT + 1)) ?? '', /2000/);
  assert.equal(remainingChars('abc'), MAX_SHARE_COMMENT - 3);
});

test('shareErrorMessage: cada recusa do servidor tem a sua frase', () => {
  assert.match(shareErrorMessage(404, 'x'), /já não está disponível/);
  assert.match(shareErrorMessage(403, 'x'), /turma/);
  assert.match(shareErrorMessage(429, 'x'), /depressa demais/);
  assert.equal(shareErrorMessage(500, 'Falhou'), 'Falhou');
});

test('excerptOf: uma linha corrida, cortada a 280', () => {
  assert.equal(excerptOf('  Olá\n\n mundo  '), 'Olá mundo');
  assert.equal(excerptOf('   '), null);
  const long = excerptOf('a'.repeat(400));
  assert.equal(long?.length, 280);
  assert.equal(long?.endsWith('…'), true);
});

test('embedFromPost: o cartão de pré-visualização e, numa partilha, o do original', () => {
  const card = embedFromPost(
    { id: 5, authorAccountId: 4, type: 'topic', title: '', content: 'Resumo   de redes', createdAt: '2026-12-01T10:00:00', attachments: [{ id: 9, kind: 'IMAGE' }] },
    { name: 'Ana N.', photo: null },
  );
  assert.deepEqual([card.id, card.available, card.authorName, card.excerpt, card.thumbnail?.id], [5, true, 'Ana N.', 'Resumo de redes', 9]);
  const original = { id: 7, available: true, authorName: 'Rui P.' };
  const again = embedFromPost({ id: 6, authorAccountId: 3, type: 'share', title: null, content: '', createdAt: 'x', sharedPost: original }, { name: 'Eu', photo: null });
  assert.equal(again.id, 7);
});

test('storyKey e storyOf: o original e as partilhas dele são a mesma história', () => {
  const original = { kind: 'post', post: { id: 7 } };
  const share = { kind: 'post', post: { id: 20, type: 'share', sharedPost: { id: 7 } } };
  const quote = { kind: 'post', post: { id: 21, type: 'quote', sharedPost: { id: 7 } } };
  assert.equal(storyKey(original), storyKey(share));
  assert.equal(storyKey(share), storyKey(quote));
  assert.notEqual(storyKey(original), storyKey({ kind: 'post', post: { id: 8 } }));
  assert.equal(storyKey({ kind: 'statement_suggestion', statement: { id: 7 } }), 's7');
  assert.equal(storyOf({ id: 20, type: 'share' }), 20);
  assert.equal(isShareType('quote') && isShareType('share') && !isShareType('topic'), true);
});

test('receivedShareText: uma linha por publicação, com os outros agregados', () => {
  const base = { postTitle: null, postExcerpt: 'Como se resolve isto?' };
  assert.equal(receivedShareText({ ...base, shareCount: 1 }), 'partilhou a tua publicação «Como se resolve isto?»');
  assert.equal(receivedShareText({ ...base, shareCount: 2 }), 'e mais uma pessoa partilharam a tua publicação «Como se resolve isto?»');
  assert.equal(receivedShareText({ ...base, shareCount: 5 }), 'e mais 4 pessoas partilharam a tua publicação «Como se resolve isto?»');
  assert.equal(receivedShareText({ postTitle: null, postExcerpt: null, shareCount: 1 }), 'partilhou a tua publicação');
});
