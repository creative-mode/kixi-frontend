import { FLOW } from '@/lib/content';
import { Reveal } from '@/components/motion';

/** Como funciona: três passos, em texto. Destino de «Como funciona». */
export function Flow() {
  return (
    <section className="sec sec--line" id="como-funciona" aria-labelledby="flow-title">
      <div className="wrap">
        <h2 id="flow-title" className="h2">Como funciona</h2>
        <ol className="steps">
          {FLOW.map((s, i) => (
            <li key={s.id} className="steps__item">
              <Reveal delay={i * 90}>
                <span className="steps__n" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
                <h3 className="steps__head">{s.head}</h3>
                <p className="steps__line">{s.line}</p>
              </Reveal>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
