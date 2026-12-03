import test from 'node:test';
import assert from 'node:assert/strict';
import {
  attachmentPayload, attachmentUrl, countOf, fileIconOf, fileProblem, formatSize, fullReason, groupAttachments, isUploading, normalizeLink,
  type AttachmentDraft,
} from './attachments.ts';

const draft = (over: Partial<AttachmentDraft>): AttachmentDraft => ({ key: Math.random().toString(), kind: 'FILE', name: 'a.pdf', size: 1, progress: 100, status: 'done', ...over });

test('o tamanho lê-se em português', () => {
  assert.equal(formatSize(12), '12 B');
  assert.equal(formatSize(2048), '2 KB');
  assert.equal(formatSize(1.5 * 1024 * 1024), '1,5 MB');
  assert.equal(formatSize(20 * 1024 * 1024), '20 MB');
  assert.equal(formatSize(null), '');
});

test('um ficheiro vazio, do tipo errado ou grande demais é recusado antes de ser enviado', () => {
  assert.match(fileProblem({ type: 'image/png', name: 'a.png', size: 0 }, 'IMAGE') ?? '', /vazio/);
  assert.match(fileProblem({ type: 'application/pdf', name: 'a.pdf', size: 10 }, 'IMAGE') ?? '', /imagem/);
  assert.match(fileProblem({ type: 'video/mp4', name: 'a.mp4', size: 21 * 1024 * 1024 }, 'VIDEO') ?? '', /20 MB/);
  assert.match(fileProblem({ type: 'image/png', name: 'a.png', size: 11 * 1024 * 1024 }, 'IMAGE') ?? '', /10 MB/);
  assert.equal(fileProblem({ type: 'application/pdf', name: 'a.pdf', size: 1000 }, 'FILE'), null);
});

test('os limites por publicação e por tipo', () => {
  const two = [draft({ kind: 'VIDEO' }), draft({ kind: 'VIDEO' })];
  assert.equal(fullReason(two, 'VIDEO') !== null, true);
  assert.equal(fullReason(two, 'IMAGE'), null);
  const ten = Array.from({ length: 10 }, () => draft({ kind: 'IMAGE' }));
  assert.match(fullReason(ten, 'LINK') ?? '', /10 anexos/);
  // um envio falhado não ocupa lugar
  assert.equal(countOf([draft({ kind: 'VIDEO', status: 'error' })], 'VIDEO'), 0);
});

test('um link sem protocolo ganha https e fica com o domínio sem www', () => {
  assert.deepEqual(normalizeLink('www.khanacademy.org/math'), { url: 'https://www.khanacademy.org/math', domain: 'khanacademy.org' });
  assert.deepEqual(normalizeLink(' http://exemplo.ao '), { url: 'http://exemplo.ao/', domain: 'exemplo.ao' });
});

test('só links http e https para sites públicos, sem credenciais', () => {
  for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'ftp://a.com', 'file:///etc/passwd', 'https://user:pw@a.com', 'https://localhost/x', 'https://semponto', 'a b.com', '', 'mailto:a@b.com']) {
    assert.equal('error' in normalizeLink(bad), true, bad);
  }
});

test('a publicação leva os ids dos ficheiros prontos e os links, não os envios a meio nem os falhados', () => {
  const drafts = [
    draft({ id: 7 }), draft({ id: 8, status: 'uploading' }), draft({ id: 9, status: 'error' }),
    draft({ kind: 'LINK', url: 'https://a.com/', status: 'done' }), draft({ kind: 'IMAGE', id: 3 }),
  ];
  assert.deepEqual(attachmentPayload(drafts), { attachmentIds: [7, 3], links: ['https://a.com/'] });
  assert.equal(isUploading(drafts), true);
  assert.equal(isUploading([draft({})]), false);
});

test('os anexos agrupam-se por tipo na ordem do autor e um link que não é http(s) não entra', () => {
  const g = groupAttachments([
    { id: 1, kind: 'IMAGE' }, { id: 2, kind: 'FILE', name: 'a.pdf' }, { id: 3, kind: 'IMAGE' },
    { id: 4, kind: 'LINK', linkUrl: 'https://a.com', domain: 'a.com' }, { id: 5, kind: 'LINK', linkUrl: 'javascript:alert(1)' },
    { id: 6, kind: 'VIDEO' }, { id: 7, kind: 'AUDIO' as never },
  ]);
  assert.deepEqual(g.images.map((a) => a.id), [1, 3]);
  assert.deepEqual(g.links.map((a) => a.id), [4]);
  assert.equal(g.videos.length + g.files.length, 2);
  assert.deepEqual(groupAttachments(undefined), { images: [], videos: [], files: [], links: [] });
});

test('o ficheiro lê-se pela rota do aluno e o ícone vem do tipo detetado', () => {
  assert.equal(attachmentUrl(5), '/aluno/api/anexos/5');
  assert.equal(fileIconOf('application/pdf'), 'pdf');
  assert.equal(fileIconOf('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'), 'sheet');
  assert.equal(fileIconOf('application/zip'), 'zip');
  assert.equal(fileIconOf(null), 'file');
});
