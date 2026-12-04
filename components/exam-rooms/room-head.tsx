import type { ReactNode } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { roomPhase, PHASE_LABEL, PHASE_VARIANT, type ExamRoom } from '@/lib/exam-rooms/model';

export function RoomStatusBadge({ room }: { room: Pick<ExamRoom, 'status' | 'startsAt' | 'endsAt' | 'phase'> }) {
  const phase = roomPhase(room);
  return <Badge variant={PHASE_VARIANT[phase]}>{PHASE_LABEL[phase]}</Badge>;
}

/** O cabeçalho das páginas das salas, no mesmo desenho do `PageHead` das listas. */
export function RoomHead({
  title,
  subtitle,
  back,
  actions,
}: {
  title: string;
  subtitle?: ReactNode;
  back?: { href: string; label: string };
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6">
      {back ? (
        <Link href={back.href} className="-ml-2 mb-2 inline-flex min-h-11 items-center gap-2 px-2 text-sm md:min-h-9 text-muted-foreground transition-colors hover:text-foreground">
          <ArrowLeft size={14} /> {back.label}
        </Link>
      ) : null}
      <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div className="min-w-0">
          <h1 className="truncate text-[26px] font-extrabold text-foreground md:text-3xl">{title}</h1>
          {subtitle ? <div className="mt-1 text-sm text-muted-foreground">{subtitle}</div> : null}
        </div>
        {actions ? <div className="flex flex-wrap gap-3">{actions}</div> : null}
      </div>
    </div>
  );
}
