import { HERO_SUB, HERO_TITLE, SIGNUP_URL } from '@/lib/content';
import { Cta } from './CtaLink';
import { Stage } from './Stage';

/* Recorte: aluna com telemóvel, foto de Daniel Banks (Pexels License), fundo removido.
   Ver public/img/CREDITOS.md. */
export function Hero() {
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="wrap g12">
        <div className="hero__copy">
          <h1 id="hero-title" className="hero__title">{HERO_TITLE}</h1>
          <p className="hero__sub">{HERO_SUB}</p>
          <div className="actions hero__actions">
            <Cta href={SIGNUP_URL} origem="hero">Criar conta de aluno</Cta>
            <Cta href="#escolas" origem="hero" secondary>Para professores e escolas</Cta>
          </div>
        </div>
        <Stage
          forma="hero"
          className="hero__stage"
          src="/img/recorte-hero.webp"
          width={601}
          height={1000}
          sizes="(min-width: 960px) 440px, 90vw"
          alt="Aluna de camisa branca e gravata vermelha, com um telemóvel na mão, a olhar para a câmara."
          priority
        />
      </div>
    </section>
  );
}
