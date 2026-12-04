import { Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { CatalogFilters } from '@/components/catalog-filters';

/** Copied from the manager's KINDS (lib/exam/schools.ts): examType is free text
 *  in the backend and the catalog matches case-insensitively, so the filter
 *  must offer exactly what the manager writes. Kept as a copy because the apps
 *  do not share imports. */
export const EXAM_TYPES = ['Trabalho prático', 'Teste', 'Prova', 'Exame'];

/**
 * Os filtros de enunciados, partilhados por «Provas» (só a escola do aluno, sem filtro de escola)
 * e por «Pesquisa» (todas as escolas, com o filtro de escola). É um formulário GET: os filtros vivem
 * no URL. `hidden` leva o que o URL já tem e não é um filtro (a aba, a pesquisa), para um filtro
 * aplicado não perder o contexto.
 *
 * `searchField` desenha o campo de texto (Provas); a Pesquisa já tem o seu, no topo da página.
 */
export function EnunciadoFilters({
  values,
  subjects,
  years,
  schools,
  hidden = {},
  searchField = false,
}: {
  values: Record<string, string>;
  subjects: { id: number; name: string }[];
  years: { id: number; label: string }[];
  /** Sem a lista, o filtro «Escola» não existe: na aba Provas todos os enunciados são da escola do aluno. */
  schools?: { id: number; name: string }[];
  hidden?: Record<string, string>;
  searchField?: boolean;
}) {
  return (
    <form method="get" className="grid gap-3">
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <CatalogFilters
        active={[values.disciplina, values.tipo, values.ano, schools ? values.escola : ''].filter(Boolean).length}
        lead={searchField ? (
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-4 size-[18px] -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              name="q"
              aria-label="Procurar enunciados"
              className="h-12 rounded-full border-transparent bg-secondary pl-11 text-base shadow-none"
              placeholder="Procurar enunciados"
              defaultValue={values.q ?? ''}
            />
          </div>
        ) : undefined}
      >
        <label className="grid min-w-36 flex-1 gap-1 text-xs font-semibold text-muted-foreground">
          Disciplina
          <NativeSelect name="disciplina" defaultValue={values.disciplina ?? ''} aria-label="Disciplina">
            <option value="">Todas</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </NativeSelect>
        </label>
        <label className="grid min-w-36 flex-1 gap-1 text-xs font-semibold text-muted-foreground">
          Tipo de prova
          <NativeSelect name="tipo" defaultValue={values.tipo ?? ''} aria-label="Tipo de prova">
            <option value="">Todos</option>
            {EXAM_TYPES.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </NativeSelect>
        </label>
        <label className="grid min-w-36 flex-1 gap-1 text-xs font-semibold text-muted-foreground">
          Ano letivo
          <NativeSelect name="ano" defaultValue={values.ano ?? ''} aria-label="Ano letivo">
            <option value="">Todos</option>
            {years.map((y) => (
              <option key={y.id} value={y.id}>{y.label}</option>
            ))}
          </NativeSelect>
        </label>
        {schools && (
          <label className="grid min-w-36 flex-1 gap-1 text-xs font-semibold text-muted-foreground">
            Escola
            <NativeSelect name="escola" defaultValue={values.escola ?? ''} aria-label="Escola">
              <option value="">Todas</option>
              {schools.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </NativeSelect>
          </label>
        )}
      </CatalogFilters>
      {/* Sem JavaScript os filtros não se aplicam ao mudar, por isso o botão fica nesse caso. */}
      <noscript>
        <Button type="submit" variant="outline" size="sm">
          Filtrar
        </Button>
      </noscript>
    </form>
  );
}
