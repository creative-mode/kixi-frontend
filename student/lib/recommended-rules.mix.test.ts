import test from 'node:test';
import assert from 'node:assert/strict';
import { itemKey, mixFeeds } from './recommended-rules.ts';

const post = (id: number, author: number) => ({ kind: 'post', post: { id, authorAccountId: author }, statement: null });
const stm = (id: number) => ({ kind: 'statement_suggestion', post: null, statement: { id } });
const keys = (l: Parameters<typeof itemKey>[0][]) => l.map(itemKey).join(',');

test('mixFeeds: os posts do próprio vão no topo e os da turma intercalam-se a cada 2 itens do algoritmo', () => {
  const out = mixFeeds([post(1, 9), stm(2), post(3, 9), stm(4)], [post(10, 7), post(11, 5), post(12, 5)], 7);
  assert.equal(keys(out), 'p10,p1,s2,p11,p3,s4,p12');
});

test('mixFeeds: não repete um post que o algoritmo já trouxe e acrescenta o que sobra no fim', () => {
  const out = mixFeeds([post(1, 9)], [post(1, 9), post(2, 5), post(3, 5)], 7);
  assert.equal(keys(out), 'p1,p2,p3');
});

test('mixFeeds: sem publicações da turma devolve o feed recomendado tal e qual', () => {
  const rec = [post(1, 9), stm(2)];
  assert.deepEqual(mixFeeds(rec, [], 7), rec);
});
