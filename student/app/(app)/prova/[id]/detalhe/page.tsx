import { notFound, redirect } from 'next/navigation';
import { AlertTriangle } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { ErrorState } from '@/components/states';
import { StatementDetailView } from '@/components/statement-detail';
import { getStatementFull } from '@/lib/exam';
import { getStatementDetail } from '@/lib/statement-detail';
import { entrarUrl } from '@/lib/guard';
import { getCommunityStats, getSharedSolutions } from '@/lib/community';
import { getCatalogNames } from '@/lib/catalog';
import { getProfile } from '@/lib/me';
import { EnunciadoDaProva } from '@/components/enunciado-da-prova';

export const metadata = { title: 'Detalhe da prova · Kixi' };

/**
 * The detail behind `/prova/[id]`, which stays the exam room (#17).
 *
 * It lives under `(app)` so it inherits that layout's `Shell` and enrollment check —
 * this is a screen with navigation and a "Provas" breadcrumb, not the fullscreen room.
 * The exam room is deliberately outside the group: mid-exam there is no menu to escape
 * to. The two are different enough that sharing a layout would make one of them wrong.
 *
 * A second `requireStudent()` is therefore unnecessary: `(app)/layout.tsx` already
 * runs it before this file. What the proxy does not do is check the role, and that
 * check now happens upstream of here.
 */
/** The banner under the detail when the attempts could not be loaded. */
function HistoryUnavailable({ message }: { message: string }) {
  return (
    <div className="mx-auto w-full max-w-[760px] px-4 pb-10 md:px-7">
      <Alert variant="info">
        <AlertTriangle aria-hidden />
        <div>
          <AlertTitle>Não conseguimos ler o teu histórico</AlertTitle>
          <AlertDescription>
            As tentativas desta prova não apareceram, mas isso não quer dizer que não existam — só que não as conseguimos
            buscar agora. {message}
          </AlertDescription>
        </div>
      </Alert>
    </div>
  );
}

export default async function StatementDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const raw = (await params).id;
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) notFound();

  const result = await getStatementDetail(id);
  if (result.kind === 'unauthorized') redirect(await entrarUrl('session-expired'));
  if (result.kind === 'missing') notFound();

  // «Voltar» leva ao sítio de onde se descobre esta prova: as provas da escola, ou a lista geral (Pesquisa)
  // quando o enunciado é de outra escola ou o aluno não tem escola (kixi#674).
  const profile = await getProfile();
  const mySchool = profile.kind === 'ok' ? profile.me.school?.name?.trim() : undefined;
  const back = mySchool && result.kind !== 'unknown' && result.summary.school?.trim() === mySchool
    ? undefined
    : { href: '/pesquisa?aba=enunciados', label: 'Voltar aos enunciados' };

  // 403: o enunciado é de uma prova que ainda não terminou (kixi#659). A simulação e o treino dariam o mesmo 403, por
  // isso o botão de começar fica desativado em vez de levar a um erro (N6). A leitura é a mesma que a folha usa, em cache.
  const full = await getStatementFull(id, { cached: true });
  const embargoed = !full.ok && full.status === 403;

  if (result.kind === 'unknown') {
    return (
      <div className="mx-auto w-full max-w-[760px] p-4 md:p-7">
        <ErrorState title="Não conseguimos ler esta prova" message={result.message} />
      </div>
    );
  }

  // A prova leu-se, o histórico não. Mostramos o ecrã com o resumo e os modos, e
  // dizemos que o histórico não carregou — em vez de uma lista vazia, que o aluno
  // leria como «nunca fiz esta prova».
  if (result.kind === 'partial') {
    return (
      <>
        <StatementDetailView summary={result.summary} attempts={null} current={null} community={null} embargoed={embargoed} back={back} />
        <HistoryUnavailable message={result.message} />
        <EnunciadoDaProva statementId={id} />
      </>
    );
  }

  // A comunidade (#32/#119) só se pede com uma tentativa corrigida: sem nota própria
  // não há "tu vs. a média" para mostrar, e pedir ia gastar um round-trip em vão.
  const community = result.current?.label === 'corrected'
    ? await (async () => {
        const [stats, solutions, names] = await Promise.all([
          getCommunityStats(id),
          getSharedSolutions(id),
          getCatalogNames(),
        ]);
        return {
          stats: stats.ok ? stats.data : null,
          solutions: solutions.ok ? solutions.data.content : [],
          schools: names.schools,
          // 409: há uma sala desta prova por fechar. Não é "ainda sem dados", e o aluno
          // merece saber porquê (a comunidade abre quando as salas fecham).
          locked: !stats.ok && stats.status === 409,
        };
      })()
    : null;

  return (
    <>
      <StatementDetailView
        back={back}
        summary={result.summary} attempts={result.attempts} current={result.current} community={community} embargoed={embargoed}
      />
      <EnunciadoDaProva statementId={id} />
    </>
  );
}
