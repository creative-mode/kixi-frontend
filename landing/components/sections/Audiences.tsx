import { AUDIENCES, MANAGER_URL, SIGNUP_URL } from '@/lib/content';
import { TrackedLink } from './CtaLink';

/** O próximo passo de cada público: o aluno cria conta, o professor entra no gestor e a escola fala connosco. */
const NEXT: Record<(typeof AUDIENCES)[number]['id'], { href: string; label: string }> = {
  alunos: { href: SIGNUP_URL, label: 'Criar conta de aluno' },
  professores: { href: MANAGER_URL, label: 'Entrar no gestor' },
  instituicoes: { href: '/contact', label: 'Levar o Kixi à escola' },
};

/** Para quem: três colunas lado a lado em desktop, uma a seguir à outra no telemóvel. Sem separadores escondidos. */
export function Audiences() {
  return (
    <section className="sec sec--soft" id="para-quem" aria-labelledby="aud-title">
      <div className="wrap">
        <header className="sec__head">
          <p className="sec__kicker">Para quem</p>
          <h2 id="aud-title" className="h2">Um só sítio para a turma toda.</h2>
        </header>
        <div className="who">
          {AUDIENCES.map((a) => {
            const next = NEXT[a.id];
            return (
              <article key={a.id} className="who__col">
                <p className="who__tag">{a.title}</p>
                <h3 className="who__line">{a.line}</h3>
                <ul className="who__list">
                  {a.items.map((it) => <li key={it}>{it}</li>)}
                </ul>
                <TrackedLink href={next.href} origem="outro" className="who__link">{next.label}</TrackedLink>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
