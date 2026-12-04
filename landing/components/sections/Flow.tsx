import Image from 'next/image';
import { FLOW } from '@/lib/content';

/** Fragmentos reais do ecrã do Kixi (capturas de docs/visual-evidence), ligados às paragens do percurso. */
const FRAGMENTOS = {
  simulacao: { src: '/img/ecra-sala-de-prova.webp', width: 520, height: 833, alt: 'Ecrã da sala de prova no telemóvel: cronómetro, a pergunta 1 de 5, de Química, e três opções de resposta.', classe: 'estacao__frag--sala' },
  nota: { src: '/img/ecra-nota.webp', width: 300, height: 300, alt: 'Ecrã do resultado: um anel verde com a nota 20 de 20.', classe: 'estacao__frag--nota' },
} as const;

/** Como funciona: o percurso do aluno, do enunciado à nota. Uma linha desenha-se com o scroll (components/Scroll.tsx)
 *  e as paragens acendem. Destino de «Como funciona». */
export function Flow() {
  return (
    <section className="sec sec--line percurso" id="como-funciona" aria-labelledby="flow-title">
      <div className="wrap">
        <h2 id="flow-title" className="h2">Como funciona</h2>
        <p className="sec__sub">Do enunciado à tua nota, em quatro passos.</p>
        <ol className="percurso__lista">
          <li className="percurso__trilho" aria-hidden="true"><i className="percurso__line" /></li>
          {FLOW.map((s, i) => {
            const frag = s.id === 'simulacao' || s.id === 'nota' ? FRAGMENTOS[s.id] : null;
            return (
              <li key={s.id} className="estacao">
                <span className="estacao__no" aria-hidden="true" />
                <div className="estacao__txt">
                  <span className="estacao__n" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
                  <h3 className="estacao__head">{s.head}</h3>
                  <p className="estacao__line">{s.line}</p>
                </div>
                {frag ? (
                  <div className={`estacao__frag ${frag.classe}`}>
                    <Image src={frag.src} width={frag.width} height={frag.height} sizes="(min-width: 960px) 260px, 70vw" alt={frag.alt} />
                  </div>
                ) : null}
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
