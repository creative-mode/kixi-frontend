import Link from 'next/link';

export type InicioAba = 'turma' | 'para-ti';

/** As duas abas do início de quem tem turma: o feed da turma e o «Para ti». São ligações (a aba vive no URL
 *  como `?feed=para-ti`): funcionam sem JavaScript e o botão Voltar respeita-as. Quem não tem turma não as vê. */
export function InicioAbas({ aba }: { aba: InicioAba }) {
  const item = (id: InicioAba, href: string, label: string) => (
    <Link
      key={id}
      href={href}
      prefetch={false}
      aria-current={aba === id ? 'page' : undefined}
      className={`-mb-px flex min-h-11 items-center border-b-2 px-4 text-sm font-semibold transition-colors ${aba === id ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
    >
      {label}
    </Link>
  );
  return (
    <nav aria-label="Feed" className="flex gap-1 border-b">
      {item('turma', '/inicio', 'Turma')}
      {item('para-ti', '/inicio?feed=para-ti', 'Para ti')}
    </nav>
  );
}
