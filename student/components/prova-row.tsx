import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import type { CatalogItem } from '@/lib/catalog';

/** As duas letras do ícone da prova: «Matemática» → «Ma», «Língua Portuguesa» → «LP». */
export function initialsOf(text: string): string {
  const words = text.trim().split(/\s+/).filter((w) => w.length > 2 || /^[A-ZÀ-Ý]/.test(w));
  const letters = words.length > 1 ? words.slice(0, 2).map((w) => w[0]).join('') : (words[0] ?? text).slice(0, 2);
  return letters.charAt(0).toUpperCase() + letters.slice(1);
}

/** Tipo, disciplina e ano numa linha (e a escola, se pedida); o tipo cai se o título já o diz («Prova de Matemática»). */
export function metaOf(item: CatalogItem, withSchool = false): string {
  const kindInTitle = item.kind && item.title.toLowerCase().startsWith(item.kind.toLowerCase());
  return [kindInTitle ? null : item.kind, item.subject, item.year, withSchool ? item.school : null].filter(Boolean).join(' · ');
}

/** O estado do aluno nesta prova, numa pastilha; uma prova nova não leva nada (é o normal). */
function State({ item }: { item: CatalogItem }) {
  if (item.state === 'progress') return <Badge variant="warning" className="shrink-0">Em curso</Badge>;
  if (item.state === 'done') {
    return <Badge variant={item.correction ? 'warning' : 'success'} className="shrink-0">{item.score ?? item.correction ?? 'Feita'}</Badge>;
  }
  return null;
}

/** Uma prova da lista: ícone com a disciplina, título, uma linha de contexto e o estado. Abre o detalhe (#19), não a sala. */
export function ProvaRow({ item, action, withSchool = false }: { item: CatalogItem; /** O que o clique faz, para leitores de ecrã. */ action: string; withSchool?: boolean }) {
  return (
    <Link prefetch={false} href={`/prova/${item.id}/detalhe`} className="flex min-w-0 items-center gap-3.5 rounded-2xl border bg-card px-3.5 py-3 outline-none transition-colors hover:bg-secondary/60 focus-visible:ring-[3px] focus-visible:ring-ring/40">
      <span className="sr-only">{action}: </span>
      <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent text-[15px] font-extrabold text-accent-foreground">{initialsOf(item.subject ?? item.title)}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate leading-snug font-bold">{item.title}</span>
        <span className="block truncate text-[13px] text-muted-foreground">{metaOf(item, withSchool)}</span>
      </span>
      <State item={item} />
      <ChevronRight aria-hidden className="size-[18px] shrink-0 text-muted-foreground" />
    </Link>
  );
}
