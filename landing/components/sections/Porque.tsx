import { PORQUE } from '@/lib/content';

/** O problema, em duas frases e três números com fonte (docs/estudo-valor-kixi.md, D1 e D3). Os números contam
 *  até ao valor final quando entram no ecrã (components/Scroll.tsx); o HTML já os traz no valor final. */
export function Porque() {
  return (
    <section className="sec sec--line porque" id="porque" aria-labelledby="porque-title">
      <div className="wrap g12">
        <div className="porque__texto">
          <h2 id="porque-title" className="h2">{PORQUE.titulo}</h2>
          <p className="porque__lead">{PORQUE.texto}</p>
        </div>
        <dl className="porque__numeros">
          {PORQUE.numeros.map((n) => (
            <div key={n.rotulo} className="porque__item">
              <dt className="porque__valor"><span data-count={n.valor} data-suffix={'sufixo' in n ? n.sufixo : ''}>{`${n.valor}${'sufixo' in n ? n.sufixo : ''}`}</span></dt>
              <dd className="porque__rotulo">{n.rotulo}</dd>
            </div>
          ))}
        </dl>
        <p className="porque__fonte">Fonte: <a href={PORQUE.fonte.href} target="_blank" rel="noreferrer">{PORQUE.fonte.texto}</a>. Médias nacionais; o II Ciclo é o fim do secundário.</p>
      </div>
    </section>
  );
}
