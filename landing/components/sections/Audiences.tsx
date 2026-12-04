import { AUDIENCES, SIGNUP_URL } from '@/lib/content';
import { Cta } from './CtaLink';
import { Stage } from './Stage';

/** Para alunos: o recorte à esquerda e, à direita, quatro frases-âncora que acendem com o scroll.
 *  Foto de gladistone-photographer, Pexels License, fundo removido e brasão da camisa retocado
 *  (public/img/CREDITOS.md). Os professores e as escolas têm a sua secção em `Escolas.tsx`. */
export function Audiences() {
  const a = AUDIENCES[0];
  return (
    <section className="sec sec--line" id="alunos" aria-labelledby="alunos-title">
      <div className="wrap g12">
        <Stage
          forma="alunos"
          morfaDe="hero"
          className="feature__stage feature__stage--left"
          src="/img/recorte-alunos.webp"
          width={778}
          height={1000}
          sizes="(min-width: 960px) 440px, 90vw"
          alt="Aluna de camisa branca com gola azul, a sorrir levemente para a câmara."
        />
        <div className="feature__copy feature__copy--right">
          <h2 id="alunos-title" className="h2">Para alunos</h2>
          <p className="feature__lead">{a.line}</p>
          <ul className="frases">
            {a.items.map((it) => <li key={it} className="frase">{it}</li>)}
          </ul>
          <div className="actions feature__actions">
            <Cta href={SIGNUP_URL} origem="outro">Criar conta de aluno</Cta>
          </div>
        </div>
      </div>
    </section>
  );
}
