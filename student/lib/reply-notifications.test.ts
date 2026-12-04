import { test } from 'node:test';
import assert from 'node:assert/strict';
import { replyNotice, threadsToExpand } from './reply-notifications.ts';
import type { PostComment } from './feed.ts';

const c = (id: number, extra: Partial<PostComment> = {}): PostComment => ({
  id, postId: 1, authorAccountId: 5, content: `c${id}`, isHidden: false, createdAt: `2026-01-0${id}T10:00:00`, updatedAt: `2026-01-0${id}T10:00:00`, mine: false, displayName: null, ...extra,
});
const ME = 3;

test('uma resposta ao meu comentário gera uma notificação com quem respondeu e o link para a resposta', () => {
  const n = replyNotice(7, [c(1, { mine: true, authorAccountId: ME, replies: [c(2, { parentCommentId: 1, replyToAccountId: ME, authorAccountId: 4, displayName: 'Nuno D.' })] })], ME);
  assert.deepEqual(n, { key: 'resposta-7-1', who: 'Nuno D.', text: 'respondeu ao teu comentário', href: '/post/7#comentario-2', at: '2026-01-02T10:00:00' });
});

test('várias respostas agregam-se numa só, com o número de pessoas, sem repetir quem respondeu duas vezes', () => {
  const root = c(1, { mine: true, authorAccountId: ME, replies: [
    c(2, { parentCommentId: 1, replyToAccountId: ME, authorAccountId: 4, displayName: 'Nuno D.' }),
    c(3, { parentCommentId: 1, replyToAccountId: ME, authorAccountId: 4, displayName: 'Nuno D.' }),
    c(4, { parentCommentId: 1, replyToAccountId: ME, authorAccountId: 6, displayName: 'Rita F.' }),
  ] });
  const n = replyNotice(7, [root], ME);
  assert.equal(n?.who, 'Nuno D. e mais 1');
  assert.equal(n?.text, 'responderam ao teu comentário');
  assert.equal(n?.key, 'resposta-7-3');
  assert.equal(n?.href, '/post/7#comentario-4');
});

test('só contam as respostas dirigidas a mim e de outros: as minhas e as dirigidas a terceiros ficam de fora', () => {
  const root = c(1, { authorAccountId: 4, replies: [
    c(2, { parentCommentId: 1, replyToAccountId: 4, authorAccountId: ME, mine: true }),
    c(3, { parentCommentId: 1, replyToAccountId: 4, authorAccountId: 6, displayName: 'Rita F.' }),
  ] });
  assert.equal(replyNotice(7, [root], ME), null);
  assert.equal(replyNotice(7, [], ME), null);
});

test('só se vão buscar mais respostas aos fios onde participo e que têm respostas por ler', () => {
  const mine = c(1, { mine: true, replyCount: 5, replies: [c(2, { parentCommentId: 1 })] });
  const joined = c(3, { replyCount: 4, replies: [c(4, { parentCommentId: 3, mine: true })] });
  const other = c(5, { replyCount: 9, replies: [] });
  const complete = c(6, { mine: true, replyCount: 1, replies: [c(7, { parentCommentId: 6 })] });
  assert.deepEqual(threadsToExpand([mine, joined, other, complete]).map((x) => x.id), [1, 3]);
});
