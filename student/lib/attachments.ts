/** Os anexos de uma publicação (kixi#678, kixi-frontend#894), sem servidor e sem React.
 *
 *  Espelham os limites do backend: o aluno vê o erro antes do envio em vez de depois. O backend
 *  continua a decidir (tipo pelos bytes, tamanho, quantidade, autorização). */
import { BASE_PATH } from './base-path.ts';

export type AttachmentKind = 'IMAGE' | 'VIDEO' | 'FILE' | 'LINK';

/** Um anexo tal como o backend o devolve dentro da publicação. */
export interface Attachment {
  id: number;
  kind: AttachmentKind;
  /** Só ficheiros. */
  name?: string | null;
  mimeType?: string | null;
  sizeBytes?: number | null;
  /** Só links. */
  linkUrl?: string | null;
  domain?: string | null;
}

export const ATTACH_LIMITS = {
  imageBytes: 10 * 1024 * 1024,
  videoBytes: 20 * 1024 * 1024,
  fileBytes: 15 * 1024 * 1024,
  perPost: 10,
  images: 10,
  videos: 2,
  files: 5,
  links: 5,
  link: 500,
} as const;

/** O que cada botão do compositor deixa escolher. O backend confirma pelos bytes. */
export const ACCEPT: Record<Exclude<AttachmentKind, 'LINK'>, string> = {
  IMAGE: 'image/png,image/jpeg,image/webp,image/gif',
  VIDEO: 'video/mp4,video/webm,video/quicktime',
  FILE: '.pdf,.docx,.xlsx,.pptx,.odt,.ods,.odp,.zip,.txt,.csv',
};

const MAX: Record<Exclude<AttachmentKind, 'LINK'>, number> = {
  IMAGE: ATTACH_LIMITS.imageBytes, VIDEO: ATTACH_LIMITS.videoBytes, FILE: ATTACH_LIMITS.fileBytes,
};
const COUNT: Record<AttachmentKind, number> = {
  IMAGE: ATTACH_LIMITS.images, VIDEO: ATTACH_LIMITS.videos, FILE: ATTACH_LIMITS.files, LINK: ATTACH_LIMITS.links,
};
const NOUN: Record<AttachmentKind, [string, string]> = {
  IMAGE: ['imagem', 'imagens'], VIDEO: ['vídeo', 'vídeos'], FILE: ['ficheiro', 'ficheiros'], LINK: ['link', 'links'],
};

/** Um anexo no compositor: a escolha do aluno antes de a publicação existir. */
export interface AttachmentDraft {
  key: string;
  kind: AttachmentKind;
  name: string;
  size: number;
  /** 0 a 100 durante o envio. */
  progress: number;
  status: 'uploading' | 'done' | 'error';
  error?: string;
  /** Id devolvido pelo backend quando o envio acaba (ficheiros). */
  id?: number;
  /** O endereço normalizado (links). */
  url?: string;
  /** Miniatura local de uma imagem, enquanto não há publicação. */
  preview?: string;
}

/** «1,4 MB», «320 KB», «12 B». Vírgula decimal, como em português. */
export function formatSize(bytes: number | null | undefined): string {
  if (bytes == null || !Number.isFinite(bytes) || bytes < 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  const mb = bytes / (1024 * 1024);
  return `${(mb >= 10 ? Math.round(mb).toString() : mb.toFixed(1)).replace('.', ',')} MB`;
}

/** O tipo de anexo que um ficheiro escolhido naquele botão pode ser, pelo que o browser diz (só para o aviso rápido). */
export function kindOfFile(file: { type: string; name: string }): Exclude<AttachmentKind, 'LINK'> {
  if (file.type.startsWith('image/')) return 'IMAGE';
  if (file.type.startsWith('video/')) return 'VIDEO';
  return 'FILE';
}

/** O primeiro problema de um ficheiro antes de o enviar, ou null. */
export function fileProblem(file: { type: string; name: string; size: number }, kind: Exclude<AttachmentKind, 'LINK'>): string | null {
  if (file.size <= 0) return 'O ficheiro está vazio.';
  if (kind === 'IMAGE' && !file.type.startsWith('image/')) return 'Escolhe uma imagem (PNG, JPG, WEBP ou GIF).';
  if (kind === 'VIDEO' && !file.type.startsWith('video/')) return 'Escolhe um vídeo (MP4, MOV ou WebM).';
  if (file.size > MAX[kind]) return `${kind === 'IMAGE' ? 'A imagem' : kind === 'VIDEO' ? 'O vídeo' : 'O ficheiro'} deve ter no máximo ${formatSize(MAX[kind])}.`;
  return null;
}

/** Quantos de cada tipo já estão no compositor. */
export function countOf(drafts: AttachmentDraft[], kind: AttachmentKind): number {
  return drafts.filter((d) => d.kind === kind && d.status !== 'error').length;
}

/** Diz porque não cabe mais um anexo daquele tipo, ou null se cabe. */
export function fullReason(drafts: AttachmentDraft[], kind: AttachmentKind): string | null {
  const live = drafts.filter((d) => d.status !== 'error').length;
  if (live >= ATTACH_LIMITS.perPost) return `No máximo ${ATTACH_LIMITS.perPost} anexos por publicação.`;
  if (countOf(drafts, kind) >= COUNT[kind]) return `No máximo ${COUNT[kind]} ${NOUN[kind][1]} por publicação.`;
  return null;
}

/** Normaliza o que o aluno escreveu num link: sem http(s) acrescenta https://, e recusa o resto. Devolve o endereço e o domínio. */
export function normalizeLink(raw: string): { url: string; domain: string } | { error: string } {
  let value = raw.trim();
  if (!value) return { error: 'Escreve o endereço do link.' };
  if (/\s/.test(value)) return { error: 'O link não pode ter espaços.' };
  if (/^[a-z][a-z0-9+.-]*:/i.test(value) && !/^https?:\/\//i.test(value)) return { error: 'O link tem de começar por http:// ou https://.' };
  if (!/^https?:\/\//i.test(value)) value = `https://${value}`;
  if (value.length > ATTACH_LIMITS.link) return { error: `O link tem no máximo ${ATTACH_LIMITS.link} caracteres.` };
  let url: URL;
  try { url = new URL(value); } catch { return { error: 'Este endereço não parece um link.' }; }
  if (url.username || url.password) return { error: 'O link não pode levar nome de utilizador nem palavra-passe.' };
  const host = url.hostname.toLowerCase();
  if (!host.includes('.') || host === 'localhost' || host.startsWith('[')) return { error: 'O link tem de apontar para um site público.' };
  return { url: url.toString(), domain: host.replace(/^www\./, '') };
}

/** O que a publicação envia: os ids dos ficheiros já enviados e os links, pela ordem do compositor. */
export function attachmentPayload(drafts: AttachmentDraft[]): { attachmentIds: number[]; links: string[] } {
  const done = drafts.filter((d) => d.status === 'done');
  return {
    attachmentIds: done.filter((d) => d.kind !== 'LINK' && d.id != null).map((d) => d.id as number),
    links: done.filter((d) => d.kind === 'LINK' && d.url).map((d) => d.url as string),
  };
}

/** Há envios a meio: publicar agora deixaria um ficheiro de fora. */
export function isUploading(drafts: AttachmentDraft[]): boolean {
  return drafts.some((d) => d.status === 'uploading');
}

/** Onde o browser lê o ficheiro: a rota do aluno, que leva o pedido ao backend com a sessão. */
export function attachmentUrl(id: number): string {
  return `${BASE_PATH}/api/anexos/${id}`;
}

export interface AttachmentGroups { images: Attachment[]; videos: Attachment[]; files: Attachment[]; links: Attachment[] }

/** Separa por tipo, mantendo a ordem do autor. Ignora tipos que esta versão não conhece. */
export function groupAttachments(list: Attachment[] | null | undefined): AttachmentGroups {
  const out: AttachmentGroups = { images: [], videos: [], files: [], links: [] };
  for (const a of list ?? []) {
    if (a.kind === 'IMAGE') out.images.push(a);
    else if (a.kind === 'VIDEO') out.videos.push(a);
    else if (a.kind === 'FILE') out.files.push(a);
    else if (a.kind === 'LINK' && a.linkUrl && /^https?:\/\//i.test(a.linkUrl)) out.links.push(a);
  }
  return out;
}

/** A categoria visual de um ficheiro, pelo tipo que o backend detetou. */
export type FileIcon = 'pdf' | 'doc' | 'sheet' | 'slides' | 'zip' | 'text' | 'file';
export function fileIconOf(mime: string | null | undefined): FileIcon {
  const m = (mime ?? '').toLowerCase();
  if (m === 'application/pdf') return 'pdf';
  if (m.includes('wordprocessingml') || m === 'application/vnd.oasis.opendocument.text') return 'doc';
  if (m.includes('spreadsheetml') || m === 'application/vnd.oasis.opendocument.spreadsheet' || m === 'text/csv') return 'sheet';
  if (m.includes('presentationml') || m === 'application/vnd.oasis.opendocument.presentation') return 'slides';
  if (m === 'application/zip') return 'zip';
  if (m === 'text/plain') return 'text';
  return 'file';
}

export const FILE_ICON_LABEL: Record<FileIcon, string> = {
  pdf: 'PDF', doc: 'Documento', sheet: 'Folha de cálculo', slides: 'Apresentação', zip: 'Zip', text: 'Texto', file: 'Ficheiro',
};
