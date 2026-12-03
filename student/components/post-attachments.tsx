'use client';

import { useState } from 'react';
import { Download, ExternalLink, File as FileGeneric, FileArchive, FileSpreadsheet, FileText, Link2, Presentation, type LucideIcon } from 'lucide-react';
import { ImageLightbox } from '@/components/image-lightbox';
import { attachmentUrl, fileIconOf, FILE_ICON_LABEL, formatSize, groupAttachments, type Attachment, type FileIcon } from '@/lib/attachments';
import { imageAlt } from '@/lib/lightbox';
import { cn } from '@/lib/utils';

const ICON: Record<FileIcon, LucideIcon> = {
  pdf: FileText, doc: FileText, text: FileText, sheet: FileSpreadsheet, slides: Presentation, zip: FileArchive, file: FileGeneric,
};

/** Quantas imagens se veem na grelha; as outras ficam atrás do «+N» e abrem no lightbox. */
const GRID_MAX = 4;

function Images({ images }: { images: Attachment[] }) {
  const [openAt, setOpenAt] = useState<number | null>(null);
  const [opener, setOpener] = useState<HTMLElement | null>(null);
  const [failed, setFailed] = useState<Record<number, boolean>>({});
  const shown = images.slice(0, GRID_MAX);
  const extra = images.length - shown.length;
  const single = images.length === 1;
  return (
    <div className={cn('grid gap-1 overflow-hidden rounded-xl', single ? 'grid-cols-[minmax(0,1fr)]' : 'grid-cols-2')} data-attachments="images">
      {shown.map((image, i) => {
        const alt = imageAlt(image.name?.replace(/\.[^.]+$/, ''), 'Imagem da publicação');
        // Com 3 imagens a primeira ocupa a largura toda; as outras formas ficam em quadrado. Uma só imagem respeita a proporção (até uma altura máxima).
        const wide = single || (shown.length === 3 && i === 0);
        return (
          <button
            key={image.id}
            type="button"
            aria-label={`Ampliar imagem ${i + 1} de ${images.length}`}
            onClick={(event) => { setOpener(event.currentTarget); setOpenAt(i); }}
            className={cn(
              'group relative block cursor-zoom-in overflow-hidden bg-secondary outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset',
              wide ? 'col-span-2 aspect-[16/10] max-h-[420px]' : 'aspect-[4/3]',
            )}
          >
            {failed[image.id] ? (
              <span className="absolute inset-0 grid place-items-center p-3 text-center text-sm text-muted-foreground">Não foi possível carregar a imagem.</span>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={attachmentUrl(image.id)}
                alt={alt}
                loading="lazy"
                decoding="async"
                onError={() => setFailed((f) => ({ ...f, [image.id]: true }))}
                className="absolute inset-0 size-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
              />
            )}
            {extra > 0 && i === shown.length - 1 && (
              <span aria-hidden="true" className="absolute inset-0 grid place-items-center bg-black/55 text-2xl font-bold text-white">+{extra}</span>
            )}
          </button>
        );
      })}
      <ImageLightbox
        images={images.map((a) => ({ url: attachmentUrl(a.id), alt: imageAlt(a.name?.replace(/\.[^.]+$/, ''), 'Imagem da publicação') }))}
        index={openAt}
        onClose={() => setOpenAt(null)}
        returnFocusTo={opener}
      />
    </div>
  );
}

function Video({ video }: { video: Attachment }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <p className="rounded-xl border bg-secondary p-3 text-sm text-muted-foreground">Não foi possível carregar o vídeo.</p>;
  return (
    <figure className="m-0 overflow-hidden rounded-xl bg-black" data-attachments="video">
      {/* Player nativo: o browser traz os controlos, o teclado e o ecrã inteiro. `preload=metadata` não gasta dados até o aluno carregar em play. */}
      <video
        controls
        playsInline
        preload="metadata"
        src={attachmentUrl(video.id)}
        aria-label={video.name ?? 'Vídeo da publicação'}
        onError={() => setFailed(true)}
        className="block max-h-[420px] w-full"
      />
    </figure>
  );
}

function FileCard({ file }: { file: Attachment }) {
  const kind = fileIconOf(file.mimeType);
  const Icon = ICON[kind];
  const size = formatSize(file.sizeBytes);
  return (
    <a
      href={attachmentUrl(file.id)}
      download={file.name ?? undefined}
      className="group flex min-h-14 items-center gap-3 rounded-xl border bg-card px-3 py-2.5 text-card-foreground no-underline transition-colors hover:bg-secondary focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-lg bg-secondary text-primary group-hover:bg-background"><Icon className="size-5" /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{file.name ?? 'Ficheiro'}</span>
        <span className="block truncate text-xs text-muted-foreground">{[FILE_ICON_LABEL[kind], size].filter(Boolean).join(' · ')}</span>
      </span>
      <Download aria-label="Descarregar" className="size-4 shrink-0 text-muted-foreground group-hover:text-foreground" />
    </a>
  );
}

function LinkCard({ link }: { link: Attachment }) {
  const url = link.linkUrl ?? '';
  const readable = url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
  return (
    // Só se mostra o endereço: o servidor nunca vai buscar o conteúdo do link, por isso não há pré-visualização de terceiros.
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer nofollow ugc"
      className="group flex min-h-14 items-center gap-3 rounded-xl border bg-card px-3 py-2.5 text-card-foreground no-underline transition-colors hover:bg-secondary focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-lg bg-secondary text-primary group-hover:bg-background"><Link2 className="size-5" /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{link.domain ?? readable}</span>
        <span className="block truncate text-xs text-muted-foreground">{readable}</span>
      </span>
      <ExternalLink aria-label="Abre noutro separador" className="size-4 shrink-0 text-muted-foreground group-hover:text-foreground" />
    </a>
  );
}

/** Os anexos de uma publicação, depois do texto: imagens em grelha, vídeos, ficheiros e links. Sem anexos não desenha nada. */
export function PostAttachments({ attachments }: { attachments?: Attachment[] | null }) {
  const { images, videos, files, links } = groupAttachments(attachments);
  if (images.length + videos.length + files.length + links.length === 0) return null;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-2" data-post-attachments>
      {images.length > 0 && <Images images={images} />}
      {videos.map((v) => <Video key={v.id} video={v} />)}
      {files.length > 0 && <div className="grid grid-cols-[minmax(0,1fr)] gap-1.5">{files.map((f) => <FileCard key={f.id} file={f} />)}</div>}
      {links.length > 0 && <div className="grid grid-cols-[minmax(0,1fr)] gap-1.5">{links.map((l) => <LinkCard key={l.id} link={l} />)}</div>}
    </div>
  );
}
