import Image from 'next/image';
import { AUDIENCES, MANAGER_URL, SIGNUP_URL } from '@/lib/content';
import { Cta, TrackedLink } from './CtaLink';

/* Fotos (Pexels License, ver public/img/CREDITOS.md):
 *  - alunos-a-estudar.webp: Tosin Olowoleni
 *  - professora-portatil.webp: Katerina Holmes */
const PHOTO = {
  alunos: { src: '/img/alunos-a-estudar.webp', width: 1200, height: 812, alt: 'Duas alunas sentadas lado a lado, a ler e a estudar com um caderno aberto na carteira.' },
  escolas: { src: '/img/professora-portatil.webp', width: 1000, height: 1250, alt: 'Professora sentada à secretária, com um portátil, em frente a um quadro com exercícios de matemática.' },
} as const;

/** Para alunos e para professores e escolas: dois blocos alternados, fotografia e texto. */
export function Audiences() {
  return (
    <>
      {AUDIENCES.map((a, i) => {
        const photo = PHOTO[a.id];
        return (
          <section key={a.id} className={`sec sec--line feature${i % 2 ? ' feature--flip' : ''}`} id={a.id} aria-labelledby={`${a.id}-title`}>
            <div className="wrap feature__in">
              <Image className="photo feature__photo" src={photo.src} width={photo.width} height={photo.height} sizes="(min-width: 960px) 50vw, 100vw" alt={photo.alt} />
              <div className="feature__copy">
                <h2 id={`${a.id}-title`} className="h2">{a.id === 'alunos' ? 'Para alunos' : 'Para professores e escolas'}</h2>
                <p className="feature__lead">{a.line}</p>
                <ul className="feature__list">
                  {a.items.map((it) => <li key={it}>{it}</li>)}
                </ul>
                <div className="actions feature__actions">
                  {a.id === 'alunos'
                    ? <Cta href={SIGNUP_URL} origem="outro">Criar conta de aluno</Cta>
                    : <Cta href={MANAGER_URL} origem="outro">Entrar no gestor</Cta>}
                  {a.id === 'escolas' ? <TrackedLink href="/contact" origem="outro" className="feature__link">Falar connosco</TrackedLink> : null}
                </div>
              </div>
            </div>
          </section>
        );
      })}
    </>
  );
}
