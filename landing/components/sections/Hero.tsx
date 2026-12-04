import Image from 'next/image';
import { HERO_SUB, HERO_TITLE, SIGNUP_URL } from '@/lib/content';
import { Cta } from './CtaLink';

/* Foto: Mickael Ange Konan, Pexels (Pexels License). Ver public/img/CREDITOS.md. */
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
        <Image
          className="photo hero__photo"
          src="/img/hero-sala-de-aula.webp"
          width={1600}
          height={1067}
          sizes="(min-width: 1280px) 600px, (min-width: 960px) 50vw, 100vw"
          alt="Dois alunos sentados numa carteira, a escrever e a conversar, com outros colegas atrás numa sala de aula."
          priority
        />
      </div>
    </section>
  );
}
