/** Anexos no modo simulado: os bytes vivem na memória do servidor do Next (nada vai para disco nem para o backend).
 *  `globalThis` porque a rota de envio e a leitura do mock podem correr em módulos separados no `next dev`. */
import type { Attachment } from '../attachments.ts';

interface Stored { attachment: Attachment; bytes: Uint8Array; mime: string; owner: number | null; postId: number | null }

const KEY = '__kixiMockAttachments';
const g = globalThis as unknown as { [KEY]?: { next: number; items: Map<number, Stored> } };
const store = () => (g[KEY] ??= { next: 1, items: new Map() });

/** O que o mock reconhece pelos primeiros bytes (a mesma lista curta do backend, sem as verificações finas). */
export function sniffMock(bytes: Uint8Array): { kind: 'IMAGE' | 'VIDEO' | 'FILE'; mime: string; ext: string } | null {
  const at = (i: number) => bytes[i] ?? 0;
  const str = (a: number, b: number) => String.fromCharCode(...Array.from(bytes.subarray(a, b)));
  if (at(0) === 0xff && at(1) === 0xd8) return { kind: 'IMAGE', mime: 'image/jpeg', ext: 'jpg' };
  if (str(1, 4) === 'PNG') return { kind: 'IMAGE', mime: 'image/png', ext: 'png' };
  if (str(0, 4) === 'RIFF' && str(8, 12) === 'WEBP') return { kind: 'IMAGE', mime: 'image/webp', ext: 'webp' };
  if (str(0, 3) === 'GIF') return { kind: 'IMAGE', mime: 'image/gif', ext: 'gif' };
  if (str(4, 8) === 'ftyp') return { kind: 'VIDEO', mime: str(8, 12) === 'qt  ' ? 'video/quicktime' : 'video/mp4', ext: str(8, 12) === 'qt  ' ? 'mov' : 'mp4' };
  if (at(0) === 0x1a && at(1) === 0x45 && at(2) === 0xdf && at(3) === 0xa3) return { kind: 'VIDEO', mime: 'video/webm', ext: 'webm' };
  if (str(0, 5) === '%PDF-') return { kind: 'FILE', mime: 'application/pdf', ext: 'pdf' };
  if (str(0, 2) === 'PK') return { kind: 'FILE', mime: 'application/zip', ext: 'zip' };
  return null;
}

export function saveMock(owner: number | null, name: string, bytes: Uint8Array, kind: Attachment['kind'], mime: string, ext: string, postId: number | null = null): Attachment {
  const s = store();
  const id = s.next++;
  const base = name.replace(/^.*[\\/]/, '').replace(/\.[^.]*$/, '').replace(/[^\p{L}\p{N} ._()-]/gu, '_').trim() || 'anexo';
  const attachment: Attachment = { id, kind, name: `${base}.${ext}`, mimeType: mime, sizeBytes: bytes.length };
  s.items.set(id, { attachment, bytes, mime, owner, postId });
  return attachment;
}

export function readMock(id: number, accountId: number | null): { attachment: Attachment; bytes: Uint8Array; mime: string } | null {
  const it = store().items.get(id);
  if (!it || (it.postId === null && it.owner !== accountId)) return null;
  return it;
}

export function discardMock(id: number, accountId: number | null): boolean {
  const it = store().items.get(id);
  if (!it || it.owner !== accountId || it.postId !== null) return false;
  return store().items.delete(id);
}

/** Como o backend ao publicar: os ids têm de ser do autor e estar por usar; os links viram anexos sem ficheiro. */
export function claimMock(accountId: number, postId: number, ids: unknown, links: unknown): Attachment[] | { error: string } {
  const s = store();
  const list: Attachment[] = [];
  for (const raw of Array.isArray(ids) ? ids : []) {
    const it = s.items.get(Number(raw));
    if (!it || it.owner !== accountId || it.postId !== null) return { error: 'An attachment was not found. Send the file again.' };
    list.push(it.attachment);
  }
  for (const it of list) s.items.get(it.id)!.postId = postId;
  for (const raw of Array.isArray(links) ? links : []) {
    try {
      const url = new URL(String(raw));
      if (url.protocol !== 'http:' && url.protocol !== 'https:') return { error: 'A link must start with http:// or https://' };
      list.push({ id: s.next++, kind: 'LINK', linkUrl: url.toString(), domain: url.hostname.replace(/^www\./, '') });
    } catch { return { error: 'A link must be a valid address' }; }
  }
  if (list.length > 10) return { error: 'A post has at most 10 attachments' };
  return list;
}

/** Um PNG sólido, para as publicações de demonstração terem imagens de verdade sem ficheiros no repositório. */
export function solidPng(w: number, h: number, rgb: [number, number, number]): Uint8Array {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const zlib = require('node:zlib') as typeof import('node:zlib');
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b: Buffer) => { let c = (2 ** 32 - 1); for (const x of b) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ (2 ** 32 - 1)) >>> 0; };
  const chunk = (type: string, data: Buffer) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const row = Buffer.alloc(1 + w * 3);
  const raw = Buffer.alloc(h * row.length);
  for (let y = 0; y < h; y++) {
    const o = y * row.length;
    for (let x = 0; x < w; x++) {
      const t = (x / w + y / h) / 2;
      raw[o + 1 + x * 3] = Math.round(rgb[0] * (0.6 + 0.4 * t));
      raw[o + 2 + x * 3] = Math.round(rgb[1] * (0.6 + 0.4 * t));
      raw[o + 3 + x * 3] = Math.round(rgb[2] * (0.6 + 0.4 * t));
    }
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return new Uint8Array(Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}
