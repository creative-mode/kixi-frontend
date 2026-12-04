import { LOGIN_URL, MANAGER_URL, SIGNUP_URL } from '@/lib/content';
import { Cta, TrackedLink } from './CtaLink';

/** Chamada final: o aluno cria conta ou entra; o professor e a escola têm a sua porta ao lado. */
export function Final() {
  return (
    <section className="sec sec--soft final" id="comecar" aria-labelledby="final-title">
      <div className="wrap">
        <h2 id="final-title" className="h2">Faz a tua primeira simulação.</h2>
        <p className="sec__sub">Cria a tua conta e treina com as provas da tua escola.</p>
        <div className="actions final__actions">
          <Cta href={SIGNUP_URL} origem="outro">Criar conta de aluno</Cta>
          <Cta href={LOGIN_URL} origem="outro" secondary>Entrar</Cta>
        </div>
        <p className="final__more">
          Professor ou escola? <TrackedLink href={MANAGER_URL} origem="outro" className="final__link">Entrar no gestor</TrackedLink>
        </p>
      </div>
    </section>
  );
}
