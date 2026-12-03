import { Download, ExternalLink, FileSpreadsheet, FileText, FileType2, Film, Image as ImageIcon, Music, Presentation } from 'lucide-react';
import { sinceLabel } from '@/lib/attempt-history';
import {
  fileKind, fileKindLabel, groupBySubject, hostOf, sizeLabel,
  type FileKind, type MyMaterial,
} from '@/lib/classwork-rules';

const FILE_ICON: Record<FileKind, typeof FileText> = { pdf: FileText, doc: FileType2, folha: FileSpreadsheet, apresentacao: Presentation, imagem: ImageIcon, video: Film, audio: Music, texto: FileText };

function MaterialCard({ material }: { material: MyMaterial }) {
  const when = sinceLabel(material.createdAt);
  return (
    <article className="grid gap-3 rounded-2xl border border-border bg-card p-4" data-testid="material">
      <header className="grid gap-1">
        <h3 className="m-0 text-base font-bold leading-snug">{material.title}</h3>
        <p className="m-0 text-[13px] text-muted-foreground">{material.authorName}{when ? ` · ${when}` : ''}</p>
      </header>
      {material.note && <p className="m-0 whitespace-pre-line text-[15px] leading-relaxed">{material.note}</p>}
      {(material.files.length > 0 || material.links.length > 0) && (
        <ul className="m-0 grid list-none gap-2 p-0">
          {material.files.map((file) => {
            const Icon = FILE_ICON[fileKind(file.mimeType)];
            return (
              <li key={file.id}>
                <a href={`/materiais/ficheiro/${file.id}`} download className="flex min-h-12 items-center gap-3 rounded-xl bg-muted px-3 py-2 text-foreground no-underline outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40">
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-card text-primary"><Icon className="size-5" aria-hidden="true" /></span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-semibold">{file.name}</span>
                    <span className="text-xs text-muted-foreground">{fileKindLabel(file.mimeType)} · {sizeLabel(file.size)}</span>
                  </span>
                  <Download className="size-4 shrink-0 text-muted-foreground" aria-label="Descarregar" />
                </a>
              </li>
            );
          })}
          {material.links.map((link) => (
            <li key={link.url}>
              <a href={link.url} target="_blank" rel="noopener noreferrer" className="flex min-h-12 items-center gap-3 rounded-xl bg-muted px-3 py-2 text-foreground no-underline outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-card text-primary"><ExternalLink className="size-5" aria-hidden="true" /></span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-semibold">{link.label ?? hostOf(link.url)}</span>
                  <span className="truncate text-xs text-muted-foreground">{hostOf(link.url)}</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}

/** Os materiais por disciplina, o mais recente primeiro. */
export function MateriaisList({ materials }: { materials: MyMaterial[] }) {
  return (
    <div className="grid gap-6">
      {groupBySubject(materials, (m) => m.createdAt).map((group) => (
        <section key={group.subjectId} aria-label={group.subjectName} className="grid gap-3">
          <h2 className="m-0 text-sm font-bold text-muted-foreground">{group.subjectName}</h2>
          {group.items.map((m) => <MaterialCard key={m.id} material={m} />)}
        </section>
      ))}
    </div>
  );
}
