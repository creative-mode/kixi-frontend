import { FireEventOnce } from '@/components/analytics/fire-event-once';
import { RefreshError } from '@/components/refresh-error';
import { getProfile } from '@/lib/me';
import { getFeed, loadAuthors } from '@/lib/feed';
import { loadFirstConversations } from '@/lib/comments';
import { FEED_PAGE_SIZE } from '@/lib/feed-pagination';
import { getRecommended, type RecommendedItem } from '@/lib/recommended';
import { mixFeeds } from '@/lib/recommended-rules';
import { InicioFeed } from './inicio-feed';
import { AvisoDestaque } from '@/components/aviso-destaque';
import { getMyNotices } from '@/lib/notices';

export const metadata = { title: 'Início · Kixi' };

/**
 * O início: um só feed, o «Para ti» (publicações dos colegas e de outros alunos misturadas com enunciados sugeridos pelo
 * algoritmo), com o compositor no topo para quem tem turma. A turma tem a sua secção (Turma), não uma aba aqui.
 * As salas de prova vivem em `/provas?aba=salas`. O «Para ti» não precisa de turma: o servidor recomenda a qualquer conta.
 */
export default async function InicioPage() {
  const profile = await getProfile();
  // Sem o perfil não há turma nem feed. Antes devolvia-se `null` e o aluno ficava com a página em
  // branco quando o servidor caía; agora vê o motivo e pode tentar de novo (#350).
  if (profile.kind !== 'ok') {
    return (
      <>
        <FireEventOnce param="matriculado" event="onboarding_completed" />
        <FireEventOnce param="novo" event="sign_up" />
        <RefreshError
          title="Não foi possível carregar o teu início"
          message="O servidor não respondeu a tempo. Tenta de novo — se continuar, fala com o teu professor."
        />
      </>
    );
  }
  const me = profile.me;
  const classId = me.currentClass?.id ?? null;

  // O aviso importante da escola: uma leitura barata; se falhar, o Início fica como estava.
  const avisos = await getMyNotices().then((r) => (r.ok ? r.data.items : []), () => []);

  // Um só feed: o «Para ti» mistura as publicações da turma, as de outros alunos e enunciados sugeridos.
  const recommended = await getRecommended(1);
  const items = recommended.ok ? recommended.data.items : [];
  // O servidor nunca recomenda as publicações do próprio aluno e não garante as mais recentes da turma: a primeira
  // página do feed da turma junta-se ao «Para ti» (as do aluno no topo, as dos colegas intercaladas).
  const classFeed = classId ? await getFeed(classId, 1, FEED_PAGE_SIZE) : null;
  const classPosts = classFeed?.ok ? classFeed.data : [];
  const [authors, conversations] = await Promise.all([
    loadAuthors([...items.flatMap((i) => (i.post ? [i.post] : [])), ...classPosts], me.accountId),
    loadFirstConversations(classPosts),
  ]);
  const mixed = mixFeeds(
    items,
    classPosts.map((post): RecommendedItem => ({ kind: 'post', reason: '', canComment: true, post, statement: null })),
    me.accountId,
  );

  return (
    <>
      <FireEventOnce param="matriculado" event="onboarding_completed" />
      <FireEventOnce param="novo" event="sign_up" />
      <InicioFeed
        myAccountId={me.accountId}
        classId={classId}
        items={mixed}
        authors={authors}
        conversations={conversations}
        hasMore={recommended.ok ? recommended.data.hasMore : false}
        error={recommended.ok ? null : 'Não foi possível carregar as sugestões. Verifica a ligação e tenta de novo.'}
        notice={<AvisoDestaque items={avisos} />}
      />
    </>
  );
}
