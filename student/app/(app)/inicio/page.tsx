import { FireEventOnce } from '@/components/analytics/fire-event-once';
import { RefreshError } from '@/components/refresh-error';
import { InicioAbas, type InicioAba } from '@/components/inicio-abas';
import { LinkSchoolCard } from '@/components/link-school-card';
import { RecommendedFeed } from '@/components/recommended-feed';
import { getProfile } from '@/lib/me';
import { getFeed, loadAuthors } from '@/lib/feed';
import { getRecommended } from '@/lib/recommended';
import { loadFirstConversations } from '@/lib/comments';
import { FEED_PAGE_SIZE } from '@/lib/feed-pagination';
import { InicioFeed } from './inicio-feed';
import { AvisoDestaque } from '@/components/aviso-destaque';
import { getMyNotices } from '@/lib/notices';

export const metadata = { title: 'Início · Kixi' };

type Params = Promise<Record<string, string | string[] | undefined>>;

/**
 * O início. Com turma: duas abas, «Turma» (o feed da escola, a começar logo no compositor) e «Para ti»
 * (o feed recomendado). Sem turma: só o «Para ti», com um convite discreto para se ligar à escola no topo.
 * Os widgets estão na coluna da direita, global (ver `(app)/layout.tsx`).
 *
 * As salas de prova vivem em `/provas?aba=salas`. O feed da turma só se pede quando há turma: sem
 * vínculo à escola (o código de matrícula, opcional) não há `classId` para o `GET /feed/posts` exigir,
 * e pedir sem ele dava 400. O «Para ti» não precisa de turma: o servidor recomenda a qualquer conta.
 */
export default async function InicioPage({ searchParams }: { searchParams: Params }) {
  const params = await searchParams;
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
  const pedida = Array.isArray(params.feed) ? params.feed[0] : params.feed;
  // Sem turma não há outra aba: o «Para ti» é o início.
  const aba: InicioAba = !classId || pedida === 'para-ti' ? 'para-ti' : 'turma';

  // O aviso importante da escola: uma leitura barata; se falhar, o Início fica como estava.
  const avisos = await getMyNotices().then((r) => (r.ok ? r.data.items : []), () => []);

  const events = (
    <>
      <FireEventOnce param="matriculado" event="onboarding_completed" />
      <FireEventOnce param="novo" event="sign_up" />
    </>
  );

  if (aba === 'para-ti') {
    const recommended = await getRecommended(1);
    const items = recommended.ok ? recommended.data.items : [];
    const authors = await loadAuthors(items.flatMap((i) => (i.post ? [i.post] : [])), me.accountId);
    return (
      <>
        {events}
        <div className="flex min-w-0 flex-col gap-3.5 px-4 pt-3 pb-24 md:gap-5 md:px-0 md:pt-7 md:pb-10">
          <h1 className="sr-only">Início</h1>
          <AvisoDestaque items={avisos} />
          {classId ? (
            <InicioAbas aba={aba} />
          ) : (
            <LinkSchoolCard
              compact
              title="Liga-te à tua escola"
              message="Com o código de matrícula entras na tua turma e vês o feed, o ranking e as salas de prova. Entretanto, o Kixi sugere-te o que pode interessar."
            />
          )}
          <RecommendedFeed
            myAccountId={me.accountId}
            items={items}
            authors={authors}
            hasMore={recommended.ok ? recommended.data.hasMore : false}
            error={recommended.ok ? null : 'Não foi possível carregar as sugestões. Verifica a ligação e tenta de novo.'}
          />
        </div>
      </>
    );
  }

  const feed = await getFeed(classId!, 1, FEED_PAGE_SIZE);
  const posts = feed.ok ? feed.data : [];
  const [authors, conversations] = await Promise.all([loadAuthors(posts, me.accountId), loadFirstConversations(posts)]);

  return (
    <>
      {events}
      <InicioFeed
        myAccountId={me.accountId}
        classId={classId}
        posts={posts}
        authors={authors}
        conversations={conversations}
        feedError={!feed.ok ? feed.message : null}
        tabs={<InicioAbas aba={aba} />}
        notice={<AvisoDestaque items={avisos} />}
      />
    </>
  );
}
