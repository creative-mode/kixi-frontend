import { UserAvatar } from '@/components/user-avatar';
import { VerifiedBadge } from '@/components/verified-badge';
import { BackLink } from '@/components/back-link';

/**
 * O cabeçalho comum a todos os perfis: faixa, foto (ou logótipo) grande sobreposta, nome com selo,
 * e o que é próprio de cada perfil (factos, etiquetas, ações) como filhos. O perfil de uma pessoa
 * e o de uma escola usam-no, para parecerem da mesma casa.
 */
export function ProfileHero({
  name,
  photoName,
  photo,
  verified,
  verifiedLabel,
  actions,
  footer,
  back,
  children,
}: {
  name: string;
  /** O texto de onde saem as iniciais quando não há foto (por omissão, o nome). */
  photoName?: string;
  photo?: string | null;
  verified?: boolean;
  verifiedLabel?: string;
  /** Botões à direita da foto (só o teu perfil os tem). */
  actions?: React.ReactNode;
  /** Por baixo do cabeçalho, ainda dentro da faixa (o editor do perfil). */
  footer?: React.ReactNode;
  /** Para onde volta a seta sobre a faixa. O nome vive só aqui, no <h1> do cartão: a página não tem outro título. */
  back?: string;
  children?: React.ReactNode;
}) {
  return (
    <section aria-label="Perfil" className="border-b border-border">
      <div className="relative h-32 rounded-b-3xl bg-primary/10 md:h-36">
        {back && <div className="absolute top-2 left-2 rounded-full bg-card/80 backdrop-blur"><BackLink href={back} /></div>}
      </div>
      <div className="px-4 pb-4">
        <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-2">
          <div className="-mt-12 w-fit rounded-full border-4 border-card bg-card shadow-sm"><UserAvatar name={photoName ?? name} src={photo} size={100} /></div>
          {actions && <div className="ml-auto flex flex-wrap items-center justify-end gap-2">{actions}</div>}
        </div>
        <h1 className="mt-2 flex items-center gap-1.5 text-[26px] leading-tight font-extrabold tracking-[-0.02em]">
          {name}
          {verified && <VerifiedBadge label={verifiedLabel} />}
        </h1>
        {children}
      </div>
      {footer}
    </section>
  );
}
