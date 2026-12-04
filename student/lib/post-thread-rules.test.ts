import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addToThread, appendReplies, asDeleted, flatThread, hasMoreReplies, locate, mentionFor, mergeThread, moreRepliesLabel, removeFromThread, repliesToggleLabel, replyTarget, replyTotal, threadSignature, arrangeComments, commentAnchor, commentIdOfHash, mergeComments, moreLabel, newcomers, pageMayHaveMore, COMMENTS_PAGE } from './post-thread-rules.ts';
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

// ── Respostas ──────────────────────────────────────────────────────────────

const r = (id: number, parent: number, extra: Partial<PostComment> = {}): PostComment => c(id, { parentCommentId: parent, ...extra });
const thread = (): PostComment[] => [
  c(1, { displayName: 'Ana N.', replyCount: 3, replies: [r(2, 1, { displayName: 'Bruno S.' }), r(3, 1, { mine: true, displayName: 'Eu' })] }),
  c(4, { displayName: 'Carla D.', replyCount: 0, replies: [] }),
];

test('os rótulos do fio dizem quantas respostas há e fecham-no', () => {
  assert.equal(repliesToggleLabel(1, false), 'Ver 1 resposta');
  assert.equal(repliesToggleLabel(3, false), 'Ver 3 respostas');
  assert.equal(repliesToggleLabel(3, true), 'Ocultar respostas');
  assert.equal(moreRepliesLabel(1), 'Ver mais 1 resposta');
  assert.equal(moreRepliesLabel(0), 'Ver mais respostas');
});

test('responder liga sempre à raiz e menciona quem se respondeu; a si próprio não se menciona', () => {
  assert.deepEqual(replyTarget(thread(), 1), { rootId: 1, mention: '@Ana N. ', label: 'Ana N.' });
  assert.deepEqual(replyTarget(thread(), 2), { rootId: 1, mention: '@Bruno S. ', label: 'Bruno S.' });
  assert.equal(replyTarget(thread(), 3)?.mention, '');
  assert.equal(replyTarget(thread(), 99), null);
  assert.equal(replyTarget([asDeleted(c(1, { replyCount: 1 }))], 1), null);
  assert.equal(mentionFor(null), '');
  assert.equal(mentionFor('  '), '');
});

test('locate encontra o comentário e o seu fio', () => {
  assert.equal(locate(thread(), 3)?.root.id, 1);
  assert.equal(locate(thread(), 4)?.root.id, 4);
  assert.equal(locate(thread(), 9), null);
  assert.deepEqual(flatThread(thread()).map((x) => x.id), [1, 2, 3, 4]);
});

test('uma resposta nova entra no fio da raiz, uma só vez, e o total sobe', () => {
  const next = addToThread(thread(), r(5, 1));
  assert.deepEqual(next[0].replies?.map((x) => x.id), [2, 3, 5]);
  assert.equal(next[0].replyCount, 4);
  const again = addToThread(next, r(5, 1));
  assert.equal(again[0].replyCount, 4);
  assert.equal(again[0].replies?.length, 3);
  assert.equal(addToThread(thread(), r(6, 77)).length, 2);
  assert.deepEqual(addToThread(thread(), c(7)).map((x) => x.id), [1, 4, 7]);
  assert.equal(addToThread(thread(), c(7)).at(-1)?.replyCount, 0);
});

test('mais respostas lidas juntam-se sem repetir e há mais enquanto o total for maior', () => {
  const t = thread();
  assert.equal(hasMoreReplies(t[0]), true);
  const next = appendReplies(t, 1, [r(3, 1, { content: 'editado' }), r(8, 1)]);
  assert.deepEqual(next[0].replies?.map((x) => x.id), [2, 3, 8]);
  assert.equal(next[0].replies?.[1].content, 'editado');
  assert.equal(hasMoreReplies(next[0]), false);
  assert.equal(replyTotal(next[0]), 3);
});

test('eliminar: uma resposta sai e o total desce; um comentário com respostas fica marcador; sem respostas desaparece', () => {
  const afterReply = removeFromThread(thread(), 2);
  assert.deepEqual(afterReply[0].replies?.map((x) => x.id), [3]);
  assert.equal(afterReply[0].replyCount, 2);

  const afterRoot = removeFromThread(thread(), 1);
  assert.equal(afterRoot[0].deleted, true);
  assert.equal(afterRoot[0].content, '');
  assert.equal(afterRoot[0].mine, false);
  assert.equal(afterRoot[0].displayName, null);
  assert.deepEqual(afterRoot[0].replies?.map((x) => x.id), [2, 3]);

  assert.deepEqual(removeFromThread(thread(), 4).map((x) => x.id), [1]);
  assert.equal(removeFromThread(thread(), 99).length, 2);
});

test('um marcador eliminado não pode ser a resposta aceite', () => {
  const list = [asDeleted(c(1, { isAccepted: true, replyCount: 1 })), c(2)];
  assert.equal(arrangeComments(list, 'antigos').accepted, null);
});

test('as respostas novas de outros destacam-se; as próprias e as já vistas não', () => {
  const before = thread();
  const after = addToThread(addToThread(before, r(5, 1)), r(6, 1, { mine: true }));
  assert.deepEqual(newcomers(before, after), [5]);
});

test('a releitura traz o início do fio mas não fecha o que o aluno já abriu', () => {
  const open = appendReplies(thread(), 1, [r(8, 1), r(9, 1)]);
  const server = [c(1, { replyCount: 5, content: 'editado', replies: [r(2, 1), r(3, 1)] }), c(4), c(10)];
  const merged = mergeThread(open, server);
  assert.deepEqual(merged[0].replies?.map((x) => x.id), [2, 3, 8, 9]);
  assert.equal(merged[0].content, 'editado');
  assert.equal(merged[0].replyCount, 5);
  assert.deepEqual(merged.map((x) => x.id), [1, 4, 10]);
});

test('a assinatura muda quando uma resposta muda e fica igual quando nada mudou', () => {
  assert.equal(threadSignature(thread()), threadSignature(thread()));
  assert.notEqual(threadSignature(thread()), threadSignature(addToThread(thread(), r(5, 1))));
});
