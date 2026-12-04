import test from 'node:test';
import assert from 'node:assert/strict';
import { attemptsLabel, itemKey, mergeRecommended, statementAction, statementMeta } from './recommended-rules.ts';

const post = (id: number) => ({ kind: 'post', post: { id }, statement: null });
const stmt = (id: number) => ({ kind: 'statement_suggestion', post: null, statement: { id } });

test('a post e um enunciado com o mesmo id são itens diferentes', () => {
  assert.notEqual(itemKey(post(3)), itemKey(stmt(3)));
});

test('juntar páginas que se sobrepõem não repete itens e mantém a ordem', () => {
  const merged = mergeRecommended([post(1), stmt(2), post(3)], [post(3), post(4), stmt(2)]);
  assert.deepEqual(merged.map(itemKey), ['p1', 's2', 'p3', 'p4']);
});

test('o botão do enunciado segue o que o aluno já fez', () => {
  assert.equal(statementAction({ myStatus: 'IN_PROGRESS' }), 'Retomar');
  assert.equal(statementAction({ myStatus: 'FINISHED' }), 'Tentar de novo');
  assert.equal(statementAction({ myStatus: null }), 'Ver a prova');
});

test('os metadados saltam o que falta e as tentativas a zero não se mostram', () => {
  assert.equal(statementMeta({ subject: 'Matemática', examType: null, schoolName: ' Escola A ' }), 'Matemática · Escola A');
  assert.equal(attemptsLabel(0), null);
  assert.equal(attemptsLabel(1), '1 tentativa nas últimas duas semanas');
  assert.equal(attemptsLabel(5), '5 tentativas nas últimas duas semanas');
});

test('mergeRecommended: o original e a partilha dele são a mesma história (kixi#700)', () => {
  const original = { kind: 'post', post: { id: 7 } };
  const share = { kind: 'post', post: { id: 20, type: 'share', sharedPost: { id: 7 } } };
  const other = { kind: 'post', post: { id: 8 } };
  assert.deepEqual(mergeRecommended([share, other], [original]).map((i) => i.post.id), [20, 8]);
  assert.deepEqual(mergeRecommended([original, other], [share]).map((i) => i.post.id), [7, 8]);
});
