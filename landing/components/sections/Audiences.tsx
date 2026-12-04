import { AUDIENCES, SIGNUP_URL } from '@/lib/content';
import { Cta } from './CtaLink';
import { Stage } from './Stage';

/** Para alunos: texto e um recorte. Foto de Olly, Pexels License, fundo removido (public/img/CREDITOS.md).
 *  Os professores e as escolas têm a sua secção em `Escolas.tsx`. */
export function Audiences() {
  const a = AUDIENCES[0];
  return (
    <section className="sec sec--line feature" id="alunos" aria-labelledby="alunos-title">
      <div className="wrap feature__in">
        <Stage
          shape="block-soft"
          src="/img/recorte-aluna-mochila.webp"
          width={413}
          height={701}
          sizes="(min-width: 960px) 300px, 60vw"
          alt="Aluna de t-shirt cinzenta, com uma mochila às costas, a sorrir."
        />
        <div className="feature__copy">
          <h2 id="alunos-title" className="h2">Para alunos</h2>
          <p className="feature__lead">{a.line}</p>
          <ul className="feature__list">
            {a.items.map((it) => <li key={it}>{it}</li>)}
          </ul>
          <div className="actions feature__actions">
            <Cta href={SIGNUP_URL} origem="outro">Criar conta de aluno</Cta>
          </div>
        </div>
      </div>
    </section>
  );
}
