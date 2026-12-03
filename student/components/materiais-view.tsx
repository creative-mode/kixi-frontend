import Link from 'next/link';
import { Download, ExternalLink, FileSpreadsheet, FileText, FileType2, Film, Image as ImageIcon, Music, Presentation } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { sinceLabel } from '@/lib/attempt-history';
import {
  averagePercent, fileKind, fileKindLabel, formatNumber, groupBySubject, hostOf, isPositive, kindLabel, scoreLabel, sizeLabel,
  type FileKind, type MyGrade, type MyMaterial,
} from '@/lib/classwork-rules';
import { cn } from '@/lib/utils';

const FILE_ICON: Record<FileKind, typeof FileText> = { pdf: FileText, doc: FileType2, folha: FileSpreadsheet, apresentacao: Presentation, imagem: ImageIcon, video: Film, audio: Music, texto: FileText };

/** Abas «Materiais» e «Notas»: ligações simples, o ecrã é do servidor. */
export function MateriaisTabs({ active, materials, grades }: { active: 'materiais' | 'notas'; materials: number; grades: number }) {
  const tab = (id: 'materiais' | 'notas', href: string, label: string, count: number) => (
    <Link key={id} href={href} role="tab" aria-selected={active === id} className="-mb-px flex items-center gap-2 border-b-2 border-transparent py-3 text-base font-bold text-muted-foreground no-underline aria-selected:border-primary aria-selected:text-foreground">
      {label}
      {count > 0 && <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground">{count}</span>}
    </Link>
  );
  return (
    <div role="tablist" aria-label="Secções do trabalho da turma" className="flex gap-7 border-b border-border">
      {tab('materiais', '/materiais', 'Materiais', materials)}
      {tab('notas', '/materiais?aba=notas', 'Notas', grades)}
    </div>
  );
}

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

function GradeRow({ grade }: { grade: MyGrade }) {
  const positive = isPositive(grade);
  const when = sinceLabel(grade.gradedAt);
  return (
    <li className="grid gap-2 rounded-2xl border border-border bg-card p-4" data-testid="nota">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="m-0 truncate text-base font-bold">{grade.title}</h3>
          <p className="m-0 text-[13px] text-muted-foreground">{kindLabel(grade.kind)}{grade.weight ? ` · peso ${formatNumber(grade.weight)} %` : ''}{when ? ` · ${when}` : ''}</p>
        </div>
        <span className={cn('shrink-0 rounded-xl px-3 py-1.5 text-lg font-extrabold tabular-nums', positive ? 'bg-success-soft text-success' : 'bg-danger-soft text-destructive')} aria-label={`Nota ${scoreLabel(grade.score, grade.maxScore)}`}>
          {scoreLabel(grade.score, grade.maxScore)}
        </span>
      </div>
      {grade.comment && <p className="m-0 rounded-lg bg-muted px-3 py-2 text-sm leading-relaxed">{grade.comment}</p>}
    </li>
  );
}

/** As notas por disciplina, com a média das cotações no cabeçalho. */
export function NotasList({ grades }: { grades: MyGrade[] }) {
  return (
    <div className="grid gap-6">
      {groupBySubject(grades, (g) => g.gradedAt).map((group) => {
        const avg = averagePercent(group.items);
        return (
          <section key={group.subjectId} aria-label={group.subjectName} className="grid gap-3">
            <div className="flex items-center justify-between gap-3">
              <h2 className="m-0 text-sm font-bold text-muted-foreground">{group.subjectName}</h2>
              {avg !== null && <Badge variant={avg >= 50 ? 'success' : 'destructive'}>Média {formatNumber(avg)} %</Badge>}
            </div>
            <ul className="m-0 grid list-none gap-3 p-0">{group.items.map((g) => <GradeRow key={g.id} grade={g} />)}</ul>
          </section>
        );
      })}
    </div>
  );
}
