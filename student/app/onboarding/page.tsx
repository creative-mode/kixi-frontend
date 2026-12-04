import { FireEventOnce } from '@/components/analytics/fire-event-once';
import { OnboardingForm } from '@/components/onboarding-form';

export const metadata = { title: 'Ligar à escola · Kixi' };

/** Ligar à escola, e é opcional. Só o código: a turma e o ano letivo vêm dele (kixi#255), por isso
 *  o ecrã não precisa de pedir escola/curso/turma. Criar conta já não passa por aqui; o aluno
 *  chega a este ecrã quando quer ligar-se (cartão `LinkSchoolCard`, perfil) e pode sair sem código.
 *  A página é estática: o único pedido é o `POST /enrollments` da server action. */
export default function OnboardingPage() {
  // #219: o registo acabou de acontecer (ver auth-actions.ts) mesmo quando este ecrã
  // em concreto falha a seguir — por isso dispara-se antes de qualquer saída antecipada.
  return (
    <>
      <FireEventOnce param="novo" event="sign_up" />
      <OnboardingForm />
    </>
  );
}
