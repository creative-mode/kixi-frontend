import type { ReactNode } from 'react';
import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import type { Entity } from '@/lib/crud/entities';

export function PageHead({
  entity,
  title,
  subtitle,
  back,
  actions,
}: {
  entity: Entity;
  title?: string;
  subtitle?: string;
  /** Presente nas páginas de detalhe: a ligação à lista passa a ser o 2.º nível do breadcrumb. */
  back?: { href: string; label: string };
  actions?: ReactNode;
}) {
  const heading = title ?? entity.plural;
  // Na lista o menu já diz onde se está e o título repete a migalha: só as páginas de detalhe levam o «voltar».
  return (
    <div className="mb-6">
      {back ? (
        <nav aria-label="Navegação estrutural" className="mb-2">
          <Link href={back.href} className="-ml-2 inline-flex min-h-11 items-center gap-1 px-2 text-sm text-muted-foreground transition-colors hover:text-foreground md:min-h-9">
            <ChevronLeft size={16} aria-hidden="true" />
            {entity.plural}
          </Link>
        </nav>
      ) : null}
      <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-[26px] font-extrabold text-foreground md:text-3xl">{heading}</h1>
          {subtitle ? <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap gap-3">{actions}</div> : null}
      </div>
    </div>
  );
}
