import { HERO_SUB, HERO_TITLE, SIGNUP_URL } from '@/lib/content';
import { Cta } from './CtaLink';
import { Stage } from './Stage';

/* Recorte: aluna com telemóvel, foto de Daniel Banks (Pexels License), fundo removido.
   Ver public/img/CREDITOS.md. */
export function Hero() {
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="wrap hero__in">
        <div className="hero__copy">
          <h1 id="hero-title" className="hero__title">{HERO_TITLE}</h1>
          <p className="hero__sub">{HERO_SUB}</p>
          <div className="actions hero__actions">
            <Cta href={SIGNUP_URL} origem="hero">Criar conta de aluno</Cta>
            <Cta href="#escolas" origem="hero" secondary>Para professores e escolas</Cta>
          </div>
        </div>
        <Stage
          shape="arch"
          className="hero__stage"
          src="/img/recorte-aluno-telemovel.webp"
          width={661}
          height={1100}
          sizes="(min-width: 960px) 360px, 70vw"
          alt="Aluna de camisa branca e gravata vermelha, com um telemóvel na mão, a olhar para a câmara."
          priority
        />
      </div>
    </section>
  );
}
