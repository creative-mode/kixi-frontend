import { FLOW } from '@/lib/content';
import { TryQuestion } from './TryQuestion';

/** Do papel à simulação: o percurso de uma prova no Kixi, em três passos, e uma questão para experimentar.
 *  É o destino de «Como funciona». */
export function Flow() {
  return (
    <section className="sec sec--paper" id="solucao" aria-labelledby="flow-title">
      <div className="wrap how">
        <div className="how__copy">
          <p className="sec__kicker">Do papel à simulação</p>
          <h2 id="flow-title" className="h2">A prova do teu professor, pronta para treinares.</h2>
          <p className="sec__sub">As provas que a tua escola já fez dizem muito sobre a próxima. O Kixi põe-nas ao teu alcance.</p>
          <ol className="steps">
            {FLOW.map((s) => (
              <li key={s.id} className="steps__item">
                <h3 className="steps__head">{s.head}</h3>
                <p className="steps__line">{s.line}</p>
              </li>
            ))}
          </ol>
        </div>
        <TryQuestion />
      </div>
    </section>
  );
}
