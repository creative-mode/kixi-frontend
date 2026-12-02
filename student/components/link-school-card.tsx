import Link from 'next/link';
import { School } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** O convite para o aluno se ligar à escola, mostrado onde o conteúdo depende da turma
 *  (feed, turma, ranking) ou das salas de prova.
 *
 *  Criar conta não pede o código da escola. O vínculo é o que dá acesso ao que é da escola;
 *  sem ele a conta continua a poder fazer simulações. Por isso este cartão explica o que se
 *  ganha em vez de tratar a falta de código como um erro. */
export function LinkSchoolCard({
  title = 'Liga-te à tua escola',
  message = 'Com o código que a escola te deu entras na tua turma: vês as publicações, o ranking e as salas de prova. Sem ele podes fazer simulações à vontade.',
}: {
  title?: string;
  message?: string;
}) {
  return (
    <section
      aria-label="Ligar à escola"
      className="grid justify-items-center gap-3 rounded-[20px] border border-[#e9ebe7] bg-white px-5 py-8 text-center"
    >
      <span aria-hidden="true" className="flex size-12 items-center justify-center rounded-full bg-[#e8f3ea] text-[#1f5a2c]">
        <School className="size-6" />
      </span>
      <h2 className="m-0 text-lg font-bold text-[#121c15]">{title}</h2>
      <p className="m-0 max-w-md text-[15px] leading-relaxed text-[#617066]">{message}</p>
      <Button asChild size="lg">
        <Link href="/onboarding">Ligar à escola</Link>
      </Button>
    </section>
  );
}
