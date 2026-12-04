import Link from 'next/link';
import { ChevronRight, Search, X } from 'lucide-react';
import { ProvaRow } from '@/components/prova-row';
import { UserAvatar } from '@/components/user-avatar';
import { VerifiedBadge } from '@/components/verified-badge';
import { listFriends, listRequests, searchColleagues } from '@/lib/friends';
import { getProfile } from '@/lib/me';
import { getSchoolTeachers, searchSchools, type SchoolCard, type TeacherCard } from '@/lib/profiles';
import { getCatalog, getCatalogNames } from '@/lib/catalog';
import { EnunciadoFilters } from '@/components/enunciado-filters';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/states';
import { MIN_QUERY, isSearchable, matchesName, normalizeQuery, uniqueBy } from '@/lib/search-rules';

export const metadata = { title: 'Pesquisar · Kixi' };

/** Quantos enunciados por página na lista geral. */
const PAGE_SIZE = 10;

function one(raw: string | string[] | undefined): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return (value ?? '').trim();
}

function num(raw: string | string[] | undefined): number | null {
  const value = one(raw);
  if (!value) return null;
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

/** Quantas escolas se consultam à procura de professores com aquele nome. */
const SCHOOLS_FOR_TEACHERS = 5;

function Section({ title, empty, children, count, more }: { title: string; empty?: string; count: number; children: React.ReactNode; /** Em «Tudo»: leva ao separador completo deste grupo. */ more?: string }) {
  return (
    <section aria-label={title} className="grid grid-cols-[minmax(0,1fr)] gap-2.5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="m-0 text-[13px] font-bold tracking-[.04em] text-muted-foreground uppercase">{title}</h2>
        {more && <Link href={more} className="text-[13px] font-semibold text-primary no-underline hover:underline">Ver todos</Link>}
      </div>
      {count === 0 ? <p className="text-sm text-muted-foreground">{empty}</p> : <ul className="m-0 grid list-none grid-cols-[minmax(0,1fr)] gap-2 p-0">{children}</ul>}
    </section>
  );
}

function Row({ href, name, sub, photo, verified }: { href: string; name: string; sub?: string | null; photo?: string | null; verified?: boolean }) {
  return (
    <li>
      <Link href={href} className="flex items-center gap-3.5 rounded-2xl border bg-card px-3.5 py-3 text-foreground no-underline outline-none transition-colors hover:bg-secondary/60 focus-visible:ring-[3px] focus-visible:ring-ring/40">
        <UserAvatar name={name} src={photo} size={44} />
        <span className="grid min-w-0 flex-1">
          <span className="flex items-center gap-1 truncate font-bold">{name}{verified && <VerifiedBadge />}</span>
          {sub && <span className="truncate text-[13px] text-muted-foreground">{sub}</span>}
        </span>
        <ChevronRight aria-hidden className="size-[18px] shrink-0 text-muted-foreground" />
      </Link>
    </li>
  );
}

type Aba = 'tudo' | 'enunciados' | 'escolas' | 'pessoas';

/** Quantos resultados de cada grupo mostra «Tudo» antes de mandar para o separador completo. */
const PREVIEW = 3;

/**
 * Pesquisa e Explorar. Com pesquisa, «Tudo» agrupa os resultados; o separador «Enunciados» é a lista geral de enunciados de TODAS as escolas, com os
 * filtros de escola, ano, tipo e disciplina (a aba «Provas» é só da escola do aluno; kixi#674).
 *
 * Perfis: escolas, professores e alunos. As escolas vêm da pesquisa do servidor. Os
 * professores procuram-se pelo nome nas escolas encontradas e na tua. Os alunos são os colegas
 * que o servidor deixa pesquisar (nomes abreviados), porque não há pesquisa pública de alunos.
 */
export default async function PesquisaPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const q = normalizeQuery(sp.q);
  const abaRaw = Array.isArray(sp.aba) ? sp.aba[0] : sp.aba;
  const ready = isSearchable(q);
  // «Tudo» só existe com uma pesquisa válida; sem ela abre-se nos enunciados (a lista geral).
  const aba: Aba = abaRaw === 'escolas' || abaRaw === 'pessoas' || abaRaw === 'enunciados' ? abaRaw : ready ? 'tudo' : 'enunciados';

  // A pesquisa de colegas do servidor deixa de fora quem já é amigo ou tem um pedido em curso
  // (serve para convidar), por isso juntam-se essas ligações, filtradas pelo nome.
  const [profile, schoolsResult, found, friends, requests] = await Promise.all([
    getProfile(),
    searchSchools(q),
    ready ? searchColleagues(q) : Promise.resolve([]),
    ready ? listFriends() : Promise.resolve([]),
    ready ? listRequests() : Promise.resolve([]),
  ]);
  const students = uniqueBy(
    [...found, ...[...friends, ...requests].filter((f) => matchesName(q, f.displayName))],
    (s) => s.accountId,
  );
  const filtros = {
    subjectId: num(sp.disciplina),
    examType: one(sp.tipo),
    schoolYearId: num(sp.ano),
    institutionId: num(sp.escola),
  };
  const pagina = Math.max(0, (Number(one(sp.pagina)) || 1) - 1);
  const names = await getCatalogNames();
  // `scope: 'all'`: sem ele o servidor deixava a lista dentro da escola do aluno, que é o que a aba «Provas» faz.
  const catalogo = ready || aba === 'enunciados' || aba === 'tudo'
    ? await getCatalog({ q: ready ? q : '', ...filtros, scope: 'all', page: pagina, size: PAGE_SIZE }, names)
    : null;
  const enunciados = catalogo?.ok ? catalogo.items : [];
  const atual = catalogo?.ok ? catalogo.page + 1 : 1;
  const totalPaginas = catalogo?.ok ? catalogo.totalPages : 1;
  const hrefPagina = (n: number) => {
    const search = new URLSearchParams();
    search.set('aba', 'enunciados');
    if (q) search.set('q', q);
    if (filtros.subjectId) search.set('disciplina', String(filtros.subjectId));
    if (filtros.examType) search.set('tipo', filtros.examType);
    if (filtros.schoolYearId) search.set('ano', String(filtros.schoolYearId));
    if (filtros.institutionId) search.set('escola', String(filtros.institutionId));
    if (n > 1) search.set('pagina', String(n));
    return `/pesquisa?${search.toString()}`;
  };
  const schools: SchoolCard[] = schoolsResult.ok ? schoolsResult.data : [];
  const mySchoolId = profile.kind === 'ok' ? (profile.me.school?.id ?? null) : null;

  let teachers: TeacherCard[] = [];
  if (ready) {
    const ids = uniqueBy([...(mySchoolId ? [mySchoolId] : []), ...schools.map((s) => s.id)], (id) => id).slice(0, SCHOOLS_FOR_TEACHERS);
    const lists = await Promise.all(ids.map(async (id) => {
      const r = await getSchoolTeachers(id);
      return r.ok ? r.data : [];
    }));
    teachers = uniqueBy(lists.flat(), (t) => t.accountId ?? `t${t.id}`).filter((t) => t.accountId != null && matchesName(q, t.displayName));
  }

  const hrefAba = (id: Aba) => `/pesquisa?${new URLSearchParams({ ...(id === 'tudo' ? {} : { aba: id }), ...(q ? { q } : {}) }).toString()}`;
  const abas: [Aba, string][] = [...(ready ? [['tudo', 'Tudo'] as [Aba, string]] : []), ['enunciados', 'Enunciados'], ['escolas', 'Escolas'], ['pessoas', 'Pessoas']];
  const semResultados = ready && enunciados.length + schools.length + teachers.length + students.length === 0;
  const peopleCount = teachers.length + students.length;

  return (
    <div className="flex min-w-0 flex-col px-4 pb-28 md:px-0 md:pb-12">
      <h1 className="sr-only">Pesquisar</h1>
      {/* A barra é o herói da página e fica colada ao topo (por baixo do cabeçalho no telemóvel), com os âmbitos
          numa fila que desliza na horizontal. */}
      <div className="sticky top-14 z-10 -mx-4 grid grid-cols-[minmax(0,1fr)] gap-2.5 bg-background/95 px-4 pt-2 pb-3 backdrop-blur md:top-0 md:mx-0 md:px-0 md:pt-7">
        <form role="search" action="" className="flex items-center gap-2 rounded-full border border-transparent bg-secondary pr-2 pl-[18px] transition-colors focus-within:border-ring focus-within:bg-card focus-within:shadow-xs">
          <Search aria-hidden className="size-5 shrink-0 text-muted-foreground" />
          <label htmlFor="q" className="sr-only">Nome de uma escola, de um professor ou de um aluno, ou título de um enunciado</label>
          {aba !== 'tudo' && abaRaw && <input type="hidden" name="aba" value={aba} />}
          <input id="q" name="q" type="search" defaultValue={q} minLength={MIN_QUERY} enterKeyHint="search" autoComplete="off" placeholder="Provas, escolas, professores, alunos" className="h-14 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden" />
          {q && (
            <Link href={aba === 'tudo' ? '/pesquisa' : `/pesquisa?aba=${aba}`} aria-label="Limpar a pesquisa" className="grid size-9 shrink-0 place-items-center rounded-full text-muted-foreground no-underline hover:bg-border/60 hover:text-foreground">
              <X aria-hidden className="size-[18px]" />
            </Link>
          )}
          <button type="submit" className="sr-only">Pesquisar</button>
        </form>
        <nav role="tablist" aria-label="Tipo de resultado" className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:px-0 [&::-webkit-scrollbar]:hidden">
          {abas.map(([id, label]) => (
            <Link key={id} href={hrefAba(id)} replace role="tab" aria-selected={aba === id} className="flex h-10 shrink-0 items-center rounded-full border border-border bg-card px-4 text-sm font-bold text-muted-foreground no-underline transition-colors hover:bg-secondary aria-selected:border-primary aria-selected:bg-primary aria-selected:text-primary-foreground">{label}</Link>
          ))}
        </nav>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 pt-1">
        {q.length > 0 && !ready && <p className="text-sm text-muted-foreground">Escreve pelo menos {MIN_QUERY} letras.</p>}
        {!schoolsResult.ok && ready && <p role="alert" className="text-sm text-destructive">{schoolsResult.message}</p>}

        {aba === 'tudo' && (semResultados ? (
          <EmptyState title={`Nada para «${q}»`} message="Experimenta outro nome, ou só uma parte dele." />
        ) : (
          <>
            {enunciados.length > 0 && <Section title="Enunciados" count={enunciados.length} more={hrefAba('enunciados')}>{enunciados.slice(0, PREVIEW).map((e) => <li key={e.id}><ProvaRow item={e} action="Ver a prova" withSchool /></li>)}</Section>}
            {schools.length > 0 && <Section title="Escolas" count={schools.length} more={hrefAba('escolas')}>{schools.slice(0, PREVIEW).map((s) => <Row key={s.id} href={`/escola/${s.id}`} name={s.name} sub={s.code} photo={s.logo} verified={s.verified} />)}</Section>}
            {peopleCount > 0 && (
              <Section title="Pessoas" count={peopleCount} more={hrefAba('pessoas')}>
                {teachers.slice(0, PREVIEW).map((t) => <Row key={`p${t.accountId}`} href={`/u/${t.accountId}`} name={t.displayName} sub={t.specialty ?? 'Professor'} photo={t.photo} verified={t.verified} />)}
                {students.slice(0, PREVIEW).map((s) => <Row key={`a${s.accountId}`} href={`/u/${s.accountId}`} name={s.displayName} sub="Colega" />)}
              </Section>
            )}
          </>
        ))}

        {aba === 'enunciados' && (
          <>
            <EnunciadoFilters
              hidden={{ aba: 'enunciados', ...(q ? { q } : {}) }}
              values={{
                disciplina: filtros.subjectId ? String(filtros.subjectId) : '',
                tipo: filtros.examType,
                ano: filtros.schoolYearId ? String(filtros.schoolYearId) : '',
                escola: filtros.institutionId ? String(filtros.institutionId) : '',
              }}
              subjects={names.subjects}
              years={names.years}
              schools={names.schools}
            />
            {catalogo && !catalogo.ok && <p role="alert" className="text-sm text-destructive">Não foi possível carregar os enunciados. Verifica a ligação e tenta de novo.</p>}
            <Section title={ready ? 'Enunciados' : 'Enunciados de todas as escolas'} count={enunciados.length} empty="Nenhum enunciado encontrado.">
              {enunciados.map((e) => <li key={e.id}><ProvaRow item={e} action="Ver a prova" withSchool /></li>)}
            </Section>
            {totalPaginas > 1 && (
              <nav className="flex items-center justify-between text-sm" aria-label="Paginação">
                {atual > 1 ? <Button asChild variant="outline" size="sm"><Link prefetch={false} href={hrefPagina(atual - 1)}>Anteriores</Link></Button> : <span />}
                <span className="text-muted-foreground">Página {atual} de {totalPaginas}</span>
                {atual < totalPaginas ? <Button asChild variant="outline" size="sm"><Link prefetch={false} href={hrefPagina(atual + 1)}>Seguintes</Link></Button> : <span />}
              </nav>
            )}
          </>
        )}
        {ready && aba === 'escolas' && (
          <Section title="Escolas" count={schools.length} empty={`Nenhuma escola encontrada para «${q}».`}>
            {schools.map((s) => <Row key={s.id} href={`/escola/${s.id}`} name={s.name} sub={s.code} photo={s.logo} verified={s.verified} />)}
          </Section>
        )}
        {ready && aba === 'pessoas' && (
          <div className="grid gap-5">
            <Section title="Professores" count={teachers.length} empty={`Nenhum professor encontrado para «${q}».`}>
              {teachers.map((t) => <Row key={t.accountId} href={`/u/${t.accountId}`} name={t.displayName} sub={t.specialty} photo={t.photo} verified={t.verified} />)}
            </Section>
            <Section title="Alunos" count={students.length} empty={`Nenhum colega encontrado para «${q}».`}>
              {students.map((s) => <Row key={s.accountId} href={`/u/${s.accountId}`} name={s.displayName} sub="Colega" />)}
            </Section>
          </div>
        )}
        {!ready && (aba === 'escolas' || aba === 'pessoas') && (
          <EmptyState title={aba === 'escolas' ? 'Procura uma escola' : 'Procura um professor ou colega'} message={`Escreve pelo menos ${MIN_QUERY} letras na barra acima.`} />
        )}
      </div>
    </div>
  );
}
