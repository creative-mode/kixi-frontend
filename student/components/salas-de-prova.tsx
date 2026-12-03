'use client';

import { useActionState, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Clock } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { VerResultado } from '@/components/ver-resultado';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { entrarSalaAction } from '@/lib/exam-room-actions';
import { RoomRefreshPoller } from '@/components/room-refresh-poller';
import {
  clockOffset,
  formatWait,
  formatWhen,
  joinActionOf,
  phaseOf,
  secondsUntil,
  sortInvitations,
  type Invitation,
  type Phase,
  type RoomOrigin,
} from '@/lib/exam-room-rules';

const BADGE: Record<Phase, { label: string; variant: 'success' | 'warning' | 'secondary' | 'outline' }> = {
  live: { label: 'A decorrer', variant: 'success' },
  lobby: { label: 'Aberta', variant: 'warning' },
  scheduled: { label: 'Por abrir', variant: 'secondary' },
  submitted: { label: 'Entregue', variant: 'outline' },
  over: { label: 'Terminou', variant: 'outline' },
};

/** A secção "Salas de prova": as provas controladas para que o professor convidou o
 *  aluno. Sem convites não desenha cartões (o Início mostra a linha discreta, #795);
 *  com erro, aparece o aviso em vez de nada.
 *  `origem` (#795) diz de que ecrã veio a entrada — Início ou aba das salas — e segue
 *  no formulário até ao evento de analítica.
 *  `scheduledCount` (#806 — code review) soma-se a `hiddenCount` na linha final, sem
 *  lhe mudar o texto: quem chama decide o que fica de fora dos cartões (p.ex. o
 *  Início, que só mostra cartão cheio para salas já accionáveis) e esta linha avisa
 *  sempre quantas ficaram de fora e porquê. */
export function SalasDeProva({ invitations, invitationsError, hiddenCount = 0, scheduledCount = 0, origem }: {
  invitations: Invitation[];
  invitationsError?: { message: string; status: number | null } | null;
  hiddenCount?: number;
  scheduledCount?: number;
  origem?: RoomOrigin;
}) {
  // O relógio só arranca depois de montar: `Date.now()` no render diferia entre o
  // servidor e o browser, e o React acusava a divergência na hidratação.
  const [now, setNow] = useState<number | null>(null);
  const [receivedAt, setReceivedAt] = useState<number | null>(null);
  useEffect(() => {
    const first = Date.now();
    setReceivedAt(first);
    setNow(first);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);

  if (invitations.length === 0) {
    if (!invitationsError) return <ForaDosCartoes hiddenCount={hiddenCount} scheduledCount={scheduledCount} />;
    return (
      <section aria-label="Salas de prova" className="grid gap-3">
        <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-foreground">{invitationsError.message}</p>
        {invitationsError.status === 401 ? (
          <Button asChild variant="outline" className="justify-self-start">
            <Link href="/entrar">Entrar de novo</Link>
          </Button>
        ) : (
          <RefreshRoomsButton />
        )}
      </section>
    );
  }
  const list = sortInvitations(invitations);
  const clock = (inv: Invitation) => (receivedAt === null ? 0 : clockOffset(inv.serverTime, receivedAt));
  const phaseNow = (inv: Invitation): Phase => {
    const phase = now === null ? phaseOf(inv) : phaseOf(inv, now + clock(inv));
    return phase === 'live' || phase === 'lobby' ? 'live' : phase === 'scheduled' ? 'scheduled' : 'over';
  };
  const groups: { id: string; title: string; items: Invitation[] }[] = [
    { id: 'a-decorrer', title: 'A decorrer', items: list.filter((i) => phaseNow(i) === 'live') },
    { id: 'agendadas', title: 'Agendadas', items: list.filter((i) => phaseNow(i) === 'scheduled') },
    { id: 'concluidas', title: 'Concluídas', items: list.filter((i) => phaseNow(i) === 'over') },
  ].filter((g) => g.items.length > 0);

  return (
    <div id="salas" className="grid gap-5">
      <RoomRefreshPoller enabled={list.some((inv) => {
        const phase = now === null ? phaseOf(inv) : phaseOf(inv, now + clock(inv));
        return phase === 'lobby' || phase === 'scheduled';
      })} />
      {invitationsError && <p role="alert" className="text-sm text-destructive">{invitationsError.message}</p>}
      {groups.map((g) => (
        <section key={g.id} aria-label={g.title} className="grid gap-2.5">
          <h2 className="m-0 flex items-center gap-2 text-[13px] font-bold tracking-[.04em] text-muted-foreground uppercase">
            {g.title}<span className="rounded-full bg-secondary px-2 text-[11px] leading-5 tabular-nums">{g.items.length}</span>
          </h2>
          <ul className="m-0 grid list-none gap-2 p-0">
            {g.items.map((inv) => (
              <li key={inv.roomId}><SalaCard inv={inv} now={now} offset={clock(inv)} origem={origem} /></li>
            ))}
          </ul>
        </section>
      ))}
      <ForaDosCartoes hiddenCount={hiddenCount} scheduledCount={scheduledCount} />
    </div>
  );
}

/** A linha de resumo para o que ficou fora dos cartões — entregues/terminadas
 *  (`hiddenCount`, todas as páginas) e por abrir (`scheduledCount`, só o Início,
 *  #806 — code review). Nenhuma das duas descreve "sala para já sem ação", por
 *  isso partilham a mesma frase em vez de uma por cada chamador. */
function ForaDosCartoes({ hiddenCount, scheduledCount }: { hiddenCount: number; scheduledCount: number }) {
  const partes = [
    scheduledCount > 0 && (scheduledCount === 1 ? '1 por abrir' : `${scheduledCount} por abrir`),
    hiddenCount > 0 && (hiddenCount === 1 ? '1 já entregue ou terminada' : `${hiddenCount} já entregues ou terminadas`),
  ].filter(Boolean);
  if (partes.length === 0) return null;
  return (
    <p className="text-[13px] text-muted-foreground">
      {partes.join(' · ')} · <Link href="/provas" className="font-semibold text-primary hover:underline">ver em Provas</Link>
    </p>
  );
}

/** Tentar de novo volta a ler do servidor: a falha foi ao buscar, por isso não há
 *  estado de cliente para repor. Separado para o botão viver fora do cartão. */
function RefreshRoomsButton() {
  const router = useRouter();
  return (
    <Button type="button" variant="outline" className="justify-self-start" onClick={() => router.refresh()}>
      Tentar de novo
    </Button>
  );
}

function SalaCard({ inv, now, offset, origem }: { inv: Invitation; now: number | null; offset: number; origem?: RoomOrigin }) {
  const [state, enter, pending] = useActionState(entrarSalaAction, undefined);
  const router = useRouter();
  // A fase segue o relógio vivo depois de montar: com o snapshot do servidor, a
  // sala que abriu às 10:00 continuava "por abrir" às 10:01 e o botão nunca
  // mudava de rótulo (#204). Com `now` nulo vale o snapshot (hidratação igual).
  const phase = now === null ? phaseOf(inv) : phaseOf(inv, now + offset);
  const toStart = now === null ? null : secondsUntil(inv.startsAt, now, offset);
  const toEnd = now === null ? null : secondsUntil(inv.endsAt, now, offset);
  const started = toStart === 0;
  const ended = toEnd === 0;

  // A entrada correu bem mas a página ainda mostra o convite antigo: volta a ler
  // do servidor para o cartão refletir o `joinedAt` novo em vez de depender só
  // do estado da ação. Corre uma vez por entrada (o valor não muda a seguir).
  useEffect(() => {
    if (state?.waiting) router.refresh();
  }, [state?.waiting, router]);

  let when: string;
  if (phase === 'submitted') when = `Entregue · ${inv.durationMinutes} min`;
  else if (phase === 'over' || ended) when = `Terminou ${formatWhen(inv.endsAt)} · ${inv.durationMinutes} min`;
  else if (phase === 'live') when = toEnd === null ? `Fecha ${formatWhen(inv.endsAt)}` : `Fecha dentro de ${formatWait(toEnd)} · ${inv.durationMinutes} min`;
  else if (!started && toStart !== null) when = `${formatWhen(inv.startsAt)} · ${inv.durationMinutes} min · começa dentro de ${formatWait(toStart)}`;
  else when = `${formatWhen(inv.startsAt)} · ${inv.durationMinutes} min`;

  // O texto à vista muda ao segundo; quem ouve só recebe os minutos (e a passagem por zero).
  let announcement = when;
  if (phase === 'live' && toEnd !== null) {
    announcement = toEnd === 0 ? 'A prova termina agora.' : `A prova termina dentro de ${Math.ceil(toEnd / 60)} min.`;
  } else if (!started && toStart !== null) {
    announcement = toStart === 0 ? 'A prova começa agora.' : `A prova começa dentro de ${Math.ceil(toStart / 60)} min.`;
  }

  const action = joinActionOf(inv, phase, ended);
  const badge = BADGE[ended && phase !== 'submitted' ? 'over' : phase];

  return (
    <Card className="gap-2.5 rounded-2xl p-3.5 shadow-none">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="m-0 truncate leading-snug font-bold">{inv.statementTitle ?? `Prova ${inv.statementId}`}</p>
          <p className="m-0 flex items-center gap-1.5 text-[13px] text-muted-foreground" aria-hidden="true"><Clock className="size-3.5 shrink-0" aria-hidden />{when}</p>
        </div>
        <Badge variant={badge.variant} className="shrink-0">{badge.label}</Badge>
      </div>
      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">{announcement}</p>
      {state?.error ? <p role="alert" className="text-sm text-destructive">{state.error}</p> : null}
      {action.kind === 'result' ? (
        <VerResultado simulationId={action.simulationId} className="w-full sm:w-auto sm:justify-self-start" />
      ) : action.kind === 'continue' ? (
        <Button asChild className="w-full sm:w-auto sm:justify-self-start">
          <Link href={`/sala/${action.roomId}`}>Continuar a prova</Link>
        </Button>
      ) : action.kind === 'waiting' ? (
        <p role="status" className="m-0 text-[13px] text-muted-foreground">Na sala de espera. Começa quando o professor iniciar.</p>
      ) : action.kind === 'enter-live' || action.kind === 'enter-lobby' ? (
        <form action={enter}>
          <input type="hidden" name="roomId" value={inv.roomId} />
          {origem && <input type="hidden" name="origem" value={origem} />}
          <Button type="submit" disabled={pending} className="w-full sm:w-auto">
            {pending ? 'A entrar…' : action.kind === 'enter-live' ? 'Entrar na prova' : 'Entrar na sala de espera'}
          </Button>
        </form>
      ) : null}
    </Card>
  );
}
