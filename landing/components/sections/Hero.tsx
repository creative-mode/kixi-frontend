import { HERO_SUB, HERO_TITLE, LOGIN_URL, SIGNUP_URL } from '@/lib/content';
import { Cta, TrackedLink } from './CtaLink';
import { GameConsole } from './GameConsole';

/** Primeiro ecrã: a promessa, as duas saídas (#512), a doação (#762) e o Game Boy, que se joga mas não pede nada. */
export function Hero() {
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="wrap hero__in">
        <div className="hero__copy">
          <p className="hero__eyebrow">Para alunos e escolas de Angola</p>
          <h1 id="hero-title" className="hero__title">{HERO_TITLE}</h1>
          <p className="hero__sub">{HERO_SUB}</p>
          <div className="actions hero__actions">
            <Cta href={SIGNUP_URL} origem="hero">Começar a estudar</Cta>
            <Cta href={LOGIN_URL} origem="hero" secondary>Já tenho conta</Cta>
          </div>
          <p className="hero__donate-line">
            Tens provas antigas? <TrackedLink href="/doar" origem="hero" className="hero__donate">Doar um enunciado</TrackedLink>
          </p>
        </div>
        <GameConsole />
      </div>
    </section>
  );
}
