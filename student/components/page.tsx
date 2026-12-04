import { cn } from '@/lib/utils';
import { BackLink } from '@/components/back-link';

/** Contentor de página: a coluna central do Shell já limita a largura (600 px), por isso aqui só há o espaçamento. */
export function Page({ className, children }: { /** Mantido por compatibilidade: a largura é sempre a da coluna central. */ variant?: 'feed' | 'wide' | 'single'; className?: string; children: React.ReactNode }) {
  return <div className={cn('flex min-w-0 flex-col gap-4 p-4 pb-24 md:px-0 md:pb-10', className)}>{children}</div>;
}

export function Column({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn('flex min-w-0 flex-col gap-4', className)}>{children}</div>;
}

/** Cabeçalho colado ao topo da coluna, com fundo desfocado, como numa rede social. */
export function PageHeader({ title, description, kicker, back, className }: { className?: string; title: string; description?: string; kicker?: string; back?: string }) {
  return (
    <header className={cn('sticky top-14 z-10 -mx-4 -mt-4 flex items-center gap-3 bg-background/90 px-4 pb-2 pt-3 backdrop-blur md:top-0 md:mx-0 md:px-0 md:pt-7', className)}>
      {back && (
        <BackLink href={back} />
      )}
      <div className="min-w-0">
        {kicker && <p className="text-[13px] leading-tight text-muted-foreground">{kicker}</p>}
        <h1 className="truncate text-[28px] leading-tight font-extrabold tracking-tight">{title}</h1>
        {description && <p className="line-clamp-2 text-[13px] leading-snug text-muted-foreground">{description}</p>}
      </div>
    </header>
  );
}

/** Antes era um painel lateral por página; agora a coluna da direita é global (ver `RightRail`). Aqui só empilha. */
export function Rail({ children }: { children: React.ReactNode }) {
  return <aside className="grid gap-4">{children}</aside>;
}
