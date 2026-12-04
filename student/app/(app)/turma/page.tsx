import Link from 'next/link';
import { Plus } from 'lucide-react';
import { UserAvatar } from '@/components/user-avatar';
import { EmptyState, ErrorState } from '@/components/states';
import { MateriaisList } from '@/components/materiais-view';
import { RankingView } from '@/components/ranking-view';
import { getFeed, loadAuthors } from '@/lib/feed';
import { getProfile } from '@/lib/me';
import { sinceLabel } from '@/lib/attempt-history';
import { getMyMaterials } from '@/lib/classwork';
import { getLeaderboard, loadRankingVisibility } from '@/lib/ranking';
import { LinkSchoolCard } from '@/components/link-school-card';

export const metadata = { title: 'Turma · Kixi' };

const ABAS = [
  { id: 'duvidas', label: 'Dúvidas' },
  { id: 'medias', label: 'Médias' },
  { id: 'materiais', label: 'Materiais' },
] as const;
type Aba = (typeof ABAS)[number]['id'];

/**
 * A turma numa só página: Dúvidas, Médias (ranking) e Materiais são separadores da mesma rota, com o estado em
 * `?aba=`. Trocar de separador é uma navegação dentro da página (sem saltar para o topo) e as rotas antigas
 * (/ranking, /materiais) redirecionam para aqui. A barra de separadores cola-se ao topo e desliza na horizontal.
 */
export default async function TurmaPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const raw = Array.isArray(sp.aba) ? sp.aba[0] : sp.aba;
  const aba: Aba = ABAS.some((a) => a.id === raw) ? (raw as Aba) : 'duvidas';

  const profile = await getProfile();
  const me = profile.kind === 'ok' ? profile.me : null;
  const classId = me?.currentClass?.id ?? null;

  if (me && !classId) {
    return (
      <div className="flex min-w-0 flex-col gap-5 px-4 pt-3 pb-28 md:px-0 md:pt-7 md:pb-12">
        <h1 className="m-0 text-[28px] font-extrabold tracking-[-0.02em]">Turma</h1>
        <LinkSchoolCard
          title="A turma é da tua escola"
          message="Liga-te à tua escola com o código de matrícula para veres as dúvidas, as médias e os materiais da turma."
        />
      </div>
    );
  }

  let body: React.ReactNode;
  if (aba === 'duvidas') {
    const feed = classId ? await getFeed(classId, 1, 20) : null;
    const posts = feed?.ok ? feed.data : [];
    const authors = await loadAuthors(posts, me?.accountId ?? null);
    body = posts.length === 0 ? (
      <EmptyState title="Ainda não há dúvidas" message="Faz a primeira pergunta à tua turma." />
    ) : (
      <ul className="m-0 grid list-none gap-2 p-0">
        {posts.map((p) => {
          const a = authors[p.authorAccountId];
          const nome = a?.name ?? (p.authorAccountId === me?.accountId ? 'Tu' : 'Colega');
          const semResposta = p.commentCount === 0;
          return (
            <li key={p.id}>
              <Link href={`/discussao/${p.id}`} className="flex items-center gap-3.5 rounded-2xl border bg-card px-3.5 py-3 text-foreground no-underline outline-none transition-colors hover:bg-secondary/60 focus-visible:ring-[3px] focus-visible:ring-ring/40">
                <UserAvatar name={nome} src={a?.photo ?? null} size={40} />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="line-clamp-2 text-[15px] leading-snug font-semibold">{p.title || p.content}</span>
                  <span className={`truncate text-[13px] ${semResposta ? 'text-destructive' : 'text-muted-foreground'}`}>{nome} · {sinceLabel(p.createdAt) ?? ''} · {semResposta ? 'sem resposta' : `${p.commentCount} ${p.commentCount === 1 ? 'resposta' : 'respostas'}`}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    );
  } else if (aba === 'medias') {
    const [result, visibility] = await Promise.all([getLeaderboard('class'), loadRankingVisibility()]);
    body = (
      <RankingView
        initial={result.ok ? result.data : null}
        error={result.ok ? null : result.message}
        initialVisibility={visibility.ok ? visibility.data : null}
      />
    );
  } else {
    const materials = await getMyMaterials();
    body = !materials.ok ? <ErrorState title="Não foi possível carregar os materiais" message={materials.message} />
      : materials.data.length === 0 ? <EmptyState title="Ainda não há materiais" message="Os materiais que os professores partilharem aparecem aqui." />
      : <MateriaisList materials={materials.data} />;
  }

  return (
    <div className="flex min-w-0 flex-col px-4 pb-28 md:px-0 md:pb-12">
      <div className="flex items-center justify-between gap-3 pt-3 md:pt-7">
        <h1 className="m-0 truncate text-[28px] font-extrabold tracking-[-0.02em]">{me?.currentClass?.code ?? 'Turma'}</h1>
        <Link href="/publicar" aria-label="Fazer uma pergunta à turma" className="flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-bold text-primary-foreground no-underline">
          <Plus aria-hidden className="size-4" strokeWidth={2.4} />Nova pergunta
        </Link>
      </div>
      <div className="sticky top-14 z-10 -mx-4 bg-background/95 px-4 py-2.5 backdrop-blur md:top-0 md:mx-0 md:px-0">
        <div role="tablist" aria-label="Secções da turma" className="flex gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {ABAS.map((a) => (
            <Link key={a.id} href={a.id === 'duvidas' ? '/turma' : `/turma?aba=${a.id}`} scroll={false} replace role="tab" id={`aba-${a.id}`} aria-selected={aba === a.id} aria-controls="turma-painel" className="flex h-10 shrink-0 items-center rounded-full border border-border bg-card px-4 text-sm font-bold text-muted-foreground no-underline transition-colors hover:bg-secondary aria-selected:border-primary aria-selected:bg-primary aria-selected:text-primary-foreground">{a.label}</Link>
          ))}
        </div>
      </div>
      <div id="turma-painel" role="tabpanel" aria-labelledby={`aba-${aba}`} className="grid min-w-0 gap-3 pt-1">{body}</div>
    </div>
  );
}
