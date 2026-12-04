import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arrangeComments, commentAnchor, commentIdOfHash, mergeComments, moreLabel, newcomers, pageMayHaveMore, COMMENTS_PAGE } from './post-thread-rules.ts';
import type { PostComment } from './feed.ts';

const c = (id: number, extra: Partial<PostComment> = {}): PostComment => ({
  id, postId: 1, authorAccountId: 5, content: `c${id}`, isHidden: false, createdAt: `2026-01-0${id}T10:00:00`, updatedAt: `2026-01-0${id}T10:00:00`, mine: false, displayName: null, ...extra,
});

test('o deep link lê #comentario-ID e recusa o resto', () => {
  assert.equal(commentIdOfHash('#comentario-42'), 42);
  assert.equal(commentIdOfHash('comentario-7'), 7);
  assert.equal(commentIdOfHash('#responder'), null);
  assert.equal(commentIdOfHash('#comentario-x'), null);
  assert.equal(commentIdOfHash('#comentario-1<script>'), null);
  assert.equal(commentAnchor(9), 'comentario-9');
});

test('a resposta aceite sobe ao topo, seja qual for a ordem', () => {
  const list = [c(1), c(2, { isAccepted: true }), c(3)];
  const antigos = arrangeComments(list, 'antigos');
  assert.equal(antigos.accepted?.id, 2);
  assert.deepEqual(antigos.rest.map((x) => x.id), [1, 3]);
  const recentes = arrangeComments(list, 'recentes');
  assert.deepEqual(recentes.rest.map((x) => x.id), [3, 1]);
  assert.equal(arrangeComments([c(1)], 'antigos').accepted, null);
});

test('juntar páginas não repete e o servidor tem a última palavra', () => {
  const merged = mergeComments([c(1), c(2)], [c(2, { content: 'editado' }), c(3)]);
  assert.deepEqual(merged.map((x) => x.id), [1, 2, 3]);
  assert.equal(merged[1].content, 'editado');
});

test('os novos são os que não estavam e não são do próprio', () => {
  assert.deepEqual(newcomers([c(1)], [c(1), c(2), c(3, { mine: true })]), [2]);
  assert.deepEqual(newcomers([], []), []);
});

test('o botão de mais diz quantos faltam só quando faz sentido', () => {
  assert.equal(moreLabel(25, 20), 'Ver mais 5 comentários');
  assert.equal(moreLabel(21, 20), 'Ver mais 1 comentário');
  assert.equal(moreLabel(20, 20), 'Ver mais comentários');
  assert.equal(pageMayHaveMore(COMMENTS_PAGE), true);
  assert.equal(pageMayHaveMore(COMMENTS_PAGE - 1), false);
});
