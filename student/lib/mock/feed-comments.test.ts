// node --test lib/mock/feed-comments.test.ts
import test from 'node:test';
import assert from 'node:assert/strict';
import { conversation, type MockPostComment } from './feed-comments.ts';

/** A conversa de uma publicação (#179): o painel mostra-a, e o mock tem de saber
 *  devolvê-la na ordem e com os mesmos campos que o backend devolvem. */

const NUNO = 'Nuno D.';
const names = (id: number) => (id === 4 ? NUNO : id === 3 ? 'Abner E.' : null);

const comments = (): MockPostComment[] => [
  { id: 2, postId: 1, authorAccountId: 3, content: 'Segundo', isHidden: false, createdAt: '2026-10-16T10:05:00', updatedAt: '2026-10-16T10:05:00' },
  { id: 1, postId: 1, authorAccountId: 4, content: 'Primeiro', isHidden: false, createdAt: '2026-10-16T10:00:00', updatedAt: '2026-10-16T10:00:00' },
  { id: 3, postId: 1, authorAccountId: 4, content: 'Oculto', isHidden: true, createdAt: '2026-10-16T10:06:00', updatedAt: '2026-10-16T10:06:00' },
];

test('a conversa vem do mais antigo para o mais novo, com nome mascarado e "mine"', () => {
  const rows = conversation(comments(), true, 3, names);
  assert.ok(Array.isArray(rows));
  assert.deepEqual(rows.map((r) => r.content), ['Primeiro', 'Segundo']);
  assert.equal(rows[0].mine, false);
  assert.equal(rows[0].displayName, NUNO);
  assert.equal(rows[1].mine, true);
});

test('um comentário escondido não aparece, e uma conversa sem nada é vazia', () => {
  const rows = conversation(comments(), true, 4, names);
  assert.ok(Array.isArray(rows));
  assert.ok(rows.every((r) => r.content !== 'Oculto'));
  assert.deepEqual(conversation([], true, 3, names), []);
});

test('paginar a conversa continua, não recomeça', () => {
  const rows = conversation(comments(), true, 3, names, 2, 1);
  assert.ok(Array.isArray(rows));
  assert.deepEqual(rows.map((r) => r.content), ['Segundo']);
});

test('uma conta sem nome no perfil fica sem displayName, e não com um inventado', () => {
  const rows = conversation([{ ...comments()[0], authorAccountId: 99 }], true, 3, names);
  assert.ok(Array.isArray(rows));
  assert.equal(rows[0].displayName, null);
});

test('um post fora do âmbito é 404, não uma lista vazia', () => {
  const rows = conversation(comments(), false, 3, names);
  assert.ok(!Array.isArray(rows));
  assert.equal(rows.status, 404);
});

test('uma página que o servidor não serviria é recusada antes do âmbito', () => {
  const rows = conversation(comments(), false, 3, names, 0, 20);
  assert.ok(!Array.isArray(rows));
  assert.equal(rows.status, 400);
  assert.equal((conversation(comments(), true, 3, names, 1, 5000) as { status: number }).status, 400);
});

// ── Respostas aninhadas ──

import { acceptAnswer, oneComment, replies, resolveParent, visibleCount } from './feed-comments.ts';
import { deleteComment } from './feed-edit.ts';

const thread = (): MockPostComment[] => [
  { id: 1, postId: 1, authorAccountId: 4, content: 'Raiz', isHidden: false, createdAt: '2026-10-16T10:00:00', updatedAt: '2026-10-16T10:00:00' },
  { id: 2, postId: 1, authorAccountId: 3, content: 'R1', isHidden: false, parentCommentId: 1, replyToAccountId: 4, createdAt: '2026-10-16T10:01:00', updatedAt: '2026-10-16T10:01:00' },
  { id: 3, postId: 1, authorAccountId: 4, content: 'R2', isHidden: false, parentCommentId: 1, replyToAccountId: 3, createdAt: '2026-10-16T10:02:00', updatedAt: '2026-10-16T10:02:00' },
  { id: 4, postId: 1, authorAccountId: 3, content: 'R3', isHidden: false, parentCommentId: 1, replyToAccountId: 4, createdAt: '2026-10-16T10:03:00', updatedAt: '2026-10-16T10:03:00' },
];

test('a listagem só tem comentários de topo, com replyCount e as 2 primeiras respostas', () => {
  const rows = conversation(thread(), true, 3, names);
  assert.ok(Array.isArray(rows));
  assert.equal(rows.length, 1);
  assert.equal(rows[0].replyCount, 3);
  assert.deepEqual(rows[0].replies.map((r) => r.content), ['R1', 'R2']);
  assert.equal(visibleCount(thread(), 1), 4);
});

test('as respostas paginam-se e só há respostas de comentários de topo', () => {
  const page = replies(thread(), true, 3, names, 1, 2, 2);
  assert.ok(Array.isArray(page));
  assert.deepEqual(page.map((r) => r.content), ['R3']);
  assert.deepEqual(replies(thread(), true, 3, names, 2), { ok: false, status: 404, message: 'Comment not found' });
  assert.ok(!Array.isArray(oneComment(thread(), false, 3, names, 2)));
});

test('responder a uma resposta liga à raiz; pai escondido, eliminado ou de outro post dá 404', () => {
  assert.deepEqual(resolveParent(thread(), 1, 3), { parentCommentId: 1, replyToAccountId: 4 });
  assert.deepEqual(resolveParent(thread(), 1, 2), { parentCommentId: 1, replyToAccountId: 3 });
  assert.deepEqual(resolveParent(thread(), 1, null), { parentCommentId: null, replyToAccountId: null });
  const hidden = thread(); hidden[0].isHidden = true;
  assert.equal((resolveParent(hidden, 1, 1) as { status: number }).status, 404);
  assert.equal((resolveParent(thread(), 2, 1) as { status: number }).status, 404);
  assert.equal(visibleCount(hidden, 1), 0);
});

test('eliminar o pai com respostas deixa um marcador sem texto nem autor; sem respostas desaparece', () => {
  const list = thread();
  const post = { id: 1, commentCount: 4 };
  assert.deepEqual(deleteComment(list, post, 1, 4, false), { ok: true });
  assert.equal(post.commentCount, 3);
  const rows = conversation(list, true, 3, names);
  assert.ok(Array.isArray(rows));
  assert.equal(rows[0].deleted, true);
  assert.equal(rows[0].content, '');
  assert.equal(rows[0].authorAccountId, 0);
  assert.equal(rows[0].displayName, null);
  assert.equal(rows[0].replyCount, 3);
  for (const id of [2, 3, 4]) deleteComment(list, post, id, id === 3 ? 4 : 3, false);
  assert.deepEqual(conversation(list, true, 3, names), []);
});

test('só se aceita como resposta um comentário de topo', () => {
  const r = acceptAnswer(thread(), { id: 1, authorAccountId: 3 }, 3, 2);
  assert.equal((r as { status: number }).status, 400);
});
