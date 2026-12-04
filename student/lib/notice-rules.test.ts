import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bodyLines, highlightedNotice, linkLabel, moreUnreadImportant, safeHref, sortNotices, validityLabel, type Notice } from './notice-rules.ts';

const n = (over: Partial<Notice>): Notice => ({
  id: 1, institutionId: 1, institutionName: 'Escola', title: 'T', body: 'B', audience: 'BOTH', priority: 'NORMAL',
  expiresAt: null, linkUrl: null, attachmentUrl: null, attachmentName: null, createdAt: '2026-12-01T10:00:00Z', read: false, ...over,
});

test('só as ligações http e https abrem', () => {
  assert.equal(safeHref('https://escola.ao/a?b=1'), 'https://escola.ao/a?b=1');
  assert.equal(safeHref('http://escola.ao'), 'http://escola.ao/');
  for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'ftp://x.ao', '//x.ao', 'nada', '', null, undefined]) {
    assert.equal(safeHref(bad as string | null), null, String(bad));
  }
});

test('a ligação curta mostra só o domínio', () => {
  assert.equal(linkLabel('https://www.escola.ao/calendario'), 'escola.ao');
  assert.equal(linkLabel('javascript:x'), null);
});

test('o texto mantém as quebras de linha e nada mais', () => {
  assert.deepEqual(bodyLines('a\r\nb\n<b>c</b>'), ['a', 'b', '<b>c</b>']);
});

test('por ler e importantes primeiro, depois o mais recente', () => {
  const lista = [
    n({ id: 1, read: true, priority: 'IMPORTANT', createdAt: '2026-12-03T10:00:00Z' }),
    n({ id: 2, createdAt: '2026-12-01T10:00:00Z' }),
    n({ id: 3, priority: 'IMPORTANT', createdAt: '2026-12-02T10:00:00Z' }),
    n({ id: 4, createdAt: '2026-12-02T10:00:00Z' }),
  ];
  assert.deepEqual(sortNotices(lista).map((x) => x.id), [3, 4, 2, 1]);
});

test('o Início destaca um só aviso: importante, por ler e em vigor', () => {
  const agora = Date.parse('2026-12-03T00:00:00Z');
  const lista = [
    n({ id: 1, priority: 'IMPORTANT', read: true }),
    n({ id: 2, priority: 'IMPORTANT', expiresAt: '2026-12-02T00:00:00Z' }),
    n({ id: 3, priority: 'NORMAL' }),
    n({ id: 4, priority: 'IMPORTANT', createdAt: '2026-12-01T00:00:00Z' }),
    n({ id: 5, priority: 'IMPORTANT', createdAt: '2026-12-02T00:00:00Z' }),
  ];
  const destaque = highlightedNotice(lista, agora);
  assert.equal(destaque?.id, 5);
  assert.equal(moreUnreadImportant(lista, destaque), 2);
  assert.equal(highlightedNotice([n({})], agora), null);
});

test('a validade diz até quando', () => {
  assert.equal(validityLabel(null), null);
  assert.match(validityLabel('2026-12-12T12:00:00Z') ?? '', /^Até 12/);
  assert.equal(validityLabel('lixo'), null);
});
