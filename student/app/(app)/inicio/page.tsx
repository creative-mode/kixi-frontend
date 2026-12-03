import { FireEventOnce } from '@/components/analytics/fire-event-once';
import { RefreshError } from '@/components/refresh-error';
import { getProfile } from '@/lib/me';
import { loadAuthors } from '@/lib/feed';
import { getRecommended } from '@/lib/recommended';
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
  const authors = await loadAuthors(items.flatMap((i) => (i.post ? [i.post] : [])), me.accountId);

  return (
    <>
      <FireEventOnce param="matriculado" event="onboarding_completed" />
      <FireEventOnce param="novo" event="sign_up" />
      <InicioFeed
        myAccountId={me.accountId}
        classId={classId}
        items={items}
        authors={authors}
        hasMore={recommended.ok ? recommended.data.hasMore : false}
        error={recommended.ok ? null : 'Não foi possível carregar as sugestões. Verifica a ligação e tenta de novo.'}
        notice={<AvisoDestaque items={avisos} />}
      />
    </>
  );
}
