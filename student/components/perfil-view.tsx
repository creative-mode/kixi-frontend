'use client';

import { useCallback, useState } from 'react';
import { Ico, type IcoName } from '@/components/ui/ico';
import { Pencil } from 'lucide-react';
import { Progress } from '@/components/ui/progress';
import { Button } from '@/components/ui/button';
import { levelProgress } from '@/lib/gamification-rules';
import { UserAvatar } from '@/components/user-avatar';
import { CountUp } from '@/components/count-up';
import { Experience } from '@/components/experience';
import type { ExperienceEntry } from '@/lib/experience-rules';
import { sairAction } from '@/lib/auth-actions';
import { PostCard } from '@/components/post-card';
import { RankingVisibility } from '@/components/ranking-visibility';
import { VisibilityPicker } from '@/components/visibility-picker';
import { BlockedPeople } from '@/components/blocked-people';
import type { BlockedPerson } from '@/lib/moderation';
import type { Visibility } from '@/lib/profiles';
import { ProfileEditor } from '@/components/profile-editor';
import { Badge as Pastilha } from '@/components/ui/badge';
import Link from 'next/link';
import { RefreshError } from '@/components/refresh-error';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { track } from '@/lib/analytics';
import { contextLine, fullName, photoUrl } from '@/lib/profile';
import { setReduceMotion, useReduceMotion } from '@/lib/motion';
import { formatAverage } from '@/lib/ranking-rules';
import type { VisibilityPreferences } from '@/lib/ranking-rules';
import { shortTitle, type ProfileTab } from '@/lib/social-rules';
import type { Performance } from '@/lib/performance-rules';
import type { CatalogItem } from '@/lib/catalog';
import type { FeedPost } from '@/lib/feed';
import type { Badge, Stats } from '@/lib/stats';
import type { Me } from '@/lib/types';


/** Estado vazio leve: um ícone, uma frase só. */
function Vazio({ icon, children }: { icon: IcoName; children: React.ReactNode }) {
  return (
    <div className="grid justify-items-center gap-2.5 rounded-2xl border border-dashed px-5 py-8 text-center">
      <span className="grid size-12 place-items-center rounded-full bg-accent text-accent-foreground"><Ico name={icon} size={22} /></span>
      <p className="m-0 max-w-[30ch] text-sm text-muted-foreground">{children}</p>
    </div>
  );
}

/** Um número grande com a legenda por baixo. */
function Numero({ icon, value, label, tone = 'text-primary' }: { icon: IcoName; value: React.ReactNode; label: string; tone?: string }) {
  return (
    <div className="grid justify-items-center gap-0.5 rounded-2xl bg-secondary px-2 py-3.5 text-center">
      <Ico name={icon} filled size={18} className={tone} aria-hidden />
      <strong className="text-2xl leading-none font-extrabold tracking-tight tabular-nums">{value}</strong>
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
    </div>
  );
}

/** Um grupo de linhas das definições: cartão com linhas separadas por filetes. */
function Grupo({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section aria-label={titulo} className="mt-6 first:mt-0">
      <h2 className="m-0 mb-2 px-1 text-xs font-bold tracking-[.06em] text-muted-foreground uppercase">{titulo}</h2>
      <div className="divide-y overflow-hidden rounded-2xl border bg-card px-4">{children}</div>
    </section>
  );
}

const linha = 'flex min-h-14 items-center gap-3 py-2 text-[15px] text-foreground no-underline outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40';

/** O anel de progresso do nível à volta da foto. */
function AnelDeNivel({ pct, children }: { pct: number; children: React.ReactNode }) {
  const r = 58;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative size-[132px]">
      <svg viewBox="0 0 132 132" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx="66" cy="66" r={r} fill="none" strokeWidth="5" className="stroke-border" />
        <circle cx="66" cy="66" r={r} fill="none" strokeWidth="5" strokeLinecap="round" className="stroke-primary transition-[stroke-dashoffset] duration-700 motion-reduce:transition-none" strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} />
      </svg>
      <div className="absolute inset-[9px] overflow-hidden rounded-full border-4 border-card bg-card">{children}</div>
    </div>
  );
}

/** O centro do perfil: cabeçalho, últimas simulações, sequência de estudo e separadores. */
export function PerfilView({
  landingOrigin,
  me,
  stats,
  badges,
  history,
  performance,
  classId,
  posts,
  feedError,
  initialTab = 'Publicações',
  startEditing = false,
  visibility = 'school',
  rankingVisibility = null,
  experience = [],
  blockedPeople = [],
  blockedError = null,
}: {
  landingOrigin: string | null;
  experience?: ExperienceEntry[];
  /** As pessoas que bloqueei (kixi#656), para a lista das definições. */
  blockedPeople?: BlockedPerson[];
  blockedError?: string | null;
  me: Me;
  visibility?: Visibility;
  rankingVisibility?: VisibilityPreferences | null;
  stats: Stats | null;
  badges: Badge[];
  history: CatalogItem[];
  performance: Performance;
  classId: number | null;
  /** As publicações da própria conta, da turma onde está matriculado. */
  posts: FeedPost[];
  feedError?: string | null;
  initialTab?: ProfileTab;
  startEditing?: boolean;
}) {
  const [editing, setEditing] = useState(startEditing);
  const [tab, setTab] = useState<ProfileTab>(initialTab);
  const reduceMotion = useReduceMotion();
  const close = useCallback(() => setEditing(false), []);

  const name = fullName(me) || 'Aluno';
  const context = contextLine(me);
  const recent = performance.activity.slice(0, 3);
  const [aberta, setAberta] = useState<string | null>(null);

  const lbl = 'm-0 mb-3 text-xs font-bold tracking-[.06em] text-muted-foreground uppercase';
  const mut = 'text-sm text-muted-foreground';
  const tabs: ProfileTab[] = ['Publicações', 'Experiência', 'Conquistas', 'Definições'];
  const pct = stats ? levelProgress(stats.xp, stats.level) : 0;
  const medalha = badges.find((b) => b.code === aberta);

  return (
    <div className="mx-auto flex w-full flex-col pb-28 md:max-w-[728px] md:self-center md:pb-12">
      <div aria-hidden className="relative h-32 w-full overflow-hidden rounded-b-3xl bg-gradient-to-br from-accent via-secondary to-accent md:h-40">
        <svg className="absolute inset-0 size-full text-primary/10" fill="currentColor"><circle cx="86%" cy="30%" r="64" /><circle cx="70%" cy="95%" r="40" /><circle cx="8%" cy="20%" r="30" /></svg>
      </div>

      <div className="relative -mt-[66px] flex flex-col items-center px-4">
        <AnelDeNivel pct={pct}><UserAvatar name={name} src={photoUrl(me)} size={114} /></AnelDeNivel>
        {stats && <span className="-mt-3 inline-flex h-7 items-center gap-1 rounded-full bg-primary px-3 text-xs font-bold text-primary-foreground ring-4 ring-card">Nível {stats.level}</span>}
        <h1 className="m-0 mt-2.5 text-center text-[26px] leading-tight font-extrabold tracking-[-0.02em]">{name}</h1>
        <span className={`${mut} mt-1 text-center`}>{context || 'Ainda sem escola'}</span>
        <Button type="button" variant="outline" aria-label="Editar perfil" onClick={() => setEditing(true)} className="mt-3 h-11 rounded-full px-5">
          <Pencil aria-hidden />Editar
        </Button>
      </div>

      {stats && (
        <section aria-label="Os teus números" className="mt-5 px-4">
          <div className="grid grid-cols-3 gap-2.5">
            <Numero icon="trophy" tone="text-primary" value={<CountUp value={String(stats.xp)} />} label="XP" />
            <Numero icon="flame" tone="text-destructive" value={stats.streak} label={stats.streak === 1 ? 'dia seguido' : 'dias seguidos'} />
            <Numero icon="file" tone="text-info" value={history.length} label={history.length === 1 ? 'prova' : 'provas'} />
          </div>
          <div className="mt-3 flex items-center gap-3">
            <Progress value={pct} aria-label={`Progresso para o nível ${stats.level + 1}`} className="h-2 flex-1" />
            <span className="shrink-0 text-xs font-medium text-muted-foreground tabular-nums">{Math.round(pct)}/100 · nível {stats.level + 1}</span>
          </div>
        </section>
      )}

      {editing && <div className="mt-6 w-full px-4"><ProfileEditor me={me} onDone={close} /></div>}

      {recent.length > 0 && (
        <section className="mt-7 w-full px-4">
          <h2 className={lbl}>Últimas simulações</h2>
          <ul aria-label="Últimas simulações" className="m-0 grid list-none grid-cols-3 gap-2.5 p-0">
            {recent.map((a) => (
              <li key={a.id} className="min-w-0">
                <Link prefetch={false} href={`/resultado?prova=${a.id}`} className="flex h-full min-h-11 flex-col gap-2 rounded-2xl border bg-card px-3 py-3 text-foreground no-underline transition-colors hover:bg-secondary focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none">
                  <span className="inline-flex h-7 w-fit items-center rounded-full bg-accent px-2.5 text-sm font-bold text-accent-foreground tabular-nums">{a.notaDoMotor ? 'Corrigida' : formatAverage(a.score)}</span>
                  <span className="line-clamp-2 text-[13px] leading-snug text-muted-foreground">{shortTitle(a.title, 32)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div role="tablist" aria-label="Perfil" className="mt-6 flex w-full gap-1 overflow-x-auto border-b px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {tabs.map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`relative h-12 shrink-0 whitespace-nowrap rounded-t-xl border-0 bg-transparent px-4 text-[15px] outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/40 md:flex-1 ${tab === t ? 'font-bold text-primary' : 'font-semibold text-muted-foreground hover:bg-secondary hover:text-foreground'}`}
          >
            {t}
            {tab === t && <span aria-hidden="true" className="absolute inset-x-3 -bottom-px h-[3px] rounded-full bg-primary" />}
          </button>
        ))}
      </div>

      <div role="tabpanel" aria-label={tab} className="mt-6 w-full px-4">
        {tab === 'Publicações' && (
          <section aria-label="Publicações" className="flex flex-col">
            {feedError ? (
              <RefreshError title="Não foi possível carregar as publicações" message={feedError} />
            ) : !classId ? (
              <Vazio icon="school">Matricula-te para publicares na tua turma.</Vazio>
            ) : posts.length === 0 ? (
              <Vazio icon="chat">Ainda não publicaste nada.</Vazio>
            ) : (
              posts.map((p) => <PostCard key={p.id} post={p} myAccountId={me.accountId} myName={name} myPhoto={me.photo} />)
            )}
            {classId && <Link href="/publicar" className="mt-3 flex h-11 items-center justify-center rounded-xl bg-primary text-[15px] font-bold text-primary-foreground no-underline focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none">Nova publicação</Link>}
          </section>
        )}

        {tab === 'Conquistas' && (
          <section aria-label="Conquistas">
            <h2 className={lbl}>Medalhas</h2>
            {badges.length === 0 ? (
              <Vazio icon="award">Termina uma simulação para ganhares a primeira medalha.</Vazio>
            ) : (
              <>
                <ul className="m-0 grid list-none grid-cols-3 gap-2.5 p-0 sm:grid-cols-4">
                  {badges.map((b) => (
                    <li key={b.code}>
                      <button type="button" aria-pressed={aberta === b.code} onClick={() => setAberta(aberta === b.code ? null : b.code)} className={`grid min-h-[104px] w-full justify-items-center content-start gap-2 rounded-2xl border px-2 py-3 text-center outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/40 ${aberta === b.code ? 'border-primary bg-accent' : 'bg-card hover:bg-secondary'}`}>
                        <span className="grid size-12 place-items-center rounded-full bg-accent text-primary"><Ico name="award" filled size={24} /></span>
                        <span className="line-clamp-2 text-[13px] leading-tight font-semibold">{b.name}</span>
                      </button>
                    </li>
                  ))}
                </ul>
                <p role="status" className={`${mut} mt-3 min-h-5 text-center`}>{medalha ? `${medalha.name}: ${medalha.description}` : 'Toca numa medalha para veres como a ganhaste.'}</p>
              </>
            )}

            <h2 className={`${lbl} mt-7`}>Domínio por prova</h2>
            {performance.mastery.length === 0 ? (
              <Vazio icon="check">Entrega uma prova para veres o teu domínio.</Vazio>
            ) : (
              <ul className="m-0 grid list-none gap-3.5 p-0">
                {performance.mastery.map((t) => (
                  <li key={t.id}>
                    <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm"><span className="min-w-0 truncate">{t.label}</span><b className="tabular-nums">{Math.round(t.value)}%</b></div>
                    <Progress value={Math.min(100, Math.max(0, t.value))} aria-label={`${t.label}: ${Math.round(t.value)}%`} />
                  </li>
                ))}
              </ul>
            )}

            <h2 className={`${lbl} mt-7`}>Histórico</h2>
            {history.length === 0 ? (
              <Vazio icon="file">As provas que terminares aparecem aqui, com a nota.</Vazio>
            ) : (
              <ul className="m-0 list-none divide-y overflow-hidden rounded-2xl border bg-card p-0 px-4">
                {history.map((item) => (
                  <li key={item.id} className="flex min-h-14 items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0"><strong className="block truncate text-[15px]">{item.kind} · {item.title}</strong><span className="block truncate text-[13px] text-muted-foreground">{[item.subject, item.school].filter(Boolean).join(' · ')}</span></div>
                    <span className="inline-flex h-7 shrink-0 items-center rounded-full bg-accent px-3 text-[13px] font-bold text-accent-foreground tabular-nums">{item.score ?? item.correction ?? '—'}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {tab === 'Experiência' && (
          <section aria-label="Experiência">
            <Experience entries={experience} teacher={false} own />
          </section>
        )}

        {tab === 'Definições' && (
          <section aria-label="Definições">
            <Grupo titulo="Aparência e provas">
              <div className="flex min-h-14 items-center justify-between gap-4 py-2">
                <Label htmlFor="def-motion" className="flex cursor-pointer items-center gap-3 text-[15px] font-normal"><Ico name="settings" size={20} className="text-muted-foreground" aria-hidden />Reduzir movimento</Label>
                <Switch id="def-motion" checked={reduceMotion} onCheckedChange={setReduceMotion} />
              </div>
              {/* Issue #107: o tempo extra é uma decisão da escola, não uma preferência de interface: é estado, não interruptor. */}
              <div className="flex min-h-14 items-center justify-between gap-4 py-2">
                <span className="flex items-center gap-3 text-[15px]"><Ico name="clock" size={20} className="text-muted-foreground" aria-hidden /><span className="grid leading-snug"><span>+25% de tempo nas provas</span><span className="text-xs text-muted-foreground">Definido pela escola</span></span></span>
                <Pastilha variant={me.accessibility_extra_time ? 'success' : 'secondary'}>{me.accessibility_extra_time ? 'Ativo' : 'Inativo'}</Pastilha>
              </div>
            </Grupo>
            <Grupo titulo="Privacidade">
              {/* #800: um interruptor só, mas o #611 guarda a resposta por âmbito. */}
              <RankingVisibility initial={rankingVisibility} compact />
              <VisibilityPicker initial={visibility} />
              <BlockedPeople initial={blockedPeople} loadError={blockedError} />
            </Grupo>
            <Grupo titulo="Conta">
              {/* #802: o caminho antigo também conta, para comparar com a entrada nova do menu. */}
              <Link href="/pautas" onClick={() => track('pautas_aberta', { origem: 'perfil' })} className={linha}><Ico name="file" size={20} className="text-muted-foreground" aria-hidden /><span className="flex-1">As minhas pautas</span><Ico name="chevron" size={18} className="text-muted-foreground" aria-hidden /></Link>
              <a href={`${landingOrigin ?? ''}/privacidade`} className={linha}><Ico name="lock" size={20} className="text-muted-foreground" aria-hidden /><span className="flex-1">Privacidade</span><Ico name="chevron" size={18} className="text-muted-foreground" aria-hidden /></a>
              <a href={`${landingOrigin ?? ''}/cookies`} className={linha}><Ico name="bookmark" size={20} className="text-muted-foreground" aria-hidden /><span className="flex-1">Cookies</span><Ico name="chevron" size={18} className="text-muted-foreground" aria-hidden /></a>
            </Grupo>
            <form action={sairAction} className="mt-6">
              <button type="submit" className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border-[1.5px] bg-card text-[15px] font-bold text-destructive outline-none hover:bg-danger-soft focus-visible:ring-[3px] focus-visible:ring-ring/40"><Ico name="logout" size={20} />Terminar sessão</button>
            </form>
          </section>
        )}
      </div>
    </div>
  );
}
