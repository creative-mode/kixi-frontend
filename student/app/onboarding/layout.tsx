import { AuthShell } from '@/components/AuthShell';
import { requireStudent } from '@/lib/guard';

/** Ligar à escola corre quando ainda não há turma, por isso fica fora do grupo (app) e
 *  não tem a barra de navegação — só as regras de sessão e de papel. É opcional: o aluno
 *  chega aqui por escolha, não por obrigação. */
export default async function OnboardingLayout({ children }: { children: React.ReactNode }) {
  await requireStudent();

  return (
    <AuthShell title="Liga-te à tua escola" lead="Introduz o código que a tua escola te deu para entrares na tua turma e nas salas de prova.">
      {children}
    </AuthShell>
  );
}
