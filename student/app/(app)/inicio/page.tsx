import { FireEventOnce } from '@/components/analytics/fire-event-once';
import { RefreshError } from '@/components/refresh-error';
import { getProfile } from '@/lib/me';
import { getFeed, loadAuthors } from '@/lib/feed';
import { loadFirstConversations } from '@/lib/comments';
import { FEED_PAGE_SIZE } from '@/lib/feed-pagination';
import { InicioFeed } from './inicio-feed';

export const metadata = { title: 'Início · Kixi' };

/**
 * O início: o feed da turma na coluna central, a começar logo no compositor.
 * Os widgets estão na coluna da direita, global (ver `(app)/layout.tsx`).
 *
 * As salas de prova vivem em `/provas?aba=salas`. O feed social só se pede quando há turma: sem
 * vínculo à escola (o código de matrícula, opcional) não há `classId` para o `GET /feed/posts` exigir,
 * e pedir sem ele dava 400.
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

  const feed = classId ? await getFeed(classId, 1, FEED_PAGE_SIZE) : null;
  const posts = feed?.ok ? feed.data : [];
  const [authors, conversations] = await Promise.all([loadAuthors(posts, me.accountId), loadFirstConversations(posts)]);

  return (
    <>
      <FireEventOnce param="matriculado" event="onboarding_completed" />
      <FireEventOnce param="novo" event="sign_up" />
      <InicioFeed
        myAccountId={me.accountId}
        classId={classId}
        posts={posts}
        authors={authors}
        conversations={conversations}
        feedError={feed && !feed.ok ? feed.message : null}
      />
    </>
  );
}
