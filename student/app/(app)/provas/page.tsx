import Link from 'next/link';
import { Column, Page, PageHeader } from '@/components/page';
import { ProvaRow } from '@/components/prova-row';
import { VER_RESULTADO } from '@/components/ver-resultado';
import { Button } from '@/components/ui/button';
import { EnunciadoFilters } from '@/components/enunciado-filters';
import { EmptyState } from '@/components/states';
import { RefreshError } from '@/components/refresh-error';
import { getCatalog, getCatalogNames, type ExamState } from '@/lib/catalog';
import { listInvitations } from '@/lib/exam-room';
import { hasLiveRoom, invitationsErrorOf, openRooms } from '@/lib/exam-room-rules';
import { SalasDeProva } from '@/components/salas-de-prova';
import { Calendario } from '@/components/calendario';
import { LinkSchoolCard } from '@/components/link-school-card';
import { getProfile } from '@/lib/me';

export const metadata = { title: 'Provas · Kixi' };

type Params = Promise<Record<string, string | string[] | undefined>>;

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

/**
 * The card's button label. It opens the detail (#19), not the room, so it cannot say
 * "Continuar": there is a choice of two modes in between and the label is the only
 * thing telling the student what a click will do.
 */
function actionOf(state: ExamState): string {
  return state === 'progress' ? 'Retomar' : state === 'done' ? VER_RESULTADO : 'Ver a prova';
}


type Aba = 'salas' | 'enunciados';

/** As duas abas da página: as salas de prova a que o professor convidou o aluno e os enunciados para simular.
 *  São ligações (a aba vive no URL), por isso funcionam sem JavaScript e o botão Voltar respeita-as. */
function Abas({ aba, salas, enunciados, convites }: { aba: Aba; salas: string; enunciados: string; convites: number }) {
  const item = (id: Aba, href: string, label: string, count = 0) => (
    <Link
      key={id}
      href={href}
      aria-current={aba === id ? 'page' : undefined}
      className={`flex h-10 flex-1 items-center justify-center rounded-full px-4 text-sm font-bold transition-colors ${aba === id ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground'}`}
    >
      {label}
      {count > 0 && <span className="ml-2 grid min-w-5 place-items-center rounded-full bg-primary px-1.5 text-[11px] leading-5 font-bold text-primary-foreground">{count}</span>}
    </Link>
  );
  return (
    <nav aria-label="Provas" className="flex gap-1 rounded-full bg-secondary p-1">
      {item('enunciados', enunciados, 'Enunciados')}
      {item('salas', salas, 'Salas de prova', // O mesmo número do ponto da barra («Provas»): as salas abertas, não todos os convites (10 contra 13).
      convites)}
    </nav>
  );
}

/** As provas da escola do aluno (`StatementCatalogController` com `scope=school`, kixi#674): paginadas e
 *  filtradas no backend, com os nomes lidos de /subjects e /school-years. Os filtros vivem no URL.
 *
 *  Esta página é só da escola a que o aluno está ligado: enunciados e salas. A lista de todas as escolas
 *  vive em Pesquisa (`/pesquisa?aba=enunciados`). Sem ligação à escola mostra o convite para se ligar,
 *  mas a entrada «Provas» continua na navegação — o treino livre (`/provas/montar`) é de qualquer aluno. */
export default async function Provas({ searchParams }: { searchParams: Params }) {
  const params = await searchParams;
  const filters = {
    q: one(params.q),
    subjectId: num(params.disciplina),
    examType: one(params.tipo),
    schoolYearId: num(params.ano),
  };
  const page = Math.max(0, (Number(one(params.pagina)) || 1) - 1);

  const [names, invResult, profile] = await Promise.all([getCatalogNames(), listInvitations(), getProfile()]);
  // Sem vínculo à escola só há simulações: o catálogo «da escola» e as salas são de quem está ligado.
  // `school` vem do vínculo à instituição; `currentClass` é a matrícula, que as salas exigem.
  const schoolLinked = profile.kind !== 'ok' || !!(profile.me.school || profile.me.currentClass);
  const linked = profile.kind !== 'ok' || !!profile.me.currentClass;
  const invitations = invResult.ok ? invResult.data : [];
  const invitationsError = invitationsErrorOf(invResult);
  // #795: quem tem uma prova a decorrer cai na aba das salas, que é por onde se entra.
  // O parâmetro manda sempre — quem pediu «Enunciados» não é levado para outra aba.
  const pedida = one(params.aba);
  const aba: Aba = pedida === 'salas' || pedida === 'enunciados'
    ? pedida
    : hasLiveRoom(invitations) ? 'salas' : 'enunciados';
  // `?aba=enunciados` explícito (#795 — code review): sem ele, quem tem uma sala a decorrer
  // nunca saía das Salas ao clicar em «Enunciados» — a omissão do parâmetro cai sempre no
  // valor por omissão, e esse é «Salas» enquanto `hasLiveRoom` for verdade.
  const abas = <Abas aba={aba} salas="/provas?aba=salas" enunciados="/provas?aba=enunciados" convites={openRooms(invitations).length} />;
  if (!schoolLinked) {
    return (
      <Page variant="wide">
        <Column className="gap-5">
          <PageHeader title="Provas" />
          <LinkSchoolCard
            title="As provas e salas são da tua escola"
            message="Liga-te à tua escola com o código de matrícula para veres os enunciados e as salas de prova dela. Sem ligação, podes explorar enunciados de todas as escolas e fazer simulações à vontade."
          >
            <div className="flex flex-wrap justify-center gap-2">
              <Button asChild variant="outline"><Link href="/pesquisa?aba=enunciados">Explorar enunciados</Link></Button>
              <Button asChild variant="outline"><Link href="/provas/montar">Montar um treino</Link></Button>
            </div>
          </LinkSchoolCard>
        </Column>
      </Page>
    );
  }

  if (aba === 'salas') {
    return (
      <Page variant="wide">
        <Column className="gap-5">
          <PageHeader title="Provas" />
          {abas}
          {!linked ? (
            <LinkSchoolCard
              title="As salas de prova são da tua escola"
              message="Para fazeres provas numa sala, liga-te à tua turma com o código de matrícula. Os enunciados da escola estão na outra aba e os de todas as escolas, em Pesquisa."
            />
          ) : invitations.length === 0 && !invitationsError ? (
            <EmptyState
              title="Ainda não tens salas de prova"
              message="Quando um professor te convidar para uma prova controlada, a sala aparece aqui."
             
            />
          ) : (
            <SalasDeProva invitations={invitations} invitationsError={invitationsError} origem="provas" />
          )}
        </Column>
      </Page>
    );
  }

  const result = await getCatalog({ ...filters, scope: 'school', page, size: PAGE_SIZE }, names);
  if (!result.ok) {
    return (
      <Page variant="wide">
        <Column className="gap-5">
          <PageHeader title="Provas" />
          {abas}
          <RefreshError
            title="Não foi possível carregar os enunciados"
            message="Verifica a ligação à internet e tenta de novo. As tuas simulações estão guardadas."
          />
        </Column>
      </Page>
    );
  }

  const href = (pagina: number) => {
    const search = new URLSearchParams();
    // `aba=enunciados` (#795 — code review): a mesma razão do campo oculto do formulário
    // acima — sem isto, paginar devolvia à aba errada a quem tem uma sala a decorrer.
    search.set('aba', 'enunciados');
    if (filters.q) search.set('q', filters.q);
    if (filters.subjectId) search.set('disciplina', String(filters.subjectId));
    if (filters.examType) search.set('tipo', filters.examType);
    if (filters.schoolYearId) search.set('ano', String(filters.schoolYearId));
    if (pagina > 1) search.set('pagina', String(pagina));
    return `/provas?${search.toString()}`;
  };

  const current = result.page + 1;

  return (
    <Page variant="wide">
      <Column className="gap-5">
        <PageHeader title="Provas" />

        {/* Este formulário só se desenha na aba dos enunciados; sem o `aba=enunciados`, submetê-lo
         *  perdia a aba e, para quem tem uma sala a decorrer, o valor por omissão passa a ser «Salas» —
         *  um filtro aplicado devolvia à aba errada (#795 — code review). */}
        <EnunciadoFilters
          searchField
          hidden={{ aba: 'enunciados' }}
          values={{
            q: filters.q,
            disciplina: filters.subjectId ? String(filters.subjectId) : '',
            tipo: filters.examType,
            ano: filters.schoolYearId ? String(filters.schoolYearId) : '',
          }}
          subjects={names.subjects}
          years={names.years}
        />

        {abas}

        <Calendario invitations={invitations} className="xl:hidden" />

        <section aria-label="Enunciados disponíveis" className="grid gap-2">
          {result.items.map((item) => (
            // The card opens the detail (#19), not the room: the three modes live
            // there, and going straight to the room would make them unreachable from
            // the list — which is exactly what the acceptance criterion asks for.
            <ProvaRow key={item.id} item={item} action={actionOf(item.state)} />
          ))}
        </section>
        {result.items.length === 0 && (
          <EmptyState
            title="Nenhum enunciado da tua escola"
            message="Muda os filtros ou procura em Explorar, onde estão os de todas as escolas."
            action={<Button asChild variant="outline" size="sm"><Link href="/pesquisa?aba=enunciados">Explorar enunciados</Link></Button>}
          />
        )}

        {result.totalPages > 1 ? (
          <nav className="flex items-center justify-between text-sm" aria-label="Paginação">
            {current > 1 ? (
              <Button asChild variant="outline" size="sm"><Link prefetch={false} href={href(current - 1)}>Anteriores</Link></Button>
            ) : <span />}
            <span className="text-muted-foreground">Página {current} de {result.totalPages} · {result.totalElements} enunciados</span>
            {current < result.totalPages ? (
              <Button asChild variant="outline" size="sm"><Link prefetch={false} href={href(current + 1)}>Seguintes</Link></Button>
            ) : <span />}
          </nav>
        ) : null}
      </Column>
    </Page>
  );
}
