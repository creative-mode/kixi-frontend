import { Column, Page, PageHeader } from '@/components/page';
import { LinkSchoolCard } from '@/components/link-school-card';
import { RankingView } from '@/components/ranking-view';
import { getProfile } from '@/lib/me';
import { getLeaderboard, loadRankingVisibility } from '@/lib/ranking';

export const metadata = { title: 'Ranking · Kixi' };

/** Busca-se a aba Turma no servidor (a que abre por omissão); Escola é pedida
 *  do cliente ao mudar de aba, via lib/ranking-actions.ts. A preferência de
 *  visibilidade (#611) chega com a página para o interruptor não piscar.
 *
 *  O ranking compara alunos da mesma turma e escola, por isso uma conta sem vínculo à escola
 *  (o código de matrícula é opcional) vê o convite para se ligar em vez de um pedido que
 *  o backend não pode responder. Só o perfil confirmado sem turma o mostra: se o perfil não
 *  carregar, segue-se o caminho de sempre e o erro aparece no ranking. */
export default async function RankingPage() {
  const profile = await getProfile();
  if (profile.kind === 'ok' && !profile.me.currentClass) {
    return (
      <Page>
        <Column>
          <PageHeader title="Ranking" description="Compara a tua média com a da turma e da escola." />
          <LinkSchoolCard
            title="O ranking é da tua turma"
            message="Liga-te à tua escola com o código de matrícula para entrares no ranking da turma e da escola. As simulações que fizeres antes contam na mesma."
          />
        </Column>
      </Page>
    );
  }
  const [result, visibility] = await Promise.all([getLeaderboard('class'), loadRankingVisibility()]);
  return (
    <RankingView
      initial={result.ok ? result.data : null}
      error={result.ok ? null : result.message}
      initialVisibility={visibility.ok ? visibility.data : null}
    />
  );
}
