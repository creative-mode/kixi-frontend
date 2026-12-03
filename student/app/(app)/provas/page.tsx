import Link from 'next/link';
import { Column, Page, PageHeader } from '@/components/page';
import { Badge } from '@/components/ui/badge';
import { ACTION_LABEL, VER_RESULTADO } from '@/components/ver-resultado';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EnunciadoFilters } from '@/components/enunciado-filters';
import { EmptyState } from '@/components/states';
import { RefreshError } from '@/components/refresh-error';
import { getCatalog, getCatalogNames, type CatalogItem, type ExamState } from '@/lib/catalog';
import { listInvitations } from '@/lib/exam-room';
import { hasLiveRoom, invitationsErrorOf, openRooms } from '@/lib/exam-room-rules';
import { SalasDeProva } from '@/components/salas-de-prova';
import { Calendario } from '@/components/calendario';
import { DonateLink } from '@/components/donate-link';
import { Ico } from '@/components/ui/ico';
import { appOrigin } from '@/lib/origin';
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

/** Cartão de doação (#762): a página que lista enunciados é o sítio natural para
 *  lembrar que também se pode dar um. O link sai para a landing, noutra app. */
function DonateCard({ href }: { href: string }) {
  return (
    <Card className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:gap-4">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-secondary text-primary">
        <Ico name="file" size={22} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-bold text-foreground">Tens um enunciado antigo?</p>
        <p className="text-sm text-muted-foreground">Doa-o ao Kixi e ajuda outros alunos a estudar.</p>
      </div>
      <Button asChild variant="outline" size="sm" className="shrink-0 self-start sm:self-auto">
        <DonateLink href={href} origem="provas">Doar um enunciado</DonateLink>
      </Button>
    </Card>
  );
}

function State({ item }: { item: CatalogItem }) {
  if (item.state === 'progress') {
    return (
      <div className="grid gap-1.5">
        <Badge variant="warning" className="justify-self-start">Em curso</Badge>
      </div>
    );
  }
  if (item.state === 'done') {
    return (
      <div className="grid gap-1.5">
        <Badge variant={item.correction ? 'warning' : 'success'} className="justify-self-start">
          Concluída{item.score ? ` · ${item.score}` : item.correction ? ` · ${item.correction}` : ''}
        </Badge>
      </div>
    );
  }
  return (
    <div className="grid gap-1.5">
      <Badge variant="info" className="justify-self-start">Nova</Badge>
    </div>
  );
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
  const item = (id: Aba, href: string, label: string) => (
    <Link
      key={id}
      href={href}
      aria-current={aba === id ? 'page' : undefined}
      className={`-mb-px flex min-h-11 items-center border-b-2 px-4 text-sm font-semibold transition-colors ${aba === id ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
    >
      {label}
    </Link>
  );
  return (
    <nav aria-label="Provas" className="flex gap-1 border-b">
      {item('enunciados', enunciados, 'Enunciados')}
      {item('salas', salas, // O mesmo número do ponto da barra («Provas»): as salas abertas, não todos os convites (10 contra 13).
      convites > 0 ? `Salas de prova (${convites} ${convites === 1 ? 'aberta' : 'abertas'})` : 'Salas de prova')}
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
  // #762: a landing é outra app; `appOrigin()` é a raiz do gateway (o mesmo padrão
  // do CookieBanner e do menu da conta). Sem origem configurada cai em `/doar`,
  // que é o que o `npm run dev` atrás do gateway serve.
  const donateHref = `${appOrigin() ?? ''}/doar`;

  if (!schoolLinked) {
    return (
      <Page variant="wide">
        <Column className="gap-5">
          <PageHeader title="Provas" description="Os enunciados e as salas de prova da tua escola." />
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
          <PageHeader title="Provas" description="Os enunciados e as salas de prova da tua escola." />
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
              action={<Button asChild variant="outline" size="sm"><DonateLink href={donateHref} origem="provas-empty">Doar um enunciado</DonateLink></Button>}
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
          <PageHeader title="Provas" description="Os enunciados e as salas de prova da tua escola." />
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
        <PageHeader title="Provas" description="Os enunciados e as salas de prova da tua escola." />

        {abas}

        <DonateCard href={donateHref} />

        <Calendario invitations={invitations} className="xl:hidden" />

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

        <Card className="gap-0 divide-y overflow-hidden py-0" aria-label="Enunciados disponíveis">
          {result.items.map((item) => (
            // The card opens the detail (#19), not the room: the three modes live
            // there, and going straight to the room would make them unreachable from
            // the list — which is exactly what the acceptance criterion asks for.
            <Link key={item.id} prefetch={false} href={`/prova/${item.id}/detalhe`} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 px-5 py-3.5 transition-colors hover:bg-secondary/60 sm:grid-cols-[minmax(0,1fr)_170px_136px]">
              <span className="sr-only">{actionOf(item.state)}: </span>
              <div className="min-w-0"><div className="leading-snug font-bold">{item.kind} · {item.title}</div><div className="mt-0.5 text-[13px] text-muted-foreground">{[item.school, item.year, item.subject].filter(Boolean).join(' · ')}</div></div>
              <div className="order-3 col-span-2 sm:order-none sm:col-span-1"><State item={item} /></div>
              <span className={`${ACTION_LABEL} px-btn inline-flex h-10 items-center justify-center px-4 text-sm font-semibold [--face:var(--card)] [--edge:var(--input)] [--txt:var(--foreground)]`}>{actionOf(item.state)}</span>
            </Link>
          ))}
          {result.items.length === 0 && (
            <EmptyState
              title="Nenhum enunciado da tua escola"
              message="Muda os filtros ou explora os enunciados de outras escolas em Pesquisa."
              action={<Button asChild variant="outline" size="sm"><DonateLink href={donateHref} origem="provas-empty">Doar um enunciado</DonateLink></Button>}
            />
          )}
        </Card>

        <p className="text-sm text-muted-foreground">
          Procuras provas de outras escolas?{' '}
          <Link href="/pesquisa?aba=enunciados" className="font-semibold text-primary hover:underline">Explora todos os enunciados</Link>
        </p>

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
